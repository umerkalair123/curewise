import io,unittest
from unittest.mock import patch
from PIL import Image,ImageDraw
from fastapi import UploadFile
from server.app import med07_read
class PipelineTests(unittest.TestCase):
    def image(self):
        image=Image.new("RGB",(400,160),"white");ImageDraw.Draw(image).rectangle((90,50,180,80),fill="black")
        buffer=io.BytesIO();image.save(buffer,format="PNG");buffer.seek(0)
        return UploadFile(filename="fixture.png",file=buffer)
    @patch("server.med07_reader.read_crop",return_value="raw MED07 literal")
    @patch("server.gemini_crops.locate_medicines",return_value=([[.25,.3,.35,.55]],"fixture-crop-provider"))
    def test_reader_is_med07_and_crop_is_protected(self,locate,read):
        result=med07_read(self.image())
        self.assertEqual(result["model"],"MED07-original")
        self.assertEqual(result["regions"][0]["text"],"raw MED07 literal")
        self.assertGreater(result["regions"][0]["bbox"][2],180)
        self.assertEqual(read.call_count,1)
    @patch("server.med07_reader.read_crop")
    @patch("server.gemini_crops.locate_medicines",return_value=([],"fixture"))
    def test_no_medicine_boxes_does_not_invent_a_reading(self,locate,read):
        self.assertEqual(med07_read(self.image())["regions"],[])
        read.assert_not_called()
if __name__=="__main__":unittest.main()
