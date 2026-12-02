const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

const serviceAccount = {
  type: "service_account",
  project_id: "curewise-11499",
  private_key_id: "ed317bca926adc31c8e38cc1dca5f006eeec8422",
  private_key: "-----BEGIN PRIVATE KEY-----\nMIIEvAIBADANBgkqhkiG9w0BAQEFAASCBKYwggSiAgEAAoIBAQDKAqXwFvzK9vKZ\nXvz7AU+mX5ZsodLIRSKdwVtBZt8oQBgcYVaiNeaC1ysKBd59U45NNIt+vWMR57WS\nmPOhzFCrhlj//AQiwDturrNmExaoQC1gCCvFRpnXduiXe5CQaIgwrlPJJ5Fb8Y9O\nSnOQ9z8iMaiYmtZ3tgodeACgJEcC+GVAT4TBDMeSVarGTD3GkHBMcMjdOdD9X+hI\n9dMmPA1S6mYgI6gY3rSfqAoG2dm8FuAa0Pa0Q3IP+2vAt5uiOYeuItG03krWBKIE\ndI31zdc9CeIr740DoWjbVlhiuXVdWxst7uKnJ3SeEIWOc82572bHyzX+zg3g009n\n5+umrIkjAgMBAAECggEADw3rd9z+sdF9etiNWddbLDbrauUUZEBiuAb02gbkkodU\nRKksX6JMr2uBlZmiXwyfCjnkO2m5vFfcPDSR03j6eg3lDA6n8D8LLtBuJik+AwPl\nXca+HFGKnXgLFV7sAxcHLzmOnOsJ9iQmXdtGiYMjfVTeD6FaYkl6r3+F7GlHsXzX\niLM4OQWpViht/RgfGVuCBDe4xVVkDC/7xV06KD1dE/7j/SwvyP4Kh5JXgNFuWfTP\niJ8Ya/J+eB0rMpNN9c/qL4puyE1JTeH7fKyFRBATQI8L3r7f2ESfHx39JqouzwOM\n0lNFf/lN9cb6+eDsjI9GoHMSWDMb9+eC+zNDWvh+IQKBgQDnCAqQWjtpczUV4aoD\nQhCYfmn5Y3JFTsHGGCsSEk+Mwu0tk18DQbVdQTaIJ/h9QVRabvDEGfxZzzp1QO5q\npeUL/MZzjUvDNwsMbb1T7T9rEScaNFquPQFRbrd5ILvPsIpXIyeR0lp4SwG6xGqH\nyPI+nnoq7GPlB6VOcZ4GphZxTwKBgQDf163yti6LaySOu6N59+NBsxk1huABAuat\n90qsqdveoWSWDoqER913yEc0IRXSIh2l4nXX3kQIZDS7zn0OH3SP2V/PcIgsCpHw\nO+5ERsGd1CAwtI4GcoaLYd6YkRGynIw21vyUYfen4L3SgHMGwTHTQwQo4efzBDAo\np/dc0Clt7QKBgDgQm3+sZf6RFrDYsolX3u8ivlTm7TQkiKGp+8nG58chBq2otcX0\njC61RKaGDKdY0z+e7I6qP7MLtwP9Xd5Do/HkxcQE5f3ZvbSmbOuRB3LUFsklK1xd\nMZSxaZTbfLhJ/0hmH5QjmBDZIvJP+Ao7mY3Yp40DELrjwBnpOJAkfg3BAoGASiTa\nzWZjDHM07MJiZ+ggMobsdrpyQGOBnWYoKgEpfxjehIXUg/R5+08vpqi+3ZfHUkcs\n2ZAZ4N2wSfUfnyn0JiHOhpuzv0LRDE4Nojf9shWtg/SKhsAwqMKGROrofc009IVJ\nrKy2p7jdp3g8oaQkqOGt4wzRE8HzYcQhP3EECBECgYBFAcgqqQzAn7GK6SgPkS3l\nJFtHaJQhpbaJjsnZ27IUml6usmnigZy46WR6+Aa/Seh6YjxmGJJR+j2vhm7DNeYo\n9oMsfRtsbSmoFwgDdsrTxN6sVkgb3gd1cBArZNNgKlROUtpQvXw6xjn5WXcReT/e\n0apv1RzQRVT01V/MG+PqMA==\n-----END PRIVATE KEY-----\n",
  client_email: "firebase-adminsdk-fbsvc@curewise-11499.iam.gserviceaccount.com",
  client_id: "104527130573342046778",
  auth_uri: "https://accounts.google.com/o/oauth2/auth",
  token_uri: "https://oauth2.googleapis.com/token",
  auth_provider_x509_cert_url: "https://www.googleapis.com/oauth2/v1/certs",
  client_x509_cert_url: "https://www.googleapis.com/robot/v1/metadata/x509/firebase-adminsdk-fbsvc%40curewise-11499.iam.gserviceaccount.com",
  universe_domain: "googleapis.com",
};

initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();

