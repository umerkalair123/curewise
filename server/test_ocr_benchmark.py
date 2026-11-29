import time
import torch
from PIL import Image, ImageDraw, ImageFont
from transformers import TrOCRProcessor, VisionEncoderDecoderModel

print("Loading aligned-mixed-model...")
t0 = time.time()
processor = TrOCRProcessor.from_pretrained('server/models/aligned-mixed-model', local_files_only=True, use_fast=False)
model = VisionEncoderDecoderModel.from_pretrained('server/models/aligned-mixed-model', local_files_only=True).eval()
load_time = time.time() - t0
print(f"Model loaded in {load_time:.2f}s")

for medicine in ["Paracetamol", "Brufen", "Amoxicillin"]:
    img = Image.new('RGB', (350, 90), 'white')
    draw = ImageDraw.Draw(img)
    font = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 38)
    draw.text((20, 25), medicine, fill='black', font=font)
    
    t_inf = time.time()
    pixels = processor(images=img, return_tensors='pt').pixel_values
    with torch.inference_mode():
        tokens = model.generate(pixels, num_beams=3, max_new_tokens=32, use_cache=True)
    text = processor.batch_decode(tokens, skip_special_tokens=True)[0].strip()
    dt = time.time() - t_inf
    print(f"Input: {medicine:<15} -> OCR Output: {text!r:<20} ({dt:.2f}s)")
