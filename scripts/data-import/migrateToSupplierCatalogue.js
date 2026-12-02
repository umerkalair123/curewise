import "dotenv/config";
import { initializeAdmin, commitBatch, maxBatchSize } from "./importHelpers.js";

async function migrate() {
    const firestore = initializeAdmin("./firebase-service-account.json");

    console.log("Fetching DI- medicines from medicines collection...");
    const snap = await firestore.collection("medicines")
        .where("source", "==", "drugsinfo_pk")
        .get();

    if (snap.empty) {
        console.log("No DI- medicines found. Trying by doc ID prefix...");
    }

    // Try by document ID prefix instead if source field differs
    const allSnap = await firestore.collection("medicines").get();
    const diDocs = allSnap.docs.filter(function(doc) {
        return doc.id.startsWith("DI-");
    });

    console.log("Found " + diDocs.length + " DI- medicines to migrate.");

    var batch = firestore.batch();
    var pendingWrites = 0;
    var migrated = 0;

    for (var i = 0; i < diDocs.length; i++) {
        var doc = diDocs[i];
        var data = doc.data();

        // Add supplier catalogue specific fields
        var catalogueData = Object.assign({}, data, {
            catalogueId: doc.id,
            isActive: true,
            addedAt: new Date(),
            updatedAt: new Date(),
        });

        batch.set(
            firestore.collection("supplierCatalogue").doc(doc.id),
            catalogueData
        );
        pendingWrites += 1;
        migrated += 1;

        if (pendingWrites >= maxBatchSize) {
            console.log("Committing batch... " + migrated + " done so far.");
            await commitBatch(batch, pendingWrites);
            batch = firestore.batch();
            pendingWrites = 0;
        }
    }

    if (pendingWrites > 0) {
        console.log("Committing final batch...");
        await commitBatch(batch, pendingWrites);
    }

    console.log("Migration complete. " + migrated + " medicines added to supplierCatalogue.");
}

migrate().catch(function(err) {
    console.error(err.message);
    process.exitCode = 1;
});