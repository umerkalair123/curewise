import {
    getDocs,
    limit as firestoreLimit,
    query,
    where,
} from "firebase/firestore";
import {
    BANGLADESH_DATASET_SOURCE,
    deduplicateMedicines,
    isExactCompositionMatch,
    isSameMedicine,
    normalizeMedicineName,
    normalizeStrength,
} from "../domain/medicineNormalization.js";
import {
    mapMedicineDocument,
    medicineSources,
    medicinesCollection,
} from "./medicineFirestore.js";
import { getMedicineById } from "./medicineRepository.js";

const firestoreInLimit = 30;

function isVisibleAlternative(candidate) {
    if (candidate && String(candidate.id || "").startsWith("pksyn-")) {
        return true;
    }
    const showSynthetic =
        String(
            import.meta.env.VITE_SHOW_SYNTHETIC_MEDICINES).toLowerCase() ===
        "true";
    return showSynthetic || (candidate && candidate.isSynthetic !== true);
}

function getConfirmedIngredientKeys(medicine) {
    var values = [
        medicine && medicine.normalizedGenericName ? medicine.normalizedGenericName : null,
        medicine && medicine.genericName ? medicine.genericName : null,
    ];

    if (medicine && Array.isArray(medicine.ingredientNames)) {
        medicine.ingredientNames.forEach(function(n) { values.push(n); });
    }

    if (medicine && Array.isArray(medicine.ingredients)) {
        medicine.ingredients.forEach(function(ingredient) {
            if (typeof ingredient === "string") {
                values.push(ingredient);
            } else if (ingredient && ingredient.name) {
                values.push(ingredient.name);
            }
        });
    }

    var result = new Set();
    values.forEach(function(value) {
        if (!value) return;
        value.toString().split("+").forEach(function(part) {
            var normalized = normalizeMedicineName(part);
            if (normalized) result.add(normalized);
        });
    });
    return result;
}

function getAlternativeMatch(medicine, candidate) {
    var selectedIngredients = getConfirmedIngredientKeys(medicine);
    var candidateIngredients = getConfirmedIngredientKeys(candidate);

    var sameIngredient = false;
    selectedIngredients.forEach(function(ingredient) {
        if (candidateIngredients.has(ingredient)) sameIngredient = true;
    });

    var selectedStrength =
        (medicine && medicine.normalizedStrength) ||
        normalizeStrength(
            (medicine && medicine.strengthText) ||
            (medicine && medicine.strength) ||
            ""
        );
    var candidateStrength =
        (candidate && candidate.normalizedStrength) ||
        normalizeStrength(
            (candidate && candidate.strengthText) ||
            (candidate && candidate.strength) ||
            ""
        );
    var sameStrength = Boolean(
        selectedStrength && candidateStrength && selectedStrength === candidateStrength
    );

    var selectedForm = normalizeMedicineName(
        (medicine && medicine.dosageForm) ? medicine.dosageForm : ""
    );
    var candidateForm = normalizeMedicineName(
        (candidate && candidate.dosageForm) ? candidate.dosageForm : ""
    );
    var sameDosageForm = Boolean(
        selectedForm && candidateForm && selectedForm === candidateForm
    );

    var matchIndicators = [];
    if (sameIngredient) matchIndicators.push("Same active ingredient");
    if (sameStrength) matchIndicators.push("Same strength");
    if (sameDosageForm) matchIndicators.push("Same dosage form");

    return {
        matchIndicators: matchIndicators,
        alternativeRank: sameIngredient ? 0 : sameStrength ? 1 : sameDosageForm ? 2 : 3,
    };
}

function decorateAndSortAlternatives(medicine, candidates) {
    return deduplicateMedicines(
            candidates.filter(function(candidate) {
                return (
                    isVisibleAlternative(candidate) &&
                    candidate.id !== medicine.id &&
                    !isSameMedicine(candidate, medicine)
                );
            })
        )
        .map(function(candidate) {
            return Object.assign({}, candidate, getAlternativeMatch(medicine, candidate));
        })
        .sort(function(a, b) {
            return (
                a.alternativeRank - b.alternativeRank ||
                (a.normalizedName || "").localeCompare(b.normalizedName || "")
            );
        });
}

