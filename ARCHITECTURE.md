# CureWise Architecture

## Runtime stack

CureWise is a React 18 JavaScript application built with Vite, Tailwind CSS,
and React Router. Firebase Authentication restores sessions. Cloud Firestore
stores profiles, imported medicine records, marketplace listings, requests,
rentals, saved items, reports, and moderation state. Firebase Storage stores
listing photos. Realtime Database provides participant-only chat.

## Source boundaries

- `src/app`: providers, routes, redirects, and route guards.
- `src/config`: browser-safe Firebase App, Auth, Firestore, Storage, and
  Realtime Database initialization.
- `src/features/auth`: account context, pages, and services.
- `src/features/medicines`: medicine domain functions, repositories, hooks,
  components, and pages.
- `src/features/marketplace`: constants, safety and validation rules,
  compatibility adapters, Firebase services, components, hooks, and pages.
- `src/features/messaging`: Realtime Database conversation list and chat UI.
- `src/features/admin`: medicine catalogue, marketplace moderation, and private
  report review.
- `src/features/home` and `src/features/patient`: landing and patient tools.
- `src/shared`: reusable UI, forms, layouts, hooks, constants, and utilities.

## Authentication and authorization

`AppProviders` installs the router, toast context, and authentication context.
The authentication context keeps the Firebase Auth user separate from the
Firestore profile. Protected routes wait for session restoration and enforce
admin role allowlists. Firestore, Storage, and Realtime Database rules perform
the actual ownership and participant checks; hiding a button is never treated
as authorization.

## Marketplace data flow

Creation starts with reusable validation. Medicine restrictions, expiry,
opened-package evidence, equipment rental fields, text limits, and image rules
are checked before a deterministic listing document is created. Images upload
to the owner/listing Storage path and their URLs are attached to the document.
Partial uploads are removed on failure.

Public marketplace queries are bounded and paginated. Only active, approved
listings are queried. Search uses normalized prefix keywords; secondary filters
apply to the current bounded result page. Owners query their own records and
can see pending or paused items. The adapter supplies defaults for legacy
exchange-shaped records without destructive migration.

Listing actions create deterministic saved/report/conversation records where
possible. Rental requests check existing blocking periods and maintain a
separate accepted-rental record. Realtime Database conversations use a stable
ID derived from both users and the listing/request, preventing duplicate chats.

## Medicine and import data flow

Medicine search performs bounded Firestore prefix queries across configured
sources. Informational alternatives come only from imported records and are not
medical recommendations. Local Node.js scripts stream CSV files, generate
deterministic IDs, batch merge writes, and save resumable progress. Firebase
Admin credentials never enter React or the browser bundle.

## Trusted-server boundary

The project has no Cloud Functions backend. Admin moderation is protected by
the Firestore admin-role rule, but automated moderation, trusted counters,
notification fan-out, and race-proof rental calendar locking require server
code. The UI labels untracked counters honestly and never claims payments,
deposits, medicine quality, or opened-medicine safety are guaranteed.
