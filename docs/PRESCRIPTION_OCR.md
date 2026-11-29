# MED07 prescription reader

The active upload flow is Gemini crop localization followed by the original MED07 reader. Gemini supplies coordinates only; no Gemini transcription or catalogue correction is substituted for the MED07 reading.

## Run locally

Keep `npm run ocr` running in one terminal and `npm run dev` in another. Upload a prescription and choose Extract Medicine Names. The uploaded image is sent to Google for cropping. The API key stays on the backend. Server configuration supports GEMINI_API_KEY and GEMINI_CROP_MODEL; the current configured/default crop model is gemini-3.5-flash-lite.

MED07 files are in server/models/TROCR-MED-07/best, excluded from Git. The original weights have SHA256 0d8be0f9c5cdb3022027a408613aa7e278d05cb0a460262efb9988269b22c4b6. No training or weight changes are performed. CUREWISE_MED07_DIR can override the path.

## Crop protection

Gemini first locates complete names, then receives the original image and draft coordinates again to check missing words, salts, suffixes, and first/last characters. The server adds margins based on crop text height and expands through connected strokes crossing crop boundaries. Paper rules and other text rows are filtered heuristically. A potential photo-edge or crop-edge cut is flagged. These are best-effort checks: disconnected omitted words, unusual backgrounds, and incorrect Gemini regions can still be missed.

Every result includes the actual crop sent to MED07. Check or redraw medicine crops opens a manual editor. Select or draw a larger region around the entire name, then read it again. Model output stays editable and requires explicit review before searching.

## Runtime and limits

The handoff's grayscale/autocontrast preprocessing and decoder start token 2 are preserved. CUDA is used when available, otherwise local CPU inference is supported. CPU generation uses KV caching for speed; parity with the original CUDA run has not been established. The local cold-start single generated-word check took about 34 seconds. Long prescriptions may take several minutes.

Uploads are limited to 8 MB and 24 megapixels, EXIF-corrected and resized to a maximum of 1800 pixels before coordinates/cropping. Up to 20 medicine regions are processed. Images and predictions are not persisted. Crop coordinates refer to the resized, orientation-corrected image. Error responses never silently replace MED07 with Gemini.

The prior TrOCR-small experiment and direct-Gemini endpoints remain as inactive development code. The current UI calls /api/prescriptions/med07-read. Static Firebase hosting needs a separately deployed, authenticated backend; the current service binds only to localhost.

## Verification

Original model weights were extracted with a matching checksum. Backend checks cover crop expansion, neighboring rows, photo-edge warnings, malformed coordinates, second-pass correction, MED07-only output provenance and empty detections. Five frontend tests and a production build passed. Actual MED07 inference read a generated Paracetamol crop. These checks establish execution behavior, not independent handwriting accuracy. The bundled development metrics are not a new real-prescription benchmark.

The running HTTP service was also tested end to end on a generated two-medicine image. Gemini performed the completeness pass; both expected text bounds were completely covered by the final crops. Raw MED07 predictions were Erythromycin ethylsuccinate and Paracetamol. The call took 20.4 seconds on CPU. This printed-text integration check does not certify handwritten accuracy or guarantee crop completeness on other images. See server/verification_med07.json.
