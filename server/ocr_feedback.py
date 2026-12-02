"""Reviewer feedback loop for the prescription reader.

When a patient confirms or corrects a medicine name read from a prescription, the
frontend posts (AI reading, confirmed name, raw line text, line crop) here. This module:

* appends every review to ``training_data/corrections.jsonl`` (audit log),
* stores the line crop with its confirmed name as a Hugging Face ``imagefolder``
  dataset (``training_data/crops/*.jpg`` + ``crops/metadata.jsonl``) that can be used
  to fine-tune or evaluate a handwriting OCR model,
* builds a learned lexicon (confirmed spellings and recurring misreadings) that is
  fed back to Gemini as reading hints and used to auto-correct repeat misreadings.

Data stays on the local OCR server. Set CUREWISE_OCR_FEEDBACK=off to disable it,
or CUREWISE_OCR_FEEDBACK_DIR to store it elsewhere.
"""
import base64
import binascii
import difflib
import hashlib
import io
import json
import os
import re
import time
from collections import Counter, defaultdict
from pathlib import Path
from threading import Lock

from PIL import Image, UnidentifiedImageError

_lock = Lock()
_cache = {"key": None, "lexicon": None}
_DATA_URL = re.compile(r"data:image/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\s]+)")


def feedback_enabled():
    return os.environ.get("CUREWISE_OCR_FEEDBACK", "on").strip().lower() not in {"0", "off", "false", "no"}


def data_dir():
    configured = os.environ.get("CUREWISE_OCR_FEEDBACK_DIR")
    return Path(configured) if configured else Path(__file__).parent / "training_data"


def normalize(text):
    """Spacing/punctuation-insensitive key: 'Vertin 16 mg' and 'vertin-16mg' match."""
    return "".join(re.findall(r"[a-z0-9]+", str(text or "").lower()))


def _clean(text, limit):
    return " ".join(str(text or "").split())[:limit]


def _decode_crop(data_url):
    if not data_url:
        return None
    match = _DATA_URL.fullmatch(data_url.strip())
    if not match:
        raise ValueError("Crop must be a base64 image data URL.")
    try:
        raw = base64.b64decode(match.group(1), validate=False)
        image = Image.open(io.BytesIO(raw))
        if image.width * image.height > 4_000_000:
            raise ValueError("Crop is too large.")
        image.load()
    except (binascii.Error, UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise ValueError("Crop is not a readable image.") from None
    return image.convert("RGB")


def record_feedback(original, corrected, raw_text="", crop=None):
    corrected = _clean(corrected, 160)
    original = _clean(original, 160)
    raw_text = _clean(raw_text, 400)
    if len(normalize(corrected)) < 2:
        raise ValueError("Enter the confirmed medicine name.")
    image = _decode_crop(crop)
    entry = {
        "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "original": original,
        "corrected": corrected,
        "changed": bool(original) and normalize(original) != normalize(corrected),
        "raw_text": raw_text,
        "image": None,
    }
    root = data_dir()
    with _lock:
        root.mkdir(parents=True, exist_ok=True)
        if image is not None:
            crops = root / "crops"
            crops.mkdir(exist_ok=True)
            buffer = io.BytesIO()
            image.save(buffer, format="JPEG", quality=92)
            payload = buffer.getvalue()
            name = hashlib.sha256(payload).hexdigest()[:24] + ".jpg"
            path = crops / name
            if not path.exists():
                path.write_bytes(payload)
                with (crops / "metadata.jsonl").open("a", encoding="utf-8") as stream:
                    stream.write(
                        json.dumps({"file_name": name, "text": corrected, "line_text": raw_text}, ensure_ascii=False)
                        + "\n"
                    )
            entry["image"] = f"crops/{name}"
        with (root / "corrections.jsonl").open("a", encoding="utf-8") as stream:
            stream.write(json.dumps(entry, ensure_ascii=False) + "\n")
        _cache["key"] = None
    return entry


def _entries():
    path = data_dir() / "corrections.jsonl"
    try:
        stat = path.stat()
    except FileNotFoundError:
        return []
    with path.open(encoding="utf-8") as stream:
        rows = []
        for line in stream:
            try:
                row = json.loads(line)
            except ValueError:
                continue
            if isinstance(row, dict) and isinstance(row.get("corrected"), str):
                rows.append(row)
    return rows, (str(path), stat.st_mtime_ns, stat.st_size)


def lexicon():
    """{'confirmed': {norm: (display, count)}, 'fixes': {norm_original: Counter(display)}, 'stats': {...}}"""
    loaded = _entries()
    if not loaded:
        return {
            "confirmed": {},
            "fixes": {},
            "fix_display": {},
            "stats": {"reviews": 0, "corrections": 0, "labeled_crops": 0, "vocabulary": 0},
        }
    rows, key = loaded
    if _cache["key"] == key:
        return _cache["lexicon"]
    confirmed_counts = Counter()
    display = {}
    fixes = defaultdict(Counter)
    fix_display = {}
    labeled = 0
    for row in rows:
        corrected = _clean(row["corrected"], 160)
        norm = normalize(corrected)
        if len(norm) < 2:
            continue
        confirmed_counts[norm] += 1
        display[norm] = corrected
        original_key = normalize(row.get("original"))
        if row.get("changed") and original_key:
            fixes[original_key][corrected] += 1
            fix_display[original_key] = _clean(row["original"], 160)
        if row.get("image"):
            labeled += 1
    result = {
        "confirmed": {norm: (display[norm], count) for norm, count in confirmed_counts.items()},
        "fixes": dict(fixes),
        "fix_display": fix_display,
        "stats": {
            "reviews": len(rows),
            "corrections": sum(1 for row in rows if row.get("changed")),
            "labeled_crops": labeled,
            "vocabulary": len(confirmed_counts),
        },
    }
    _cache.update(key=key, lexicon=result)
    return result


def reading_hints(max_names=60, max_fixes=25):
    """Confirmed spellings and known misreadings to show Gemini before it reads a page."""
    lex = lexicon()
    names = [d for d, _ in sorted(lex["confirmed"].values(), key=lambda item: -item[1])][:max_names]
    fixes = []
    for original, counter in lex["fixes"].items():
        corrected, count = counter.most_common(1)[0]
        fixes.append((count, lex["fix_display"].get(original, original), corrected))
    fixes.sort(key=lambda item: -item[0])
    return names, [(original, corrected) for _, original, corrected in fixes[:max_fixes]]


def learned_correction(name):
    """Corrected spelling when reviewers consistently fixed this exact reading before."""
    counter = lexicon()["fixes"].get(normalize(name))
    if not counter:
        return None
    corrected, count = counter.most_common(1)[0]
    if count / sum(counter.values()) < 0.6:
        return None
    return corrected if normalize(corrected) != normalize(name) else None


def similar_confirmed(name, limit=3, cutoff=0.72):
    lex = lexicon()["confirmed"]
    norm = normalize(name)
    if not norm or not lex:
        return []
    matches = difflib.get_close_matches(norm, list(lex.keys()), n=limit + 1, cutoff=cutoff)
    return [lex[m][0] for m in matches if m != norm][:limit]


def stats():
    return {"enabled": feedback_enabled(), **lexicon()["stats"]}
