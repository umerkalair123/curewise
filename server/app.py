"""Local prescription OCR: CRAFT detection and the retained CureWise TrOCR."""
import base64
import io
import json
import math
import logging
import os
from pathlib import Path
from threading import Lock

from server.medicine_candidates import annotate_regions

import numpy as np
import torch
from PIL import Image, ImageOps, UnidentifiedImageError
from fastapi import FastAPI, File, Form, HTTPException, UploadFile

MODEL_DIR = Path(os.environ.get("CUREWISE_MODEL_DIR", Path(__file__).parent / "models" / "aligned-mixed-model"))
MAX_BYTES = 8 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 24_000_000
app = FastAPI(title="CureWise local prescription OCR")
from server.awareness_routes import router as awareness_router
app.include_router(awareness_router)
_lock = Lock()
_runtime = None


def runtime():
    global _runtime
    if _runtime is None:
        if not (MODEL_DIR / "model.safetensors").is_file():
            raise RuntimeError("Model missing. Run scripts/start-prescription-ocr.ps1 first.")
        import easyocr
        from transformers import TrOCRProcessor, VisionEncoderDecoderModel
        processor = TrOCRProcessor.from_pretrained(str(MODEL_DIR), local_files_only=True, use_fast=False)
        model = VisionEncoderDecoderModel.from_pretrained(str(MODEL_DIR), local_files_only=True).eval()
        # Training/evaluation loss must align with already shifted decoder inputs.
        from transformers.loss.loss_utils import ForMaskedLMLoss
        model.loss_function = ForMaskedLMLoss
        detector = easyocr.Reader(["en"], gpu=False, recognizer=False, verbose=False, model_storage_directory=str(Path(__file__).parent / "models" / "easyocr"))
        _runtime = processor, model, detector
    return _runtime


@app.get("/api/prescriptions/health")
def health():
    from server.med07_reader import status
    return status()


@app.post("/api/prescriptions/recognize")
def recognize(file: UploadFile = File(...)):
    raw = file.file.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise HTTPException(413, "Use an image smaller than 8 MB.")
    try:
        image = ImageOps.exif_transpose(Image.open(io.BytesIO(raw)))
        if image.width * image.height > 24_000_000:
            raise HTTPException(413, "Use an image smaller than 24 megapixels.")
        image.load()
        image = image.convert("RGB")
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(400, "Upload a readable JPG, PNG or WebP image.")
    image.thumbnail((1800, 1800))
    # One inference at a time limits CPU and memory use on the laptop.
    with _lock:
        try:
            processor, model, detector = runtime()
            horizontal, free = detector.detect(np.array(image), min_size=10, width_ths=0.35, add_margin=0.08)
            boxes = [(max(0,int(x1)),max(0,int(y1)),min(image.width,int(x2)),min(image.height,int(y2)))
                     for x1,x2,y1,y2 in horizontal[0]]
            for polygon in free[0]:
                xs,ys = zip(*polygon)
                boxes.append((max(0,int(min(xs))),max(0,int(min(ys))),min(image.width,int(max(xs))),min(image.height,int(max(ys)))))
            boxes = sorted(set(boxes), key=lambda b: (b[1], b[0]))
            truncated = len(boxes) > 80
            regions = []
            with torch.inference_mode():
                for box in boxes[:80]:
                    if box[2] <= box[0] or box[3] <= box[1]:
                        continue
                    crop = image.crop(box)
                    pixels = processor(images=crop, return_tensors="pt").pixel_values
                    tokens = model.generate(pixels, max_new_tokens=64, num_beams=3, use_cache=True)
                    text = processor.batch_decode(tokens, skip_special_tokens=True)[0].strip()
                    if not text:
                        continue
                    preview = crop.copy()
                    preview.thumbnail((480,120))
                    buffer = io.BytesIO()
                    preview.save(buffer, format="JPEG", quality=80)
                    regions.append({"text": text, "bbox": box, "crop": "data:image/jpeg;base64," + base64.b64encode(buffer.getvalue()).decode()})
            return {"regions": annotate_regions(regions), "model": "aligned-mixed-model", "truncated": truncated}
        except Exception as exc:
            logging.getLogger("uvicorn.error").exception("Prescription OCR failed")
            raise HTTPException(503, "OCR service could not load or process the model. Check its terminal for details.") from exc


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
            if any(isinstance(v, bool) or not isinstance(v, (float, int)) or not math.isfinite(v) or not 0 <= v <= 1 for v in box):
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
            _, _, detector = runtime()
            horizontal, free = detector.detect(np.array(image), min_size=10, width_ths=0.15, add_margin=0.05)
            boxes = [(x1,y1,x2,y2) for x1,x2,y1,y2 in horizontal[0]]
            for polygon in free[0]:
                xs,ys = zip(*polygon)
                boxes.append((min(xs),min(ys),max(xs),max(ys)))
            boxes = sorted(set(boxes), key=lambda b: (b[1],b[0]))
            normalized = [[max(0,float(x1)/image.width),max(0,float(y1)/image.height),min(1,float(x2)/image.width),min(1,float(y2)/image.height)] for x1,y1,x2,y2 in boxes[:120] if x2>x1 and y2>y1]
            return {"boxes": normalized, "image": image_preview(image), "truncated": len(boxes)>120}
        except Exception as exc:
            logging.getLogger("uvicorn.error").exception("Crop detection failed")
            raise HTTPException(503, "Could not detect text regions. Check the OCR service.") from exc


