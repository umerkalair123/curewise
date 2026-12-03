import {
  normalizeGenericName,
  normalizeMedicineName,
  normalizeStrength,
  PAKISTAN_DATASET_SOURCE,
} from "../domain/medicineNormalization.js";
import { ADDITIONAL_RAW_MEDICINES } from "./pakistanFormularyAdditions.js";

const RAW_PAKISTAN_MEDICINES = [
  // 1. Paracetamol 500mg cluster
  {
    id: "pksyn-panadol-500",
    name: "Panadol 500mg Tablet",
    brandName: "Panadol",
    genericName: "Paracetamol",
    strengthText: "500mg",
    dosageForm: "Tablet",
    manufacturerName: "Haleon / GSK Pakistan",
    therapeuticClass: "Analgesic & Antipyretic",
    prescriptionRequired: "OTC",
    habitForming: false,
    price: 45,
    uses: ["Fever reduction", "Mild to moderate headache, dental, and body pain"],
    sideEffects: ["Rare skin rash", "Liver strain if daily maximum is exceeded"],
    warnings: ["Avoid combining with other paracetamol-containing cold remedies"],
    alternativeMedicineIds: ["pksyn-calpol-500", "pksyn-febrol-500", "pksyn-disprol-500"],
  },
  {
    id: "pksyn-calpol-500",
    name: "Calpol 500mg Tablet",
    brandName: "Calpol",
    genericName: "Paracetamol",
    strengthText: "500mg",
    dosageForm: "Tablet",
    manufacturerName: "GSK Pakistan",
    therapeuticClass: "Analgesic & Antipyretic",
    prescriptionRequired: "OTC",
    habitForming: false,
    price: 42,
    uses: ["Fever management", "General pain relief"],
    sideEffects: ["Nausea (uncommon)", "Allergic rash (rare)"],
    warnings: ["Consult a doctor or pharmacist if liver impairment is present"],
    alternativeMedicineIds: ["pksyn-panadol-500", "pksyn-febrol-500", "pksyn-disprol-500"],
  },
  {
    id: "pksyn-febrol-500",
    name: "Febrol 500mg Tablet",
    brandName: "Febrol",
    genericName: "Paracetamol",
    strengthText: "500mg",
    dosageForm: "Tablet",
    manufacturerName: "Barrett Hodgson Pakistan",
    therapeuticClass: "Analgesic & Antipyretic",
    prescriptionRequired: "OTC",
    habitForming: false,
    price: 38,
    uses: ["Pyrexia (fever)", "Headache and musculoskeletal ache"],
    sideEffects: ["Mild gastrointestinal upset (rare)"],
    warnings: ["Do not exceed recommended daily paracetamol limits"],
    alternativeMedicineIds: ["pksyn-panadol-500", "pksyn-calpol-500", "pksyn-disprol-500"],
  },
  {
    id: "pksyn-disprol-500",
    name: "Disprol 500mg Tablet",
    brandName: "Disprol",
    genericName: "Paracetamol",
    strengthText: "500mg",
    dosageForm: "Tablet",
    manufacturerName: "Reckitt Benckiser Pakistan",
    therapeuticClass: "Analgesic & Antipyretic",
    prescriptionRequired: "OTC",
    habitForming: false,
    price: 40,
    uses: ["Fever", "Sore throat and headache pain"],
    sideEffects: ["Hypersensitivity rash (rare)"],
    warnings: ["Keep out of reach of children"],
    alternativeMedicineIds: ["pksyn-panadol-500", "pksyn-calpol-500", "pksyn-febrol-500"],
  },

  // 2. Amoxicillin + Clavulanic Acid 625mg cluster (High-demand antibiotic)
  {
    id: "pksyn-augmentin-625",
    name: "Augmentin 625mg Tablet",
    brandName: "Augmentin",
    genericName: "Amoxicillin + Clavulanic Acid",
    strengthText: "625mg",
    dosageForm: "Tablet",
    manufacturerName: "GSK Pakistan",
    therapeuticClass: "Broad-Spectrum Penicillin Antibiotic",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 345,
    uses: ["Bacterial sinus, respiratory, urinary, and skin infections"],
    sideEffects: ["Mild diarrhea", "Nausea", "Skin rash"],
    warnings: ["Contraindicated in penicillin allergy; requires valid prescription"],
    alternativeMedicineIds: ["pksyn-calamox-625", "pksyn-amoxilclav-625"],
  },
  {
    id: "pksyn-calamox-625",
    name: "Calamox 625mg Tablet",
    brandName: "Calamox",
    genericName: "Amoxicillin + Clavulanic Acid",
    strengthText: "625mg",
    dosageForm: "Tablet",
    manufacturerName: "Bosch Pharmaceuticals Pakistan",
    therapeuticClass: "Broad-Spectrum Penicillin Antibiotic",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 265,
    uses: ["Upper and lower respiratory tract bacterial infections", "Skin infections"],
    sideEffects: ["Loose stools", "Indigestion"],
    warnings: ["Check beta-lactam allergy history with pharmacist before use"],
    alternativeMedicineIds: ["pksyn-augmentin-625", "pksyn-amoxilclav-625"],
  },
  {
    id: "pksyn-amoxilclav-625",
    name: "Co-Amoxiclav 625mg (Sami) Tablet",
    brandName: "Co-Amoxiclav Sami",
    genericName: "Amoxicillin + Clavulanic Acid",
    strengthText: "625mg",
    dosageForm: "Tablet",
    manufacturerName: "Sami Pharmaceuticals Pakistan",
    therapeuticClass: "Broad-Spectrum Penicillin Antibiotic",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 225,
    uses: ["Confirmed susceptible bacterial infections"],
    sideEffects: ["Nausea", "Mild abdominal discomfort"],
    warnings: ["Not effective against viral flu or common cold"],
    alternativeMedicineIds: ["pksyn-augmentin-625", "pksyn-calamox-625"],
  },

  // 3. Omeprazole 20mg cluster
  {
    id: "pksyn-risek-20",
    name: "Risek 20mg Capsule",
    brandName: "Risek",
    genericName: "Omeprazole",
    strengthText: "20mg",
    dosageForm: "Capsule",
    manufacturerName: "Getz Pharma Pakistan",
    therapeuticClass: "Proton Pump Inhibitor (PPI)",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 295,
    uses: ["Acid reflux (GERD)", "Peptic ulcer disease", "Gastric protection"],
    sideEffects: ["Headache", "Abdominal bloating", "Mild nausea"],
    warnings: ["Swallow capsule whole; review long-term use with a doctor"],
    alternativeMedicineIds: ["pksyn-omega-20", "pksyn-losec-20"],
  },
  {
    id: "pksyn-omega-20",
    name: "Omega 20mg Capsule",
    brandName: "Omega",
    genericName: "Omeprazole",
    strengthText: "20mg",
    dosageForm: "Capsule",
    manufacturerName: "Ferozsons Laboratories Pakistan",
    therapeuticClass: "Proton Pump Inhibitor (PPI)",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 210,
    uses: ["Gastroesophageal reflux", "Hyperacidity and ulcer management"],
    sideEffects: ["Headache", "Constipation or loose stools"],
    warnings: ["Seek medical advice if alarm symptoms like difficulty swallowing occur"],
    alternativeMedicineIds: ["pksyn-risek-20", "pksyn-losec-20"],
  },
  {
    id: "pksyn-losec-20",
    name: "Losec 20mg Capsule",
    brandName: "Losec",
    genericName: "Omeprazole",
    strengthText: "20mg",
    dosageForm: "Capsule",
    manufacturerName: "Barrett Hodgson Pakistan",
    therapeuticClass: "Proton Pump Inhibitor (PPI)",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 380,
    uses: ["Reflux esophagitis", "Duodenal and gastric ulcers"],
    sideEffects: ["Headache", "Dizziness (rare)"],
    warnings: ["Confirm name carefully (do not confuse Losec with Lasix)"],
    alternativeMedicineIds: ["pksyn-risek-20", "pksyn-omega-20"],
  },

  // 4. Ibuprofen 400mg cluster
  {
    id: "pksyn-brufen-400",
    name: "Brufen 400mg Tablet",
    brandName: "Brufen",
    genericName: "Ibuprofen",
    strengthText: "400mg",
    dosageForm: "Tablet",
    manufacturerName: "Abbott Laboratories Pakistan",
    therapeuticClass: "NSAID Anti-Inflammatory",
    prescriptionRequired: "OTC / Pharmacist Advice",
    habitForming: false,
    price: 115,
    uses: ["Inflammatory joint pain", "Dental pain", "Fever", "Period pain"],
    sideEffects: ["Stomach irritation", "Heartburn", "Nausea"],
    warnings: ["Take with food; avoid in active stomach ulcers or severe kidney disease"],
    alternativeMedicineIds: ["pksyn-actifen-400"],
  },
  {
    id: "pksyn-actifen-400",
    name: "Actifen 400mg Tablet",
    brandName: "Actifen",
    genericName: "Ibuprofen",
    strengthText: "400mg",
    dosageForm: "Tablet",
    manufacturerName: "GSK Pakistan",
    therapeuticClass: "NSAID Anti-Inflammatory",
    prescriptionRequired: "OTC / Pharmacist Advice",
    habitForming: false,
    price: 95,
    uses: ["Muscular pain", "Inflammation", "Headache and dental ache"],
    sideEffects: ["Dyspepsia", "Gastric discomfort"],
    warnings: ["Check suitability if you have asthma or blood-pressure conditions"],
    alternativeMedicineIds: ["pksyn-brufen-400"],
  },

  // 5. Cetirizine 10mg cluster
  {
    id: "pksyn-rigix-10",
    name: "Rigix 10mg Tablet",
    brandName: "Rigix",
    genericName: "Cetirizine",
    strengthText: "10mg",
    dosageForm: "Tablet",
    manufacturerName: "AGP Pharma Pakistan",
    therapeuticClass: "Antihistamine (Allergy)",
    prescriptionRequired: "OTC",
    habitForming: false,
    price: 90,
    uses: ["Seasonal allergic rhinitis (pollen allergy in Islamabad)", "Hives and itching"],
    sideEffects: ["Mild drowsiness", "Dry mouth"],
    warnings: ["May cause drowsiness in some individuals; use caution when driving"],
    alternativeMedicineIds: ["pksyn-zyrtec-10", "pksyn-softin-10"],
  },
  {
    id: "pksyn-zyrtec-10",
    name: "Zyrtec 10mg Tablet",
    brandName: "Zyrtec",
    genericName: "Cetirizine",
    strengthText: "10mg",
    dosageForm: "Tablet",
    manufacturerName: "GSK Pakistan",
    therapeuticClass: "Antihistamine (Allergy)",
    prescriptionRequired: "OTC",
    habitForming: false,
    price: 125,
    uses: ["Hay fever, sneezing, itchy eyes, and urticaria"],
    sideEffects: ["Fatigue", "Dry mouth"],
    warnings: ["Adjust only with medical advice in kidney impairment"],
    alternativeMedicineIds: ["pksyn-rigix-10"],
  },
  {
    id: "pksyn-softin-10",
    name: "Softin 10mg Tablet",
    brandName: "Softin",
    genericName: "Loratadine",
    strengthText: "10mg",
    dosageForm: "Tablet",
    manufacturerName: "Werick Pharmaceuticals Pakistan",
    therapeuticClass: "Antihistamine (Allergy)",
    prescriptionRequired: "OTC",
    habitForming: false,
    price: 85,
    uses: ["Pollen allergy", "Allergic skin rash"],
    sideEffects: ["Headache (uncommon)"],
    warnings: ["Non-sedating antihistamine; confirm suitability with pharmacist"],
    alternativeMedicineIds: [],
  },

  // 6. Critical-Shortage Inhalers: Salbutamol 100mcg
  {
    id: "pksyn-ventolin-inhaler",
    name: "Ventolin Evohaler 100mcg Inhaler",
    brandName: "Ventolin",
    genericName: "Salbutamol",
    strengthText: "100mcg",
    dosageForm: "Inhaler",
    manufacturerName: "GSK Pakistan",
    therapeuticClass: "Bronchodilator (Critical Respiratory Care)",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 490,
    isCriticalCare: true,
    uses: ["Acute bronchospasm relief in asthma and COPD"],
    sideEffects: ["Mild hand tremor", "Increased heart rate", "Throat irritation"],
    warnings: ["Critical rescue inhaler — seek urgent medical care if breathing worsens"],
    alternativeMedicineIds: ["pksyn-salbo-inhaler", "pksyn-asthalin-inhaler"],
  },
  {
    id: "pksyn-salbo-inhaler",
    name: "Salbo 100mcg Inhaler",
    brandName: "Salbo",
    genericName: "Salbutamol",
    strengthText: "100mcg",
    dosageForm: "Inhaler",
    manufacturerName: "Getz Pharma Pakistan",
    therapeuticClass: "Bronchodilator (Critical Respiratory Care)",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 395,
    isCriticalCare: true,
    uses: ["Relief and prevention of asthma bronchospasm"],
    sideEffects: ["Tremor", "Palpitations"],
    warnings: ["Bio-equivalent Salbutamol 100mcg inhaler; confirm technique with pharmacist"],
    alternativeMedicineIds: ["pksyn-ventolin-inhaler", "pksyn-asthalin-inhaler"],
  },
  {
    id: "pksyn-asthalin-inhaler",
    name: "Asthalin HFA 100mcg Inhaler",
    brandName: "Asthalin",
    genericName: "Salbutamol",
    strengthText: "100mcg",
    dosageForm: "Inhaler",
    manufacturerName: "Highnoon / Cipla Marketed",
    therapeuticClass: "Bronchodilator (Critical Respiratory Care)",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 380,
    isCriticalCare: true,
    uses: ["Reversible airway obstruction in asthma"],
    sideEffects: ["Fine skeletal muscle tremor"],
    warnings: ["Always consult prescriber before switching respiratory devices"],
    alternativeMedicineIds: ["pksyn-ventolin-inhaler", "pksyn-salbo-inhaler"],
  },

  // 7. Critical-Shortage Insulin: Human Insulin 70/30
  {
    id: "pksyn-humulin-7030",
    name: "Humulin 70/30 100IU/ml Vial",
    brandName: "Humulin 70/30",
    genericName: "Human Insulin Isophane 70% + Regular 30%",
    strengthText: "100IU/ml",
    dosageForm: "Injection",
    manufacturerName: "Eli Lilly / Ali Gohar Pakistan",
    therapeuticClass: "Antidiabetic Insulin (Critical Cold-Chain)",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 1290,
    isCriticalCare: true,
    uses: ["Glycemic control in diabetes mellitus"],
    sideEffects: ["Hypoglycemia (low blood sugar)", "Injection site reaction"],
    warnings: ["Cold-chain storage (2°C–8°C); never switch insulin brands without doctor supervision"],
    alternativeMedicineIds: ["pksyn-insuget-7030", "pksyn-dongbao-7030"],
  },
  {
    id: "pksyn-insuget-7030",
    name: "Insuget 70/30 100IU/ml Vial",
    brandName: "Insuget 70/30",
    genericName: "Human Insulin Isophane 70% + Regular 30%",
    strengthText: "100IU/ml",
    dosageForm: "Injection",
    manufacturerName: "Getz Pharma Pakistan",
    therapeuticClass: "Antidiabetic Insulin (Critical Cold-Chain)",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 980,
    isCriticalCare: true,
    uses: ["Blood glucose regulation in insulin-requiring diabetes"],
    sideEffects: ["Hypoglycemia", "Localized lipodystrophy"],
    warnings: ["Store refrigerated; confirm insulin transition strictly with treating physician"],
    alternativeMedicineIds: ["pksyn-humulin-7030", "pksyn-dongbao-7030"],
  },
  {
    id: "pksyn-dongbao-7030",
    name: "Mixtard / Human Insulin 70/30 100IU/ml Vial",
    brandName: "Mixtard 30",
    genericName: "Human Insulin Isophane 70% + Regular 30%",
    strengthText: "100IU/ml",
    dosageForm: "Injection",
    manufacturerName: "Novo Nordisk Pakistan",
    therapeuticClass: "Antidiabetic Insulin (Critical Cold-Chain)",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 1350,
    isCriticalCare: true,
    uses: ["Diabetes mellitus blood sugar management"],
    sideEffects: ["Low blood glucose symptoms (sweating, dizziness)"],
    warnings: ["Maintain cold chain; physician oversight mandatory"],
    alternativeMedicineIds: ["pksyn-humulin-7030", "pksyn-insuget-7030"],
  },

  // 8. Azithromycin 500mg cluster
  {
    id: "pksyn-azomax-500",
    name: "Azomax 500mg Capsule",
    brandName: "Azomax",
    genericName: "Azithromycin",
    strengthText: "500mg",
    dosageForm: "Capsule",
    manufacturerName: "Sandoz Pakistan",
    therapeuticClass: "Macrolide Antibiotic",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 360,
    uses: ["Bacterial respiratory, ENT, and skin infections"],
    sideEffects: ["Abdominal cramping", "Nausea", "Diarrhea"],
    warnings: ["Prescription-only antibiotic; avoid misuse in viral infections"],
    alternativeMedicineIds: ["pksyn-zithromax-500", "pksyn-macrobac-500"],
  },
  {
    id: "pksyn-zithromax-500",
    name: "Zithromax 500mg Tablet",
    brandName: "Zithromax",
    genericName: "Azithromycin",
    strengthText: "500mg",
    dosageForm: "Tablet",
    manufacturerName: "Pfizer Pakistan",
    therapeuticClass: "Macrolide Antibiotic",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 540,
    uses: ["Susceptible bacterial respiratory and soft-tissue infections"],
    sideEffects: ["GI upset", "Headache"],
    warnings: ["Use only on doctor prescription; check QT-prolongation history"],
    alternativeMedicineIds: ["pksyn-azomax-500", "pksyn-macrobac-500"],
  },
  {
    id: "pksyn-macrobac-500",
    name: "Macrobac 500mg Tablet",
    brandName: "Macrobac",
    genericName: "Azithromycin",
    strengthText: "500mg",
    dosageForm: "Tablet",
    manufacturerName: "Hilton Pharma Pakistan",
    therapeuticClass: "Macrolide Antibiotic",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 290,
    uses: ["Bacterial throat, sinus, and chest infections"],
    sideEffects: ["Mild nausea", "Loose stools"],
    warnings: ["Complete prescribed duration"],
    alternativeMedicineIds: ["pksyn-azomax-500", "pksyn-zithromax-500"],
  },

  // 9. Metformin 500mg cluster
  {
    id: "pksyn-glucophage-500",
    name: "Glucophage 500mg Tablet",
    brandName: "Glucophage",
    genericName: "Metformin",
    strengthText: "500mg",
    dosageForm: "Tablet",
    manufacturerName: "Martin Dow Marker Pakistan",
    therapeuticClass: "Oral Antidiabetic (Biguanide)",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 95,
    uses: ["Type 2 diabetes mellitus blood glucose control"],
    sideEffects: ["Metallic taste", "Mild stomach upset", "Nausea initially"],
    warnings: ["Take with meals; monitor kidney function per physician advice"],
    alternativeMedicineIds: ["pksyn-neodipar-500"],
  },
  {
    id: "pksyn-neodipar-500",
    name: "Neodipar 500mg Tablet",
    brandName: "Neodipar",
    genericName: "Metformin",
    strengthText: "500mg",
    dosageForm: "Tablet",
    manufacturerName: "Sanofi / Getz Pakistan",
    therapeuticClass: "Oral Antidiabetic (Biguanide)",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 82,
    uses: ["Type 2 diabetes glycemic management"],
    sideEffects: ["GI discomfort", "Loss of appetite"],
    warnings: ["Prescription antidiabetic medicine"],
    alternativeMedicineIds: ["pksyn-glucophage-500"],
  },

  // 10. Cardiovascular: Amlodipine 5mg & Atorvastatin 20mg
  {
    id: "pksyn-norvasc-5",
    name: "Norvasc 5mg Tablet",
    brandName: "Norvasc",
    genericName: "Amlodipine",
    strengthText: "5mg",
    dosageForm: "Tablet",
    manufacturerName: "Pfizer Pakistan",
    therapeuticClass: "Calcium Channel Blocker (Antihypertensive)",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 280,
    uses: ["High blood pressure (hypertension)", "Chronic stable angina"],
    sideEffects: ["Ankle swelling", "Flushing", "Dizziness"],
    warnings: ["Do not stop blood pressure medication abruptly without consulting a doctor"],
    alternativeMedicineIds: ["pksyn-sofvasc-5"],
  },
  {
    id: "pksyn-sofvasc-5",
    name: "Sofvasc 5mg Tablet",
    brandName: "Sofvasc",
    genericName: "Amlodipine",
    strengthText: "5mg",
    dosageForm: "Tablet",
    manufacturerName: "Wilson's Pharmaceuticals Pakistan",
    therapeuticClass: "Calcium Channel Blocker (Antihypertensive)",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 165,
    uses: ["Hypertension management", "Angina prophylaxis"],
    sideEffects: ["Pedal edema", "Headache"],
    warnings: ["Monitor blood pressure regularly"],
    alternativeMedicineIds: ["pksyn-norvasc-5"],
  },
  {
    id: "pksyn-lipiget-20",
    name: "Lipiget 20mg Tablet",
    brandName: "Lipiget",
    genericName: "Atorvastatin",
    strengthText: "20mg",
    dosageForm: "Tablet",
    manufacturerName: "Getz Pharma Pakistan",
    therapeuticClass: "Statin (Lipid-Lowering)",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 340,
    uses: ["Elevated cholesterol", "Cardiovascular risk reduction"],
    sideEffects: ["Mild muscle ache", "Digestive discomfort"],
    warnings: ["Report unexplained muscle pain or weakness to a doctor"],
    alternativeMedicineIds: ["pksyn-atorva-20"],
  },
  {
    id: "pksyn-atorva-20",
    name: "Atorva 20mg Tablet",
    brandName: "Atorva",
    genericName: "Atorvastatin",
    strengthText: "20mg",
    dosageForm: "Tablet",
    manufacturerName: "PharmEvo Pakistan",
    therapeuticClass: "Statin (Lipid-Lowering)",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 295,
    uses: ["Hypercholesterolemia", "Dyslipidemia"],
    sideEffects: ["Myalgia (uncommon)", "Headache"],
    warnings: ["Avoid during pregnancy; follow periodic lipid/liver checks"],
    alternativeMedicineIds: ["pksyn-lipiget-20"],
  },

  // 11. Topical Antibiotic & Antiprotozoal: Fusidic Acid & Metronidazole
  {
    id: "pksyn-fudi-cream",
    name: "Fudi 2% Cream",
    brandName: "Fudi",
    genericName: "Fusidic Acid",
    strengthText: "2%",
    dosageForm: "Cream",
    manufacturerName: "Sami Pharmaceuticals Pakistan",
    therapeuticClass: "Topical Antibacterial",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 195,
    uses: ["Localized bacterial skin infections such as impetigo and infected wounds"],
    sideEffects: ["Mild local irritation or stinging (rare)"],
    warnings: ["For external skin use only; avoid prolonged use to prevent resistance"],
    alternativeMedicineIds: ["pksyn-fucidin-cream"],
  },
  {
    id: "pksyn-fucidin-cream",
    name: "Fucidin 2% Cream",
    brandName: "Fucidin",
    genericName: "Fusidic Acid",
    strengthText: "2%",
    dosageForm: "Cream",
    manufacturerName: "ZAFA / Leo Pharma Pakistan",
    therapeuticClass: "Topical Antibacterial",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 285,
    uses: ["Staphylococcal and streptococcal superficial skin infections"],
    sideEffects: ["Local skin redness or itching (uncommon)"],
    warnings: ["Avoid contact with eyes"],
    alternativeMedicineIds: ["pksyn-fudi-cream"],
  },
  {
    id: "pksyn-flagyl-400",
    name: "Flagyl 400mg Tablet",
    brandName: "Flagyl",
    genericName: "Metronidazole",
    strengthText: "400mg",
    dosageForm: "Tablet",
    manufacturerName: "Sanofi-Aventis Pakistan",
    therapeuticClass: "Antiprotozoal & Anaerobic Antibacterial",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 75,
    uses: ["Amoebic and anaerobic bacterial infections", "Dental infections"],
    sideEffects: ["Metallic taste", "Nausea", "Darkened urine"],
    warnings: ["Take after food; strictly prescription-only"],
    alternativeMedicineIds: ["pksyn-entamizole-400"],
  },
  {
    id: "pksyn-entamizole-400",
    name: "Metrozine 400mg Tablet",
    brandName: "Metrozine",
    genericName: "Metronidazole",
    strengthText: "400mg",
    dosageForm: "Tablet",
    manufacturerName: "Searle Pakistan",
    therapeuticClass: "Antiprotozoal & Anaerobic Antibacterial",
    prescriptionRequired: "Prescription Required",
    habitForming: false,
    price: 68,
    uses: ["Gastrointestinal protozoal and anaerobic infections"],
    sideEffects: ["Metallic taste", "GI discomfort"],
    warnings: ["Follow exact prescribed course"],
    alternativeMedicineIds: ["pksyn-flagyl-400"],
  },
];

