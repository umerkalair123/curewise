/**
 * Sends a reviewer-confirmed medicine name back to the local OCR server.
 * The server keeps (line crop, confirmed name) as a labeled training sample and
 * learns recurring misreadings, so later scans read the same handwriting better.
 * Best effort: failures never interrupt the patient.
 */
export async function sendOcrFeedback({ original, corrected, rawText, crop }) {
  const name = String(corrected || "").trim();
  if (name.length < 2) return false;
  const base = (import.meta.env.VITE_PRESCRIPTION_API_URL || "").replace(
    /\/$/,
    "",
  );
  try {
    const response = await fetch(`${base}/api/prescriptions/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        original: String(original || "").slice(0, 160),
        corrected: name.slice(0, 160),
        raw_text: String(rawText || "").slice(0, 400),
        crop:
          typeof crop === "string" &&
          crop.startsWith("data:image/") &&
          crop.length < 600000
            ? crop
            : null,
      }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
