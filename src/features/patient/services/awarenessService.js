const base = (import.meta.env.VITE_PRESCRIPTION_API_URL || "").replace(
  /\/$/,
  "",
);

export async function askMedicineQuestion(question, conversationId, signal) {
  let response;
  try {
    response = await fetch(`${base}/api/assistant/message`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, conversation_id: conversationId }),
      signal,
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error(
      "Cannot reach the information assistant. Start the CureWise backend when you are ready to use it.",
    );
  }
  if (
    [502, 504].includes(response.status) ||
    (response.status >= 500 &&
      !response.headers?.get?.("content-type")?.includes("application/json"))
  ) {
    throw new Error(
      "The assistant backend is unavailable. Start it with npm run ocr in a second terminal, then try again.",
    );
  }
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(
      typeof data?.detail === "string"
        ? data.detail
        : "The assistant could not safely process this request.",
    );
  if (
    !data ||
    !["information", "refused", "emergency"].includes(data.status) ||
    typeof data.message !== "string" ||
    typeof data.conversation_id !== "string" ||
    !Array.isArray(data.sources)
  )
    throw new Error("The assistant returned an invalid response.");
  if (
    data.sources.some((source) => {
      if (typeof source?.title !== "string" || typeof source?.url !== "string")
        return true;
      try {
        const url = new URL(source.url);
        return (
          url.protocol !== "https:" ||
          url.hostname !== "www.nhs.uk" ||
          !url.pathname.startsWith("/medicines/")
        );
      } catch {
        return true;
      }
    })
  )
    throw new Error("The assistant returned an unsupported source link.");
  return data;
}

export async function discardMedicineConversation(id) {
  if (id)
    await fetch(
      `${base}/api/assistant/conversations/${encodeURIComponent(id)}`,
      { method: "DELETE" },
    );
}

export async function explainMedicineWithAI(question, medicine, signal) {
  let response;
  try {
    response = await fetch(`${base}/api/assistant/explain`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, medicine: medicine || null }),
      signal,
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error(
      "Cannot reach the CureWise AI backend. Keep npm run ocr running on port 8000.",
    );
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      typeof data?.detail === "string"
        ? data.detail
        : "The assistant could not process this medicine question.",
    );
  }
  return data;
}