def prepare_regions(image, boxes):
    from server.crop_guard import protect_crop
    return [protect_crop(image,box) for box in boxes]


def read_med07_regions(image, prepared):
    from server.med07_reader import read_crop
    regions=[]
    with _lock:
        try:
            for item in prepared:
                crop=image.crop(item["bbox"])
                if crop.width<3 or crop.height<3:raise HTTPException(422,"Crop is too small. Draw around the complete name.")
                text=read_crop(crop)
                preview=crop.copy();preview.thumbnail((800,240))
                regions.append({**item,"text":text,"crop":image_preview(preview),"is_candidate":True,"reader":"MED07-original"})
        except HTTPException:raise
        except Exception as exc:
            logging.getLogger("uvicorn.error").exception("MED07 recognition failed")
            raise HTTPException(503,"MED07 could not load or read the crop. Check the OCR terminal; no Gemini reading was substituted.") from exc
    return {"regions":regions,"model":"MED07-original","crop_provider":"gemini","truncated":False}


@app.post("/api/prescriptions/recognize-crops")
def recognize_crops(file: UploadFile = File(...), boxes: str = Form(...)):
    selected=validate_crop_boxes(boxes)
    image=load_crop_image(file)
    return read_med07_regions(image,prepare_regions(image,selected))


@app.post("/api/prescriptions/detect-medicines")
def detect_medicine_regions(file: UploadFile = File(...)):
    from server.gemini_crops import locate_medicines
    image=load_crop_image(file)
    boxes,provider_model=locate_medicines(image)
    return {"boxes":boxes,"image":image_preview(image),"truncated":False,"source":"gemini","provider_model":provider_model,"completeness_pass":True}


@app.post("/api/prescriptions/med07-read")
def med07_read(file: UploadFile = File(...)):
    from server.gemini_crops import locate_medicines
    image=load_crop_image(file)
    boxes,provider_model=locate_medicines(image)
    result=read_med07_regions(image,prepare_regions(image,boxes))
    result.update({"crop_provider_model":provider_model,"completeness_pass":True})
    return result


@app.post("/api/prescriptions/gemini-read")
def gemini_read(file: UploadFile = File(...)):
    from server.gemini_crops import extract_names
    return extract_names(load_crop_image(file))
