# CureWise Medicine Exchange

The protected CureWise marketplace supports medicine offers, medicine
requests, and medical equipment in one shared feed. Medicine offers keep the
simple Give for Free, Exchange, or Sell workflow. Exchange posts do not ask for
another medicine or calculate values; users discuss details through chat.

## Routes

- `/marketplace`: active offers, requests, equipment, search, and filters.
- `/marketplace/create`: post a medicine offer.
- `/marketplace/request`: request a medicine.
- `/marketplace/equipment/post`: post medical equipment.
- `/marketplace/listing/:listingId`: listing details, chat, and matches.
- `/marketplace/my-listings`: owner status, edit, and delete controls.
- `/messages` and `/messages/:conversationId`: listing-linked chat.
- `/notifications`: marketplace and message notifications.
- Equivalent `/medicine-exchange/*` URLs remain available as aliases.

## Firebase Data

The existing Firestore `exchangeListings` collection is reused as the unified
marketplace collection. New documents use `postCategory` values
`medicine_offer`, `medicine_request`, or `equipment`, normalized names and
locations, category-specific fields, an owner ID, status, and server
timestamps. The compatibility formatter continues to display older medicine
documents without deleting or migrating them destructively.

Owner profiles are resolved from `users`. Notifications use `notifications`,
and reports use `listingReports`. Realtime Database chat continues to use:

```text
marketplaceConversations/{conversationId}
userConversations/{userId}/{conversationId}
```

Conversation IDs are deterministic for the two users and listing, preventing
duplicate conversations. Listing context is stored with each conversation.

## Listings

- Medicine offers require a future expiry date and support sealed or opened /
  partially used conditions. Price is stored only for Sell.
- Medicine requests require a medicine name, quantity, and location. They do
  not store offer, condition, expiry, or price fields.
- Equipment supports Free, Exchange, Sell, and Rent. Rental price and period
  are stored only for Rent.
- Active posts appear publicly to authenticated users. Paused and completed
  posts stay in the owner's My Listings view.
- Lightweight medicine matching compares normalized names, active status,
  expiry, and location ordering. It never approves a transaction.

## Images

Images are optional. JPG, PNG, and WebP files up to 5 MB are stored under:

```text
marketplace/{ownerId}/{listingId}/{uniqueFileName}
```

The listing stores both `imageUrl` and `imagePath`. Replacing or deleting a
listing also removes its previous image. Legacy storage paths remain readable
for existing posts.

## Security

- Firestore rules validate category-specific listing fields and owner IDs.
- Only owners can update or delete their posts, and ownership is immutable.
- Notifications are readable and updateable only by their recipient.
- Realtime Database rules restrict conversations and messages to participants.
- Storage writes and deletes are restricted to the listing owner path.

## Run And Validate

```powershell
Set-Location C:\cwise
npm install
npm run dev
```

Run all checks:

```powershell
npm run validate
```

Deploy the Firebase rules and indexes:

```powershell
firebase login
firebase use curewise-11499
firebase deploy --only "firestore:rules,firestore:indexes,database,storage"
```

Firebase Storage must be initialized in the Firebase console before its rules
can be deployed. Text-only marketplace listings work without Storage.
