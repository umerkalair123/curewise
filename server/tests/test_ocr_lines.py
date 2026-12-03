import unittest

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from server.ocr_lines import label_boxes, long_run_mask, segment_lines


def font(size):
    try:
        return ImageFont.load_default(size=size)
    except TypeError:  # Pillow < 10.1
        return ImageFont.load_default()


def coverage(truth, box):
    ix = max(0, min(truth[2], box[2]) - max(truth[0], box[0]))
    iy = max(0, min(truth[3], box[3]) - max(truth[1], box[1]))
    return ix * iy / ((truth[2] - truth[0]) * (truth[3] - truth[1]))


class LineSegmentationTests(unittest.TestCase):
    def test_finds_each_prescription_line_despite_rule_and_shadow(self):
        image = Image.new("RGB", (1100, 900), "white")
        draw = ImageDraw.Draw(image)
        draw.text((40, 30), "CITY CLINIC  Dr. A. Khan", font=font(30), fill="black")
        draw.line((20, 90, 1080, 90), fill="black", width=4)
        texts = ["1) Tab Vertin 16 1+1+1 x 10d", "2) Tab Motilium 10 1+0+1", "3) Cap Risek 20 od AC"]
        truths = []
        for i, text in enumerate(texts):
            xy = (240, 180 + i * 110)
            draw.text(xy, text, font=font(40), fill=(20, 20, 80))
            truths.append(draw.textbbox(xy, text, font=font(40)))
        shaded = np.asarray(image).astype(np.float32) * np.linspace(1.0, 0.6, 1100)[None, :, None]
        image = Image.fromarray(shaded.clip(0, 255).astype(np.uint8))

        lines = segment_lines(image)["lines"]

        for truth in truths:
            self.assertGreater(max(coverage(truth, box) for box in lines), 0.95)
        # The letterhead rule must not glue the header to the first medicine line.
        medicine_boxes = [max(lines, key=lambda b: coverage(t, b)) for t in truths]
        self.assertTrue(all(box[1] > 100 for box in medicine_boxes))
        self.assertEqual(len({tuple(b) for b in medicine_boxes}), 3)

    def test_touching_lines_are_split(self):
        image = Image.new("RGB", (900, 400), "white")
        draw = ImageDraw.Draw(image)
        for i in range(4):
            draw.text((40, 40 + i * 44), "Tab Augmentin 625 bd x5d", font=font(44), fill="black")
        lines = segment_lines(image)["lines"]
        self.assertEqual(len(lines), 4)

    def test_blank_page_has_no_lines(self):
        self.assertEqual(segment_lines(Image.new("RGB", (600, 800), "white"))["lines"], [])

    def test_long_run_mask_marks_only_long_runs(self):
        mask = np.zeros((3, 30), dtype=bool)
        mask[0, 2:25] = True
        mask[1, 2:6] = True
        runs = long_run_mask(mask, 10)
        self.assertTrue(runs[0, 2:25].all())
        self.assertFalse(runs[1].any())

    def test_label_boxes_uses_eight_connectivity(self):
        mask = np.zeros((4, 6), dtype=bool)
        mask[0, 0] = mask[1, 1] = True  # diagonal neighbours -> one component
        mask[3, 4:6] = True
        boxes = sorted(label_boxes(mask).tolist())
        self.assertEqual(boxes, [[0, 0, 2, 2, 2], [4, 3, 6, 4, 2]])


if __name__ == "__main__":
    unittest.main()
