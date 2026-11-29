"""Continue CureWise training on Kaggle GPU; keep baseline if validation regresses."""
import json, random
from pathlib import Path
import numpy as np
import pandas as pd
import torch
from PIL import Image
from sklearn.model_selection import train_test_split
from torch.utils.data import Dataset, DataLoader
from transformers import TrOCRProcessor, VisionEncoderDecoderModel
from transformers.loss.loss_utils import ForMaskedLMLoss
import transformers

SEED = 42
EPOCHS = 2
LR = 1e-6
BATCH_SIZE = 8
ACCUMULATION = 4
NEW_REPEAT = 2
OUTPUT = Path('/kaggle/working/curewise-continued-model')
ROOT = Path('/kaggle/input')
# Set these to your historical handwriting manifests if you have preserved them.
REPLAY_TRAIN_CSV = None
REPLAY_VALIDATION_CSV = None

assert transformers.__version__ == '4.57.6', 'Run the installation cell, then restart the Kaggle kernel.'
assert torch.cuda.is_available(), 'Enable Kaggle Settings > Accelerator > GPU before running.'
random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED); torch.cuda.manual_seed_all(SEED)

weights = [p for p in ROOT.rglob('model.safetensors') if p.parent.name.startswith('aligned-mixed-model')]
assert weights, 'Attach your aligned-mixed-model backup dataset or notebook output.'
MODEL = sorted(weights, key=lambda p: ('backup' not in str(p), str(p)))[0].parent
manifests = sorted(ROOT.rglob('reviewed_medicine_ocr/train.csv'))
assert len(manifests) == 1, f'Expected one reviewed dataset-3 train manifest, found {len(manifests)}. Attach exactly one reviewed package.'
manifest = manifests[0]
PACKAGE = manifest.parents[2]


def checked_frame(path, base):
    data = pd.read_csv(path, keep_default_na=False)
    assert {'image_path','text'}.issubset(data.columns), f'Bad manifest: {path}'
    def resolve(value):
        target = Path(value)
        if not target.is_absolute(): target = base / target
        assert target.is_file(), f'Missing crop: {target}'
        with Image.open(target) as im: im.verify()
        return str(target)
    data['image_path'] = data.image_path.map(resolve)
    assert data.text.map(lambda t: isinstance(t,str) and bool(t.strip())).all(), 'Empty OCR label'
    return data

third = {}
for split in ['train','validation']:
    frame = checked_frame(manifest.with_name(split+'.csv'), PACKAGE)
    assert 'verification_status' in frame and frame.verification_status.eq('human_verified').all(), 'Use only human-verified crops'
    third[split] = frame
for column in ['source_document_group_id','duplicate_group_id']:
    assert column in third['train'] and column in third['validation'], f'Missing grouping: {column}'
    assert not (set(third['train'][column]) & set(third['validation'][column])), f'Dataset-3 leakage: {column}'

if REPLAY_TRAIN_CSV and REPLAY_VALIDATION_CSV:
    replay_train = checked_frame(Path(REPLAY_TRAIN_CSV), Path(REPLAY_TRAIN_CSV).parent)
    replay_val = checked_frame(Path(REPLAY_VALIDATION_CSV), Path(REPLAY_VALIDATION_CSV).parent)
    validation_origin = 'Preserved historical manifests'
