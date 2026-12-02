"""Run once after setup: validates upload errors and real model generation."""
import io
from PIL import Image, ImageDraw, ImageFont
from fastapi import HTTPException, UploadFile
from server.app import recognize, runtime, health

try:
    recognize(UploadFile(filename="invalid.jpg", file=io.BytesIO(b"not an image")))
    raise AssertionError("Invalid upload accepted")
except HTTPException as exc:
    assert exc.status_code == 400
print("Invalid-image rejection passed", flush=True)
processor, model, detector = runtime()
print("Saved model, tokenizer and CRAFT detector loaded", flush=True)
image = Image.new("RGB", (500, 100), "white")
ImageDraw.Draw(image).text((20, 35), "Paracetamol", fill="black", font=ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 36))
output = io.BytesIO()
image.save(output, format="PNG")
output.seek(0)
result = recognize(UploadFile(filename="smoke.png", file=output))
assert isinstance(result["regions"], list)
assert result["regions"], "Detector found no text in the smoke image"
print("End-to-end inference passed:", [r["text"] for r in result["regions"]], flush=True)
print("Health:", health(), flush=True)