function hydrateSyntheticMedicine(raw) {
  const normalizedName = normalizeMedicineName(raw.name);
  const normalizedBrandName = normalizeMedicineName(raw.brandName || raw.name);
  const normalizedGenericName = normalizeGenericName(raw.genericName || "");
  const normalizedStrength = normalizeStrength(raw.strengthText || "");
  const normalizedTherapeuticClass = normalizeMedicineName(
    raw.therapeuticClass || "",
  );
  const ingredientParts = String(raw.genericName || "")
    .split("+")
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    ...raw,
    normalizedName,
    normalizedBrandName,
    normalizedGenericName,
    normalizedStrength,
    normalizedTherapeuticClass,
    ingredientNames: ingredientParts,
    normalizedIngredientNames: ingredientParts.map((p) =>
      normalizeMedicineName(p),
    ),
    ingredients: ingredientParts.map((name) => ({
      name,
      strength: raw.strengthText || "",
    })),
    route:
      raw.dosageForm === "Cream" || raw.dosageForm === "Ointment"
        ? "Topical"
        : raw.dosageForm === "Inhaler"
          ? "Inhalation"
          : raw.dosageForm === "Injection"
            ? "Parenteral"
            : "Oral",
    priceCurrency: "PKR",
    priceCountry: "Pakistan",
    market: "Pakistan",
    region: "Islamabad",
    isActive: true,
    isSynthetic: true,
    source: PAKISTAN_DATASET_SOURCE,
  };
}

