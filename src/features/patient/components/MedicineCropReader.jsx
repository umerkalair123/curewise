import { useEffect, useRef, useState } from "react";
import Button from "@/shared/components/ui/Button.jsx";
import { cropRequest } from "@/features/medicines/services/prescriptionOcrService.js";

export default function MedicineCropReader({
  file,
  onResults,
  onBusyChange,
  disabled = false,
}) {
  const [scan, setScan] = useState(null);
  const [boxes, setBoxes] = useState([]);
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [draw, setDraw] = useState(false);
  const [draft, setDraft] = useState(null);
  const controller = useRef(null);
  const start = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);

  async function request(action) {
    if (disabled || busy) return;
    onBusyChange?.(true);
    controller.current?.abort();
    const requestController = new AbortController();
    controller.current = requestController;
    setBusy(action);
    setError("");
    try {
      const result = await cropRequest(
        action,
        file,
        action === "recognize-crops" ? selected.map((i) => boxes[i]) : null,
        requestController.signal,
      );
      if (requestController.signal.aborted) return;
      if (action === "detect" || action === "detect-medicines") {
        setScan(result.image);
        setBoxes(result.boxes);
        setSelected(
          action === "detect-medicines"
            ? result.boxes.map((_, index) => index)
            : [],
        );
        if (result.truncated)
          setError(
            "Only the first 120 regions are shown. Draw boxes for any missing names.",
          );
      } else {
        onResults(result);
      }
    } catch (err) {
      if (!requestController.signal.aborted) setError(err.message);
    } finally {
      if (!requestController.signal.aborted) {
        setBusy("");
        onBusyChange?.(false);
      }
    }
  }
  function point(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    return [
      Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    ];
  }
  function rectangle(a, b) {
    return [
      Math.min(a[0], b[0]),
      Math.min(a[1], b[1]),
      Math.max(a[0], b[0]),
      Math.max(a[1], b[1]),
    ];
  }
  function style(box) {
    return {
      left: `${box[0] * 100}%`,
      top: `${box[1] * 100}%`,
      width: `${(box[2] - box[0]) * 100}%`,
      height: `${(box[3] - box[1]) * 100}%`,
    };
  }
  function toggle(index) {
    if (selected.includes(index))
      setSelected(selected.filter((i) => i !== index));
    else if (selected.length < 20) setSelected([...selected, index]);
    else setError("Read up to 20 medicine crops at a time.");
  }
  return (
    <div className="mt-5 rounded-2xl border border-brand-200 bg-brand-50 p-4">
      <h3 className="font-bold text-ink">Crop medicine names, then read</h3>
      <p className="mt-1 text-sm text-muted">
        Find text regions, select the medicine names, then read only those
        crops. Local detection finds text only. Gemini can suggest medicine-name
        crops.
      </p>
      <p className="mt-2 text-xs text-muted">
        Gemini sends this image to Google and checks box completeness twice.
        MED07 reads the resulting crops.
      </p>
      <Button
        className="mt-3"
        disabled={!!busy || disabled}
        isLoading={busy === "detect-medicines"}
        onClick={() => request("detect-medicines")}
      >
        Gemini: find medicine crops
      </Button>
      <Button
        className="mt-3"
        isLoading={busy === "detect"}
        disabled={!!busy || disabled}
        onClick={() => request("detect")}
      >
        1. Find text regions
      </Button>
      {scan && (
        <>
          <p className="my-3 text-sm">
            Click boxes around medicine names. Use Draw crop to include a
            complete name or adjust a detected region.
          </p>
          <div className="mb-3 flex flex-wrap gap-2">
            <Button
              variant="secondary"
              disabled={!!busy || disabled}
              onClick={() => setDraw(!draw)}
            >
              {draw ? "Finish drawing" : "Draw crop"}
            </Button>
            <Button
              variant="secondary"
              disabled={!!busy || disabled}
              onClick={() => setSelected([])}
            >
              Clear selection
            </Button>
          </div>
          <div
            className="relative overflow-hidden rounded-xl bg-white"
            style={{
              touchAction: draw ? "none" : "auto",
              cursor: draw ? "crosshair" : "default",
            }}
            onPointerDown={(e) => {
              if (!draw || busy || disabled) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              start.current = point(e);
              setDraft([...start.current, ...start.current]);
            }}
            onPointerMove={(e) => {
              if (start.current) setDraft(rectangle(start.current, point(e)));
            }}
            onPointerCancel={() => {
              start.current = null;
              setDraft(null);
            }}
            onPointerUp={(e) => {
              if (!start.current) return;
              const box = rectangle(start.current, point(e));
              start.current = null;
              setDraft(null);
              if (box[2] - box[0] > 0.005 && box[3] - box[1] > 0.005) {
                if (selected.length >= 20) {
                  setError("Read up to 20 crops at a time.");
                  return;
                }
                setBoxes([...boxes, box]);
                setSelected([...selected, boxes.length]);
              }
            }}
          >
            <img
              src={scan}
              alt="Detected text regions; select medicine names"
              className="block w-full"
              draggable={false}
            />
            {boxes.map((box, index) => (
              <button
                key={index}
                type="button"
                aria-label={`Select crop ${index + 1}`}
                aria-pressed={selected.includes(index)}
                disabled={!!busy || disabled || draw}
                onClick={() => toggle(index)}
                style={{
                  ...style(box),
                  pointerEvents: draw ? "none" : "auto",
                  borderWidth: selected.includes(index) ? 3 : 1,
                }}
                className={`absolute ${selected.includes(index) ? "border-emerald-600 bg-emerald-400/20" : "border-blue-500 bg-blue-200/10"}`}
              >
                <span className="absolute left-0 top-0 bg-white text-xs text-ink">
                  {index + 1}
                </span>
              </button>
            ))}
            {draft && (
              <div
                className="pointer-events-none absolute border-2 border-emerald-600"
                style={style(draft)}
              />
            )}
          </div>
          {!boxes.length && (
            <p className="mt-2 text-sm">
              No text boxes detected. Use Draw crop to mark a medicine name.
            </p>
          )}
          <p className="my-3 text-sm font-bold">
            {selected.length} medicine crops selected
          </p>
          <Button
            disabled={!!busy || disabled || !selected.length}
            isLoading={busy === "recognize-crops"}
            onClick={() => request("recognize-crops")}
          >
            2. Read selected medicine crops
          </Button>
          {busy && (
            <p role="status" className="mt-2 text-sm">
              {busy !== "recognize-crops"
                ? "Finding crop regions..."
                : "Reading selected crops with your trained model..."}
            </p>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}
