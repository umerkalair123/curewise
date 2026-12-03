import base64
import io
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from PIL import Image

from server import ocr_feedback
from server.app import OcrFeedback, ocr_feedback as feedback_endpoint


def crop_url():
    buffer = io.BytesIO()
    Image.new("RGB", (120, 30), "white").save(buffer, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()


class FeedbackLoopTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.env = patch.dict(os.environ, {"CUREWISE_OCR_FEEDBACK_DIR": self.tmp.name, "CUREWISE_OCR_FEEDBACK": "on"})
        self.env.start()
        ocr_feedback._cache["key"] = None

    def tearDown(self):
        self.env.stop()
        self.tmp.cleanup()

    def test_correction_is_stored_as_labeled_crop_and_learned(self):
        entry = ocr_feedback.record_feedback("Vertin 6", "Vertin 16mg", "Tab Vertin 16 1+1+1", crop_url())
        self.assertTrue(entry["changed"])
        root = Path(self.tmp.name)
        metadata = [json.loads(l) for l in (root / "crops" / "metadata.jsonl").read_text("utf-8").splitlines()]
        self.assertEqual(metadata[0]["text"], "Vertin 16mg")
        self.assertTrue((root / "crops" / metadata[0]["file_name"]).is_file())

        self.assertEqual(ocr_feedback.learned_correction("vertin 6"), "Vertin 16mg")
        self.assertIsNone(ocr_feedback.learned_correction("Panadol"))
        names, fixes = ocr_feedback.reading_hints()
        self.assertEqual(names, ["Vertin 16mg"])
        self.assertEqual(fixes, [("Vertin 6", "Vertin 16mg")])
        self.assertEqual(ocr_feedback.similar_confirmed("Vertin 16 mg"), [])  # same normalized spelling
        self.assertEqual(ocr_feedback.similar_confirmed("Vertim 16mg"), ["Vertin 16mg"])

    def test_confirmation_without_change_is_not_a_fix(self):
        ocr_feedback.record_feedback("Panadol 500mg", "Panadol 500mg")
        stats = ocr_feedback.stats()
        self.assertEqual((stats["reviews"], stats["corrections"], stats["labeled_crops"]), (1, 0, 0))
        self.assertIsNone(ocr_feedback.learned_correction("Panadol 500mg"))

    def test_conflicting_corrections_are_not_auto_applied(self):
        ocr_feedback.record_feedback("Rozz", "Rosuvas 10mg")
        ocr_feedback.record_feedback("Rozz", "Rozat 10mg")
        self.assertIsNone(ocr_feedback.learned_correction("Rozz"))

    def test_rejects_invalid_input(self):
        with self.assertRaises(ValueError):
            ocr_feedback.record_feedback("x", " ")
        with self.assertRaises(ValueError):
            ocr_feedback.record_feedback("x", "Panadol", crop="data:image/png;base64,bm90IGFuIGltYWdl")
        with self.assertRaises(ValueError):
            ocr_feedback.record_feedback("x", "Panadol", crop="https://example.com/a.png")

    def test_endpoint_and_disable_switch(self):
        result = feedback_endpoint(OcrFeedback(original="Brufen", corrected="Brufen 400mg"))
        self.assertEqual(result, {"stored": True, "changed": True, "labeled_crop": False})
        with patch.dict(os.environ, {"CUREWISE_OCR_FEEDBACK": "off"}):
            self.assertEqual(feedback_endpoint(OcrFeedback(corrected="Brufen")), {"stored": False})


if __name__ == "__main__":
    unittest.main()