function chunkValues(values) {
    return Array.from({ length: Math.ceil(values.length / firestoreInLimit) },
        function(_, index) {
            return values.slice(index * firestoreInLimit, (index + 1) * firestoreInLimit);
        }
    );
}

async function getIdBasedAlternatives(medicine) {
    var ids = Array.from(new Set(medicine.alternativeMedicineIds))
        .filter(function(id) { return id && id !== medicine.id; })
        .slice(0, 15);

    var candidates = (await Promise.all(ids.map(getMedicineById))).filter(Boolean);

    return decorateAndSortAlternatives(
            medicine,
            candidates.filter(function(candidate) {
                return isExactCompositionMatch(medicine, candidate);
            })
        )
        .map(function(candidate) {
            return Object.assign({}, candidate, {
                matchIndicators: [
                    "Same active ingredients",
                    "Same strength",
                    "Same dosage form",
                    "Same administration route",
                ],
            });
        })
        .slice(0, 5);
}

async function resolveAlternativeDocuments(normalizedNames) {
    var searches = chunkValues(normalizedNames).flatMap(function(nameChunk) {
        return medicineSources.map(function(source) {
            return getDocs(
                query(
                    medicinesCollection(),
                    where("source", "==", source),
                    where("normalizedName", "in", nameChunk),
                    firestoreLimit(firestoreInLimit)
                )
            );
        });
    });

    var results = await Promise.allSettled(searches);
    return results
        .filter(function(result) { return result.status === "fulfilled"; })
        .flatMap(function(result) {
            return result.value.docs.map(mapMedicineDocument);
        });
}

async function getListedAlternatives(medicine, listedNames) {
    var selectedName = normalizeMedicineName(
        (medicine && medicine.name) ? medicine.name :
        (medicine && medicine.brandName) ? medicine.brandName : ""
    );

    var normalizedToDisplayName = new Map();
    listedNames.forEach(function(name) {
        var normalizedName = normalizeMedicineName(name);
        if (normalizedName && normalizedName !== selectedName) {
            normalizedToDisplayName.set(normalizedName, name.toString().trim());
        }
    });

    var normalizedNames = Array.from(normalizedToDisplayName.keys());
    if (!normalizedNames.length) return [];

    var resolvedDocuments = await resolveAlternativeDocuments(normalizedNames);

    var documentsByName = new Map();
    resolvedDocuments.forEach(function(candidate) {
        var records = documentsByName.get(candidate.normalizedName) || [];
        records.push(candidate);
        documentsByName.set(candidate.normalizedName, records);
    });

    var alternatives = normalizedNames.flatMap(function(normalizedName) {
        return documentsByName.get(normalizedName) || [];
    });

    return decorateAndSortAlternatives(medicine, alternatives);
}

async function getBangladeshAlternatives(medicine) {
    var snapshot = await getDocs(
        query(
            medicinesCollection(),
            where("source", "==", BANGLADESH_DATASET_SOURCE),
            where("normalizedGenericName", "==", medicine.normalizedGenericName),
            firestoreLimit(30)
        )
    );

    return decorateAndSortAlternatives(
        medicine,
        snapshot.docs.map(mapMedicineDocument)
    ).slice(0, 12);
}

export async function getMedicineAlternatives(medicine) {
    if (medicine && medicine.alternativeMedicineIds && medicine.alternativeMedicineIds.length) {
        return getIdBasedAlternatives(medicine);
    }

    var listed = [];
    if (medicine && medicine.substitutes && medicine.substitutes.length) {
        listed = medicine.substitutes;
    } else if (medicine && medicine.alternatives && medicine.alternatives.length) {
        listed = medicine.alternatives;
    }

    if (listed.length) {
        return (await getListedAlternatives(medicine, listed)).slice(0, 5);
    }

    if (
        medicine &&
        medicine.source === BANGLADESH_DATASET_SOURCE &&
        medicine.normalizedGenericName
    ) {
        return (await getBangladeshAlternatives(medicine)).slice(0, 5);
    }

    return [];
}