"""
CureWise OCR Full Benchmark
Tests both aligned-mixed-model and MED07 on printed + simulated handwriting
"""
import time
import subprocess
import sys
import torch
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from transformers import TrOCRProcessor, VisionEncoderDecoderModel
from server.med07_reader import read_crop, status as med07_status

# ----- Helpers -----
FONTS = {
    "Arial (clean)": ("C:/Windows/Fonts/arial.ttf", 36),
    "Courier (mono)": ("C:/Windows/Fonts/cour.ttf", 36),
    "Times Roman":   ("C:/Windows/Fonts/times.ttf", 36),
}

def make_image(text, font_path, font_size, blur=False):
    img = Image.new("RGB", (500, 100), "white")
    draw = ImageDraw.Draw(img)
    font = ImageFont.truetype(font_path, font_size)
    draw.text((20, 28), text, fill="black", font=font)
    if blur:
        img = img.filter(ImageFilter.GaussianBlur(radius=1.2))
    return img


MEDICINES = [
    "Paracetamol",
    "Amoxicillin",
    "Brufen",
    "Metformin",
    "Cetirizine",
    "Omeprazole",
    "Erythromycin",
    "Paracetamol 500mg",
    "Amox. + Clav.",
    "Augmentin 625",
]

SEP = "=" * 72


def main():
    # =====================================================
    # PART 1: Aligned-Mixed-Model
    # =====================================================
    print(SEP)
    print("MODEL 1: aligned-mixed-model (DeiT-Small encoder, 246 MB)")
    print(SEP)

    t0 = time.time()
    proc_a = TrOCRProcessor.from_pretrained(
        "server/models/aligned-mixed-model", local_files_only=True, use_fast=False
    )
    model_a = VisionEncoderDecoderModel.from_pretrained(
        "server/models/aligned-mixed-model", local_files_only=True
    ).eval()
    model_a.requires_grad_(False)
    load_a = time.time() - t0
    print(f"Load time: {load_a:.2f}s\n")

    results_a = []
    for med in MEDICINES:
        for label, (fp, fs) in FONTS.items():
            try:
                img = make_image(med, fp, fs)
                t_inf = time.time()
                pix = proc_a(images=img, return_tensors="pt").pixel_values
                with torch.inference_mode():
                    tokens = model_a.generate(pix, num_beams=3, max_new_tokens=48, use_cache=True)
                pred = proc_a.batch_decode(tokens, skip_special_tokens=True)[0].strip()
                dt = time.time() - t_inf
                match = pred.lower() == med.lower()
                results_a.append(match)
                tag = "OK" if match else "XX"
                print(f"  [{tag}] [{label:<20}] {med:<22} -> {pred!r:<24} ({dt:.2f}s)")
            except Exception as e:
                print(f"  [!!] [{label:<20}] {med:<22} -> ERROR: {e}")
                results_a.append(False)

    acc_a = sum(results_a) / len(results_a) * 100 if results_a else 0
    print(f"\nAligned-Mixed Accuracy: {sum(results_a)}/{len(results_a)} = {acc_a:.1f}%")

    # Blurred input test
    print(f"\n--- Blur/noise robustness (Arial only) ---")
    blur_results = []
    for med in MEDICINES[:5]:
        img = make_image(med, FONTS["Arial (clean)"][0], 36, blur=True)
        pix = proc_a(images=img, return_tensors="pt").pixel_values
        with torch.inference_mode():
            tokens = model_a.generate(pix, num_beams=3, max_new_tokens=48, use_cache=True)
        pred = proc_a.batch_decode(tokens, skip_special_tokens=True)[0].strip()
        match = pred.lower() == med.lower()
        blur_results.append(match)
        tag = "OK" if match else "XX"
        print(f"  [{tag}] Blurred: {med:<22} -> {pred!r}")
    print(f"Blur robustness: {sum(blur_results)}/{len(blur_results)}")

    # =====================================================
    # PART 2: MED07 (Full TrOCR-Large, 2.23 GB)
    # =====================================================
    print(f"\n{SEP}")
    print("MODEL 2: MED07-original (ViT-Large encoder, 2.23 GB)")
    print(SEP)
    print(f"Status: {med07_status()}")

    MEDICINES_MED07 = MEDICINES[:6]  # first 6 to limit CPU time
    print(f"Testing {len(MEDICINES_MED07)} medicines with Arial font only (CPU ~30-50s each)\n")

    results_m = []
    for med in MEDICINES_MED07:
        img = make_image(med, FONTS["Arial (clean)"][0], 36)
        t_inf = time.time()
        pred = read_crop(img)
        dt = time.time() - t_inf
        match = pred.lower() == med.lower()
        results_m.append(match)
        tag = "OK" if match else "XX"
        print(f"  [{tag}] {med:<22} -> {pred!r:<26} ({dt:.2f}s)")

    acc_m = sum(results_m) / len(results_m) * 100 if results_m else 0
    print(f"\nMED07 Accuracy: {sum(results_m)}/{len(results_m)} = {acc_m:.1f}%")

    # =====================================================
    # PART 3: Pipeline unit tests (mocked)
    # =====================================================
    print(f"\n{SEP}")
    print("PART 3: Backend unit tests")
    print(SEP)
    result = subprocess.run(
        [sys.executable, "-m", "unittest",
         "server.test_crop_guard",
         "server.test_crop_boxes",
         "server.test_medicine_candidates",
         "server.test_med07_pipeline",
         "server.test_gemini_crops",
         "-v"],
        capture_output=True, text=True
    )
    print(result.stdout or "(no stdout)")
    if result.stderr:
        print(result.stderr[-3000:])

    # =====================================================
    # SUMMARY
    # =====================================================
    print(f"\n{SEP}")
    print("SUMMARY")
    print(SEP)
    print(f"  aligned-mixed-model load:  {load_a:.2f}s")
    print(f"  aligned-mixed-model acc:   {sum(results_a)}/{len(results_a)} ({acc_a:.1f}%)")
    print(f"  MED07 acc (printed text):  {sum(results_m)}/{len(results_m)} ({acc_m:.1f}%)")
    print(f"  Unit tests exit code:      {result.returncode} ({'PASS' if result.returncode == 0 else 'FAIL'})")
    print(SEP)


if __name__ == "__main__":
    main()
