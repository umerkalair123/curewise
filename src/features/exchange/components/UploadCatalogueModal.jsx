import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, UploadCloud, X } from "lucide-react";
import { useRef, useState } from "react";
import Button from "@/shared/components/ui/Button.jsx";
import { useToast } from "@/shared/context/ToastContext.jsx";
import {
  downloadSampleCSVTemplate,
  parseInventoryCSV,
  uploadPharmacyInventory,
} from "../services/inventoryService.js";

export default function UploadCatalogueModal({ isOpen, onClose, user, onUploadSuccess }) {
  const { showToast } = useToast();
  const fileInputRef = useRef(null);

  const [parsedData, setParsedData] = useState(null);
  const [fileName, setFileName] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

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
          setErrorMsg("No valid medicine rows could be parsed. Please check the file headers.");
        }
      } catch (err) {
        setErrorMsg(err.message || "Failed to parse the file.");
        setParsedData(null);
      }
    };
    reader.readAsText(file);
  };

  const handleUpload = async () => {
    if (!parsedData || parsedData.items.length === 0) return;
    setIsUploading(true);
    try {
      const count = await uploadPharmacyInventory(user, parsedData.items);
      showToast(`Successfully published ${count} medicines to your catalogue!`, "success");
      onUploadSuccess?.();
      handleClose();
    } catch (err) {
      if (import.meta.env.DEV) console.error(err);
      showToast(err.message || "Failed to publish catalogue.", "error");
    } finally {
      setIsUploading(false);
    }
  };

  const handleClose = () => {
    setParsedData(null);
    setFileName("");
    setErrorMsg("");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="app-card w-full max-w-2xl max-h-[90vh] flex flex-col p-6 overflow-hidden">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-ink">Upload Pharmacy Catalogue</h2>
              <p className="text-xs text-muted">
                Export from your POS (Candela, MediStore, Excel) and publish stock to other pharmacies.
              </p>
            </div>
          </div>
          <button onClick={handleClose} type="button" className="text-muted hover:text-ink">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto py-4 space-y-4">
          
          {/* Template helper banner */}
          <div className="flex items-center justify-between rounded-xl border border-brand-200 bg-brand-50 p-3.5 text-xs text-brand-800">
            <div>
              <p className="font-bold">Need the standard POS template format?</p>
              <p className="text-brand-600 mt-0.5">
                Download a pre-formatted sample with medicine name, generic, form, quantity, and price.
              </p>
            </div>
            <Button
              variant="secondary"
              icon={Download}
              onClick={downloadSampleCSVTemplate}
              className="shrink-0 text-xs py-1.5 px-3"
            >
              Sample CSV
            </Button>
          </div>

          {/* File Dropzone */}
          <div
            onClick={() => fileInputRef.current?.click()}
            className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/50 p-6 text-center transition hover:border-brand-500 hover:bg-brand-50/20"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt,.tsv"
              className="hidden"
              onChange={handleFileChange}
            />
            <UploadCloud className="h-10 w-10 text-brand-500 mb-2" />
            <p className="text-sm font-bold text-ink">
              {fileName ? fileName : "Click or drag your POS Export / CSV file here"}
            </p>
            <p className="mt-1 text-xs text-muted">Supports CSV, TSV, or TXT exports up to 10MB</p>
          </div>

          {/* Error Message */}
          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-xs font-semibold text-rose-700 border border-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Parsed Preview Table */}
          {parsedData && parsedData.items.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  Ready: {parsedData.items.length} medicines parsed
                </span>
                {parsedData.warnings.length > 0 && (
                  <span className="text-xs text-amber-600">
                    {parsedData.warnings.length} rows skipped (no name)
                  </span>
                )}
              </div>

              <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-100 text-muted uppercase tracking-wider font-bold">
                    <tr>
                      <th className="p-2.5">Medicine Name</th>
                      <th className="p-2.5">Generic</th>
                      <th className="p-2.5">Form</th>
                      <th className="p-2.5">Stock</th>
                      <th className="p-2.5">Price</th>
                      <th className="p-2.5">Expiry</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedData.items.slice(0, 8).map((it, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="p-2.5 font-bold text-ink">{it.medicineName}</td>
                        <td className="p-2.5 text-muted">{it.genericName || "—"}</td>
                        <td className="p-2.5 text-slate-700">{it.form}</td>
                        <td className="p-2.5 font-bold text-ink">{it.quantity}</td>
                        <td className="p-2.5 text-slate-700">
                          {it.price ? `PKR ${it.price}` : "—"}
                        </td>
                        <td className="p-2.5 text-muted">{it.expiryDate || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {parsedData.items.length > 8 && (
                <p className="text-right text-xs text-muted">
                  + {parsedData.items.length - 8} more items will be published...
                </p>
              )}
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
          <Button variant="secondary" onClick={handleClose} disabled={isUploading}>
            Cancel
          </Button>
          <Button
            onClick={handleUpload}
            isLoading={isUploading}
            disabled={!parsedData || parsedData.items.length === 0}
            icon={FileSpreadsheet}
          >
            Publish to Network
          </Button>
        </div>

      </div>
    </div>
  );
}
