import unittest
from server.medicine_candidates import classify, annotate_regions
class CandidateTests(unittest.TestCase):
    def test_catalog_names_are_whole_tokens(self):
        names = {"paracetamol", "aspirin", "ferrous sulfate"}
        self.assertEqual(classify("Paracetamol 500mg", names), "catalog_name")
        self.assertIsNone(classify("aspiring doctor", names))
        self.assertIsNone(classify("Ferrous", names))
    def test_headings_instructions_and_dates_are_hidden(self):
        for text in ["Doctors Urgent Care", "Warm saline rinses", "15 days", "BD", "26/1/2020", "Tab"]:
            self.assertIsNone(classify(text, {"paracetamol", "care", "next"}))
    def test_prefix_and_nearby_form_preserve_unknown_names(self):
        self.assertEqual(classify("Tab Unclearbrand DT SOS", set()), "medicine_prefix")
        rows = [{"text":"Tab", "bbox":[0,0,30,20]}, {"text":"Unclearbrand", "bbox":[35,0,140,20]}, {"text":"Next appointment", "bbox":[35,70,140,90]}]
        annotate_regions(rows, set())
        self.assertTrue(rows[1]["is_candidate"])
        self.assertEqual(rows[1]["text"], "Unclearbrand")
        self.assertFalse(rows[2]["is_candidate"])
if __name__ == "__main__":
    unittest.main()
