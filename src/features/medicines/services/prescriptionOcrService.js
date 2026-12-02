export async function extractPrescription(file, signal) {
  const body = new FormData();
  body.append("file", file);
  const base = (import.meta.env.VITE_PRESCRIPTION_API_URL || "").replace(
    /\/$/,
    "",
  );
  let response;
  try {
    response = await fetch(`${base}/api/prescriptions/ocr-gemini-read`, {
      method: "POST",
      body,
      signal,
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error(
      "Cannot reach the prescription reader. Start the local OCR service and try again.",
    );
  }
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(
      data?.detail || "Prescription reader unavailable. Check the OCR service.",
    );
  if (!Array.isArray(data?.regions))
    throw new Error("The prescription reader returned an invalid response.");
  return data;
}

export async function cropRequest(action, file, boxes, signal) {
  const body = new FormData();
  body.append("file", file);
  if (boxes) body.append("boxes", JSON.stringify(boxes));
  const base = (import.meta.env.VITE_PRESCRIPTION_API_URL || "").replace(
    /\/$/,
    "",
  );
  let response;
  try {
    response = await fetch(`${base}/api/prescriptions/${action}`, {
      method: "POST",
      body,
      signal,
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error(
      "Cannot reach the crop reader. Start the OCR service and try again.",
    );
  }
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(
      typeof data?.detail === "string"
        ? data.detail
        : "Crop reader unavailable.",
    );
  if (
    ["detect", "detect-medicines"].includes(action) &&
    (!Array.isArray(data?.boxes) || typeof data.image !== "string")
  )
    throw new Error("Invalid crop detection response.");
  if (action === "recognize-crops" && !Array.isArray(data?.regions))
    throw new Error("Invalid crop reading response.");
  return data;
}
