# =====================================================================
# Handwritten Medicine Name Recognition: TrOCR fine-tuning (BD dataset)
# Run in Google Colab with GPU: Runtime > Change runtime type > T4 GPU
# Split each "# %%" block into its own Colab cell.
# =====================================================================

# %% 1. Install
# %pip install -q transformers==4.57.6 accelerate==1.12.0 kagglehub pandas pillow sentencepiece rapidfuzz
# Restart the kernel after installation if Transformers was previously imported.

# %% 2. Download dataset (Kaggle: mamun1113/doctors-handwritten-prescription-bd-dataset)
import kagglehub, os, random, hashlib
import numpy as np
import torch, transformers
from pathlib import Path
assert torch.cuda.is_available(), "Enable a Kaggle GPU before running."
assert transformers.__version__ == "4.57.6", "Run the installation cell, then restart the kernel."
random.seed(42); np.random.seed(42); torch.manual_seed(42)
EVALUATE_TEST = False  # Enable only for the final selected experiment, not tuning.


DATA_DIR = kagglehub.dataset_download("mamun1113/doctors-handwritten-prescription-bd-dataset")
print("Dataset at:", DATA_DIR)

# Look at the folder layout once, then adjust Step 3 if needed
for root, dirs, files in os.walk(DATA_DIR):
    depth = root.replace(DATA_DIR, "").count(os.sep)
    if depth <= 2:
        print("  " * depth + os.path.basename(root) + "/", [f for f in files[:3]])

# %% 3. Build dataframes (image path + medicine name) for each split
import glob
import pandas as pd

def load_split(split_name):
    aliases={"Training":{"training","train"},"Validation":{"validation","valid","val"},"Testing":{"testing","test"}}
    roots=[p for p in Path(DATA_DIR).rglob("*") if p.is_dir() and p.name.lower() in aliases[split_name]]
    assert len(roots)==1, f"Expected one {split_name} folder, found {roots}. Inspect DATA_DIR before continuing."
    root=roots[0]
    csvs=list(root.rglob("*.csv"))
    assert len(csvs)==1, f"Expected one label CSV in {root}, found {csvs}"
    frame=pd.read_csv(csvs[0],keep_default_na=False)
    print(split_name,"columns:",list(frame.columns))
    image_columns=[c for c in frame if "image" in c.lower() or "filename" in c.lower()]
    text_columns=[c for c in frame if "medicine" in c.lower() or c.lower() in {"text","label","word"}]
    assert len(image_columns)==1 and len(text_columns)==1, "Select the correct image/text columns explicitly; do not guess."
    images={}
    for path in root.rglob("*"):
        if path.suffix.lower() in {".png",".jpg",".jpeg",".bmp"}: images.setdefault(path.name,[]).append(path)
    from PIL import Image, ImageOps
    rows=[]; rejected=0
    for _,row in frame.iterrows():
        text=str(row[text_columns[0]]).strip()
        if not text or "?" in text:
            rejected+=1;continue
        name=Path(str(row[image_columns[0]]).replace(chr(92),"/")).name
        matches=images.get(name,[])
        assert len(matches)==1, f"Image missing or ambiguous: {name}"
        with Image.open(matches[0]) as source:
            image=ImageOps.exif_transpose(source).convert("RGB")
            fingerprint=hashlib.sha256(str(image.size).encode()+image.tobytes()).hexdigest()
        rows.append({"path":str(matches[0]),"text":text,"image_hash":fingerprint})
    out=pd.DataFrame(rows)
    assert len(out)>0, f"No usable labels in {split_name}"
    assert not (out.groupby("image_hash").text.nunique()>1).any(), "Same image has conflicting labels"
    before=len(out);out=out.drop_duplicates("image_hash").reset_index(drop=True)
    print(split_name,"usable:",len(out),"ambiguous labels excluded:",rejected,"duplicate copies excluded:",before-len(out))
    return out

train_df=load_split("Training")
val_df=load_split("Validation")
assert not set(train_df.image_hash)&set(val_df.image_hash), "Exact-image leakage between train and validation; fix source grouping before training."
MEDICINE_LIST=sorted(set(train_df.text))  # Training labels only. Never use validation/test labels as a dictionary.
print("Training:",len(train_df),"Validation:",len(val_df))
print("Only cropped medicine-name images are supported; this does not train a page detector.")

# %% 4. Model + processor
import torch
from transformers import TrOCRProcessor, VisionEncoderDecoderModel

