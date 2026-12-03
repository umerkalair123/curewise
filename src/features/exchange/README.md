# Pharmacy stock & distributor sourcing

This feature covers how a verified pharmacy keeps its own stock healthy and sources medicines. All sourcing goes through DSL-licensed distributors.

Pharmacy-to-pharmacy stock exchange (branch chat, shared catalogues, partner stock transfers) was **removed**. A retail pharmacy licence does not permit selling or transferring medicines to other pharmacies; that is wholesale and belongs with licensed distributors. The old `/exchange` URL redirects to `/pharmacy-stock`. The `sharedCatalogues`, `pharmacyDirectChats`, `users/{uid}/branches` and `exchangeListings` collections are closed in `firestore.rules`.

## Pages

- **Stock & Shortages** (`pages/PharmacyStockPage.jsx`, `/pharmacy-stock`) has two tabs:
  - **Stock alerts** works on the pharmacy's own catalogue and groups items as out of stock, low (≤ 5), expiring within 90 days, or expired. Each alert offers "Request from distributor" with the urgency prefilled, or a jump to same-formula brands.
  - **Shortage sourcing** (`components/CriticalShortageFinder.jsx`) resolves the active formula and strength from the Pakistani medicine database and lists the registered same-formula brands. Any of them can be requested from distributors.
- **Distributor Requests** (`pages/DistributorRequestsPage.jsx`):
  - Pharmacies post requests with a generic formula and an urgency (normal / urgent / critical).
  - Distributors with a matching formula send offers. Critical requests are listed first.
  - Once an offer is accepted, "Stock received: add to my catalogue" adds the quantity to the pharmacy catalogue and closes the request. Patients' availability alerts pick up the new stock.
- **Supplier Catalogue** (`pages/SupplierCataloguePage.jsx`) is the distributors' catalogue, which pharmacies browse.

## Rules shared by every feature

`domain/formulaMatching.js` decides whether two medicines are interchangeable. They must have the same set of active ingredients, and the same strength whenever both state one. "Amoxicillin" never matches "Amoxicillin + Clavulanic Acid", and "Salbutamol 100mcg" never matches "Salbutamol 200mcg". Expired and zero-quantity stock never counts as available.

`domain/stockStatus.js` classifies stock as out of stock, low, expiring soon or expired.
