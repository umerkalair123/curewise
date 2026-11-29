import unittest
from PIL import Image,ImageDraw
from server.crop_guard import protect_crop
class CropGuardTests(unittest.TestCase):
    def test_expands_to_preserve_a_stroke_cut_by_the_original_box(self):
        image=Image.new("RGB",(400,160),"white")
        ImageDraw.Draw(image).rectangle((90,50,180,80),fill="black")
        result=protect_crop(image,[.25,.3,.35,.55])
        self.assertLess(result["bbox"][0],90)
        self.assertGreater(result["bbox"][2],180)
        self.assertIsNone(result["crop_warning"])
    def test_does_not_include_a_different_text_row(self):
        image=Image.new("RGB",(400,200),"white");draw=ImageDraw.Draw(image)
        draw.rectangle((100,50,170,70),fill="black");draw.rectangle((70,130,210,150),fill="black")
        result=protect_crop(image,[.24,.24,.44,.37])
        self.assertLess(result["bbox"][3],130)
    def test_photo_edge_is_flagged_and_boxes_stay_inside_image(self):
        image=Image.new("RGB",(200,100),"white");ImageDraw.Draw(image).rectangle((0,20,50,50),fill="black")
        result=protect_crop(image,[0,.15,.25,.55])
        self.assertIsNotNone(result["crop_warning"])
        self.assertTrue(all(0<=v<=1 for v in result["normalized_box"]))
    def test_invalid_rectangle_rejected(self):
        with self.assertRaises(ValueError):protect_crop(Image.new("RGB",(20,20)),[.8,0,.2,1])
if __name__=="__main__":unittest.main()
