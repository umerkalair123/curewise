import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Send,
  UploadCloud,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Button from "@/shared/components/ui/Button.jsx";
import FormInput from "@/shared/components/forms/FormInput.jsx";
import { useToast } from "@/shared/context/ToastContext.jsx";
import {
  downloadSampleCSVTemplate,
  getPartnerPharmacies,
  parseInventoryCSV,
  shareDirectCatalogue,
} from "../services/inventoryService.js";

export default function ShareCatalogueModal({
  isOpen,
  onClose,
  user,
  targetPharmacy = null,
  onShareSuccess,
}) {
  const { showToast } = useToast();
  const fileInputRef = useRef(null);

  const [partnerPharmacies, setPartnerPharmacies] = useState([]);
  const [selectedPharmacyId, setSelectedPharmacyId] = useState("");
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [parsedData, setParsedData] = useState(null);
  const [fileName, setFileName] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [loadingPartners, setLoadingPartners] = useState(false);

  useEffect(() => {
    if (isOpen && user?.uid) {
      if (targetPharmacy?.id) {
        setSelectedPharmacyId(targetPharmacy.id);
        setPartnerPharmacies([targetPharmacy]);
      } else {
        setLoadingPartners(true);
        getPartnerPharmacies(user.uid)
          .then((list) => {
            setPartnerPharmacies(list);
            if (list.length > 0) {
              setSelectedPharmacyId(list[0].id);
            }
          })
          .catch((err) => {
            if (import.meta.env.DEV) console.error(err);
            showToast("Could not load partner pharmacy list.", "error");
          })
          .finally(() => setLoadingPartners(false));
      }

      // Default title
      const senderName = user.pharmacyName || user.fullName || "Pharmacy";
      setTitle(`${senderName} - Stock Catalogue`);
    }
  }, [isOpen, user, targetPharmacy, showToast]);

  if (!isOpen) return null;

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg("");
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result;
        const result = parseInventoryCSV(text);
        setParsedData(result);
        if (result.items.length === 0) {
          setErrorMsg("No valid medicine rows could be parsed. Please check file headers.");
        }
      } catch (err) {
        setErrorMsg(err.message || "Failed to parse the file.");
        setParsedData(null);
      }
    };
    reader.readAsText(file);
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!selectedPharmacyId) {
      setErrorMsg("Please select a target pharmacy or branch to share with.");
      return;
    }
    if (!parsedData || parsedData.items.length === 0) {
      setErrorMsg("Please select or upload a valid stock CSV file.");
      return;
    }

    const recipient =
      targetPharmacy?.id === selectedPharmacyId
        ? targetPharmacy
        : partnerPharmacies.find((p) => p.id === selectedPharmacyId);

    if (!recipient) {
      setErrorMsg("Selected pharmacy not found in network.");
      return;
    }

    setIsSending(true);
    try {
      const sharedDoc = await shareDirectCatalogue({
        senderUser: user,
        recipientPharmacy: recipient,
        title: title.trim(),
        note: note.trim(),
        items: parsedData.items,
      });

      const recipientDisplayName =
        recipient.pharmacyName || recipient.fullName || "the selected pharmacy";
      showToast(
        `Catalogue shared directly with ${recipientDisplayName}!`,
        "success",
      );
      onShareSuccess?.(sharedDoc);
      handleClose();
    } catch (err) {
      if (import.meta.env.DEV) console.error(err);
      showToast(err.message || "Failed to share catalogue.", "error");
    } finally {
      setIsSending(false);
    }
  };

  const handleClose = () => {
    setParsedData(null);
    setFileName("");
    setErrorMsg("");
    setNote("");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="app-card w-full max-w-2xl max-h-[92vh] flex flex-col p-6 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-ink">
                Share Catalogue With a Branch or Pharmacy
              </h2>
              <p className="text-xs text-muted">
                Direct private sharing: only the selected pharmacy branch can inspect this catalogue.
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="text-muted hover:text-ink p-1 rounded-lg"
            type="button"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSend} className="flex-1 overflow-y-auto py-4 space-y-4">
          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 1. Recipient Branch Selector */}
          <div>
            <label className="app-label">
              Target Branch / Pharmacy <span className="text-rose-500">*</span>
            </label>
            {targetPharmacy ? (
              <div className="app-input flex items-center gap-2 bg-slate-50 font-bold text-ink">
                <Building2 className="h-4 w-4 text-brand-600" />
                <span>{targetPharmacy.pharmacyName || targetPharmacy.fullName}</span>
                <span className="text-xs text-muted font-normal">({targetPharmacy.city || "Pakistan"})</span>
              </div>
            ) : loadingPartners ? (
              <div className="app-input text-xs text-muted">Loading verified pharmacies...</div>
            ) : (
              <select
                className="app-input w-full"
                value={selectedPharmacyId}
                onChange={(e) => setSelectedPharmacyId(e.target.value)}
              >
                {partnerPharmacies.length === 0 ? (
                  <option value="">No other verified pharmacies registered</option>
                ) : (
                  partnerPharmacies.map((pharm) => (
                    <option key={pharm.id} value={pharm.id}>
                      {pharm.pharmacyName || pharm.fullName || "Pharmacy"} ({pharm.city || "Pakistan"})
                    </option>
                  ))
                )}
              </select>
            )}
            <p className="mt-1 text-[11px] text-muted">
              Only this specific pharmacy branch will be granted read access.
            </p>
          </div>

          {/* 2. Catalogue Title */}
          <FormInput
            label="Catalogue Title / Batch Name"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. D.Watson F-10 Live Stock (Nov 2026)"
            required
          />

          {/* 3. Note */}
          <div>
            <label className="app-label">Note for Recipient Branch (Optional)</label>
            <textarea
              className="app-input w-full resize-none text-xs"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Priority antibiotics list. Looking to exchange for Augmentin or Panadol."
            />
          </div>

          {/* 4. CSV Upload Box */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="app-label mb-0">
                Stock List File (.CSV) <span className="text-rose-500">*</span>
              </label>
              <button
                type="button"
                onClick={downloadSampleCSVTemplate}
                className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 hover:underline"
              >
                <Download className="h-3 w-3" />
                Download Sample CSV
              </button>
            </div>

            <div
              onClick={() => fileInputRef.current?.click()}
              className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition ${
                parsedData
                  ? "border-emerald-400 bg-emerald-50/50"
                  : "border-slate-300 bg-slate-50 hover:border-brand-400 hover:bg-brand-50/30"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv,text/plain"
                className="hidden"
                onChange={handleFileChange}
              />

              {parsedData ? (
                <div className="flex flex-col items-center">
                  <CheckCircle2 className="h-9 w-9 text-emerald-600 mb-1.5" />
                  <p className="font-extrabold text-emerald-800 text-sm">{fileName}</p>
                  <p className="text-xs font-bold text-emerald-700 mt-1">
                    Ready: {parsedData.items.length} medicines parsed successfully
                  </p>
                  <p className="text-[11px] text-muted mt-1">
                    Click to replace with a different file
                  </p>
                </div>
              ) : (
                <div className="flex flex-col items-center">
                  <UploadCloud className="h-9 w-9 text-muted mb-1.5" />
                  <p className="font-extrabold text-ink text-sm">
                    Click to select your inventory CSV
                  </p>
                  <p className="text-xs text-muted mt-1">
                    Exports from Candela, MediStore, PharmaPOS, or Excel
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Quick Preview of Parsed Items */}
          {parsedData?.items?.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-xs font-bold text-ink mb-2">
                Preview (First 3 of {parsedData.items.length} items):
              </p>
              <div className="space-y-1.5 text-xs text-slate-700">
                {parsedData.items.slice(0, 3).map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between border-b border-slate-100 pb-1"
                  >
                    <span className="font-bold text-ink">{item.medicineName}</span>
                    <span className="text-muted">{item.genericName || "—"}</span>
                    <span className="font-mono text-emerald-700 font-bold">
                      {item.quantity} units
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <Button variant="secondary" onClick={handleClose} type="button">
              Cancel
            </Button>
            <Button
              type="submit"
              icon={Send}
              isLoading={isSending}
              disabled={isSending || !parsedData || parsedData.items.length === 0}
            >
              Send Directly to Pharmacy
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
