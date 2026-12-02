# CureWise Implementation Status

## Connected functionality

- Firebase email/password signup, login, logout, password reset, session
  restoration, and Firestore user profiles.
- Firestore medicine autocomplete, search, details, uses, side effects,
  warnings, and informational alternatives.
- Read-only admin medicine catalogue and resumable medicine dataset imports.
- Community Marketplace search, filters, bounded loading, responsive cards,
  loading/empty/error states, and legacy exchange normalization.
- Medicine donation/exchange listings with expiry validation, photo evidence,
  opened-medicine acknowledgements, prohibited category checks, and manual
  moderation.
- Medical equipment sale, rent, donation, and exchange listings.
- Listing details, owner controls, saved listings, private reports, admin
  approval/rejection, and community medicine/equipment requests.
- Rental date/cost calculation, overlap checks, participant-only records, and
  handover/return status controls.
- Storage-backed listing photos and Realtime Database listing-linked chat.

## Deliberately not connected

- Prescription OCR processing
- AI-generated medicine responses
- Push/email notifications
- Automatic payment or deposit processing
- Automated moderation and trusted marketplace counters
- General user administration and system-setting writes

These areas show honest unavailable states. They contain no fabricated data,
scores, messages, medical recommendations, payment guarantees, or safety
claims.

## Safety and privacy boundaries

- Medicine selling and rental are disabled.
- Opened medicines cannot be injectable, controlled, narcotic, sedative,
  compounded, cold-chain, damaged, expired, unidentified, or otherwise matched
  by the configurable prohibited rules.
- Opened listings require four evidence photos, opening/storage/remaining
  details, all acknowledgements, more than 30 days until expiry, and admin
  review. They never receive a medical-safety badge.
- Public owner snapshots contain display name, city, optional photo, membership
  date, and identity status only. Email, phone, UID, exact address, and private
  account data are not rendered.
- Reports are private to admins. Chat is limited to conversation participants.
- CureWise does not recommend medicines for a user or guarantee listings,
  deposits, payments, storage, authenticity, or medical suitability.

## Deployment status

Rules and indexes are updated locally. Deploy them to the selected Firebase
project before testing live marketplace writes. See
`MARKETPLACE_IMPLEMENTATION.md` for collections, indexes, routes, commands, and
remaining trusted-server limitations.
