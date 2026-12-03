import {
  CheckCircle2,
  FileText,
  History,
  Lock,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  MEDICINE_ACTION_LABELS,
  SEARCH_SOURCE_LABELS,
  clearSearchHistory,
  deletePrescriptionScan,
  deleteSearchEntry,
  getPrescriptionHistory,
  getSearchHistory,
  markScanMedicineAction,
  scanProgress,
} from "../services/prescriptionHistoryService.js";

function formatDate(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
}

export default function PrescriptionHistoryPanel({
  currentUser,
  refreshKey = 0,
  activeScanId = null,
  onOpenScan,
  onCountChange,
  className = "",
}) {
  const navigate = useNavigate();
  const [tab, setTab] = useState("prescriptions");
  const [scans, setScans] = useState([]);
  const [searches, setSearches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const load = useCallback(async () => {
    if (!currentUser?.uid) {
      setScans([]);
      setSearches([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [scanList, searchList] = await Promise.all([
        getPrescriptionHistory(currentUser),
        getSearchHistory(currentUser),
      ]);
      setScans(scanList);
      setSearches(searchList);
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  useEffect(() => {
    if (!loading) onCountChange?.(scans.length);
  }, [loading, onCountChange, scans.length]);

  const openScan = (scan) => {
    if (onOpenScan) onOpenScan(scan);
    else navigate(`/upload-prescription?scan=${encodeURIComponent(scan.id)}`);
  };

  const searchFromScan = (scan, medicine) => {
    void markScanMedicineAction(currentUser, scan.id, medicine.key, "search");
    navigate(
      `/search-medicine?q=${encodeURIComponent(medicine.name)}&from=history&scan=${encodeURIComponent(scan.id)}`,
    );
  };

  const removeScan = async (scan) => {
    await deletePrescriptionScan(currentUser, scan.id);
    setConfirmDelete(null);
    setScans((prev) => prev.filter((item) => item.id !== scan.id));
  };

  const removeSearch = async (entry) => {
    await deleteSearchEntry(currentUser, entry.id);
    setSearches((prev) => prev.filter((item) => item.id !== entry.id));
  };

  const clearSearches = async () => {
    await clearSearchHistory(currentUser);
    setSearches([]);
  };

  if (!currentUser?.uid) return null;

  return (
    <section className={`app-card p-6 sm:p-7 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink">
            <History className="h-5 w-5 text-brand-700" />
            Prescription & Search History
          </h2>
          <p className="mt-1 text-sm text-muted">
            Every scanned prescription and the medicines you searched, asked
            about, or consulted on.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
          <Lock className="h-3.5 w-3.5" />
          Encrypted · only you can see this
        </span>
      </div>

      <div className="mt-4 flex gap-2" role="tablist">
        {[
          { id: "prescriptions", label: `Prescriptions (${scans.length})` },
          { id: "searches", label: `Searches (${searches.length})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`rounded-full px-4 py-2 text-xs font-bold transition ${
              tab === item.id
                ? "bg-brand-600 text-white shadow-button"
                : "bg-brand-50 text-slate-700 hover:bg-brand-100"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="py-6 text-center text-sm text-muted">
          Decrypting your history…
        </p>
      ) : tab === "prescriptions" ? (
        scans.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-brand-50/40 p-6 text-center text-sm text-muted">
            <FileText className="mx-auto h-8 w-8 text-brand-700" />
            <p className="mt-2 font-bold text-ink">
              No scanned prescriptions yet
            </p>
            <p className="mt-1">
              Prescriptions you scan are saved here with the medicines you
              followed up on.
            </p>
          </div>
        ) : (
          <ul className="mt-4 grid gap-3">
            {scans.map((scan) => {
              const progress = scanProgress(scan);
              const medicines = (scan.medicines || []).filter(
                (m) => m.candidate !== false && String(m.name || "").trim(),
              );
              const isActive = scan.id === activeScanId;
              return (
                <li
                  key={scan.id}
                  className={`flex gap-4 rounded-2xl border p-4 ${
                    isActive
                      ? "border-brand-400 bg-brand-50/60"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  {scan.thumbnail ? (
                    <img
                      src={scan.thumbnail}
                      alt=""
                      className="h-24 w-20 shrink-0 rounded-lg border border-slate-100 object-cover"
                    />
                  ) : (
                    <div className="flex h-24 w-20 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                      <FileText className="h-7 w-7" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-extrabold text-ink">
                        {formatDate(scan.createdAtIso)}
                        {isActive ? (
                          <span className="ml-2 rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            Open now
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs font-semibold text-muted">
                        {progress.total} medicine
                        {progress.total === 1 ? "" : "s"} · {progress.searched}{" "}
                        searched
                      </p>
                    </div>
                    {scan.summary ? (
                      <p className="mt-1 line-clamp-2 text-xs text-muted">
                        {scan.summary}
                      </p>
                    ) : null}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {medicines.map((medicine) => {
                        const done = Object.keys(medicine.actions || {}).filter(
                          (key) => MEDICINE_ACTION_LABELS[key],
                        );
                        return (
                          <button
                            key={medicine.key || medicine.name}
                            type="button"
                            onClick={() => searchFromScan(scan, medicine)}
                            title={
                              done.length
                                ? done
                                    .map((k) => MEDICINE_ACTION_LABELS[k])
                                    .join(" · ")
                                : "Not searched yet. Click to search."
                            }
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                              medicine.actions?.search
                                ? "bg-emerald-50 text-emerald-800"
                                : "bg-slate-100 text-slate-700 hover:bg-brand-50"
                            }`}
                          >
                            {medicine.actions?.search ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : (
                              <Search className="h-3 w-3" />
                            )}
                            {medicine.name}
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openScan(scan)}
                        className="inline-flex items-center gap-1 rounded-xl border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-800 hover:bg-brand-100"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Open
                      </button>
                      {confirmDelete === scan.id ? (
                        <>
                          <button
                            type="button"
                            onClick={() => removeScan(scan)}
                            className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                          >
                            Confirm delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(null)}
                            className="rounded-xl px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete prescription from ${formatDate(scan.createdAtIso)}`}
                          onClick={() => setConfirmDelete(scan.id)}
                          className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )
      ) : searches.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-brand-50/40 p-6 text-center text-sm text-muted">
          <Search className="mx-auto h-8 w-8 text-brand-700" />
          <p className="mt-2 font-bold text-ink">No medicine searches yet</p>
        </div>
      ) : (
        <>
          <ul className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
            {searches.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
              >
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      `/search-medicine?q=${encodeURIComponent(entry.term)}&from=history`,
                    )
                  }
                  className="min-w-0 text-left"
                >
                  <span className="block truncate text-sm font-bold text-brand-800 hover:underline">
                    {entry.term}
                  </span>
                  <span className="text-xs text-muted">
                    {entry.count > 1 ? `${entry.count} times · ` : ""}
                    last {formatDate(entry.lastSearchedAtIso)} ·{" "}
                    {(entry.sources || [])
                      .map((s) => SEARCH_SOURCE_LABELS[s] || s)
                      .join(", ")}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${entry.term} from search history`}
                  onClick={() => removeSearch(entry)}
                  className="rounded-xl p-2 text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={clearSearches}
            className="mt-3 text-xs font-bold text-rose-700 hover:underline"
          >
            Clear search history
          </button>
        </>
      )}
    </section>
  );
}