MODEL_NAME = "microsoft/trocr-base-handwritten"
processor = TrOCRProcessor.from_pretrained(MODEL_NAME)
model = VisionEncoderDecoderModel.from_pretrained(MODEL_NAME)
from transformers.loss.loss_utils import ForMaskedLMLoss
model.loss_function = ForMaskedLMLoss  # Required again after every later reload before training/loss evaluation.
model.config.decoder_start_token_id = 2
model.generation_config.decoder_start_token_id = 2

model.config.decoder_start_token_id = 2
model.config.pad_token_id = processor.tokenizer.pad_token_id
model.config.eos_token_id = processor.tokenizer.sep_token_id
model.config.vocab_size = model.config.decoder.vocab_size

model.generation_config.max_length = 64      # medicine names are short
model.generation_config.num_beams = 4
model.generation_config.early_stopping = True
model.generation_config.use_cache = True
model.config.decoder.use_cache = False

# %% 5. PyTorch dataset
from PIL import Image
from torch.utils.data import Dataset

MAX_LABEL_LEN = 64

class MedicineDataset(Dataset):
    def __init__(self, df, processor):
        self.df, self.processor = df, processor

    def __len__(self):
        return len(self.df)

    def __getitem__(self, i):
        row = self.df.iloc[i]
        image = Image.open(row.path).convert("RGB")
        pixel_values = self.processor(image, return_tensors="pt").pixel_values.squeeze(0)
        labels = self.processor.tokenizer(
            row.text, padding="max_length", max_length=MAX_LABEL_LEN, truncation=False
        ).input_ids
        assert len(labels) <= MAX_LABEL_LEN, "Label exceeds token limit; increase it instead of truncating the target."
        labels = [l if l != self.processor.tokenizer.pad_token_id else -100 for l in labels]
        return {"pixel_values": pixel_values, "labels": torch.tensor(labels)}

train_ds = MedicineDataset(train_df, processor)
val_ds   = MedicineDataset(val_df, processor)


# %% 6. Metrics (Character Error Rate; lower is better)
def edit_distance(a,b):
    previous=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        current=[i]
        for j,y in enumerate(b,1): current.append(min(current[-1]+1,previous[j]+1,previous[j-1]+(x!=y)))
        previous=current
    return previous[-1]

def compute_metrics(pred):
    labels=np.array(pred.label_ids,copy=True)
    labels[labels==-100]=processor.tokenizer.pad_token_id
    raw=processor.batch_decode(pred.predictions,skip_special_tokens=True)
    references=processor.batch_decode(labels,skip_special_tokens=True)
    pairs=[(" ".join(a.casefold().split())," ".join(b.casefold().split())) for a,b in zip(references,raw)]
    return {"cer":sum(edit_distance(a,b) for a,b in pairs)/max(1,sum(len(a) for a,b in pairs)),"exact_match":sum(a==b for a,b in pairs)/max(1,len(pairs))}

# %% 7. Train
from transformers import Seq2SeqTrainer, Seq2SeqTrainingArguments, default_data_collator, EarlyStoppingCallback

args = Seq2SeqTrainingArguments(
    output_dir="/kaggle/working/trocr-base-medicine-experiment",
    predict_with_generate=True,
    eval_strategy="epoch",            # on older transformers use evaluation_strategy
    save_strategy="epoch",
    load_best_model_at_end=True,
    metric_for_best_model="cer",
    greater_is_better=False,
    per_device_train_batch_size=2,
    gradient_accumulation_steps=8,
    gradient_checkpointing=True,
    seed=42,
    data_seed=42,
    per_device_eval_batch_size=2,
    learning_rate=2e-5,
    warmup_ratio=0.05,
    num_train_epochs=4,
    weight_decay=0.01,
    fp16=torch.cuda.is_available(),
    logging_steps=50,
    save_total_limit=2,
    report_to="none",
)

