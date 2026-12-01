import {
  AlertTriangle,
  Camera,
  FileSearch,
  Loader2,
  Search,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import Button from "@/shared/components/ui/Button.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import SafetyNotice from "@/shared/components/ui/SafetyNotice.jsx";

import MedicineCropReader from "../components/MedicineCropReader.jsx";
import CameraCaptureModal from "../components/CameraCaptureModal.jsx";

import { extractPrescription } from "@/features/medicines/services/prescriptionOcrService.js";

export default function UploadPrescription() {
  var navigate = useNavigate();
  var requestRef = useRef(null);
  useEffect(() => () => requestRef.current?.abort(), []);
  var fileInputRef = useRef(null);
  var cameraInputRef = useRef(null);
  var [isCameraOpen, setIsCameraOpen] = useState(false);
  var [imagePreview, setImagePreview] = useState(null);
  var [imageFile, setImageFile] = useState(null);
  var [ocrStatus, setOcrStatus] = useState("idle");
  var [medicines, setMedicines] = useState([]);
  var [error, setError] = useState("");
  var [lowQualityWarning, setLowQualityWarning] = useState(false);
  var [currentModel, setCurrentModel] = useState("");
  var [showOtherText, setShowOtherText] = useState(false);
  var [cropBusy, setCropBusy] = useState(false);
  useEffect(
    () => () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    },
    [imagePreview],
  );

  var handleFile = function (file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please upload an image file (JPG or PNG).");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError("Please choose an image smaller than 8 MB.");
      return;
    }
    requestRef.current?.abort();
    setError("");
    setMedicines([]);
    setOcrStatus("idle");
    setLowQualityWarning(false);
    setShowOtherText(false);
    setCropBusy(false);
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  var handleFileInput = function (e) {
    handleFile(e.target.files && e.target.files[0]);
  };

  var handleDrop = function (e) {
    e.preventDefault();
    handleFile(e.dataTransfer.files && e.dataTransfer.files[0]);
  };

  var handleDragOver = function (e) {
    e.preventDefault();
  };

  var clearImage = function () {
    requestRef.current?.abort();
    setImagePreview(null);
    setCropBusy(false);
    setImageFile(null);
    setMedicines([]);
    setOcrStatus("idle");
    setError("");
    setLowQualityWarning(false);
    setShowOtherText(false);
    setCurrentModel("");
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  };

  var runOCR = async function () {
    if (!imageFile || ocrStatus === "processing") return;
    setOcrStatus("processing");
    setError("");
    setLowQualityWarning(false);
    setShowOtherText(false);
    setCurrentModel(
      "CureWise OCR detects medicine names, then reads them directly.",
    );
    var controller = new AbortController();
    requestRef.current = controller;
    try {
      var result = await extractPrescription(imageFile, controller.signal);
      if (controller.signal.aborted) return;
      var extracted = result.regions.map((region) => ({
        candidate: region.is_candidate === true,
        name: region.text,
        original: region.text,
        crop: region.crop,
        cropWarning: region.crop_warning,
        reader: region.reader,
        reviewed: false,
      }));
      if (result.truncated)
        setError(
          "Only the first 80 regions were read. Try cropping the prescription area.",
        );
      if (!extracted.some((region) => region.candidate)) {
        setLowQualityWarning(true);
      }
      setMedicines(extracted);
      setOcrStatus("done");
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(
        err instanceof Error
          ? err.message
          : "AI processing failed. Please try again.",
      );
      setOcrStatus("error");
    }
    setCurrentModel("");
  };

  var updateMedicineName = function (index, value) {
    setMedicines(function (prev) {
      return prev.map(function (m, i) {
        return i === index ? { ...m, name: value, reviewed: false } : m;
      });
    });
  };

  var removeMedicine = function (index) {
    setMedicines(function (prev) {
      return prev.filter(function (_, i) {
        return i !== index;
      });
    });
  };

  var addMedicine = function () {
    setMedicines(function (prev) {
      return [
        ...prev,
        { name: "", original: "", reviewed: false, candidate: true },
      ];
    });
  };

  var searchMedicine = function (name) {
    if (!name.trim()) return;
    navigate("/search-medicine?q=" + encodeURIComponent(name.trim()));
  };

  var searchAll = function () {
    var first = medicines.find(function (m) {
      return m.reviewed && m.name.trim();
    });
    if (first) searchMedicine(first.name);
  };

  return (
    <>
      <PageHeader
        description="Upload or photograph a prescription to extract medicine names and find alternatives."
        title="Upload Prescription"
      />

      <div className="mb-6">
        <SafetyNotice>
          CureWise provides medicine awareness only. Always confirm any medicine
          with a qualified doctor or pharmacist before use.
        </SafetyNotice>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="app-card p-7">
          <h2 className="text-lg font-extrabold text-ink">
            Prescription Image
          </h2>
          <p className="mt-1 text-sm text-muted">
            Upload a photo or use your camera. CureWise AI identifies and extracts
            medicine names directly from your prescription.
          </p>

          {!imagePreview ? (
            <>
              <div
                className="mt-5 flex min-h-48 flex-col items-center justify-center rounded-3xl border border-dashed border-brand-200 bg-brand-50 px-6 py-8 text-center transition hover:bg-brand-100 cursor-pointer"
                onClick={function () {
                  if (fileInputRef.current) fileInputRef.current.click();
                }}
                onDrop={handleDrop}
                onDragOver={handleDragOver}
              >
                <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-brand-100 text-brand-700">
                  <UploadCloud className="h-8 w-8" />
                </span>
                <span className="font-bold text-ink">Click to upload</span>
                <span className="mt-2 text-sm text-muted">
                  or drag and drop a JPG or PNG
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <Button
                  icon={UploadCloud}
                  onClick={function () {
                    if (fileInputRef.current) fileInputRef.current.click();
                  }}
                  variant="secondary"
                >
                  Choose File
                </Button>
                <Button
                  icon={Camera}
                  onClick={function () {
                    setIsCameraOpen(true);
                  }}
                  variant="secondary"
                >
                  Use Camera
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="mt-5 relative rounded-3xl overflow-hidden border border-brand-100">
                <img
                  alt="Prescription preview"
                  className="w-full object-contain max-h-72"
                  src={imagePreview}
                />
                <button
                  className="absolute top-3 right-3 rounded-full bg-white p-1.5 shadow text-muted hover:text-ink"
                  aria-label="Remove prescription image"
                  onClick={clearImage}
                  type="button"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <Button
                className="mt-5 w-full"
                icon={ocrStatus === "processing" ? Loader2 : FileSearch}
                isLoading={ocrStatus === "processing"}
                onClick={runOCR}
                disabled={ocrStatus === "processing" || cropBusy}
              >
                {ocrStatus === "processing"
                  ? "Reading prescription..."
                  : "Extract Medicine Names"}
              </Button>

              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-bold text-brand-700">
                  Check or redraw medicine crops
                </summary>
                <MedicineCropReader
                  key={imagePreview}
                  file={imageFile}
                  disabled={ocrStatus === "processing"}
                  onBusyChange={setCropBusy}
                  onResults={(result) => {
                    setMedicines(
                      result.regions.map((region) => ({
                        name: region.text,
                        original: region.text,
                        crop: region.crop,
                        cropWarning: region.crop_warning,
                        reader: region.reader,
                        candidate: true,
                        reviewed: false,
                      })),
                    );
                    setOcrStatus("done");
                    setError("");
                    setCurrentModel("");
                    setLowQualityWarning(!result.regions.length);
                    setShowOtherText(false);
                  }}
                />
              </details>

              {currentModel ? (
                <p className="mt-2 text-center text-xs text-muted">
                  {currentModel}
                </p>
              ) : null}

              {error ? (
                <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                  {error}
                </div>
              ) : null}
            </>
          )}

          {!imagePreview && error && (
            <p role="alert" className="mt-4 text-sm text-rose-700">
              {error}
            </p>
          )}
          <input
            accept="image/*"
            className="sr-only"
            onChange={handleFileInput}
            ref={fileInputRef}
            type="file"
          />
          <input
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={handleFileInput}
            ref={cameraInputRef}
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

        <section className="app-card p-7">
          <h2 className="text-lg font-extrabold text-ink">
            Detected Medicines
          </h2>
          <p className="mt-1 text-sm text-muted">
            Correct the text using the image, then select Use as medicine for
            each medicine you recognize.
          </p>

          {ocrStatus === "idle" && (
            <div className="mt-6 flex min-h-64 items-center justify-center rounded-3xl border border-dashed border-brand-200 bg-brand-50 text-center text-muted text-sm px-6">
              Upload a prescription image and click Extract Medicine Names to
              see editable text here.
            </div>
          )}

          {ocrStatus === "processing" && (
            <div className="mt-6 flex min-h-64 items-center justify-center rounded-3xl border border-dashed border-brand-200 bg-brand-50 text-center text-muted">
              <div className="flex flex-col items-center gap-3">
                <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
                <p className="text-sm font-bold text-ink">
                  AI is reading your prescription...
                </p>
                <p className="text-xs text-muted">
                  CureWise AI is locating and decoding medicine names...
                </p>
              </div>
            </div>
          )}

          {(ocrStatus === "done" || ocrStatus === "error") && (
            <>
              {lowQualityWarning && (
                <div className="mt-4 flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                  <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">
                      No readable medicine crops found
                    </p>
                    <p className="mt-1">
                      Check the other detected text below or enter a medicine
                      manually. A clearer image may still be misread.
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
              <div className="mt-5 grid gap-3">
                {medicines.map(function (medicine, index) {
                  if (!medicine.candidate && !showOtherText) return null;
                  return (
                    <div
                      key={index}
                      className="rounded-2xl border border-slate-200 bg-white p-3"
                    >
                      {!medicine.candidate && (
                        <p className="mb-2 text-xs text-muted">
                          Other text: not identified as a medicine
                        </p>
                      )}
                      {medicine.crop && (
                        <img
                          src={medicine.crop}
                          alt="Detected prescription text"
                          className="mb-3 max-h-24 max-w-full object-contain"
                        />
                      )}
                      {medicine.reader && (
                        <p className="mb-2 text-xs font-bold text-brand-700">
                          Extracted by CureWise OCR
                        </p>
                      )}
                      {medicine.cropWarning && (
                        <p role="alert" className="mb-3 text-sm text-amber-800">
                          {medicine.cropWarning}
                        </p>
                      )}
                      <label className="mb-3 flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={!!medicine.reviewed}
                          onChange={(e) => {
                            const reviewed = e.target.checked;
                            setMedicines((prev) =>
                              prev.map((m, i) =>
                                i === index ? { ...m, reviewed } : m,
                              ),
                            );
                          }}
                        />{" "}
                        Use as medicine: I checked this name
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          className="app-input flex-1 text-sm"
                          onChange={function (e) {
                            updateMedicineName(index, e.target.value);
                          }}
                          aria-label={`Extracted text ${index + 1}`}
                          value={medicine.name}
                        />
                        <button
                          className="rounded-xl p-2 text-brand-600 hover:bg-brand-50"
                          disabled={!medicine.reviewed || !medicine.name.trim()}
                          onClick={function () {
                            if (medicine.reviewed)
                              searchMedicine(medicine.name);
                          }}
                          title="Search this medicine"
                          type="button"
                        >
                          <Search className="h-4 w-4" />
                        </button>
                        <button
                          className="rounded-xl p-2 text-rose-500 hover:bg-rose-50"
                          onClick={function () {
                            removeMedicine(index);
                          }}
                          title="Remove"
                          type="button"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex flex-wrap gap-3">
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
              </div>
            </>
          )}

          {ocrStatus === "error" && (
            <div className="mt-6 flex min-h-64 flex-col items-center justify-center rounded-3xl border border-dashed border-rose-200 bg-rose-50 text-center text-rose-700 text-sm px-6 py-6 gap-2">
              <AlertTriangle className="h-8 w-8 text-rose-500 mb-1" />
              <p className="font-bold text-base text-rose-900">
                Prescription Reader Service Unavailable
              </p>
              <p className="text-xs text-rose-700 max-w-md">
                {error ||
                  "Could not connect to the local OCR backend (port 8000). Please ensure the OCR service is running."}
              </p>
              <div className="mt-3 rounded-xl bg-white/80 border border-rose-200 px-4 py-2 text-xs font-mono text-slate-800 shadow-sm">
                npm run ocr
              </div>
              <p className="text-[11px] text-muted mt-1">
                Keep the OCR terminal running alongside your web app.
              </p>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
