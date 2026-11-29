export interface PakistanMedicineIngredient {
  name: string;
  amount: number;
  unit: string;
  normalized_name?: string;
}

export interface PakistanMedicine {
  id: string;
  brandName: string;
  normalizedName: string;
  genericName: string;
  manufacturer: string;
  strength: string;
  dosageForm: string;
  administrationRoute: string;
  packSize: string | null;
  ingredients: PakistanMedicineIngredient[];
  uses: string[];
  sideEffects: string[];
  alternatives: string[];
  alternativeMedicineIds: string[];
  precautions: string;
  contraindications: string;
  interactionWarning: string;
  pregnancyWarning: string;
  prescriptionRequired: string;
  therapeuticClass: string;
  habitForming: string;
  ingredientMatchKey: string;
  matchGroupId: string;
  alternativeMatchType: string;
  alternativeMatchScore: number;
  requiresPharmacistConfirmation: boolean;
  searchTokens: string[];
  availableCities: string[];
  stockStatus: string;
  pricePkr: number | null;
  recordType: string;
  isSynthetic: boolean;
  notForClinicalUse: boolean;
  isActive: boolean;
  sourceTemplateId: string;
  datasetSequence: number;
  dataQuality: string;
  pakistanMarketStatus: string;
  dataSource: string;
  drapRegistryUrl: string;
  clinicalSourceUrl: string;
  lastReviewedAt: string;
  syntheticKey?: string;
  [key: string]: unknown;
}

export interface PakistanMedicineDatasetMetadata {
  name: string;
  version: string;
  recordCount: number;
  originalSeedCount: number;
  syntheticRecordCount: number;
  firestoreCollection: string;
  [key: string]: unknown;
}

export interface PakistanMedicineDataset {
  dataset: PakistanMedicineDatasetMetadata;
  medicines: PakistanMedicine[];
}