const medicines = [
  {
    name: "Brufen 400mg Tablets",
    manufacturer: "Sami Pharmaceuticals",
    category: "Pain Relief",
    price: 85,
    unit: "Strip of 10 tablets",
    naheedUrl: "https://www.naheed.pk/pharmacy",
    inStock: true,
  },
  {
    name: "Risek 20mg Capsules",
    manufacturer: "Sami Pharmaceuticals",
    category: "Gastro",
    price: 120,
    unit: "Strip of 14 capsules",
    naheedUrl: "https://www.naheed.pk/pharmacy",
    inStock: true,
  },
  {
    name: "Calpol 500mg Tablets",
    manufacturer: "Sami Pharmaceuticals",
    category: "Pain Relief",
    price: 60,
    unit: "Strip of 10 tablets",
    naheedUrl: "https://www.naheed.pk/pharmacy",
    inStock: true,
  },
  {
    name: "Amoxil 500mg Capsules",
    manufacturer: "Sami Pharmaceuticals",
    category: "Antibiotics",
    price: 150,
    unit: "Strip of 6 capsules",
    naheedUrl: "https://www.naheed.pk/pharmacy",
    inStock: true,
  },
  {
    name: "Augmentin 625mg Tablets",
    manufacturer: "Sami Pharmaceuticals",
    category: "Antibiotics",
    price: 280,
    unit: "Strip of 6 tablets",
    naheedUrl: "https://www.naheed.pk/pharmacy",
    inStock: true,
  },
  {
    name: "Ventolin Inhaler 100mcg",
    manufacturer: "Sami Pharmaceuticals",
    category: "Respiratory",
    price: 320,
    unit: "1 inhaler (200 doses)",
    naheedUrl: "https://www.naheed.pk/pharmacy",
    inStock: true,
  },
  {
    name: "Flagyl 400mg Tablets",
    manufacturer: "Sami Pharmaceuticals",
    category: "Antibiotics",
    price: 95,
    unit: "Strip of 10 tablets",
    naheedUrl: "https://www.naheed.pk/pharmacy",
    inStock: true,
  },
  {
    name: "Nexium 40mg Tablets",
    manufacturer: "Sami Pharmaceuticals",
    category: "Gastro",
    price: 340,
    unit: "Strip of 7 tablets",
    naheedUrl: "https://www.naheed.pk/pharmacy",
    inStock: true,
  },
  {
    name: "Claritin 10mg Tablets",
    manufacturer: "Sami Pharmaceuticals",
    category: "Allergy",
    price: 180,
    unit: "Strip of 10 tablets",
    naheedUrl: "https://www.naheed.pk/pharmacy",
    inStock: true,
  },
  {
    name: "Zantac 150mg Tablets",
    manufacturer: "Sami Pharmaceuticals",
    category: "Gastro",
    price: 110,
    unit: "Strip of 10 tablets",
    naheedUrl: "https://www.naheed.pk/pharmacy",
    inStock: true,
  },
  {
    name: "Dicloran 50mg Tablets",
    manufacturer: "Sami Pharmaceuticals",
    category: "Pain Relief",
    price: 75,
    unit: "Strip of 10 tablets",
    naheedUrl: "https://www.naheed.pk/pharmacy",
    inStock: true,
  },
  {
    name: "Folic Acid 5mg Tablets",
    manufacturer: "Sami Pharmaceuticals",
    category: "Vitamins & Supplements",
    price: 45,
    unit: "Strip of 10 tablets",
    naheedUrl: "https://www.naheed.pk/pharmacy",
    inStock: true,
  },
  {
    name: "Vitamin C 500mg Tablets",
    manufacturer: "Sami Pharmaceuticals",
    category: "Vitamins & Supplements",
    price: 90,
    unit: "Strip of 10 tablets",
    naheedUrl: "https://www.naheed.pk/pharmacy",
    inStock: true,
  },
  {
    name: "Ciplox 500mg Tablets",
    manufacturer: "Sami Pharmaceuticals",
    category: "Antibiotics",
    price: 200,
    unit: "Strip of 6 tablets",
    naheedUrl: "https://www.naheed.pk/pharmacy",
    inStock: true,
  },
  {
    name: "Dexamethasone 0.5mg Tablets",
    manufacturer: "Sami Pharmaceuticals",
    category: "Steroids",
    price: 55,
    unit: "Strip of 10 tablets",
    naheedUrl: "https://www.naheed.pk/pharmacy",
    inStock: true,
  },
  {
    name: "Panadol CF Tablets",
    manufacturer: "Sami Pharmaceuticals",
    category: "Cold & Flu",
    price: 70,
    unit: "Strip of 10 tablets",
    naheedUrl: "https://www.naheed.pk/pharmacy",
    inStock: true,
  },
  {
    name: "ORS Sachet",
    manufacturer: "Sami Pharmaceuticals",
    category: "Gastro",
    price: 25,
    unit: "1 sachet",
    naheedUrl: "https://www.naheed.pk/pharmacy",
    inStock: true,
  },
  {
    name: "Insulin Glargine 100IU/ml",
    manufacturer: "Sami Pharmaceuticals",
    category: "Diabetes",
    price: 1200,
    unit: "1 vial (10ml)",
    naheedUrl: "https://www.naheed.pk/pharmacy",
    inStock: true,
  },
  {
    name: "Metformin 500mg Tablets",
    manufacturer: "Sami Pharmaceuticals",
    category: "Diabetes",
    price: 80,
    unit: "Strip of 10 tablets",
    naheedUrl: "https://www.naheed.pk/pharmacy",
    inStock: true,
  },
  {
    name: "Atorvastatin 20mg Tablets",
    manufacturer: "Sami Pharmaceuticals",
    category: "Cardiovascular",
    price: 160,
    unit: "Strip of 10 tablets",
    naheedUrl: "https://www.naheed.pk/pharmacy",
    inStock: true,
  },
];

async function seed() {
  console.log("Starting Naheed supplier catalogue seed...");
  const batch = db.batch();

  for (const medicine of medicines) {
    const ref = db.collection("supplierCatalogue").doc();
    batch.set(ref, {
      ...medicine,
      supplier: "Naheed",
      supplierUrl: "https://www.naheed.pk/pharmacy",
      createdAt: new Date(),
    });
    console.log(`  Added: ${medicine.name}`);
  }

  await batch.commit();
  console.log(`\nDone! ${medicines.length} medicines added to supplierCatalogue collection.`);
}

seed().catch(console.error);
