import unittest
from server.gemini_crops import parse_boxes
class GeminiCropTests(unittest.TestCase):
    def test_yx_conversion_and_no_transcription(self):
        box=parse_boxes({"boxes":[{"box_2d":[100,200,300,800],"name":"Must not appear in results"}]})[0]
        for actual,expected in zip(box,[.2,.1,.8,.3]): self.assertAlmostEqual(actual,expected)
    def test_invalid_boxes_rejected(self):
        for value in [{}, {"boxes":[{"box_2d":[0,0,1001,100]}]}, {"boxes":[{"box_2d":[0,0,0,100]}]}, {"boxes":[{"box_2d":[False,0,100,100]}]}]:
            with self.assertRaises(ValueError): parse_boxes(value)
    def test_empty_is_valid(self):
        self.assertEqual(parse_boxes({"boxes":[]}),[])

class GeminiCompletenessTests(unittest.TestCase):
    def test_second_pass_can_restore_an_omitted_name_suffix(self):
        from unittest.mock import patch
        from PIL import Image
        from server.gemini_crops import locate_medicines
        with patch("server.gemini_crops.settings",return_value=("fixture-key","fixture-model")), patch("server.gemini_crops._locate_once",side_effect=[([[.1,.2,.3,.4]],"fixture-model"),([[.1,.2,.7,.4]],"fixture-model")]) as locate:
            boxes,_=locate_medicines(Image.new("RGB",(100,100),"white"))
            self.assertEqual(boxes,[[.1,.2,.7,.4]])
            self.assertEqual(locate.call_count,2)
            self.assertIn("COMPLETENESS REVIEW",locate.call_args.args[3])

if __name__=="__main__": unittest.main()
