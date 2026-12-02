import os
import tempfile
import unittest
from unittest.mock import patch

from PIL import Image, ImageDraw, ImageFont

from server import ocr_feedback
from server.ocr_gemini_pipeline import run_ocr_gemini_pipeline, snap_to_lines


def font(size):
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


def prescription():
    image = Image.new("RGB", (1000, 800), "white")
    draw = ImageDraw.Draw(image)
    draw.text((40, 30), "Dr. A. Khan  MBBS", font=font(28), fill="black")
    draw.text((40, 200), "BP 130/80", font=font(30), fill="black")
    boxes = []
    for i, text in enumerate(["1) Tab Vertin 16 1+1+1 x10d", "2) Tab Motilium 10 1+0+1"]):
        xy = (300, 200 + i * 120)
        draw.text(xy, text, font=font(36), fill="black")
        boxes.append(draw.textbbox(xy, text, font=font(36)))
    return image, boxes


def box_2d(box, size):
    w, h = size
    return [round(box[1] / h * 1000), round(box[0] / w * 1000), round(box[3] / h * 1000), round(box[2] / w * 1000)]


def model_medicine(name, box, confidence, size, **extra):
    return {
        "raw_text": f"Tab {name}", "name": name, "strength": "", "dosage_form": "Tablet",
        "generic_formula": "Betahistine", "frequency": "three times a day", "duration": "10 days",
        "translated_line": f"{name} three times a day for 10 days", "what_it_is_for": "Vertigo.",
        "why_prescribed": "Balance problems.", "general_precautions": "Check with a pharmacist.",
        "confidence": confidence, "alternative_readings": [], "box_2d": box_2d(box, size),
        "layer_index": -1, **extra,
    }


class PipelineTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.env = patch.dict(os.environ, {
            "CUREWISE_OCR_FEEDBACK_DIR": self.tmp.name,
            "CUREWISE_OCR_FEEDBACK": "on",
            "GEMINI_OCR_REFINE": "on",
        })
        self.env.start()
        ocr_feedback._cache["key"] = None

    def tearDown(self):
        self.env.stop()
        self.tmp.cleanup()

    def run_pipeline(self, image, responses):
        with patch("server.ocr_gemini_pipeline.settings", return_value=("key", "gemini-2.5-flash")), \
             patch("server.ocr_gemini_pipeline._call_gemini_json", side_effect=responses) as call:
            return run_ocr_gemini_pipeline(image), call

    def test_reads_crops_correct_line_and_refines_uncertain_name(self):
        image, truth = prescription()
        first = {
            "is_prescription": True,
            "prescription_summary": "Two medicines.",
            "medicines": [
                model_medicine("Vertim 16", truth[0], "low", image.size, alternative_readings=["Vertin 16"]),
                model_medicine("Motilium 10", truth[1], "high", image.size),
            ],
        }
        refine = {"items": [{"index": 0, "name": "Vertin 16mg", "confidence": "high", "alternative_readings": []}]}
        result, call = self.run_pipeline(image, [(first, "gemini-2.5-flash"), (refine, "gemini-2.5-flash")])

        self.assertEqual(call.call_count, 2)
        refine_parts = call.call_args_list[1].args[2]["contents"][0]["parts"]
        self.assertEqual(sum("inline_data" in p for p in refine_parts), 1)  # only the uncertain line is zoomed
        regions = result["regions"]
        self.assertEqual([r["name"] for r in regions], ["Vertin 16mg", "Motilium 10"])
        self.assertTrue(regions[0]["refined"])
        self.assertEqual(regions[0]["first_reading"], "Vertim 16")
        self.assertIn("Vertim 16", regions[0]["alternative_readings"])
        self.assertEqual(result["refine_pass"], {"attempted": 1, "updated": 1})
        for region, (x1, y1, x2, y2) in zip(regions, truth):
            nx1, ny1, nx2, ny2 = region["box"]
            w, h = image.size
            self.assertLessEqual(nx1 * w, x1 + 2)
            self.assertLessEqual(ny1 * h, y1 + 2)
            self.assertGreaterEqual(nx2 * w, x2 - 2)
            self.assertGreaterEqual(ny2 * h, y2 - 2)
            # The "BP 130/80" margin note on the same row stays out of the medicine crop.
            self.assertGreater(nx1 * w, 200)
            self.assertTrue(region["crop"].startswith("data:image/jpeg;base64,"))
        self.assertGreaterEqual(result["ocr_stage"]["relevant_layers_count"], 2)
        self.assertNotIn("crop", result["ocr_stage"]["layers"][0])

    def test_refine_failure_keeps_first_reading(self):
        from fastapi import HTTPException

        image, truth = prescription()
        first = {"is_prescription": True, "prescription_summary": "", "medicines": [model_medicine("Vertim", truth[0], "medium", image.size)]}
        result, _ = self.run_pipeline(image, [(first, "gemini-2.5-flash"), HTTPException(504, "timeout")])
        self.assertEqual(result["regions"][0]["name"], "Vertim")
        self.assertTrue(result["refine_pass"]["failed"])

    def test_confident_reading_skips_refine_and_applies_learned_correction(self):
        ocr_feedback.record_feedback("Motilium", "Motilium 10mg")
        image, truth = prescription()
        first = {"is_prescription": True, "prescription_summary": "", "medicines": [model_medicine("Motilium", truth[1], "high", image.size)]}
        result, call = self.run_pipeline(image, [(first, "gemini-2.5-flash")])
        self.assertEqual(call.call_count, 1)
        prompt = call.call_args.args[2]["contents"][0]["parts"][1]["text"]
        self.assertIn("Motilium 10mg", prompt)  # learned vocabulary is fed back to the reader
        region = result["regions"][0]
        self.assertEqual((region["name"], region["ai_reading"], region["learned_correction"]), ("Motilium 10mg", "Motilium", True))

    def test_not_a_prescription(self):
        image = Image.new("RGB", (400, 300), "white")
        result, _ = self.run_pipeline(image, [({"is_prescription": False, "prescription_summary": "No medicines.", "medicines": []}, "m")])
        self.assertEqual(result["regions"], [])
        self.assertFalse(result["is_prescription"])

    def test_invalid_model_box_falls_back_to_layer_index(self):
        image, truth = prescription()
        med = model_medicine("Vertin", truth[0], "high", image.size, box_2d=[0, 0, 0, 0])
        with patch("server.ocr_gemini_pipeline.settings", return_value=("key", "m")), \
             patch("server.ocr_gemini_pipeline._call_gemini_json") as call:
            from server.ocr_gemini_pipeline import detect_ocr_text_layers

            layers = detect_ocr_text_layers(image)["layers"]
            target = max(layers, key=lambda l: min(l["bbox"][3], truth[0][3]) - max(l["bbox"][1], truth[0][1]))
            med["layer_index"] = target["index"]
            call.return_value = ({"is_prescription": True, "prescription_summary": "", "medicines": [med]}, "m")
            result = run_ocr_gemini_pipeline(image)
        self.assertEqual(result["regions"][0]["layer_index"], target["index"])

    def test_snap_uses_model_horizontal_extent_and_line_vertical_extent(self):
        layers = [{"index": 0, "bbox": [40, 100, 900, 140]}]
        box, matched = snap_to_lines([300, 95, 700, 150], layers, line_height=30)
        self.assertEqual(matched, [0])
        self.assertEqual(box, [276, 100, 724, 140])


if __name__ == "__main__":
    unittest.main()
