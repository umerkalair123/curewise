# CureWise

CureWise is a smart medicine awareness, handwritten prescription OCR, and peer-to-peer pharmacy stock exchange platform built with **React 18, Vite, Tailwind CSS, Firebase**, and a **Python FastAPI + PyTorch (`TROCR-MED-07`)** backend.

> **Safety Notice:** CureWise provides medicine awareness only. It does not diagnose conditions, prescribe medicines, recommend dosages, or process financial sales/commissions. Always confirm medicine decisions with a qualified doctor or pharmacist.

## Core Features

1. **Real Email Verification & Role-Based Auth** — General User, Pharmacy (with DRAP license verification), and Admin roles backed by real Gmail/email verification and password recovery.
2. **Medicine Search & Bio-Equivalent Alternatives** — Bounded Firestore search across imported Pakistani and regional medicine records with composition-based generic matching.
3. **Handwritten Prescription OCR & WebRTC Camera** — Live camera capture or photo upload decoded by `TROCR-MED-07` with crop completeness checks and mandatory human review.
4. **Policy-Guarded Clinical AI Assistant** — Answers general medicine questions strictly from verified NHS-sourced monographs while blocking diagnosis, dosing, and emergency queries.
5. **3-Column Pharmacy Stock Exchange** — Non-transactional B2B branch management, real-time chat, and CSV stock catalogue sharing.
6. **Admin Governance Portal** — Pharmacy DRAP verification, medicine catalogue oversight, procurement tracking, and user management.

## Running Locally

Open **two PowerShell terminals** in `d:\Fyp\cwise\cwise`:

### Terminal 1 — Start the AI / OCR Backend (`127.0.0.1:8000`)
```powershell
npm run ocr
```

### Terminal 2 — Start the Web Frontend (`127.0.0.1:5173`)
```powershell
npm run dev
```

## Project Layout

```text
cwise/
├── src/                  React frontend (features: auth, medicines, patient, exchange, admin)
├── server/               FastAPI OCR & AI backend + TROCR-MED-07 & EasyOCR models
│   └── tests/            Backend unit & pipeline tests
├── data/                 Source CSV & JSON medicine datasets
├── scripts/
│   ├── start-prescription-ocr.ps1
│   └── data-import/      Firestore batch import & duplicate-audit scripts
├── docs/                 ARCHITECTURE.md, PRESCRIPTION_OCR.md, MEDICINE_ASSISTANT.md
└── archive/              Training notebooks, one-off scrapers, backups & legacy docs
```

## Testing & Build

```powershell
npm test          # Run Vitest frontend test suite
npm run build     # Build production bundle into dist/
```
