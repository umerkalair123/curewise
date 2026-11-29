import json
import unittest
from fastapi import HTTPException
from server.app import validate_crop_boxes

class CropBoxTests(unittest.TestCase):
    def test_valid_normalized_coordinates(self):
        self.assertEqual(validate_crop_boxes("[[0.1,0.2,0.8,0.4]]"), [[0.1,0.2,0.8,0.4]])
    def test_invalid_regions_rejected(self):
        for value in ["not json", "null", "[]", "[[0,0,0,1]]", "[[0,0,2,1]]", "[[false,0,1,1]]", "[[0,0,NaN,1]]", json.dumps([[0,0,1,1]]*21)]:
            with self.subTest(value=value):
                with self.assertRaises(HTTPException) as error:
                    validate_crop_boxes(value)
                self.assertEqual(error.exception.status_code,422)
if __name__ == "__main__":
    unittest.main()
