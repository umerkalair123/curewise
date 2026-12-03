"""Local prescription OCR: EasyOCR text detection and CureWise TROCR-MED-07 recognition."""
import base64
import io
import json
import logging
import math
from pathlib import Path
from threading import Lock

import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel, ConfigDict, Field

from server.awareness_routes import router as awareness_router
from server.insights_routes import router as insights_router

MAX_BYTES = 8 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 24_000_000

app = FastAPI(title="CureWise local prescription OCR")
app.include_router(awareness_router)
app.include_router(insights_router)

_lock = Lock()
_detector = None


def load_detector():
    global _detector
    if _detector is None:
        import easyocr

        _detector = easyocr.Reader(
            ["en"],
            gpu=False,
            recognizer=False,
            verbose=False,
            model_storage_directory=str(Path(__file__).parent / "models" / "easyocr"),
        )
    return _detector


@app.get("/api/prescriptions/health")
def health():
    from server.med07_reader import status

    return status()


def load_crop_image(file):
    raw = file.file.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise HTTPException(413, "Use an image smaller than 8 MB.")
    try:
        image = Image.open(io.BytesIO(raw))
        if image.width * image.height > 24_000_000:
            raise HTTPException(413, "Use an image smaller than 24 megapixels.")
        image = ImageOps.exif_transpose(image).convert("RGB")
        image.thumbnail((1800, 1800))
        return image
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(400, "Upload a readable image.")


def image_preview(image):
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=90)
    return "data:image/jpeg;base64," + base64.b64encode(buffer.getvalue()).decode()


def validate_crop_boxes(value):
    try:
        boxes = json.loads(value)
        if not isinstance(boxes, list) or not 1 <= len(boxes) <= 20:
            raise ValueError()
        for box in boxes:
            if not isinstance(box, list) or len(box) != 4:
                raise ValueError()
            if any(
                isinstance(v, bool)
                or not isinstance(v, (float, int))
                or not math.isfinite(v)
                or not 0 <= v <= 1
                for v in box
            ):
                raise ValueError()
            if box[2] <= box[0] or box[3] <= box[1]:
                raise ValueError()
        return boxes
    except (ValueError, TypeError):
        raise HTTPException(422, "Select between 1 and 20 valid medicine crops.")


@app.post("/api/prescriptions/detect")
def detect_regions(file: UploadFile = File(...)):
    image = load_crop_image(file)
    with _lock:
        try:
            detector = load_detector()
            horizontal, free = detector.detect(
                np.array(image), min_size=10, width_ths=0.15, add_margin=0.05
            )
            boxes = [(x1, y1, x2, y2) for x1, x2, y1, y2 in horizontal[0]]
            for polygon in free[0]:
                xs, ys = zip(*polygon)
                boxes.append((min(xs), min(ys), max(xs), max(ys)))
            boxes = sorted(set(boxes), key=lambda b: (b[1], b[0]))
            normalized = [
                [
                    max(0, float(x1) / image.width),
                    max(0, float(y1) / image.height),
                    min(1, float(x2) / image.width),
                    min(1, float(y2) / image.height),
                ]
                for x1, y1, x2, y2 in boxes[:120]
                if x2 > x1 and y2 > y1
            ]
            return {
                "boxes": normalized,
                "image": image_preview(image),
                "truncated": len(boxes) > 120,
            }
        except Exception as exc:
            logging.getLogger("uvicorn.error").exception("Crop detection failed")
            raise HTTPException(
                503, "Could not detect text regions. Check the OCR service."
            ) from exc


def prepare_regions(image, boxes):
    from server.crop_guard import protect_crop

    return [protect_crop(image, box) for box in boxes]


def read_med07_regions(image, prepared):
    from server.med07_reader import read_crop

    regions = []
    with _lock:
        try:
            for item in prepared:
                crop = image.crop(item["bbox"])
                if crop.width < 3 or crop.height < 3:
                    raise HTTPException(
                        422, "Crop is too small. Draw around the complete name."
                    )
                text = read_crop(crop)
                preview = crop.copy()
                preview.thumbnail((800, 240))
                regions.append(
                    {
                        **item,
                        "text": text,
                        "crop": image_preview(preview),
                        "is_candidate": True,
                        "reader": "MED07-original",
                    }
                )
        except HTTPException:
            raise
        except Exception as exc:
            logging.getLogger("uvicorn.error").exception("MED07 recognition failed")
            raise HTTPException(
                503,
                "MED07 could not load or read the crop. Check the OCR terminal; no Gemini reading was substituted.",
            ) from exc
    return {
        "regions": regions,
        "model": "MED07-original",
        "crop_provider": "gemini",
        "truncated": False,
    }


@app.post("/api/prescriptions/recognize-crops")
def recognize_crops(file: UploadFile = File(...), boxes: str = Form(...)):
    selected = validate_crop_boxes(boxes)
    image = load_crop_image(file)
    return read_med07_regions(image, prepare_regions(image, selected))


@app.post("/api/prescriptions/detect-medicines")
def detect_medicine_regions(file: UploadFile = File(...)):
    from server.gemini_crops import locate_medicines

    image = load_crop_image(file)
    boxes, provider_model = locate_medicines(image)
    return {
        "boxes": boxes,
        "image": image_preview(image),
        "truncated": False,
        "source": "gemini",
        "provider_model": provider_model,
        "completeness_pass": True,
    }


@app.post("/api/prescriptions/med07-read")
def med07_read(file: UploadFile = File(...)):
    from server.gemini_crops import locate_medicines

    image = load_crop_image(file)
    boxes, provider_model = locate_medicines(image)
    result = read_med07_regions(image, prepare_regions(image, boxes))
    result.update(
        {"crop_provider_model": provider_model, "completeness_pass": True}
    )
    return result


@app.post("/api/prescriptions/ocr-gemini-read")
def ocr_gemini_read(file: UploadFile = File(...)):
    from server.ocr_gemini_pipeline import run_ocr_gemini_pipeline

    image = load_crop_image(file)
    return run_ocr_gemini_pipeline(image)


class OcrFeedback(BaseModel):
    model_config = ConfigDict(extra="forbid")
    original: str = Field(default="", max_length=160)
    corrected: str = Field(min_length=2, max_length=160)
    raw_text: str = Field(default="", max_length=400)
    crop: str | None = Field(default=None, max_length=600_000)


@app.post("/api/prescriptions/feedback", status_code=201)
def ocr_feedback(body: OcrFeedback):
    """A reviewer confirmed or corrected a medicine name; keep it as a labeled training sample."""
    from server.ocr_feedback import feedback_enabled, record_feedback

    if not feedback_enabled():
        return {"stored": False}
    try:
        entry = record_feedback(body.original, body.corrected, body.raw_text, body.crop)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None
    return {"stored": True, "changed": entry["changed"], "labeled_crop": bool(entry["image"])}


@app.get("/api/prescriptions/feedback/stats")
def ocr_feedback_stats():
    from server.ocr_feedback import stats

    return stats()

