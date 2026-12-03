import unittest
from unittest.mock import patch

from fastapi import HTTPException
from pydantic import ValidationError

from server.insights_routes import SupplySummaryRequest, supply_summary


class FakeRequest:
    client = type("C", (), {"host": "test-client"})()


def row(**overrides):
    base = {
        "label": "Salbutamol 100mcg", "openRequests": 2, "critical": 1, "urgent": 0,
        "requestedUnits": 30, "patientDemand": 6, "forecast30": 51, "myStock": 20,
        "coverageDays": 11, "trend": 1.5, "risk": "high", "controlled": False,
    }
    base.update(overrides)
    return base


class SupplySummaryTests(unittest.TestCase):
    def test_sends_only_aggregates_with_lawful_supply_rules(self):
        reply = ({"headline": "  Salbutamol is the main risk. ", "bullets": ["Prioritise the critical F-10 order.", " "]}, "m")
        with patch("server.gemini_crops.settings", return_value=("k", "m")), \
             patch("server.ocr_gemini_pipeline._call_gemini_json", return_value=reply) as call:
            result = supply_summary(SupplySummaryRequest(rows=[row()]), FakeRequest())
        self.assertEqual(result["headline"], "Salbutamol is the main risk.")
        self.assertEqual(result["bullets"], ["Prioritise the critical F-10 order."])
        body = call.call_args.args[2]
        system = body["systemInstruction"]["parts"][0]["text"]
        self.assertIn("Never suggest selling to patients", system)
        self.assertIn("controlled", system)
        sent = body["contents"][0]["parts"][0]["text"]
        self.assertIn("Salbutamol 100mcg", sent)
        for private in ("uid", "userId", "patientName", "pharmacyName", "pharmacyId"):
            self.assertNotIn(private, sent)

    def test_rejects_unbounded_or_extra_input(self):
        with self.assertRaises(ValidationError):
            SupplySummaryRequest(rows=[])
        with self.assertRaises(ValidationError):
            SupplySummaryRequest(rows=[row(risk="extreme")])
        with self.assertRaises(ValidationError):
            SupplySummaryRequest(rows=[row()], patients=["x"])
        with self.assertRaises(ValidationError):
            SupplySummaryRequest(rows=[row()] * 13)

    def test_empty_ai_reply_is_an_error(self):
        with patch("server.gemini_crops.settings", return_value=("k", "m")), \
             patch("server.ocr_gemini_pipeline._call_gemini_json", return_value=({"headline": "", "bullets": []}, "m")):
            with self.assertRaises(HTTPException):
                supply_summary(SupplySummaryRequest(rows=[row()]), FakeRequest())


if __name__ == "__main__":
    unittest.main()