trainer = Seq2SeqTrainer(
    model=model,
    args=args,
    train_dataset=train_ds,
    eval_dataset=val_ds,
    data_collator=default_data_collator,
    compute_metrics=compute_metrics,
    callbacks=[EarlyStoppingCallback(early_stopping_patience=2)],
    processing_class=processor,       # on older transformers use tokenizer=processor.image_processor
)
baseline=trainer.evaluate(metric_key_prefix="baseline")
print("PRETRAINED BASELINE (raw readings):",baseline)
processor.save_pretrained("/kaggle/working/trocr-base-pretrained-baseline")
model.save_pretrained("/kaggle/working/trocr-base-pretrained-baseline")
trainer.train()
validation=trainer.evaluate(metric_key_prefix="validation")
print("AFTER (raw readings):",validation)
import json
Path("/kaggle/working/trocr-base-experiment-report.json").write_text(json.dumps({"starting_model":MODEL_NAME,"baseline":baseline,"after":validation,"test_evaluated":EVALUATE_TEST,"current_curewise_checkpoint_compared":False,"improved_over_pretrained_base":validation["validation_cer"] < baseline["baseline_cer"] and validation["validation_exact_match"] >= baseline["baseline_exact_match"]},indent=2))

# %% 8. Final test + save
if EVALUATE_TEST:
    test_df=load_split("Testing")
    assert not set(test_df.image_hash)&(set(train_df.image_hash)|set(val_df.image_hash)), "Exact-image leakage into test"
    test_ds=MedicineDataset(test_df,processor)
    print("Final test:",trainer.evaluate(test_ds,metric_key_prefix="test"))
model.save_pretrained("/kaggle/working/trocr-base-medicine-final")
processor.save_pretrained("/kaggle/working/trocr-base-medicine-final")
# Optional: download to your PC
# !zip -r trocr-medicine-final.zip trocr-medicine-final

# %% 9. Inference + medicine-database matching
from rapidfuzz import process, fuzz

device = "cuda" if torch.cuda.is_available() else "cpu"
model.to(device).eval()

def read_medicine(image_path, top_k=3):
    image = Image.open(image_path).convert("RGB")
    pixel_values = processor(image, return_tensors="pt").pixel_values.to(device)
    with torch.no_grad():
        ids = model.generate(pixel_values)
    raw = processor.batch_decode(ids, skip_special_tokens=True)[0].strip()

    # Optional spelling suggestions; these are not the raw model reading.
    # Replace MEDICINE_LIST with a larger medicine database for real use.
    matches = process.extract(raw, MEDICINE_LIST, scorer=fuzz.WRatio, limit=top_k)
    return {
        "ocr_text": raw,
        "matches": [{"name": m[0], "similarity_score": round(m[1], 1)} for m in matches],
    }

# Try it on a few test images
for p in val_df.path.head(5):
    print(read_medicine(p))

# Similarity is not a calibrated confidence. Always preserve raw OCR and require review.

# %% 10. Compare your existing CureWise checkpoint on the SAME validation crops
old_weights=[p for p in Path("/kaggle/input").rglob("model.safetensors") if p.parent.name.startswith("aligned-mixed-model")]
if not old_weights:
    print("Attach the aligned-mixed-model backup to compare with your existing model. Do not replace the app model without this comparison.")
else:
    old_path=sorted(old_weights)[0].parent
    old_processor=TrOCRProcessor.from_pretrained(str(old_path),use_fast=False)
    old_model=VisionEncoderDecoderModel.from_pretrained(str(old_path)).to(device).eval()
    old_model.loss_function=ForMaskedLMLoss
    old_model.generation_config.decoder_start_token_id=2
    old_predictions=[]
    with torch.inference_mode():
        for start in range(0,len(val_df),2):
            images=[]
            for path in val_df.path.iloc[start:start+2]:
                with Image.open(path) as image: images.append(image.convert("RGB"))
            pixels=old_processor(images=images,return_tensors="pt").pixel_values.to(device)
            tokens=old_model.generate(pixels,max_new_tokens=64,num_beams=4,use_cache=True)
            old_predictions.extend(old_processor.batch_decode(tokens,skip_special_tokens=True))
    pairs=[(" ".join(a.casefold().split())," ".join(b.casefold().split())) for a,b in zip(val_df.text,old_predictions)]
    previous={"cer":sum(edit_distance(a,b) for a,b in pairs)/max(1,sum(len(a) for a,b in pairs)),"exact_match":sum(a==b for a,b in pairs)/len(pairs)}
    comparison={"existing_curewise":previous,"trained_base":{"cer":validation["validation_cer"],"exact_match":validation["validation_exact_match"]},"same_validation_crops":True,"dictionary_used":False}
    Path("/kaggle/working/curewise-vs-base-comparison.json").write_text(json.dumps(comparison,indent=2))
    print(json.dumps(comparison,indent=2))
