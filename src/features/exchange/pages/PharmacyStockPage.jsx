import {
  AlertTriangle,
  CalendarClock,
  ClipboardList,
  PackageSearch,
  PackageX,
  ShieldAlert,
  ShieldCheck,
  Store,
  TrendingDown,
  Truck,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
import Button from "@/shared/components/ui/Button.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import Tabs, { TabPanel } from "@/shared/components/ui/Tabs.jsx";
import { useOptionalToast } from "@/shared/context/ToastContext.jsx";
import { getDemandInsights } from "@/shared/services/demandSignalService.js";
import { notifyDistributorsNewRequest } from "@/shared/services/notificationService.js";
import CriticalShortageFinder from "../components/CriticalShortageFinder.jsx";
import PostRequestModal from "../components/PostRequestModal.jsx";
import { matchCatalogueItem, resolveFormula } from "../domain/formulaMatching.js";
import { TEST_RECALL_NOTICES, matchRecallsToCatalogue } from "../domain/recalls.js";
import {
  EXPIRING_SOON_DAYS,
  classifyStock,
  reorderLevelOf,
  reorderQuantityOf,
  stockStatusOf,
} from "../domain/stockStatus.js";
import { postRequest } from "../services/exchangeService.js";
import { getPharmacyInventory, saveCatalogueItems } from "../services/inventoryService.js";

const TAB_IDS = ["alerts", "demand", "recalls", "shortage"];

const GROUPS = [
  {
    id: "out_of_stock",
    label: "Out of stock",
    icon: PackageX,
    tone: "border-rose-200 bg-rose-50 text-rose-900",
    advice: "Reorder from a licensed distributor.",
    urgency: "critical",
  },
  {
    id: "low_stock",
    label: "At or below reorder level",
    icon: TrendingDown,
    tone: "border-amber-200 bg-amber-50 text-amber-900",
    advice: "Reorder before it runs out. Set each item's reorder level in My Catalogue.",
    urgency: "urgent",
  },
  {
    id: "expiring_soon",
    label: `Expiring within ${EXPIRING_SOON_DAYS} days`,
    icon: CalendarClock,
    tone: "border-sky-200 bg-sky-50 text-sky-900",
    advice: "Dispense first, or arrange a return with your distributor.",
    urgency: null,
  },
  {
    id: "expired",
    label: "Expired",
    icon: AlertTriangle,
    tone: "border-slate-300 bg-slate-100 text-slate-800",
    advice: "Remove from sale and return or dispose of it through your distributor as required.",
    urgency: "urgent",
  },
];

const OWN_STATUS_LABEL = {
  ok: "In stock",
  expiring_soon: "In stock (expiring soon)",
  low_stock: "Low in your stock",
  out_of_stock: "Out of stock",
  expired: "Only expired stock",
};

function formulaFor(item) {
  return item.genericName || resolveFormula(item.medicineName, "") || "";
}

/**
 * Pharmacy stock health and lawful sourcing: own-catalogue alerts with reorder
 * levels, anonymous patient demand, recall notices, and same-formula sourcing
 * through DSL-licensed distributors only.
 */
export default function PharmacyStockPage() {
  const { userProfile } = useAuth();
  const { showToast } = useOptionalToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TAB_IDS.includes(searchParams.get("tab")) ? searchParams.get("tab") : "alerts";
  const shortageMedicine = searchParams.get("medicine") || "";
  const shortageFormula = searchParams.get("formula") || "";

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [requestData, setRequestData] = useState(null);
  const [demand, setDemand] = useState({ items: [], includesDemo: false, minCount: 2 });
  const [bulk, setBulk] = useState({ open: false, sending: false, results: null });
  const [removingId, setRemovingId] = useState("");

  const isActivePharmacy =
    userProfile?.status === "active" && ["pharmacy", "admin"].includes(userProfile?.role);

  const load = useCallback(async () => {
    if (!userProfile?.uid) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError("");
    try {
      setItems(await getPharmacyInventory(userProfile.uid));
    } catch {
      setLoadError("Your catalogue could not be loaded. Try again shortly.");
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [userProfile?.uid]);

  useEffect(() => {
    void load();
  }, [load]);

  const viewerUid = userProfile?.uid || null;
  const viewerSandbox = Boolean(userProfile?.isSandbox);
  useEffect(() => {
    let active = true;
    getDemandInsights({
      city: userProfile?.city || "Islamabad",
      viewer: viewerUid ? { uid: viewerUid, isSandbox: viewerSandbox } : null,
    })
      .then((result) => {
        if (active) setDemand(result);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [userProfile?.city, viewerSandbox, viewerUid]);

  const groups = useMemo(() => classifyStock(items), [items]);
  const recalls = useMemo(() => matchRecallsToCatalogue(items), [items]);
  const affectedRecalls = recalls.filter((r) => r.status === "affected");
  const checkRecalls = recalls.filter((r) => r.status === "check_batch");
  const reorderItems = [...groups.out_of_stock, ...groups.low_stock];

  const demandRows = useMemo(
    () =>
      demand.items.map((entry) => {
        const own = items.filter(
          (item) =>
            matchCatalogueItem(item, {
              medicineName: entry.medicineName,
              genericFormula: entry.genericFormula,
            }) !== null,
        );
        const statuses = own.map((item) => stockStatusOf(item));
        const status = ["ok", "expiring_soon", "low_stock", "out_of_stock", "expired"].find(
          (s) => statuses.includes(s),
        );
        return { ...entry, status: status || "not_listed" };
      }),
    [demand.items, items],
  );

  const openTab = (next, extra = {}) =>
    setSearchParams(next === "alerts" ? {} : { tab: next, ...extra });

  const requestFromDistributor = (item, urgency, notes = "") =>
    setRequestData({
      medicineName: item.medicineName,
      genericFormula: formulaFor(item),
      quantity: String(reorderQuantityOf(item)),
      urgency: urgency || "normal",
      notes,
    });

  const sendBulkRequests = async () => {
    setBulk((b) => ({ ...b, sending: true }));
    const results = [];
    for (const item of reorderItems) {
      const status = stockStatusOf(item);
      const genericFormula = formulaFor(item);
      if (!genericFormula) {
        results.push({ item, outcome: "skipped", reason: "Add its generic formula in My Catalogue first." });
        continue;
      }
      try {
        const requestId = await postRequest({
          medicineName: item.medicineName,
          genericFormula,
          quantity: reorderQuantityOf(item),
          unit: "units",
          urgency: status === "out_of_stock" ? "critical" : "urgent",
          notes: `Reorder: ${Number(item.quantity) || 0} left, reorder level ${reorderLevelOf(item)}.`,
          postedBy: userProfile.uid,
          pharmacyName: userProfile.pharmacyName || userProfile.fullName || "Pharmacy",
          city: userProfile.city || "Islamabad",
        });
        results.push({ item, outcome: "sent" });
        void notifyDistributorsNewRequest({
          senderId: userProfile.uid,
          pharmacyName: userProfile.pharmacyName || "Pharmacy",
          city: userProfile.city || "Islamabad",
          medicineName: item.medicineName,
          genericFormula,
          quantity: String(reorderQuantityOf(item)),
          unit: "units",
          requestId: requestId || "",
        }).catch(() => {});
      } catch (err) {
        results.push({
          item,
          outcome: "skipped",
          reason:
            err?.code === "duplicate-request"
              ? "An open request already covers it."
              : err?.message || "Could not post.",
        });
      }
    }
    setBulk({ open: true, sending: false, results });
    const sent = results.filter((r) => r.outcome === "sent").length;
    showToast(`Sent ${sent} distributor request${sent === 1 ? "" : "s"}.`, sent ? "success" : "info");
  };

  const removeFromSale = async (item, notice) => {
    if (!isActivePharmacy || removingId) return;
    setRemovingId(item.id || item.medicineName);
    try {
      await saveCatalogueItems(
        { ...userProfile, uid: userProfile.uid },
        items.filter((it) => it !== item),
      );
      await load();
      showToast(
        `Removed ${item.medicineName} (batch ${item.batchNo || "unknown"}) from sale under ${notice.id}.`,
        "success",
      );
    } catch (err) {
      showToast(err?.message || "Could not update your catalogue.", "error");
    } finally {
      setRemovingId("");
    }
  };

  const tabs = [
    {
      id: "alerts",
      label: "Stock alerts",
      icon: AlertTriangle,
      badge: reorderItems.length || null,
    },
    { id: "demand", label: "Patient demand", icon: Users },
    {
      id: "recalls",
      label: "Recalls",
      icon: ShieldAlert,
      badge: affectedRecalls.length + checkRecalls.length || null,
    },
    { id: "shortage", label: "Shortage sourcing", icon: Truck },
  ];

  const catalogueGate = loading ? (
    <p className="app-card p-6 text-sm text-muted" role="status">
      Checking your catalogue…
    </p>
  ) : loadError ? (
    <p className="app-card p-6 text-sm text-rose-700" role="alert">
      {loadError}
    </p>
  ) : null;

  return (
    <div className="space-y-5">
      <PageHeader
        icon={PackageSearch}
        title="Stock & Shortages"
        description="Your own stock alerts, anonymous patient demand and recall notices, with shortages sourced from DSL-licensed distributors."
        actions={
          isActivePharmacy ? (
            <div className="flex flex-wrap gap-2">
              <Button as={Link} to="/profile" variant="secondary" icon={Store}>
                Update My Catalogue
              </Button>
              <Button as={Link} to="/distributor-requests" icon={ClipboardList}>
                My Distributor Requests
              </Button>
            </div>
          ) : null
        }
      />

      <p className="flex items-start gap-2 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 text-xs text-brand-900">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        Stock is sourced only from DSL-licensed distributors. Selling or
        transferring medicines between pharmacies is not supported.
      </p>

      {!isActivePharmacy ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Stock alerts and distributor requests unlock once your pharmacy
          licence is verified by an administrator.
        </div>
      ) : null}

      <Tabs
        tabs={tabs}
        active={tab}
        onChange={(id) => openTab(id)}
        label="Stock and shortages sections"
        idPrefix="stock"
      />

      {tab === "alerts" ? (
        <TabPanel idPrefix="stock" id="alerts" className="space-y-5">
          {catalogueGate ||
            (items.length === 0 ? (
              <div className="app-card p-6 text-sm text-muted">
                Your catalogue is empty.{" "}
                <Link to="/profile" className="font-bold text-brand-700 hover:underline">
                  Add your stock
                </Link>{" "}
                to get out-of-stock, reorder and expiry alerts.
              </div>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {GROUPS.map((group) => {
                    const Icon = group.icon;
                    return (
                      <div key={group.id} className={`rounded-2xl border p-4 ${group.tone}`}>
                        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                          {group.label}
                        </p>
                        <p className="mt-1 text-3xl font-extrabold">{groups[group.id].length}</p>
                      </div>
                    );
                  })}
                </div>

                {reorderItems.length && isActivePharmacy ? (
                  <section
                    aria-labelledby="bulk-reorder-heading"
                    className="app-card border-brand-200 p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 id="bulk-reorder-heading" className="text-base font-extrabold text-ink">
                          Reorder everything below its reorder level
                        </h2>
                        <p className="text-xs text-muted">
                          One distributor request per item, using each item&apos;s
                          reorder quantity. Items with an open request are skipped.
                        </p>
                      </div>
                      {!bulk.open ? (
                        <Button icon={Truck} onClick={() => setBulk({ open: true, sending: false, results: null })}>
                          Review {reorderItems.length} request{reorderItems.length === 1 ? "" : "s"}
                        </Button>
                      ) : null}
                    </div>
                    {bulk.open ? (
                      <div className="mt-4" aria-live="polite">
                        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                          {reorderItems.map((item) => {
                            const result = bulk.results?.find((r) => r.item === item);
                            return (
                              <li
                                key={item.id || item.medicineName}
                                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                              >
                                <span className="font-bold text-ink">{item.medicineName}</span>
                                <span className="text-xs text-muted">
                                  {result
                                    ? result.outcome === "sent"
                                      ? "Sent ✓"
                                      : `Skipped: ${result.reason}`
                                    : `${reorderQuantityOf(item)} units · ${
                                        stockStatusOf(item) === "out_of_stock" ? "critical" : "urgent"
                                      }`}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {!bulk.results ? (
                            <Button isLoading={bulk.sending} onClick={sendBulkRequests}>
                              Send to distributors
                            </Button>
                          ) : null}
                          <Button
                            variant="secondary"
                            onClick={() => setBulk({ open: false, sending: false, results: null })}
                          >
                            {bulk.results ? "Done" : "Cancel"}
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </section>
                ) : null}

                {GROUPS.every((group) => groups[group.id].length === 0) ? (
                  <p className="app-card p-6 text-sm font-semibold text-emerald-800">
                    All {items.length} catalogue items are in stock and in date.
                  </p>
                ) : (
                  GROUPS.filter((group) => groups[group.id].length).map((group) => (
                    <section
                      key={group.id}
                      aria-labelledby={`group-${group.id}`}
                      className="app-card p-5"
                    >
                      <h2 id={`group-${group.id}`} className="text-base font-extrabold text-ink">
                        {group.label} ({groups[group.id].length})
                      </h2>
                      <p className="mt-0.5 text-xs text-muted">{group.advice}</p>
                      <ul className="mt-3 divide-y divide-slate-100">
                        {groups[group.id].map((item) => (
                          <li
                            key={item.id || item.medicineName}
                            className="flex flex-wrap items-center justify-between gap-3 py-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-ink">{item.medicineName}</p>
                              <p className="text-xs text-muted">
                                {[
                                  item.genericName,
                                  `${Number(item.quantity) || 0} in stock`,
                                  group.id === "low_stock" ? `reorder at ${reorderLevelOf(item)}` : "",
                                  item.expiryDate ? `expires ${item.expiryDate}` : "",
                                  item.batchNo ? `batch ${item.batchNo}` : "",
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {group.urgency && isActivePharmacy ? (
                                <button
                                  type="button"
                                  onClick={() => requestFromDistributor(item, group.urgency)}
                                  className="inline-flex items-center gap-1 rounded-xl bg-brand-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                                >
                                  <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                                  Request from distributor
                                </button>
                              ) : null}
                              {group.id === "out_of_stock" || group.id === "low_stock" ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openTab("shortage", {
                                      medicine: item.medicineName,
                                      formula: item.genericName || "",
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-xl border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-800 hover:bg-brand-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                                >
                                  <PackageSearch className="h-3.5 w-3.5" aria-hidden="true" />
                                  Same-formula brands
                                </button>
                              ) : null}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))
                )}
              </>
            ))}
        </TabPanel>
      ) : null}

      {tab === "demand" ? (
        <TabPanel idPrefix="stock" id="demand">
          <section className="app-card p-5" aria-labelledby="demand-heading">
            <h2 id="demand-heading" className="text-base font-extrabold text-ink">
              What patients in {userProfile?.city || "Islamabad"} are asking for
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Anonymous availability alerts from the last {demand.days || 30} days.
              No names or accounts are shared, and medicines asked for by fewer
              than {demand.minCount} patients are hidden.
              {demand.includesDemo ? " Includes demo data (sandbox)." : ""}
            </p>
            {demandRows.length === 0 ? (
              <p className="mt-4 text-sm text-muted">No patient demand to show yet.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-sm">
                  <caption className="sr-only">Anonymous patient demand compared with your stock</caption>
                  <thead className="bg-brand-50 text-xs font-bold uppercase text-muted">
                    <tr>
                      <th scope="col" className="px-3 py-2">Medicine</th>
                      <th scope="col" className="px-3 py-2">Patients asking</th>
                      <th scope="col" className="px-3 py-2">Your stock</th>
                      <th scope="col" className="px-3 py-2"><span className="sr-only">Action</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {demandRows.map((row) => (
                      <tr key={row.medicineKey} className="border-t border-slate-200">
                        <th scope="row" className="px-3 py-2.5 font-bold text-ink">
                          {row.medicineName}
                          {row.genericFormula ? (
                            <span className="block text-xs font-normal text-muted">{row.genericFormula}</span>
                          ) : null}
                        </th>
                        <td className="px-3 py-2.5 text-ink">
                          {row.count}
                          {row.lastWeek ? (
                            <span className="block text-xs text-muted">{row.lastWeek} this week</span>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              ["ok", "expiring_soon"].includes(row.status)
                                ? "bg-emerald-100 text-emerald-900"
                                : row.status === "not_listed"
                                  ? "bg-slate-100 text-slate-700"
                                  : "bg-amber-100 text-amber-900"
                            }`}
                          >
                            {OWN_STATUS_LABEL[row.status] || "Not in your catalogue"}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {isActivePharmacy && !["ok", "expiring_soon"].includes(row.status) ? (
                            <button
                              type="button"
                              onClick={() =>
                                setRequestData({
                                  medicineName: row.medicineName,
                                  genericFormula:
                                    row.genericFormula || resolveFormula(row.medicineName, ""),
                                  quantity: "20",
                                  urgency: row.count >= 4 ? "urgent" : "normal",
                                  notes: `${row.count} patients in ${userProfile?.city || "Islamabad"} asked for this in the last ${demand.days || 30} days.`,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-xl bg-brand-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                            >
                              <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                              Stock it
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </TabPanel>
      ) : null}

      {tab === "recalls" ? (
        <TabPanel idPrefix="stock" id="recalls" className="space-y-5">
          {catalogueGate}
          <section className="app-card p-5" aria-labelledby="recall-affected-heading">
            <h2 id="recall-affected-heading" className="text-base font-extrabold text-ink">
              Recalled batches in your stock ({affectedRecalls.length})
            </h2>
            {affectedRecalls.length === 0 ? (
              <p className="mt-2 text-sm text-emerald-800">
                None of your recorded batches are on a recall notice.
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {affectedRecalls.map(({ notice, item }) => (
                  <li
                    key={`${notice.id}-${item.id || item.medicineName}`}
                    className="rounded-2xl border border-rose-200 bg-rose-50 p-4"
                  >
                    <p className="flex flex-wrap items-center gap-2 text-sm font-extrabold text-rose-900">
                      <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                      {item.medicineName}: batch {item.batchNo || "all batches"}
                      <span className="rounded-full bg-white px-2 py-0.5 text-[11px]">{notice.recallClass}</span>
                    </p>
                    <p className="mt-1 text-xs text-rose-900">{notice.reason}</p>
                    <p className="mt-1 text-xs font-semibold text-rose-900">{notice.action}</p>
                    {isActivePharmacy ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          isLoading={removingId === (item.id || item.medicineName)}
                          onClick={() => removeFromSale(item, notice)}
                        >
                          Remove from sale
                        </Button>
                        <Button
                          variant="secondary"
                          icon={Truck}
                          onClick={() =>
                            requestFromDistributor(
                              item,
                              "urgent",
                              `Replacement for recalled batch ${item.batchNo} (${notice.id}). Please supply a different batch.`,
                            )
                          }
                        >
                          Request replacement
                        </Button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {checkRecalls.length ? (
              <div className="mt-4">
                <h3 className="text-sm font-extrabold text-ink">Batch not recorded: check your packs</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink">
                  {checkRecalls.map(({ notice, item }) => (
                    <li key={`${notice.id}-${item.id || item.medicineName}`}>
                      {item.medicineName}: recalled batch(es) {notice.batchNos.join(", ")} ({notice.recallClass})
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          <section className="app-card p-5" aria-labelledby="recall-notices-heading">
            <h2 id="recall-notices-heading" className="text-base font-extrabold text-ink">
              Current recall notices
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Test notices (synthetic). In production these come from DRAP&apos;s
              published recall and batch-withdrawal alerts.
            </p>
            <ul className="mt-3 divide-y divide-slate-100">
              {TEST_RECALL_NOTICES.map((notice) => (
                <li key={notice.id} className="py-2.5 text-sm">
                  <p className="font-bold text-ink">
                    {notice.medicineName}{" "}
                    <span className="font-normal text-muted">
                      · batch {notice.batchNos.join(", ") || "all"} · {notice.recallClass} · {notice.issuedOn}
                    </span>
                  </p>
                  <p className="text-xs text-muted">{notice.reason}</p>
                </li>
              ))}
            </ul>
          </section>
        </TabPanel>
      ) : null}

      {tab === "shortage" ? (
        <TabPanel idPrefix="stock" id="shortage">
          <CriticalShortageFinder
            initialMedicine={shortageMedicine}
            initialFormula={shortageFormula}
            onOpenDistributorRequest={(prefill) => isActivePharmacy && setRequestData(prefill)}
          />
        </TabPanel>
      ) : null}

      {isActivePharmacy ? (
        <PostRequestModal
          isOpen={Boolean(requestData)}
          onClose={() => setRequestData(null)}
          user={userProfile}
          initialData={requestData}
        />
      ) : null}
    </div>
  );
}
