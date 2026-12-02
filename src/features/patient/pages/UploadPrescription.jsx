import {
  AlertTriangle,
  Camera,
  FileSearch,
  History,
  Loader2,
  Maximize2,
  MessageSquare,
  ScanLine,
  Search,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useOptionalAuth } from "@/features/auth/context/AuthContext.jsx";
import { checkMedicineInCatalog } from "@/features/medicines/services/prescriptionCatalogCheck.js";
import { sendOcrFeedback } from "@/features/medicines/services/prescriptionFeedbackService.js";
import { extractPrescription } from "@/features/medicines/services/prescriptionOcrService.js";
import {
  canKeepPrivateHistory,
  createImageThumbnail,
  createScanId,
  getPrescriptionScan,
  savePrescriptionScan,
} from "@/features/patient/services/prescriptionHistoryService.js";
import { saveEncryptedMedicineRecord } from "@/features/patient/services/userMedicineHistoryService.js";
import Button from "@/shared/components/ui/Button.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import { useOptionalToast } from "@/shared/context/ToastContext.jsx";
import CameraCaptureModal from "../components/CameraCaptureModal.jsx";
import PrescriptionHistoryPanel from "../components/PrescriptionHistoryPanel.jsx";
import PrescriptionMedicineCard from "../components/PrescriptionMedicineCard.jsx";

let keySequence = 0;
const newKey = () => `med-${Date.now().toString(36)}-${(keySequence += 1)}`;
const nameKey = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");

function medicineFromRegion(region) {
  const name = region.name || region.text || "";
  return {
    key: newKey(),
    number: region.number || null,
    candidate: region.is_candidate === true,
    name,
    original: name,
    rawText: region.raw_text || "",
    strength: region.strength || "",
    genericFormula: region.generic_formula || "",
    dosageForm: region.dosage_form || "",
    frequency: region.frequency || "",
    duration: region.duration || "",
    translatedLine: region.translated_line || "",
    whatItIsFor: region.what_it_is_for || "",
    whyPrescribed: region.why_prescribed || "",
    generalPrecautions: region.general_precautions || "",
    confidence: region.confidence || "",
    alternatives: region.alternative_readings || [],
    suggestions: region.suggestions || [],
    learnedCorrection: Boolean(region.learned_correction),
    aiReading: region.ai_reading || "",
    // Kept only for the reader's learning loop; never shown to the patient.
    crop: region.crop,
    reviewed: false,
    actions: {},
    catalog: null,
    feedbackFor: "",
  };
}

function medicineFromHistory(stored) {
  return {
    candidate: true,
    original: "",
    alternatives: [],
    ...stored,
    key: stored.key || newKey(),
    name: stored.name || "",
    reviewed: Boolean(stored.reviewed),
    actions: stored.actions || {},
    suggestions: [],
    catalog: null,
    crop: null,
    feedbackFor: stored.reviewed ? nameKey(stored.name) : "",
  };
}

function formatScanDate(iso) {
  const date = new Date(iso || "");
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
}

