import io
import json
from PIL import Image, ImageDraw, ImageFont
from fastapi import UploadFile
from server.app import detect_regions, recognize_crops
image=Image.new("RGB",(600,170),"white")
draw=ImageDraw.Draw(image)
font=ImageFont.truetype("C:/Windows/Fonts/arial.ttf",36)
draw.text((20,10),"Doctors Urgent Care",font=font,fill="black")
draw.text((20,100),"Paracetamol",font=font,fill="black")
def upload():
    buffer=io.BytesIO();image.save(buffer,format="PNG");buffer.seek(0)
    return UploadFile(filename="crop-smoke.png",file=buffer)
scan=detect_regions(upload())
assert len(scan["boxes"])>=2, scan["boxes"]
print("Detection stage:",len(scan["boxes"]),"regions, no transcription",flush=True)
result=recognize_crops(upload(),json.dumps([[10/600,90/170,350/600,160/170]]))
assert len(result["regions"])==1
print("Selected crop reading:",[r["text"] for r in result["regions"]],flush=True)
assert result["regions"][0]["text"].casefold()=="paracetamol"
print("Crop-first smoke check passed",flush=True)
