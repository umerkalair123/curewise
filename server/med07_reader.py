"""MED07 original weights, with the handoff grayscale/autocontrast preprocessing."""
import os
from functools import lru_cache
from pathlib import Path
import torch
from PIL import ImageOps

MODEL_DIR=Path(os.environ.get("CUREWISE_MED07_DIR",Path(__file__).parent/"models"/"TROCR-MED-07"/"best"))

@lru_cache(maxsize=1)
def load_reader():
    from transformers import TrOCRProcessor,VisionEncoderDecoderModel
    if not (MODEL_DIR/"model.safetensors").is_file():raise RuntimeError("MED07 weights are missing.")
    device="cuda" if torch.cuda.is_available() else "cpu"
    if device=="cpu":torch.set_num_threads(min(4,torch.get_num_threads()))
    processor=TrOCRProcessor.from_pretrained(str(MODEL_DIR),local_files_only=True,use_fast=False)
    model=VisionEncoderDecoderModel.from_pretrained(str(MODEL_DIR),local_files_only=True,attn_implementation="eager").to(device).eval()
    model.requires_grad_(False)
    model.config.decoder_start_token_id=2
    model.generation_config.decoder_start_token_id=2
    return processor,model,device

def read_crop(image):
    processor,model,device=load_reader()
    image=ImageOps.autocontrast(ImageOps.grayscale(image)).convert("RGB")
    pixels=processor(images=image,return_tensors="pt").pixel_values.to(device)
    with torch.inference_mode():
        if device=="cuda":
            with torch.autocast("cuda",dtype=torch.float16):
                tokens=model.generate(pixels,num_beams=3,max_new_tokens=128)
        else:
            # KV caching makes the CPU fallback practical; weights are unchanged.
            tokens=model.generate(pixels,num_beams=3,max_new_tokens=128,use_cache=True)
    return processor.batch_decode(tokens,skip_special_tokens=True)[0].strip()

def status():
    return {"model":"MED07-original","model_available":(MODEL_DIR/"model.safetensors").is_file(),"loaded":load_reader.cache_info().currsize>0,"device":"cuda" if torch.cuda.is_available() else "cpu","crop_provider":"gemini"}
