# Prescription reader (OCR + Gemini)

The upload page calls `POST /api/prescriptions/ocr-gemini-read` on the local OCR server (`npm run ocr`, port 8000). The image is EXIF-corrected and resized to at most 1800 px before processing.

## Pipeline

1. **Line localization (local, about 200 ms).** `server/ocr_lines.py` uses only NumPy and Pillow, so OpenCV is not required. It divides out the paper background to remove phone-camera shadows, then binarizes the ink with a clamped Otsu threshold. Long printed rules and borders are removed before letters are smeared into word blobs. Blobs that span several touching handwritten lines are split at the emptiest rows. Fragments on the same line are merged, and the lines are returned in reading order.
2. **Gemini read.** The whole page goes to Gemini at up to 1600 px (`GEMINI_OCR_IMAGE_MAX`). The prompt explains South Asian prescription conventions: Tab/Cap/Syp prefixes, `1+0+1`, OD/BD/TDS/HS/SOS/AC/PC, and `x 5/7` or `x 2/52` durations. It also tells the model to skip vitals, letterheads and advice lines. For each medicine Gemini returns:
   - the raw line as written
   - the corrected name, strength, form and generic formula
   - the decoded dosing and duration
   - awareness text
   - `high`/`medium`/`low` confidence and alternative readings
   - the line box (`box_2d`)
3. **Zoomed re-read.** Up to six `low`/`medium` lines are cropped from the full-resolution image, upscaled, and read again in one batched call (`GEMINI_OCR_REFINE`). A new reading replaces the first one only when it is at least as confident. The first reading stays available as an alternative. If this pass fails, the first-pass results are kept.
4. **Snapping and crops.** Each Gemini box is snapped to the detected ink lines. The vertical extent comes from the local lines and the horizontal extent comes from Gemini. This keeps margin notes on the same row, such as BP, out of the crop. The annotated preview numbers every medicine line to match its result card.

## Learning from reviews

When a patient ticks "I checked this name", the page posts the AI reading, the confirmed name, the raw line and the line crop to `POST /api/prescriptions/feedback`. `server/ocr_feedback.py` then does three things:

- It appends the review to `server/training_data/corrections.jsonl`. This folder is ignored by Git.
- It saves the crop and the confirmed name as a Hugging Face `imagefolder` dataset (`training_data/crops/*.jpg` + `metadata.jsonl`). The dataset can be used to evaluate or fine-tune a handwriting OCR model. `text` is the reviewer-confirmed name. `line_text` is the unverified full-line transcription.
- It builds a lexicon that improves later reads straight away:
  - Confirmed spellings and known misreadings are added to the Gemini prompt.
  - A reading that reviewers consistently corrected (60% or more agreement) is auto-corrected and labelled in the UI.
  - Similar confirmed names are offered as suggestions.

`GET /api/prescriptions/feedback/stats` reports how many reviews and labeled crops exist. Set `CUREWISE_OCR_FEEDBACK=off` to disable collection. The data stays on the machine that runs the OCR server.

## Patient flow and history

Results show each line's crop, how it was written, a confidence badge, alternative readings, the decoded dosing, and whether the name exists in the CureWise medicine database. Search, AI chat, consultation and saving to the profile still require explicit confirmation of the name.

Each scan is saved for signed-in patients (role `user`) in the encrypted prescription history (`users/{uid}/prescriptionHistory`). The record keeps the summary, a small annotated thumbnail, the medicines, what the patient confirmed, and which follow-ups they took: searched, asked AI, pharmacy consult, saved. Medicine searches from any source go to `users/{uid}/searchHistory` with a count and a source (search page, prescription or history).

Records are encrypted in the browser with AES-256-GCM and mirrored in localStorage, which also covers sandbox mode. Firestore rules allow access only to the owner. History appears below the reader and on the Profile page. A saved scan can be reopened with `/upload-prescription?scan=<id>`.

## Limits

Gemini does the reading. The local stage only localizes lines, so a missed line costs a crop, not a wrong name. Readings of very poor handwriting can still be wrong, which is why every name needs confirmation. The verification below used a synthetic Segoe Script sheet, not real prescriptions, so it does not measure real-world handwriting accuracy.

The older MED07 crop path ("Check or redraw medicine crops") still needs `opencv-python`, `easyocr`, `transformers` and the MED07 weights in `server/models`. None of these are present in the current `server/.venv`.
