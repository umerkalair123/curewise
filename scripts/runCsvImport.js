import fs from "node:fs";
import csv from "csv-parser";
import {
    commitBatch,
    maxBatchSize,
    readProgress,
    saveProgress,
    timestampFields,
} from "./importHelpers.js";

export async function runCsvImport({
    firestore,
    datasetPath,
    progressId,
    resume,
    noProgress,
    configuredStartRow,
    importLimit,
    chunkSize,
    label,
    transformRow,
    getDocumentId,
    shouldImport,
    canStop,
    onImported,
    skipExisting,
}) {
    if (shouldImport === undefined) shouldImport = function() { return true; };
    if (canStop === undefined) canStop = function() { return true; };
    if (onImported === undefined) onImported = function() {};
    if (skipExisting === undefined) skipExisting = true;

    if (!fs.existsSync(datasetPath)) {
        throw new Error(label + " dataset was not found at " + datasetPath + ".");
    }

    var savedProgress = null;
    if (resume && !noProgress) {
        savedProgress = await readProgress(firestore, progressId);
    }

    var startRow = configuredStartRow;
    if (resume && savedProgress !== null && savedProgress.lastProcessedRow >= 0) {
        startRow = savedProgress.lastProcessedRow + 1;
    }

    var priorImported = 0;
    var priorSkipped = 0;
    var priorFailed = 0;
    if (resume && savedProgress !== null) {
        priorImported = savedProgress.importedCount || 0;
        priorSkipped = savedProgress.skippedCount || 0;
        priorFailed = savedProgress.failedCount || 0;
    }

    var batch = firestore.batch();
    var pendingWrites = 0;
    var pendingCandidates = [];
    var totalRowsRead = 0;
    var lastProcessedRow = startRow - 1;
    var importedThisRun = 0;
    var skippedBeforeStart = 0;
    var skippedInvalid = 0;
    var skippedFiltered = 0;
    var skippedExisting = 0;
    var failedThisRun = 0;
    var stoppedByLimit = false;
    var stoppedByChunk = false;

    function limitReached() {
        return importLimit > 0 &&
            priorImported + importedThisRun + pendingCandidates.length >= importLimit;
    }

    function chunkReached() {
        return chunkSize > 0 &&
            importedThisRun + pendingCandidates.length >= chunkSize;
    }

    async function persistProgress(status) {
        if (noProgress) return;
        await saveProgress(firestore, progressId, {
            sourceFile: datasetPath,
            lastProcessedRow: lastProcessedRow,
            importedCount: priorImported + importedThisRun,
            skippedCount: priorSkipped + skippedInvalid + skippedFiltered + skippedExisting,
            failedCount: priorFailed + failedThisRun,
            status: status,
        });
    }

    async function flushBatch() {
        if (!pendingCandidates.length) return;

        var toWrite = pendingCandidates;

        if (skipExisting) {
            var refs = pendingCandidates.map(function(c) {
                return firestore.collection("medicines").doc(c.documentId);
            });
            var snaps = await firestore.getAll.apply(firestore, refs);
            toWrite = pendingCandidates.filter(function(c, i) {
                if (snaps[i].exists) {
                    skippedExisting += 1;
                    return false;
                }
                return true;
            });
        }

        toWrite.forEach(function(item) {
            var documentId = item.documentId;
            var medicine = item.medicine;
            var context = item.context;
            batch.set(
                firestore.collection("medicines").doc(documentId),
                Object.assign({}, medicine, timestampFields()), { merge: true }
            );
            pendingWrites += 1;
            importedThisRun += 1;
            onImported(context);
        });

        if (pendingWrites) {
            console.log(
                "Committing " + pendingWrites + " " + label + " records (" +
                (pendingCandidates.length - toWrite.length) +
                " already present, skipped)... total written: " +
                (priorImported + importedThisRun)
            );
            await commitBatch(batch, pendingWrites);
            batch = firestore.batch();
            pendingWrites = 0;
        } else {
            console.log(
                "Batch of " + pendingCandidates.length +
                " already present in Firestore — nothing to write."
            );
        }

        pendingCandidates = [];
        await persistProgress("paused");
    }

    function stopIfComplete(stream) {
        if ((limitReached() || chunkReached()) && canStop()) {
            stoppedByLimit = limitReached();
            stoppedByChunk = chunkReached();
            stream.destroy();
            return true;
        }
        return false;
    }

    console.log("Dataset path: " + datasetPath);
    console.log("Import start row: " + startRow);
    console.log("Import limit: " + (importLimit || "none"));
    console.log("Import chunk size: " + (chunkSize || "none"));
    console.log("Skip existing docs: " + skipExisting);

    if (resume && !noProgress) {
        if (savedProgress !== null && savedProgress.lastProcessedRow >= 0) {
            console.log(
                "Resuming from import_progress/" + progressId +
                " at row " + startRow + "."
            );
        } else {
            console.log(
                "No saved progress found at import_progress/" + progressId +
                "; starting at row " + startRow + "."
            );
        }
    }

    try {
        await new Promise(function(resolve, reject) {
            var stream = fs
                .createReadStream(datasetPath)
                .pipe(csv())
                .on("data", async function(row) {
                    stream.pause();

                    try {
                        var rowIndex = totalRowsRead;
                        totalRowsRead += 1;

                        if (rowIndex < startRow) {
                            skippedBeforeStart += 1;
                            if (rowIndex > 0 && rowIndex % 5000 === 0) {
                                console.log(
                                    "Scanning to resume row " + startRow +
                                    ": " + rowIndex + " rows read..."
                                );
                            }
                            stream.resume();
                            return;
                        }

                        lastProcessedRow = rowIndex;
                        var medicine = transformRow(row);
                        var documentId = getDocumentId(row);

                        if (!medicine || !documentId) {
                            skippedInvalid += 1;
                            if (stopIfComplete(stream)) return;
                            stream.resume();
                            return;
                        }

                        var limitRemaining = importLimit ?
                            importLimit - (priorImported + importedThisRun) :
                            Number.POSITIVE_INFINITY;
                        var chunkRemaining = chunkSize ?
                            chunkSize - importedThisRun :
                            Number.POSITIVE_INFINITY;
                        var context = {
                            medicine: medicine,
                            row: row,
                            documentId: documentId,
                            capacity: Math.min(limitRemaining, chunkRemaining),
                            importedThisRun: importedThisRun,
                            priorImported: priorImported,
                        };

                        if (!shouldImport(context)) {
                            skippedFiltered += 1;
                            if (stopIfComplete(stream)) return;
                            stream.resume();
                            return;
                        }

                        pendingCandidates.push({
                            documentId: documentId,
                            medicine: medicine,
                            context: context,
                        });

                        if (pendingCandidates.length >= maxBatchSize) {
                            await flushBatch();
                        }

                        if (!stopIfComplete(stream)) stream.resume();
                    } catch (error) {
                        failedThisRun += 1;
                        stream.destroy(error);
                    }
                })
                .on("close", resolve)
                .on("end", resolve)
                .on("error", reject);
        });

        await flushBatch();
    } catch (error) {
        await persistProgress("paused");
        throw error;
    }

    var importedCount = priorImported + importedThisRun;
    var skippedCount = priorSkipped + skippedInvalid + skippedFiltered + skippedExisting;
    var failedCount = priorFailed + failedThisRun;
    var status = stoppedByChunk ? "paused" : "completed";

    await persistProgress(status);

    console.log(label + " import complete.");
    console.log("Rows read this run: " + totalRowsRead);
    console.log("Last processed row: " + lastProcessedRow);
    console.log("Imported or updated this run: " + importedThisRun);
    console.log("Imported or updated total: " + importedCount);
    console.log("Skipped before start row: " + skippedBeforeStart);
    console.log("Skipped invalid rows: " + skippedInvalid);
    console.log("Skipped by source filter: " + skippedFiltered);
    console.log("Skipped already in Firestore: " + skippedExisting);
    console.log("Failed rows this run: " + failedThisRun);
    console.log("Progress status: " + status);
    if (stoppedByChunk) console.log("Stopped at the configured chunk size.");
    if (stoppedByLimit) console.log("Stopped at the configured import limit.");

    return {
        totalRowsRead: totalRowsRead,
        lastProcessedRow: lastProcessedRow,
        importedThisRun: importedThisRun,
        importedCount: importedCount,
        skippedCount: skippedCount,
        skippedInvalid: skippedInvalid,
        skippedFiltered: skippedFiltered,
        skippedExisting: skippedExisting,
        failedCount: failedCount,
        status: status,
    };
}