function strengthKey(text) {
  return (String(text || "").toLowerCase().match(/\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu|%)/g) || [])
    .map((part) => part.replace(/\s+/g, ""))
    .sort()
    .join("+");
}

/**
 * Every brand lists every other brand with the same active formula, strength
 * and dosage form as an alternative. Hand-written lists are ignored because they
 * drifted (e.g. cetirizine was once listed as an alternative to loratadine).
 */
function linkAlternatives(medicines) {
  const groups = new Map();
  medicines.forEach((med) => {
    const key = [
      med.normalizedGenericName,
      strengthKey(med.strengthText),
      String(med.dosageForm || "").toLowerCase(),
    ].join("|");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(med.id);
  });
  return medicines.map((med) => {
    const key = [
      med.normalizedGenericName,
      strengthKey(med.strengthText),
      String(med.dosageForm || "").toLowerCase(),
    ].join("|");
    const linked = new Set(groups.get(key));
    linked.delete(med.id);
    return { ...med, alternativeMedicineIds: [...linked] };
  });
}

export const PAKISTAN_SYNTHETIC_MEDICINES = linkAlternatives(
  [...RAW_PAKISTAN_MEDICINES, ...ADDITIONAL_RAW_MEDICINES].map(
    hydrateSyntheticMedicine,
  ),
);