export default function UploadPrescription() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const auth = useOptionalAuth();
  const { showToast } = useOptionalToast();
  const currentUser = auth?.currentUser || null;
  const role = auth?.role || auth?.userProfile?.role || "user";
  const keepHistory = canKeepPrivateHistory(currentUser, role);

  const requestRef = useRef(null);
  useEffect(() => () => requestRef.current?.abort(), []);
  const fileInputRef = useRef(null);
  const medicinesRef = useRef([]);
  const scanRef = useRef(null);
  const openedScanParamRef = useRef(null);

  const [tab, setTab] = useState(
    keepHistory && searchParams.get("tab") === "history" ? "history" : "scan",
  );
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);
  const [imagePreview, setImagePreview] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [ocrStatus, setOcrStatus] = useState("idle");
  const [medicines, setMedicines] = useState([]);
  const [readInfo, setReadInfo] = useState(null);
  const [prescriptionSummary, setPrescriptionSummary] = useState("");
  const [error, setError] = useState("");
  const [lowQualityWarning, setLowQualityWarning] = useState(false);
  const [showOtherText, setShowOtherText] = useState(false);
  const [scanId, setScanId] = useState(null);
  const [restoredScan, setRestoredScan] = useState(null);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [historyCount, setHistoryCount] = useState(null);

  useEffect(
    () => () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    },
    [imagePreview],
  );

  /* ---------- history persistence ---------- */

  const persistScan = useCallback(
    (list) => {
      const scan = scanRef.current;
      if (!keepHistory || !scan?.id) return;
      if (!list.some((m) => m.candidate && m.name.trim())) return;
      savePrescriptionScan(currentUser, { ...scan, medicines: list })
        .then(() => setHistoryRefresh((value) => value + 1))
        .catch(() => {});
    },
    [currentUser, keepHistory],
  );

  const commitMedicines = useCallback(
    (updater, { persist = false } = {}) => {
      const next =
        typeof updater === "function" ? updater(medicinesRef.current) : updater;
      medicinesRef.current = next;
      setMedicines(next);
      if (persist) persistScan(next);
      return next;
    },
    [persistScan],
  );

  const updateMedicine = useCallback(
    (key, patch, options) =>
      commitMedicines(
        (prev) =>
          prev.map((m) =>
            m.key === key
              ? { ...m, ...(typeof patch === "function" ? patch(m) : patch) }
              : m,
          ),
        options,
      ),
    [commitMedicines],
  );

  const checkCatalog = useCallback(
    (targets) => {
      targets
        .filter((m) => m.candidate && m.name.trim())
        .slice(0, 10)
        .forEach((target) => {
          updateMedicine(target.key, {
            catalog: { status: "checking", matches: [] },
          });
          checkMedicineInCatalog(target.name).then((catalog) => {
            commitMedicines((prev) =>
              prev.map((m) =>
                m.key === target.key && m.name === target.name
                  ? { ...m, catalog }
                  : m,
              ),
            );
          });
        });
    },
    [commitMedicines, updateMedicine],
  );

  /* ---------- image + extraction ---------- */

  const resetResults = () => {
    requestRef.current?.abort();
    scanRef.current = null;
    setScanId(null);
    setRestoredScan(null);
    commitMedicines([]);
    setReadInfo(null);
    setPrescriptionSummary("");
    setOcrStatus("idle");
    setError("");
    setLowQualityWarning(false);
    setShowOtherText(false);
    openedScanParamRef.current = null;
    if (searchParams.get("scan")) {
      setSearchParams({}, { replace: true });
    }
  };

  const handleFile = (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please upload an image file (JPG or PNG).");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError("Please choose an image smaller than 8 MB.");
      return;
    }
    resetResults();
    setTab("scan");
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const clearImage = () => {
    resetResults();
    setImagePreview(null);
    setImageFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const runOCR = async () => {
    if (!imageFile || ocrStatus === "processing") return;
    setOcrStatus("processing");
    setError("");
    setLowQualityWarning(false);
    setShowOtherText(false);
    const controller = new AbortController();
    requestRef.current = controller;
    const started = Date.now();
    try {
      const result = await extractPrescription(imageFile, controller.signal);
      if (controller.signal.aborted) return;

      const extracted = result.regions.map(medicineFromRegion);
      setReadInfo({
        seconds: Math.max(1, Math.round((Date.now() - started) / 1000)),
        refine: result.refine_pass || null,
      });
      setPrescriptionSummary(result.prescription_summary || "");
      setLowQualityWarning(
        result.is_prescription === false ||
          !extracted.some((region) => region.candidate),
      );

      const id = createScanId();
      scanRef.current = {
        id,
        createdAtIso: new Date().toISOString(),
        summary: result.prescription_summary || "",
        model: result.provider_model || "",
        thumbnail: null,
      };
      setScanId(id);
      commitMedicines(extracted, { persist: true });
      setOcrStatus("done");
      checkCatalog(extracted);
      if (keepHistory && extracted.some((m) => m.candidate)) {
        // The full, uncropped prescription is what the history shows.
        createImageThumbnail(imageFile, 640, 0.7).then((thumbnail) => {
          if (thumbnail && scanRef.current?.id === id) {
            scanRef.current.thumbnail = thumbnail;
            persistScan(medicinesRef.current);
          }
        });
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(
        err instanceof Error
          ? err.message
          : "Prescription reading failed. Please try again.",
      );
      setOcrStatus("error");
    }
  };

  /* ---------- saved scans ---------- */

  const openSavedScan = useCallback(
    (scan) => {
      requestRef.current?.abort();
      setImageFile(null);
      setImagePreview(null);
      scanRef.current = {
        id: scan.id,
        createdAtIso: scan.createdAtIso,
        summary: scan.summary || "",
        model: scan.model || "",
        thumbnail: scan.thumbnail || null,
      };
      setScanId(scan.id);
      setRestoredScan({
        createdAtIso: scan.createdAtIso,
        thumbnail: scan.thumbnail || null,
      });
      setPrescriptionSummary(scan.summary || "");
      setReadInfo(null);
      setError("");
      setLowQualityWarning(false);
      setShowOtherText(false);
      commitMedicines((scan.medicines || []).map(medicineFromHistory));
      setOcrStatus("done");
      setTab("scan");
      openedScanParamRef.current = scan.id;
      setSearchParams({ scan: scan.id }, { replace: true });
    },
    [commitMedicines, setSearchParams],
  );

  const scanParam = searchParams.get("scan");
  useEffect(() => {
    if (
      !scanParam ||
      !keepHistory ||
      openedScanParamRef.current === scanParam
    ) {
      return;
    }
    openedScanParamRef.current = scanParam;
    getPrescriptionScan(currentUser, scanParam).then((scan) => {
      if (scan) openSavedScan(scan);
      else showToast("That saved prescription could not be opened.", "error");
    });
  }, [currentUser, keepHistory, openSavedScan, scanParam, showToast]);

  /* ---------- review + follow-up actions ---------- */

  const updateMedicineName = (key, value) => {
    updateMedicine(key, { name: value, reviewed: false, catalog: null });
  };

  const pickName = (key, value) => {
    const next = updateMedicine(key, {
      name: value,
      reviewed: false,
      catalog: null,
    });
    checkCatalog(next.filter((m) => m.key === key));
  };

  const setReviewed = (key, reviewed) => {
    const medicine = medicinesRef.current.find((m) => m.key === key);
    if (!medicine) return;
    const confirmedKey = nameKey(medicine.name);
    const learn =
      reviewed &&
      Boolean(medicine.original) &&
      confirmedKey.length >= 2 &&
      medicine.feedbackFor !== confirmedKey;
    const next = updateMedicine(
      key,
      { reviewed, ...(learn ? { feedbackFor: confirmedKey } : {}) },
      { persist: true },
    );
    if (learn) {
      void sendOcrFeedback({
        original: medicine.original,
        corrected: medicine.name.trim(),
        rawText: medicine.rawText,
        crop: medicine.crop,
      });
    }
    if (reviewed && !medicine.catalog) {
      checkCatalog(next.filter((m) => m.key === key));
    }
  };

  const removeMedicine = (key) => {
    commitMedicines((prev) => prev.filter((m) => m.key !== key), {
      persist: true,
    });
  };

  const addMedicine = () => {
    commitMedicines((prev) => [
      ...prev,
      {
        key: newKey(),
        name: "",
        original: "",
        reviewed: false,
        candidate: true,
        actions: {},
        alternatives: [],
        suggestions: [],
        catalog: null,
      },
    ]);
  };

  const markAction = (key, action) => {
    updateMedicine(
      key,
      (m) => ({
        actions: { ...(m.actions || {}), [action]: new Date().toISOString() },
      }),
      { persist: true },
    );
  };

  const scanQuery = scanId ? `&scan=${encodeURIComponent(scanId)}` : "";
  const medicineQuery = (medicine) =>
    `medicine=${encodeURIComponent(medicine.name.trim())}&formula=${encodeURIComponent(
      medicine.genericFormula || "",
    )}`;

  const searchMedicine = (medicine) => {
    if (!medicine.reviewed || !medicine.name.trim()) return;
    markAction(medicine.key, "search");
    navigate(
      `/search-medicine?q=${encodeURIComponent(medicine.name.trim())}&from=prescription${scanQuery}`,
    );
  };

  const askAi = (medicine) => {
    markAction(medicine.key, "ai_chat");
    navigate(`/ai-assistant?${medicineQuery(medicine)}`);
  };

  const consultPharmacy = (medicine) => {
    markAction(medicine.key, "consult");
    navigate(`/pharmacy-consultation?${medicineQuery(medicine)}`);
  };

  const searchAll = () => {
    const first = medicines.find((m) => m.reviewed && m.name.trim());
    if (first) searchMedicine(first);
  };

  const handleSaveToVault = async (medicine, declaration) => {
    if (!currentUser?.uid) {
      showToast("Sign in to save encrypted medicine records.", "error");
      return;
    }
    try {
      await saveEncryptedMedicineRecord(currentUser, {
        medicineName: medicine.name,
        brandName: medicine.name,
        genericFormula: medicine.genericFormula || "",
        dosageForm: medicine.dosageForm || "Tablet",
        declaration,
        source: "prescription",
        notes: medicine.whatItIsFor
          ? `Rx summary: ${medicine.whatItIsFor.slice(0, 180)}`
          : "",
      });
      markAction(medicine.key, "saved");
      const label =
        declaration === "taking"
          ? "Being Taken"
          : declaration === "in_progress"
            ? "Still in Progress"
            : "Just Searching";
      showToast(`Saved "${medicine.name}" as ${label}.`, "success");
    } catch (err) {
      showToast(err?.message || "Could not save medicine record.", "error");
    }
  };

  const candidates = medicines.filter((m) => m.candidate);
  const reviewedCount = candidates.filter((m) => m.reviewed).length;
  const prescriptionImage = imagePreview || restoredScan?.thumbnail || null;
  const refine = readInfo?.refine;

  return (
    <>
      <PageHeader
        description="Upload a photo of your prescription. CureWise reads the medicines, you confirm each name, then search, ask AI, or consult a pharmacy."
        title="Read My Prescription"
      />

      {keepHistory ? (
        <div
          className="mb-5 inline-flex rounded-2xl border border-slate-200 bg-white p-1 shadow-sm"
          role="tablist"
          aria-label="Prescription reader sections"
        >
          {[
            { id: "scan", label: "Scan prescription", icon: ScanLine },
            {
              id: "history",
              label:
                historyCount === null
                  ? "My history"
                  : `My history (${historyCount})`,
              icon: History,
            },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
                  active
                    ? "bg-brand-600 text-white shadow-button"
                    : "text-slate-700 hover:bg-brand-50"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </div>
      ) : null}

      {tab === "history" && keepHistory ? (
        <PrescriptionHistoryPanel
          currentUser={currentUser}
          refreshKey={historyRefresh}
          activeScanId={scanId}
          onOpenScan={openSavedScan}
          onCountChange={setHistoryCount}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          {/* 1. The prescription, always shown in full */}
          <section className="app-card self-start p-6 lg:sticky lg:top-4">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-ink">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs text-white">
                1
              </span>
              Your prescription
            </h2>

            {prescriptionImage ? (
              <>
                <div className="relative mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <button
                    type="button"
                    onClick={() => setIsZoomed(true)}
                    className="block w-full"
                    aria-label="Enlarge prescription"
                  >
                    <img
                      alt="Prescription preview"
                      className="max-h-[60vh] w-full object-contain"
                      src={prescriptionImage}
                    />
                  </button>
                  <span className="pointer-events-none absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-1 text-[11px] font-bold text-slate-700 shadow">
                    <Maximize2 className="h-3 w-3" />
                    Click to enlarge
                  </span>
                  <button
                    className="absolute right-2 top-2 rounded-full bg-white p-1.5 text-muted shadow hover:text-ink"
                    aria-label="Remove prescription image"
                    onClick={clearImage}
                    type="button"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {restoredScan && !imageFile ? (
                  <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
                    <History className="h-3.5 w-3.5 text-brand-700" />
                    Saved prescription, scanned{" "}
                    {formatScanDate(restoredScan.createdAtIso)}. Changes are
                    saved to this entry.
                  </p>
                ) : null}

                {imageFile ? (
                  <Button
                    className="mt-4 w-full"
                    icon={ocrStatus === "processing" ? Loader2 : FileSearch}
                    isLoading={ocrStatus === "processing"}
                    onClick={runOCR}
                    disabled={ocrStatus === "processing"}
                  >
                    {ocrStatus === "processing"
                      ? "Reading medicines..."
                      : ocrStatus === "done"
                        ? "Read again"
                        : "Extract Medicine Names"}
                  </Button>
                ) : (
                  <Button
                    className="mt-4 w-full"
                    icon={UploadCloud}
                    variant="secondary"
                    onClick={clearImage}
                  >
                    Scan a new prescription
                  </Button>
                )}
              </>
            ) : restoredScan ? (
              <div className="mt-4 rounded-2xl border border-dashed border-brand-200 bg-brand-50 p-5 text-sm text-muted">
                <p className="flex items-center gap-1.5 font-bold text-ink">
                  <History className="h-4 w-4 text-brand-700" />
                  Saved prescription, scanned{" "}
                  {formatScanDate(restoredScan.createdAtIso)}
                </p>
                <p className="mt-1 text-xs">
                  No photo was kept for this entry. Its medicines and your
                  follow-ups are shown on the right.
                </p>
                <Button
                  className="mt-4 w-full"
                  icon={UploadCloud}
                  variant="secondary"
                  onClick={clearImage}
                >
                  Scan a new prescription
                </Button>
              </div>
            ) : (
              <>
                <div
                  className="mt-4 flex min-h-56 cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-brand-200 bg-brand-50 px-6 py-8 text-center transition hover:bg-brand-100"
                  onClick={() => fileInputRef.current?.click()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleFile(e.dataTransfer.files && e.dataTransfer.files[0]);
                  }}
                  onDragOver={(e) => e.preventDefault()}
                >
                  <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-3xl bg-brand-100 text-brand-700">
                    <UploadCloud className="h-7 w-7" />
                  </span>
                  <span className="font-bold text-ink">Click to upload</span>
                  <span className="mt-1 text-sm text-muted">
                    or drag and drop a JPG or PNG
                  </span>
                  <span className="mt-3 text-xs text-muted">
                    Tip: lay it flat, fill the frame, avoid shadows.
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <Button
                    icon={UploadCloud}
                    onClick={() => fileInputRef.current?.click()}
                    variant="secondary"
                  >
                    Choose File
                  </Button>
                  <Button
                    icon={Camera}
                    onClick={() => setIsCameraOpen(true)}
                    variant="secondary"
                  >
                    Use Camera
                  </Button>
                </div>
              </>
            )}

            {error && ocrStatus !== "error" ? (
              <p role="alert" className="mt-3 text-sm text-rose-700">
                {error}
              </p>
            ) : null}

            <input
              accept="image/*"
              className="sr-only"
              onChange={(e) => handleFile(e.target.files && e.target.files[0])}
              ref={fileInputRef}
              type="file"
            />
            <CameraCaptureModal
              isOpen={isCameraOpen}
              onClose={() => setIsCameraOpen(false)}
              onCapture={(file) => {
                setIsCameraOpen(false);
                handleFile(file);
              }}
            />
          </section>

          {/* 2. The medicines read from it */}
          <section className="app-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-ink">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs text-white">
                  2
                </span>
                Medicines on this prescription
              </h2>
              {candidates.length ? (
                <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-800">
                  {reviewedCount} of {candidates.length} names confirmed
                </span>
              ) : null}
            </div>

            {ocrStatus === "idle" && (
              <div className="mt-5 flex min-h-56 flex-col items-center justify-center gap-2 rounded-3xl border border-dashed border-brand-200 bg-brand-50 px-6 text-center text-sm text-muted">
                <p>
                  Upload a prescription and click{" "}
                  <strong>Extract Medicine Names</strong>. Only the medicines
                  are pulled out. Your prescription stays exactly as it is.
                </p>
                {keepHistory ? (
                  <button
                    type="button"
                    onClick={() => setTab("history")}
                    className="font-bold text-brand-700 hover:underline"
                  >
                    Or open a prescription you scanned before
                  </button>
                ) : null}
              </div>
            )}

            {ocrStatus === "processing" && (
              <div className="mt-5 flex min-h-56 flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-brand-200 bg-brand-50 text-center">
                <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
                <p className="text-sm font-bold text-ink">
                  Reading the medicines on your prescription…
                </p>
                <p className="text-xs text-muted">
                  Handwritten prescriptions can take 10–30 seconds.
                </p>
              </div>
            )}

            {ocrStatus === "error" && (
              <div className="mt-5 flex flex-col items-center justify-center gap-2 rounded-3xl border border-dashed border-rose-200 bg-rose-50 px-6 py-8 text-center text-sm text-rose-700">
                <AlertTriangle className="h-8 w-8 text-rose-500" />
                <p className="text-base font-bold text-rose-900">
                  Prescription Reader Service Unavailable
                </p>
                <p className="max-w-md text-xs">
                  {error ||
                    "Could not connect to the local reader (port 8000). Please ensure the service is running."}
                </p>
                <div className="mt-2 rounded-xl border border-rose-200 bg-white/80 px-4 py-2 font-mono text-xs text-slate-800">
                  npm run ocr
                </div>
              </div>
            )}

            {ocrStatus === "done" && (
              <>
                {prescriptionSummary ? (
                  <div className="mt-4 rounded-2xl border border-brand-200 bg-brand-50 p-4 text-sm leading-6 text-ink">
                    <p className="mb-1 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-brand-800">
                      <Sparkles className="h-4 w-4" />
                      Summary
                    </p>
                    {prescriptionSummary}
                  </div>
                ) : null}

                {readInfo ? (
                  <p className="mt-3 text-xs text-muted">
                    Read {candidates.length} medicine
                    {candidates.length === 1 ? "" : "s"} in {readInfo.seconds}s.
                    {refine?.attempted
                      ? ` Double-checked ${refine.attempted} unclear name${
                          refine.attempted === 1 ? "" : "s"
                        }${refine.updated ? ` and corrected ${refine.updated}` : ""}.`
                      : ""}{" "}
                    Tick each name once it matches your prescription.
                  </p>
                ) : null}

                {lowQualityWarning && (
                  <div className="mt-4 flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                    <div>
                      <p className="font-bold">
                        No readable medicine lines detected in this image
                      </p>
                      <p className="mt-1">
                        Try a clearer, well-lit photo or add a medicine name
                        manually below.
                      </p>
                    </div>
                  </div>
                )}

                {medicines.some((m) => !m.candidate) && (
                  <button
                    type="button"
                    className="mt-4 text-sm font-bold text-brand-700"
                    onClick={() => setShowOtherText((value) => !value)}
                  >
                    {showOtherText
                      ? "Hide other detected text"
                      : "Show other detected text"}{" "}
                    ({medicines.filter((m) => !m.candidate).length})
                  </button>
                )}

                <div className="mt-4 grid gap-3">
                  {medicines.map((medicine, index) => {
                    if (!medicine.candidate && !showOtherText) return null;
                    return (
                      <PrescriptionMedicineCard
                        key={medicine.key}
                        medicine={medicine}
                        index={index}
                        role={role}
                        canSaveToProfile={
                          role === "user" && Boolean(currentUser?.uid)
                        }
                        onNameChange={(value) =>
                          updateMedicineName(medicine.key, value)
                        }
                        onReviewChange={(checked) =>
                          setReviewed(medicine.key, checked)
                        }
                        onRemove={() => removeMedicine(medicine.key)}
                        onPickName={(value) => pickName(medicine.key, value)}
                        onSearch={() => searchMedicine(medicine)}
                        onAiChat={() => askAi(medicine)}
                        onConsult={() => consultPharmacy(medicine)}
                        onSave={(declaration) =>
                          handleSaveToVault(medicine, declaration)
                        }
                      />
                    );
                  })}
                </div>

                <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-100 pt-4">
                  <Button onClick={addMedicine} variant="secondary">
                    + Add Medicine
                  </Button>
                  {medicines.length > 0 && (
                    <Button
                      icon={Search}
                      disabled={
                        !medicines.some((m) => m.reviewed && m.name.trim())
                      }
                      onClick={searchAll}
                    >
                      Search First Medicine
                    </Button>
                  )}
                  {medicines.some((m) => m.name.trim()) &&
                    role !== "distributor" && (
                      <Button
                        variant="secondary"
                        icon={MessageSquare}
                        onClick={() => {
                          const first =
                            medicines.find(
                              (m) => m.reviewed && m.name.trim(),
                            ) || medicines.find((m) => m.name.trim());
                          if (first) consultPharmacy(first);
                        }}
                      >
                        Go to Pharmacy Consultation
                      </Button>
                    )}
                </div>

                <p className="mt-4 text-[11px] leading-5 text-muted">
                  CureWise provides medicine awareness only. Always confirm any
                  medicine with a qualified doctor or pharmacist before use.
                </p>
              </>
            )}
          </section>
        </div>
      )}

      {isZoomed && prescriptionImage ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-label="Prescription full view"
          onClick={() => setIsZoomed(false)}
        >
          <img
            src={prescriptionImage}
            alt="Prescription full view"
            className="max-h-[92vh] max-w-full rounded-xl bg-white object-contain"
          />
          <button
            type="button"
            className="absolute right-4 top-4 rounded-full bg-white p-2 text-ink shadow"
            aria-label="Close full view"
            onClick={() => setIsZoomed(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      ) : null}
    </>
  );
}
