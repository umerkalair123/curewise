# CureWise Architecture

## Runtime Stack

- **Frontend (`src/`)**: React 18, Vite 5, Tailwind CSS 3, React Router 6, Lucide React.
- **Cloud Services (`firebase.json`, `firestore.rules`, `database.rules.json`)**: Firebase Authentication (with enforced real email verification and password recovery), Cloud Firestore, and Firebase Realtime Database.
- **Local AI & OCR Server (`server/`)**: Python FastAPI + Uvicorn serving the custom-trained `TROCR-MED-07` handwritten medicine reader, EasyOCR local text detection, two-pass bounding-box localization (`gemini_crops.py`), and the policy-guarded Clinical Awareness Assistant (`awareness_routes.py`, `awareness_policy.py`).

## Directory Structure

- `src/app/` — App providers, routes (`AppRoutes.jsx`), and route/verification guards (`ProtectedRoute.jsx`).
- `src/config/` — Browser-safe Firebase App, Auth, Firestore, and Realtime Database initialization.
- `src/features/auth/` — Account context, signup, login, email verification (`VerifyEmail.jsx`), and password reset.
- `src/features/medicines/` — Medicine domain formatters/normalizers, Firestore repositories, search, details, alternatives, and OCR client service.
- `src/features/patient/` — Patient dashboard, prescription upload, WebRTC camera modal (`CameraCaptureModal.jsx`), crop reader (`MedicineCropReader.jsx`), AI awareness assistant, notifications, and profile.
- `src/features/exchange/` — pharmacy Stock & Shortages (own-catalogue alerts, same-formula sourcing), Distributor Requests and Supplier Catalogue. Pharmacy-to-pharmacy exchange was removed (stock moves only through licensed distributors).
- `src/features/admin/` — Admin dashboard, medicine management, pharmacy DRAP verification, procurement requests, user management, reports, and settings.
- `src/shared/` — Reusable UI primitives, layouts, constants, hooks, and validation utilities.
- `server/` — Active FastAPI OCR & awareness backend (`server/tests/` holds backend unit & smoke tests; `server/models/` holds `TROCR-MED-07` and `easyocr`).
- `data/` — Local CSV and JSON medicine source datasets (never bundled into the browser; imported via `scripts/data-import/`).
- `scripts/` — `start-prescription-ocr.ps1` launcher and `scripts/data-import/` Firestore batch importers.
- `docs/` — Architecture, OCR (`PRESCRIPTION_OCR.md`), and AI Assistant (`MEDICINE_ASSISTANT.md`) documentation.
- `archive/` — Reference-only training notebooks, one-off scrapers, backups, and legacy notes.