const SYNTHETIC_BY_ID = new Map(
  PAKISTAN_SYNTHETIC_MEDICINES.map((m) => [m.id, m]),
);

export function getSyntheticPakistanMedicineById(id) {
  return SYNTHETIC_BY_ID.get(id) || null;
}

export function searchSyntheticPakistanMedicines(queryText = "", limit = 20) {
  const norm = normalizeMedicineName(queryText);
  if (!norm) {
    return PAKISTAN_SYNTHETIC_MEDICINES.slice(0, limit);
  }
  const tokens = norm.split(" ").filter(Boolean);

  const scored = PAKISTAN_SYNTHETIC_MEDICINES.map((med) => {
    const haystack = [
      med.normalizedName,
      med.normalizedBrandName,
      med.normalizedGenericName,
      med.normalizedTherapeuticClass,
      ...(med.normalizedIngredientNames || []),
    ]
      .filter(Boolean)
      .join(" ");

    let score = 0;
    if (
      med.normalizedBrandName === norm ||
      med.normalizedName === norm ||
      med.normalizedGenericName === norm
    ) {
      score += 100;
    } else if (
      med.normalizedBrandName?.startsWith(norm) ||
      med.normalizedName?.startsWith(norm)
    ) {
      score += 75;
    } else if (med.normalizedGenericName?.startsWith(norm)) {
      score += 65;
    } else if (haystack.includes(norm)) {
      score += 50;
    } else if (tokens.every((t) => haystack.includes(t))) {
      score += 35;
    } else if (tokens.some((t) => t.length >= 3 && haystack.includes(t))) {
      score += 15;
    }

    return score > 0 ? { med, score } : null;
  })
    .filter(Boolean)
    .sort(
      (a, b) =>
        b.score - a.score || a.med.name.localeCompare(b.med.name),
    );

  return scored.slice(0, limit).map((item) => item.med);
}

export function findSimilarFormulaPakistanMedicines(queryOrFormula = "") {
  const norm = normalizeMedicineName(queryOrFormula);
  if (!norm) return [];

  // First see if query matches a specific medicine; if so, use its genericName!
  const direct = searchSyntheticPakistanMedicines(queryOrFormula, 1)[0];
  const targetGeneric = direct?.normalizedGenericName || norm;
  const genericTokens = targetGeneric
    .split(" ")
    .filter((t) => t.length >= 4 && !/^\d/.test(t));

  return PAKISTAN_SYNTHETIC_MEDICINES.filter((med) => {
    if (med.normalizedGenericName === targetGeneric) return true;
    return (
      genericTokens.length > 0 &&
      genericTokens.every((tok) => med.normalizedGenericName?.includes(tok))
    );
  });
}