else:
    raw_labels = sorted(ROOT.rglob('Train_Label.csv'))
    raw_labels = [p for p in raw_labels if 'RxHandBD-ML' in str(p)] or raw_labels
    assert raw_labels, 'Attach the original RxHandBD dataset for handwriting replay.'
    source = raw_labels[0]
    frame = pd.read_csv(source, keep_default_na=False)
    print('RxHandBD columns:', list(frame.columns))
    image_columns = [c for c in frame if frame[c].astype(str).str.contains(r'\.(?:jpg|jpeg|png|bmp)$',case=False,regex=True).mean() > .5]
    assert len(image_columns)==1, 'Cannot identify the image column; set it explicitly after inspecting the printed columns.'
    image_col = image_columns[0]
    candidates = [c for c in frame if c != image_col and any(k in c.lower() for k in ['label','text','word','medicine','name'])]
    assert len(candidates)==1, 'Cannot identify the label column unambiguously; set candidates to the correct text column.'
    text_col=candidates[0]
    index={}
    for p in source.parent.rglob('*'):
        if p.is_file() and p.suffix.lower() in {'.jpg','.jpeg','.png','.bmp'}:
            index.setdefault(p.name,[]).append(p)
    resolved=[]
    for _,row in frame.iterrows():
        label=str(row[text_col]).strip()
        if not label or '?' in label: continue
        name=Path(str(row[image_col]).replace('\\','/')).name
        matches=index.get(name,[])
        assert len(matches)==1, f'Image missing or ambiguous: {name}'
        resolved.append({'image_path':str(matches[0]),'text':label})
    replay=pd.DataFrame(resolved)
    replay_train,replay_val=train_test_split(replay,test_size=.1,random_state=SEED)
    validation_origin='Reconstructed development split; may have been exposed in earlier training. Not an independent benchmark.'
assert not (set(replay_train.image_path) & set(replay_val.image_path)), 'Handwriting split leakage'
train = pd.concat([replay_train[['image_path','text']]] + [third['train'][['image_path','text']]]*NEW_REPEAT, ignore_index=True)
print('Checkpoint:', MODEL)
print('Handwriting replay:',len(replay_train),'validation:',len(replay_val))
print('Dataset-3 unique train:',len(third['train']),'validation:',len(third['validation']))
print('Total training exposures per epoch:',len(train))
print(validation_origin)
print('Synthetic raw labels are excluded because their earlier alignment was unreliable. No test partition is loaded.')

processor=TrOCRProcessor.from_pretrained(str(MODEL),use_fast=False)
model=VisionEncoderDecoderModel.from_pretrained(str(MODEL)).cuda()
model.loss_function=ForMaskedLMLoss
model.config.decoder_start_token_id=2
model.config.pad_token_id=processor.tokenizer.pad_token_id
model.generation_config.decoder_start_token_id=2

class Crops(Dataset):
    def __init__(self,frame): self.rows=frame.to_dict('records')
    def __len__(self): return len(self.rows)
    def __getitem__(self,i):
        row=self.rows[i]
        with Image.open(row['image_path']) as image:
            pixels=processor(images=image.convert('RGB'),return_tensors='pt').pixel_values[0]
        labels=processor.tokenizer(row['text'],padding='max_length',max_length=64,truncation=False,return_tensors='pt').input_ids[0]
        assert len(labels)<=64, 'Label exceeds 64 tokens; increase sequence limit rather than truncating it.'
        labels[labels==processor.tokenizer.pad_token_id]=-100
        return {'pixel_values':pixels,'labels':labels,'text':row['text']}

def loader(frame,shuffle=False):
    return DataLoader(Crops(frame),batch_size=BATCH_SIZE,shuffle=shuffle,num_workers=0)

def normalize(text): return ' '.join(text.casefold().split())
def distance(a,b):
    previous=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        current=[i]
        for j,y in enumerate(b,1): current.append(min(current[-1]+1,previous[j]+1,previous[j-1]+(x!=y)))
        previous=current
    return previous[-1]

@torch.inference_mode()
def evaluate(frame):
    model.eval(); errors=characters=correct=count=0
    examples=[]
    for batch in loader(frame):
        tokens=model.generate(batch['pixel_values'].cuda(),max_new_tokens=64,num_beams=1,use_cache=True)
        predictions=processor.batch_decode(tokens,skip_special_tokens=True)
        for label,prediction in zip(batch['text'],predictions):
            a,b=normalize(label),normalize(prediction)
            errors+=distance(a,b);characters+=len(a);correct+=a==b;count+=1
            examples.append({'label':label,'prediction':prediction,'correct':a==b})
    return {'cer':errors/max(1,characters),'exact_match':correct/max(1,count),'samples':count},examples

