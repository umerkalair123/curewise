const FIELDS = [
  "label",
  "openRequests",
  "critical",
  "urgent",
  "requestedUnits",
  "patientDemand",
  "forecast30",
  "myStock",
  "coverageDays",
  "trend",
  "risk",
  "controlled",
];

/**
 * Asks the CureWise backend (Gemini) for a short briefing on the distributor's
 * aggregate supply analysis. Only the aggregate per-formula figures are sent.
 */
export async function fetchSupplySummary(rows, signal) {
  const base = (import.meta.env.VITE_PRESCRIPTION_API_URL || "").replace(/\/$/, "");
  const payload = rows
    .slice(0, 12)
    .map((row) => Object.fromEntries(FIELDS.map((field) => [field, row[field]])));
  let response;
  try {
    response = await fetch(`${base}/api/insights/supply-summary`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows: payload }),
      signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new Error("The AI service is not reachable. Start it with npm run ocr.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.headline) {
    throw new Error(
      typeof data?.detail === "string" ? data.detail : "The AI summary is unavailable right now.",
    );
  }
  return data;
}
