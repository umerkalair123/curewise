"""Dependency-light text-line segmentation for handwritten and printed prescriptions.

Pure NumPy + Pillow, so it works without OpenCV. Steps:
1. Flatten uneven phone-camera lighting by dividing out an estimated paper background.
2. Binarize ink with Otsu's threshold (clamped so faint ballpoint ink survives).
3. Remove long printed rules / table borders that would glue text lines together.
4. Smear ink horizontally so the letters of a word join into one blob.
5. Label blobs (run-length union-find), split blobs where touching handwritten
   lines were joined, then merge same-line fragments into full text lines.

The result is a list of line boxes in reading order. It localizes text only; the
reading itself is done downstream (Gemini), so a missed or extra line costs a
crop, not a wrong medicine name.
"""
import numpy as np
from PIL import Image, ImageFilter

WORK_MAX_SIDE = 1200


def prepare_gray(pil_image, work_max=WORK_MAX_SIDE):
    gray = pil_image.convert("L")
    scale = min(1.0, work_max / max(gray.size))
    if scale < 1.0:
        gray = gray.resize(
            (max(1, round(gray.width * scale)), max(1, round(gray.height * scale))),
            Image.BILINEAR,
        )
    return gray, scale


def ink_darkness(gray):
    """0..1 darkness relative to the local paper colour (removes shadows/gradients)."""
    width, height = gray.size
    small = gray.resize((max(1, width // 4), max(1, height // 4)), Image.BILINEAR)
    small = small.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(4))
    background = np.asarray(small.resize((width, height), Image.BILINEAR), dtype=np.float32)
    values = np.asarray(gray, dtype=np.float32)
    return np.clip(1.0 - values / np.maximum(background, 1.0), 0.0, 1.0)


def otsu_threshold(values, bins=128):
    hist, edges = np.histogram(values, bins=bins, range=(0.0, 1.0))
    hist = hist.astype(np.float64)
    centers = (edges[:-1] + edges[1:]) / 2
    w0 = np.cumsum(hist)
    w1 = w0[-1] - w0
    m0 = np.cumsum(hist * centers)
    with np.errstate(divide="ignore", invalid="ignore"):
        mu0 = m0 / w0
        mu1 = (m0[-1] - m0) / w1
        between = w0 * w1 * (mu0 - mu1) ** 2
    between = np.nan_to_num(between, nan=-1.0)
    return float(edges[int(np.argmax(between)) + 1])


def binarize(gray):
    darkness = ink_darkness(gray)
    threshold = min(0.40, max(0.12, otsu_threshold(darkness)))
    return darkness > threshold


def long_run_mask(mask, length):
    """True where an ink pixel belongs to a horizontal run of >= `length` pixels."""
    height, width = mask.shape
    if length < 2 or length > width:
        return np.zeros_like(mask)
    cs = np.zeros((height, width + 1), dtype=np.int32)
    cs[:, 1:] = np.cumsum(mask, axis=1, dtype=np.int32)
    full = (cs[:, length:] - cs[:, :-length]) == length
    starts = full.shape[1]
    fc = np.zeros((height, starts + 1), dtype=np.int32)
    fc[:, 1:] = np.cumsum(full, axis=1, dtype=np.int32)
    x = np.arange(width)
    lo = np.clip(x - length + 1, 0, starts)
    hi = np.clip(x + 1, 0, starts)
    return ((fc[:, hi] - fc[:, lo]) > 0) & mask


def remove_rules(mask):
    """Drop long printed rules (letterhead lines, table borders, page edges)."""
    height, width = mask.shape
    # A small vertical dilation keeps slightly tilted rules continuous.
    tolerant = mask.copy()
    tolerant[1:] |= mask[:-1]
    tolerant[:-1] |= mask[1:]
    horizontal = long_run_mask(tolerant, max(40, width // 5)) & mask
    tolerant_v = mask.copy()
    tolerant_v[:, 1:] |= mask[:, :-1]
    tolerant_v[:, :-1] |= mask[:, 1:]
    vertical = long_run_mask(tolerant_v.T, max(40, height // 6)).T & mask
    return mask & ~horizontal & ~vertical


def smear_rows(mask, gap):
    """Run-length smoothing: fill background gaps of <= gap pixels between ink on a row."""
    if gap <= 0:
        return mask
    width = mask.shape[1]
    idx = np.arange(width, dtype=np.int32)
    prev = np.maximum.accumulate(np.where(mask, idx, -(10**6)), axis=1)
    nxt = np.minimum.accumulate(np.where(mask, idx, 10**6)[:, ::-1], axis=1)[:, ::-1]
    return mask | ((nxt - prev) <= gap)


def label_boxes(mask):
    """8-connected components via row runs + union-find. Returns int array [x1,y1,x2,y2,ink]."""
    height, width = mask.shape
    padded = np.zeros((height, width + 2), dtype=np.int8)
    padded[:, 1:-1] = mask
    diff = np.diff(padded, axis=1)
    rows, starts = np.nonzero(diff == 1)
    _, ends = np.nonzero(diff == -1)
    count = len(rows)
    if count == 0:
        return np.zeros((0, 5), dtype=np.int64)

    parent = list(range(count))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    bounds = np.searchsorted(rows, np.arange(height + 1)).tolist()
    s = starts.tolist()
    e = ends.tolist()
    for r in range(height - 1):
        i, i_end = bounds[r], bounds[r + 1]
        j, j_end = bounds[r + 1], bounds[r + 2]
        while i < i_end and j < j_end:
            if s[i] <= e[j] and s[j] <= e[i]:
                ri, rj = find(i), find(j)
                if ri != rj:
                    parent[rj] = ri
            if e[i] < e[j]:
                i += 1
            else:
                j += 1

    roots = np.fromiter((find(i) for i in range(count)), dtype=np.int64, count=count)
    _, labels = np.unique(roots, return_inverse=True)
    n = int(labels.max()) + 1
    x1 = np.full(n, width, dtype=np.int64)
    y1 = np.full(n, height, dtype=np.int64)
    x2 = np.zeros(n, dtype=np.int64)
    y2 = np.zeros(n, dtype=np.int64)
    ink = np.zeros(n, dtype=np.int64)
    np.minimum.at(x1, labels, starts)
    np.maximum.at(x2, labels, ends)
    np.minimum.at(y1, labels, rows)
    np.maximum.at(y2, labels, rows + 1)
    np.add.at(ink, labels, ends - starts)
    return np.stack([x1, y1, x2, y2, ink], axis=1)


def _tight(ink, x1, y1, x2, y2):
    band = ink[y1:y2, x1:x2]
    cols = np.nonzero(band.any(axis=0))[0]
    rows = np.nonzero(band.any(axis=1))[0]
    if cols.size == 0 or rows.size == 0:
        return None
    return [x1 + int(cols[0]), y1 + int(rows[0]), x1 + int(cols[-1]) + 1, y1 + int(rows[-1]) + 1]


def split_tall(box, ink, line_height):
    """Cut a blob that spans several touching lines at the emptiest rows."""
    x1, y1, x2, y2 = box
    height = y2 - y1
    pieces = int(round(height / line_height))
    if pieces < 2:
        return [box]
    profile = ink[y1:y2, x1:x2].sum(axis=1).astype(np.float64)
    k = max(1, int(line_height * 0.12))
    profile = np.convolve(profile, np.ones(2 * k + 1) / (2 * k + 1), mode="same")
    step = height / pieces
    cuts = []
    for i in range(1, pieces):
        center = int(round(i * step))
        half = max(1, int(step * 0.35))
        lo, hi = max(1, center - half), min(height - 1, center + half)
        if hi > lo:
            cuts.append(lo + int(np.argmin(profile[lo:hi])))
    result = []
    for a, b in zip([0] + cuts, cuts + [height]):
        if b - a < max(3, 0.3 * line_height):
            continue
        tight = _tight(ink, x1, y1 + a, x2, y1 + b)
        if tight:
            result.append(tight)
    return result or [box]


def merge_lines(boxes, line_height):
    """Join fragments that sit on the same text line with a word-sized gap between them."""
    boxes = [list(b) for b in sorted(boxes, key=lambda b: b[0])]
    max_gap = 2.2 * line_height
    max_height = 2.0 * line_height
    changed = True
    while changed:
        changed = False
        merged = []
        for box in boxes:
            for target in merged:
                overlap = min(box[3], target[3]) - max(box[1], target[1])
                min_h = min(box[3] - box[1], target[3] - target[1])
                gap = max(box[0], target[0]) - min(box[2], target[2])
                union_h = max(box[3], target[3]) - min(box[1], target[1])
                if overlap >= 0.45 * min_h and gap <= max_gap and union_h <= max_height:
                    target[0] = min(target[0], box[0])
                    target[1] = min(target[1], box[1])
                    target[2] = max(target[2], box[2])
                    target[3] = max(target[3], box[3])
                    changed = True
                    break
            else:
                merged.append(box)
        boxes = merged
    return boxes


def reading_order(boxes, line_height):
    ordered = sorted(boxes, key=lambda b: (b[1] + b[3]) / 2)
    rows = []
    for box in ordered:
        center = (box[1] + box[3]) / 2
        if rows and abs(center - rows[-1]["center"]) <= 0.55 * line_height:
            rows[-1]["boxes"].append(box)
            row_boxes = rows[-1]["boxes"]
            rows[-1]["center"] = sum((b[1] + b[3]) / 2 for b in row_boxes) / len(row_boxes)
        else:
            rows.append({"center": center, "boxes": [box]})
    return [box for row in rows for box in sorted(row["boxes"], key=lambda b: b[0])]


def segment_lines(pil_image):
    """Return {'lines': [[x1,y1,x2,y2], ...] in original pixels, 'line_height': px}."""
    gray, scale = prepare_gray(pil_image)
    work_w, work_h = gray.size
    ink = remove_rules(binarize(gray))

    # Close tiny breaks inside strokes, then join letters into word blobs.
    closed = ink.copy()
    closed[1:] |= ink[:-1]
    closed = smear_rows(closed, max(4, round(work_w * 0.008)))
    blobs = label_boxes(closed)

    keep = []
    for x1, y1, x2, y2, count in blobs.tolist():
        w, h = x2 - x1, y2 - y1
        if h < 4 or count < 12 or (w < 5 and h < 8):
            continue
        if h > 0.4 * work_h or w > 0.97 * work_w:
            continue  # page edges, shadows, photos
        keep.append([x1, y1, x2, y2])

    word_heights = [b[3] - b[1] for b in keep if (b[2] - b[0]) >= 0.8 * (b[3] - b[1]) and b[3] - b[1] >= 5]
    line_height = float(np.median(word_heights)) if word_heights else max(12.0, work_h / 60)

    split = []
    for box in keep:
        if box[3] - box[1] > 1.8 * line_height:
            split.extend(split_tall(box, ink, line_height))
        else:
            split.append(box)

    lines = merge_lines(split, line_height)
    lines = [
        b for b in lines
        if (b[3] - b[1]) >= 0.35 * line_height and (b[2] - b[0]) >= max(10, 0.9 * line_height)
    ]
    lines = reading_order(lines, line_height)

    inv = 1.0 / scale
    full_w, full_h = pil_image.size
    result = []
    for x1, y1, x2, y2 in lines:
        h = (y2 - y1) * inv
        pad_x, pad_y = max(3, h * 0.25), max(2, h * 0.18)
        result.append([
            max(0, int(x1 * inv - pad_x)),
            max(0, int(y1 * inv - pad_y)),
            min(full_w, int(round(x2 * inv + pad_x))),
            min(full_h, int(round(y2 * inv + pad_y))),
        ])
    return {"lines": result, "line_height": line_height * inv}
