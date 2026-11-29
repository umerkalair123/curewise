# CureWise

CureWise is a healthcare-awareness and community marketplace application built
with React 18, JavaScript, Vite, Tailwind CSS, React Router, and Firebase.

Connected features include Firebase authentication, Firestore medicine search,
medicine details, informational alternatives, a read-only medicine catalogue,
the Community Medical Marketplace, listing and request creation, equipment
rentals, saved listings, reporting, moderation, Storage-backed listing photos,
and Realtime Database chat. Prescription OCR, AI responses, and notifications
remain clearly labelled interface-only features.

## Prerequisites

- Node.js 20 LTS and npm
- A Firebase project with Authentication, Firestore, Storage, and Realtime
  Database enabled
- Firebase CLI for deploying rules and indexes
- A local Firebase service-account JSON only when running imports

## Install and run

Open PowerShell in the project directory:

```powershell
Set-Location C:\cwise
npm ci
```

Create the local environment file once:

```powershell
Copy-Item .env.example .env
```

In `.env`, replace the `VITE_FIREBASE_*` examples with the Firebase Web App
configuration from Firebase Console > Project settings > Your apps. Do not put
a service-account private key into any `VITE_*` variable.

Start the local application:

```powershell
npm run dev
```

Open the local URL printed by Vite, normally `http://127.0.0.1:5173`. Restart
the development server after changing `.env`.

## Firebase setup

In Firebase Console:

1. Enable Authentication > Sign-in method > Email/Password.
2. Create Cloud Firestore, Cloud Storage, and Realtime Database resources.
3. Add a Web App and copy its configuration into `.env`, including
   `VITE_FIREBASE_DATABASE_URL` from Realtime Database.
4. Add `localhost` to Authentication > Settings > Authorized domains if it is
   not already present.

Deploy the repository's least-privilege rules and required indexes:

```powershell
firebase login
firebase use curewise-11499
firebase deploy --only "firestore:rules,firestore:indexes,database,storage"
```

The rules keep imported medicine data browser-read-only, restrict marketplace
writes to authenticated owners, protect moderation fields, isolate rental
participants and reports, and limit chat to conversation participants. Public
signup always creates role `user`. Assign an admin role only through a trusted
administrative process by changing the matching `users/{uid}` document to role
`admin`.

## Community Marketplace

The marketplace is available after sign-in at `/marketplace`. It supports
moderated medicine donations/exchanges, medical equipment sale/rent/donation/
exchange, community requests, saved items, reports, rental status tracking, and
listing-linked chat. Opened medicines require additional evidence and safety
acknowledgements and always enter manual review. Medicine selling and rental are
disabled.

New listings are visible to their owner immediately and become public after an
admin approves them at `/admin/exchanges`. The deployed Firebase rules and
indexes are required before live marketplace reads or writes will work.

## Import credentials

Imports require a Firebase Admin service account. In Firebase Console, open
Project settings > Service accounts > Generate new private key. Keep the file
in the project root and set its exact local filename in `.env`, for example:

```dotenv
FIREBASE_SERVICE_ACCOUNT_PATH=./firebase-service-account.json
```

If Windows saved it as `firebase-service-account.json.json`, use that exact
name. Service-account files are ignored by Git and must never be committed,
uploaded to the frontend, or shared publicly.

## Dataset files

The local import sources are:

```text
data/medicine_dataset.csv
data/bangladesh_medicine_prices.csv
data/pakistan_medicines_complete.json
data/pakistan_medicines_10000_complete.json
```

React never loads these files. Node.js scripts transform their records and
write stable, merge-safe documents to the Firestore `medicines` collection.
See `data/README.md` for source-specific fields.

## Import commands

Run commands from `C:\cwise` after `npm ci` and environment setup. The 10K
Pakistani JSON importer is the primary `import:medicines` command. It uses
`PKM-*` IDs, batches of at most 400 writes, duplicate protection, and the
`IMPORT_START_ROW` setting for interrupted runs.

Test the Pakistani importer with 20 records:

```powershell
npm run import:medicines:test
```

Import all 10,000 Pakistani records:

```powershell
npm run import:medicines
```

Import only the 120 non-synthetic seed records:

```powershell
npm exec -- cross-env IMPORT_ONLY_REAL=true IMPORT_LIMIT=120 tsx scripts/importPakistanMedicines.ts
```

Resume from a known row, for example row 7,600:

```powershell
npm exec -- cross-env IMPORT_START_ROW=7600 IMPORT_LIMIT=2400 PAKISTAN_IMPORT_CONCURRENCY=1 PAKISTAN_FIRESTORE_BATCH_SIZE=400 tsx scripts/importPakistanMedicines.ts
```

The default `IMPORT_OVERWRITE=false` skips existing document IDs. Use
`IMPORT_OVERWRITE=true` only when retrying a known failed range or intentionally
updating those records:

```powershell
npm exec -- cross-env IMPORT_START_ROW=7600 IMPORT_LIMIT=2400 IMPORT_OVERWRITE=true PAKISTAN_IMPORT_CONCURRENCY=1 PAKISTAN_FIRESTORE_BATCH_SIZE=400 tsx scripts/importPakistanMedicines.ts
```

The older 120-record JSON importer remains available as `import:pakistan`.
The main CSV importer remains available as `import:medicines:csv`, with
`import:medicines:continue` and `import:medicines:full` for its resumable scan.

Test and import the Bangladesh CSV:

```powershell
npm run import:bangladesh:test
npm run import:bangladesh
```

Test and import all Pakistan JSON records:

```powershell
npm run import:pakistan:test
npm run import:pakistan
```

The CSV runner streams rows, prints progress while scanning to a resume row,
uses batches capped at 400 writes, skips invalid names, uses deterministic IDs,
and stores resumable progress. The 10K Pakistan importer preserves nested
properties and arrays, adds normalized search fields and server timestamps, and
never sends the JSON file to React. Test imports use the same Firestore
collection but are limited by `IMPORT_LIMIT`.

To override a setting for one PowerShell session:

```powershell
$env:IMPORT_CHUNK_SIZE="500"
$env:FIRESTORE_BATCH_SIZE="50"
npm run import:medicines:continue
```

If Firestore reports quota exhaustion, stop and continue after the quota resets
or after enabling a suitable billing plan. Rerunning is safe because document
IDs are stable and existing IDs are skipped unless overwrite is explicitly
enabled.

## Validation

Run the complete local quality gate:

```powershell
npm run validate
```

Equivalent individual commands are:

```powershell
npm run format:check
npm run lint
npm test
npm run build
```

Use `npm run format` to apply Prettier before re-running validation.

## Source layout

- `src/app`: providers, routes, guards, and route-level pages
- `src/config`: Firebase App, Authentication, Firestore, Storage, and Realtime
  Database initialization
- `src/features`: auth, medicines, marketplace, messaging, home, patient, admin
- `src/shared`: reusable UI, forms, layouts, hooks, constants, and utilities
- `scripts`: local Firebase Admin dataset imports
- `data`: ignored raw datasets plus dataset documentation

See `ARCHITECTURE.md`, `IMPLEMENTATION_STATUS.md`,
`MARKETPLACE_IMPLEMENTATION.md`, and `CLEANUP_REPORT.md` for technical
boundaries, current scope, deployment requirements, and cleanup details.