OUTPUT.mkdir(parents=True,exist_ok=True)
base_hand,_=evaluate(replay_val)
base_third,examples=evaluate(third['validation'])
print('BEFORE:',base_hand,base_third)
print(pd.DataFrame(examples).to_string(index=False))
# Saving baseline first ensures the deployable folder always contains an accepted model.
model.save_pretrained(OUTPUT);processor.save_pretrained(OUTPUT)
best=(base_hand,base_third)
optimizer=torch.optim.AdamW(model.parameters(),lr=LR,weight_decay=.01)
scaler=torch.amp.GradScaler('cuda')
history=[]
for epoch in range(1,EPOCHS+1):
    model.train();optimizer.zero_grad(set_to_none=True)
    batches=loader(train,True);loss_sum=0
    for step,batch in enumerate(batches):
        # Correctly normalize the final partial accumulation window as well.
        group_size=min(ACCUMULATION,len(batches)-(step//ACCUMULATION)*ACCUMULATION)
        with torch.autocast(device_type='cuda',dtype=torch.float16):
            loss=model(pixel_values=batch['pixel_values'].cuda(),labels=batch['labels'].cuda()).loss
        assert torch.isfinite(loss), 'Nonfinite loss; stop and keep the baseline.'
        loss_sum+=loss.item()
        scaler.scale(loss/group_size).backward()
        if (step+1)%ACCUMULATION==0 or step+1==len(batches):
            scaler.unscale_(optimizer);torch.nn.utils.clip_grad_norm_(model.parameters(),1.)
            scaler.step(optimizer);scaler.update();optimizer.zero_grad(set_to_none=True)
        if step%50==0: print(f'Epoch {epoch}, batch {step+1}/{len(batches)}, loss {loss.item():.4f}',flush=True)
    hand,_=evaluate(replay_val);new,examples=evaluate(third['validation'])
    # Require no regression on either development set and at least one strict improvement.
    accepted=(hand['cer']<=base_hand['cer'] and hand['exact_match']>=base_hand['exact_match'] and new['cer']<=base_third['cer'] and new['exact_match']>=base_third['exact_match'] and hand['cer']<=best[0]['cer'] and new['cer']<=best[1]['cer'] and (hand['cer']<best[0]['cer'] or new['cer']<best[1]['cer'] or hand['exact_match']>best[0]['exact_match'] or new['exact_match']>best[1]['exact_match']))
    history.append({'epoch':epoch,'loss':loss_sum/len(batches),'handwriting':hand,'dataset3':new,'accepted':accepted})
    print(json.dumps(history[-1],indent=2));print(pd.DataFrame(examples).to_string(index=False))
    if accepted:
        model.save_pretrained(OUTPUT);processor.save_pretrained(OUTPUT);best=(hand,new)
    (OUTPUT/'training_report.json').write_text(json.dumps({'base_model':str(MODEL),'validation_origin':validation_origin,'baseline':{'handwriting':base_hand,'dataset3':base_third},'history':history,'best':{'handwriting':best[0],'dataset3':best[1]},'test_evaluated':False,'synthetic_validation_evaluated':False},indent=2))
(OUTPUT/'TRAINING_NOTE.txt').write_text('Before training or loss evaluation after each load: model.loss_function = ForMaskedLMLoss. Decoder start token: 2. See training_report.json. A baseline may be retained if no epoch improved validation.')
import shutil
archive=shutil.make_archive(str(OUTPUT),'zip',OUTPUT)
print('Saved accepted checkpoint:',OUTPUT,'ZIP:',archive)
print('Improved epoch accepted:',any(row['accepted'] for row in history))
