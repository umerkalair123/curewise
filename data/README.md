# CureWise Medicine Datasets

The files in this directory are local import sources. React never reads these
files. Local Node.js scripts use Firebase Admin credentials to transform the
records and write them to the Cloud Firestore `medicines` collection.

## Expected files

| Local file                               | Purpose                                                                                 | Import command                 |
| ---------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------ |
| `medicine_dataset.csv`                   | Main awareness dataset with names, substitutes, uses, side effects, and classifications | `npm run import:medicines:csv` |
| `bangladesh_medicine_prices.csv`         | Bangladesh market names, generic names, manufacturers, strengths, forms, and prices     | `npm run import:bangladesh`    |
| `pakistan_medicines_complete.json`       | Curated 120-record Pakistan source with structured ingredients and safety information   | `npm run import:pakistan`      |
| `pakistan_medicines_10000_complete.json` | 10,000-record Pakistan scale dataset with 120 seed and 9,880 synthetic records          | `npm run import:medicines`     |

Use the corresponding `:test` command before a first full import. Imports use
stable document IDs, merge writes, bounded Firestore batches, and resumable
progress documents.

Raw datasets can be large and may have separate licensing or distribution
requirements. They are excluded from normal Git history. Share them separately
or use Git LFS when versioning is explicitly required. Never bundle them into
the deployed frontend.

Firebase Admin credentials are local secrets. Configure
`FIREBASE_SERVICE_ACCOUNT_PATH` in `.env`; never put the credential file in
source control or frontend code.
