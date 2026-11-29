"""Conservative triage of OCR text, not a trained medicine classifier."""
import csv
import json
import re
from functools import lru_cache
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "data"
FORMS = re.compile(r"\b(?:tablets?|capsules?|syrups?|injections?|suspensions?|creams?|ointments?|drops?|solutions?|mouthwash|gel)\b", re.I)
PREFIX = re.compile(r"^\s*(?:[-*\d.)]+\s*)?(?:tab(?:let)?|cap(?:sule)?|inj(?:ection)?|syp|syr(?:up)?|oint|cream|drops?)\.?\s+(.+)", re.I)
HEADER = re.compile(r"\b(?:doctor|doctors|clinic|hospital|urgent care|appointment|address|telephone|phone|fax|signature|registration|mbbs|refills?|substitution|patient|pulse|blood pressure)\b", re.I)
NON_NAMES = {"vitamin", "ferrous", "tablet", "capsule", "injection", "cream", "mouthwash", "plus", "acid", "sodium", "calcium", "hydrochloride", "saline", "water", "oral", "solution", "sulfate"}

def normalized(text):
    return " ".join(re.findall(r"[a-z0-9]+", text.lower()))

def name_key(text):
    text = re.split(r"\b\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu)?\b", text, maxsplit=1, flags=re.I)[0]
    return normalized(FORMS.sub(" ", text)).strip()

@lru_cache(maxsize=1)
def medicine_names():
    names = set()
    def add(value):
        if isinstance(value, str):
            key = name_key(value)
            if len(key) >= 3 and key not in NON_NAMES:
                names.add(key)
    for filename, columns in [("medicine_dataset.csv", ["name", "substitute0", "substitute1", "substitute2", "substitute3", "substitute4"]), ("bangladesh_medicine_prices.csv", ["medicine_name", "generic_name"])]:
        path = DATA / filename
        if path.exists():
            with path.open(encoding="utf-8-sig", newline="") as stream:
                for row in csv.DictReader(stream):
                    for column in columns:
                        add(row.get(column))
    path = DATA / "pakistan_medicines_complete.json"
    if path.exists():
        records = json.loads(path.read_text(encoding="utf-8-sig"))
        for row in records.get("medicines", []) if isinstance(records, dict) else records:
            if row.get("isSynthetic"):
                continue
            for column in ["brandName", "genericName"]:
                add(row.get(column))
    return names

def classify(text, names):
    if HEADER.search(text):
        return None
    words = normalized(text).split()
    # Require complete tokens; never silently fuzzy-correct OCR into a drug.
    for start in range(len(words)):
        for end in range(min(len(words), start + 8), start, -1):
            if " ".join(words[start:end]) in names:
                return "catalog_name"
    match = PREFIX.match(text)
    if match and len(normalized(match.group(1))) >= 3:
        return "medicine_prefix"
    return None

def annotate_regions(regions, names=None):
    if names is None:
        names = medicine_names()
    for region in regions:
        reason = classify(region["text"], names)
        if reason is None:
            x1,y1,x2,y2 = region["bbox"]
            for other in regions:
                ox1,oy1,ox2,oy2 = other["bbox"]
                # Some detectors separate 'Tab' from its drug name.
                if normalized(other["text"]) in {"tab", "tablet", "cap", "capsule", "inj", "injection", "syp", "syrup"} and 0 <= x1-ox2 <= 2*max(y2-y1, oy2-oy1) and min(y2,oy2) > max(y1,oy1) and len(normalized(region["text"])) >= 3:
                    reason = "adjacent_medicine_prefix"
                    break
        region["is_candidate"] = reason is not None
        region["candidate_reason"] = reason
    return regions
