/**************************************************************************
 * medicationCenter.js
 * Medication Center UI
 **************************************************************************/

const manageMedicationsBtn =
    document.getElementById("manageMedicationsBtn");

const manageMedicationsModal =
    document.getElementById("manageMedicationsModal");

const manageMedicationsModalContent =
    document.getElementById("manageMedicationsModalContent");

const closeManageMedicationsModalBtn =
    document.getElementById("closeManageMedicationsModalBtn");

const manageMedicationsPanel =
    document.getElementById("manageMedicationsPanel");

const scheduleNotesModal =
    document.getElementById("scheduleNotesModal");

const scheduleNotesModalTitle =
    document.getElementById("scheduleNotesModalTitle");
const closeScheduleNotesModalBtn =
    document.getElementById("closeScheduleNotesModalBtn");

const medicationEditor =
    document.getElementById("medicationEditor");

const medicationEditArea =
    document.getElementById("medicationEditArea");

const logAsNeededMedicationButton =
    document.getElementById("logAsNeededMedicationButton");

const addAsNeededMedicationButton =
    document.getElementById("addAsNeededMedicationButton");

const asNeededMedicationModal =
    document.getElementById("asNeededMedicationModal");

const saveAsNeededMedicationBtn =
    document.getElementById("saveAsNeededMedicationBtn");

const cancelAsNeededMedicationBtn =
    document.getElementById("cancelAsNeededMedicationBtn");

const asNeededMedicationChoice =
    document.getElementById("asNeededMedicationChoice");

const asNeededMedicationNameInput =
    document.getElementById("asNeededMedicationNameInput");

const asNeededMedicationCount =
    document.getElementById("asNeededMedicationCount");

const asNeededMedicationNote =
    document.getElementById("asNeededMedicationNote");

const asNeededLastTakenDisplay =
    document.getElementById("asNeededLastTakenDisplay");

const asNeededAvailableMedicationList =
    document.getElementById("asNeededAvailableMedicationList");

const newAsNeededMedicationInput =
    document.getElementById("newAsNeededMedicationInput");

const newAsNeededMedicationDefaultQuantity =
    document.getElementById("newAsNeededMedicationDefaultQuantity");

const newAsNeededMedicationDefaultUnit =
    document.getElementById("newAsNeededMedicationDefaultUnit");

const saveAsNeededAvailableMedicationBtn =
    document.getElementById("saveAsNeededAvailableMedicationBtn");

const cancelAsNeededAvailableMedicationBtn =
    document.getElementById("cancelAsNeededAvailableMedicationBtn");

const asNeededAvailableMedicationFormLabel =
    document.getElementById("asNeededAvailableMedicationFormLabel");

const asNeededAvailableMedicationStatus =
    document.getElementById("asNeededAvailableMedicationStatus");

const asNeededMedicationUnit =
    document.getElementById("asNeededMedicationUnit");

const asNeededMedicationModalTitle =
    document.getElementById("asNeededMedicationModalTitle");

const asNeededDateTimeFields =
    document.getElementById("asNeededDateTimeFields");

const asNeededDateTimeInput =
    document.getElementById("asNeededDateTimeInput");

const asNeededHistoryRow = document.getElementById("asNeededHistoryRow");
const asNeededHistoryModal = document.getElementById("asNeededHistoryModal");
const asNeededHistoryDisplay = document.getElementById("asNeededHistoryDisplay");
const asNeededHistoryShowMoreButton = document.getElementById("asNeededHistoryShowMoreButton");
const closeAsNeededHistoryModalBtn = document.getElementById("closeAsNeededHistoryModalBtn");
const deleteAsNeededMedicationBtn = document.getElementById("deleteAsNeededMedicationBtn");

const AS_NEEDED_HISTORY_INITIAL_COUNT = 14;
const AS_NEEDED_HISTORY_SHOW_MORE_STEP = 30;
let asNeededHistoryVisibleCount = AS_NEEDED_HISTORY_INITIAL_COUNT;

let asNeededMedicationHistory =
    loadData("asNeededMedicationHistory", []);
const AS_NEEDED_AVAILABLE_MEDICATIONS_KEY =
    "asNeededAvailableMedications";
const AS_NEEDED_DEFAULT_MEDICATIONS = [
    {
        name: "Tylenol",
        defaultQuantity: 2,
        defaultUnit: "tablet"
    },
    {
        name: "Cough Syrup",
        defaultQuantity: 1,
        defaultUnit: "teaspoon"
    }
];
const AS_NEEDED_DOSE_UNITS = [
    "tablet",
    "capsule",
    "drop",
    "teaspoon",
    "tablespoon",
    "mL",
    "puff",
    "dose",
    "application"
];
let asNeededAvailableMedications = [];
let asNeededUsingDefaultSamples = false;
let expandedAsNeededMedicationName = "";
let asNeededInactiveSectionExpanded = false;
let expandedAsNeededHistoryMedicationName = "";
let editingAsNeededMedicationIndex = -1;
let editingAsNeededHistoryIndex = -1;
let medicationEditorLockedScrollTop = 0;
let medicationEditorReturnScrollSnapshot = null;
let activeScheduleNotesEventId = "";
let activeMedicationEditorGroupId = "";
let medicationEditorDraftMedications = [];
let medicationEditorStatusMessage = "";

function isMedicationCenterMedicationInjectable(medicationName) {
    return typeof isInjectableMedication === "function" &&
        isInjectableMedication(medicationName);
}

window.medicationCenterCapabilities = {
    isInjectableMedication: isMedicationCenterMedicationInjectable
};

function normalizeAsNeededMedicationName(name) {
    return String(name || "").replace(/\s+/g, " ").trim();
}

function getAsNeededMedicationCompareKey(name) {
    return normalizeAsNeededMedicationName(name).toLowerCase();
}

const AS_NEEDED_LAST_TAKEN_HIDDEN_KEY = "asNeededLastTakenHiddenMedications";
let asNeededHiddenLastTakenExpanded = false;

function getAsNeededLastTakenHiddenNames() {
    const stored = loadData(AS_NEEDED_LAST_TAKEN_HIDDEN_KEY, []);
    if (!Array.isArray(stored)) {
        return [];
    }

    return stored.map(normalizeAsNeededMedicationName).filter(Boolean);
}

function saveAsNeededLastTakenHiddenNames(names) {
    const seen = {};
    const unique = names.filter(function (name) {
        const key = getAsNeededMedicationCompareKey(name);
        if (!key || seen[key]) {
            return false;
        }
        seen[key] = true;
        return true;
    });
    saveData(AS_NEEDED_LAST_TAKEN_HIDDEN_KEY, unique);
}

function isAsNeededLastTakenHidden(name) {
    const key = getAsNeededMedicationCompareKey(name);
    return getAsNeededLastTakenHiddenNames().some(function (hiddenName) {
        return getAsNeededMedicationCompareKey(hiddenName) === key;
    });
}

function setAsNeededLastTakenHidden(name, hidden) {
    const key = getAsNeededMedicationCompareKey(name);
    const names = getAsNeededLastTakenHiddenNames().filter(function (hiddenName) {
        return getAsNeededMedicationCompareKey(hiddenName) !== key;
    });
    if (hidden) {
        names.push(normalizeAsNeededMedicationName(name));
    }
    saveAsNeededLastTakenHiddenNames(names);
    renderAsNeededMedicationHistory();
}

const AS_NEEDED_RECENT_VISIBLE_COUNT = 2;
const AS_NEEDED_FAVORITES_KEY = "asNeededFavoriteMedications";
let asNeededOlderLastTakenExpanded = false;

function getAsNeededFavoriteNames() {
    const stored = loadData(AS_NEEDED_FAVORITES_KEY, []);
    if (!Array.isArray(stored)) {
        return [];
    }

    return stored.map(normalizeAsNeededMedicationName).filter(Boolean);
}

function setAsNeededFavorite(name, favorite) {
    const key = getAsNeededMedicationCompareKey(name);
    const names = getAsNeededFavoriteNames().filter(function (favoriteName) {
        return getAsNeededMedicationCompareKey(favoriteName) !== key;
    });
    if (favorite) {
        names.push(normalizeAsNeededMedicationName(name));
    }
    saveData(AS_NEEDED_FAVORITES_KEY, names);
    renderAsNeededMedicationHistory();
}

function normalizeAsNeededDoseQuantity(value, fallbackValue) {
    const quantity = Number(value);
    return Number.isFinite(quantity) && quantity > 0 ? quantity : fallbackValue;
}

function normalizeAsNeededDoseUnit(value) {
    return AS_NEEDED_DOSE_UNITS.indexOf(value) >= 0 ? value : "tablet";
}

function formatAsNeededDose(quantity, unit) {
    const normalizedQuantity = normalizeAsNeededDoseQuantity(quantity, 1);
    const normalizedUnit = normalizeAsNeededDoseUnit(unit);
    const displayQuantity = Number.isInteger(normalizedQuantity)
        ? String(normalizedQuantity)
        : String(normalizedQuantity);

    if (normalizedUnit === "mL") {
        return displayQuantity + " mL";
    }

    const displayUnit = normalizedQuantity === 1
        ? normalizedUnit
        : normalizedUnit === "dose"
            ? "doses"
            : normalizedUnit + "s";
    return displayQuantity + " " + displayUnit;
}

function getAsNeededOccurrenceDose(entry) {
    const isLegacyEntry = !Object.prototype.hasOwnProperty.call(entry || {}, "quantity");
    return {
        quantity: normalizeAsNeededDoseQuantity(
            isLegacyEntry ? entry && entry.tablets : entry && entry.quantity,
            1
        ),
        unit: normalizeAsNeededDoseUnit(isLegacyEntry ? "tablet" : entry && entry.unit)
    };
}

function getAsNeededMedicationDefinitionByName(name) {
    const compareKey = getAsNeededMedicationCompareKey(name);
    return asNeededAvailableMedications.find(function (definition) {
        return getAsNeededMedicationCompareKey(definition.name) === compareKey;
    }) || null;
}

function getActiveAsNeededMedications() {
    return asNeededAvailableMedications.filter(function (definition) {
        return definition.active !== false;
    });
}

function normalizeAsNeededMedicationDefinition(item) {
    const isLegacyName = typeof item === "string";
    const name = normalizeAsNeededMedicationName(isLegacyName ? item : item && item.name);
    if (!name) {
        return null;
    }

    return {
        name: name,
        defaultQuantity: normalizeAsNeededDoseQuantity(
            isLegacyName ? 1 : item.defaultQuantity,
            1
        ),
        defaultUnit: normalizeAsNeededDoseUnit(isLegacyName ? "tablet" : item.defaultUnit),
        active: isLegacyName ? true : item.active !== false
    };
}

function normalizeAsNeededMedicationDefinitions(items) {
    if (!Array.isArray(items)) {
        return [];
    }

    const seen = new Set();

    return items.map(function (item) {
        return normalizeAsNeededMedicationDefinition(item);
    }).filter(function (item) {
        if (!item) {
            return false;
        }

        const key = getAsNeededMedicationCompareKey(item.name);
        if (seen.has(key)) {
            return false;
        }

        seen.add(key);
        return true;
    });
}

function saveAsNeededAvailableMedications() {
    const storedDefinitions = asNeededAvailableMedications.map(function (definition) {
        if (definition.active !== false &&
            definition.defaultQuantity === 1 &&
            definition.defaultUnit === "tablet") {
            return definition.name;
        }

        return {
            name: definition.name,
            defaultQuantity: definition.defaultQuantity,
            defaultUnit: definition.defaultUnit,
            active: definition.active !== false
        };
    });
    saveData(AS_NEEDED_AVAILABLE_MEDICATIONS_KEY, storedDefinitions);
}

function loadAsNeededAvailableMedications() {
    const storedList = loadData(AS_NEEDED_AVAILABLE_MEDICATIONS_KEY, null);

    if (!Array.isArray(storedList)) {
        asNeededUsingDefaultSamples = true;
        return normalizeAsNeededMedicationDefinitions(AS_NEEDED_DEFAULT_MEDICATIONS);
    }

    asNeededUsingDefaultSamples = false;
    return normalizeAsNeededMedicationDefinitions(storedList);
}

function setAsNeededAvailableMedicationStatus(messageText, isError) {
    if (!asNeededAvailableMedicationStatus) {
        return;
    }

    const message = String(messageText || "").trim();
    asNeededAvailableMedicationStatus.textContent = message;
    asNeededAvailableMedicationStatus.classList.toggle("error", !!isError && !!message);
}

function resetAsNeededAvailableMedicationEditor() {
    editingAsNeededMedicationIndex = -1;

    if (newAsNeededMedicationInput) {
        newAsNeededMedicationInput.value = "";
    }
    if (newAsNeededMedicationDefaultQuantity) {
        newAsNeededMedicationDefaultQuantity.value = "1";
    }
    if (newAsNeededMedicationDefaultUnit) {
        newAsNeededMedicationDefaultUnit.value = "tablet";
    }
    if (asNeededAvailableMedicationFormLabel) {
        asNeededAvailableMedicationFormLabel.textContent = "New As-Needed Medication";
    }
    if (saveAsNeededAvailableMedicationBtn) {
        saveAsNeededAvailableMedicationBtn.textContent = "Add Medication";
    }
    if (cancelAsNeededAvailableMedicationBtn) {
        cancelAsNeededAvailableMedicationBtn.style.display = "none";
    }
}

function renderAsNeededMedicationChoices() {
    if (!asNeededMedicationChoice) {
        return;
    }

    const previousValue = asNeededMedicationChoice.value;
    asNeededMedicationChoice.innerHTML = "";

    const activeMedications = getActiveAsNeededMedications();

    activeMedications.forEach(function (definition) {
        const option = document.createElement("option");
        option.value = definition.name;
        option.textContent = definition.name;
        asNeededMedicationChoice.appendChild(option);
    });

    const customOption = document.createElement("option");
    customOption.value = "custom";
    customOption.textContent = "Other / custom medication";
    asNeededMedicationChoice.appendChild(customOption);

    const hasPreviousValue = activeMedications.some(function (definition) {
        return definition.name === previousValue;
    });

    if (previousValue === "custom") {
        asNeededMedicationChoice.value = "custom";
    } else if (hasPreviousValue) {
        asNeededMedicationChoice.value = previousValue;
    } else if (activeMedications.length) {
        asNeededMedicationChoice.value = activeMedications[0].name;
    } else {
        asNeededMedicationChoice.value = "custom";
    }

    updateAsNeededMedicationNameInputVisibility();
}

function removeHistoricalMedicationOptions() {
    if (!asNeededMedicationChoice) {
        return;
    }

    asNeededMedicationChoice
        .querySelectorAll("[data-historical-medication=\"true\"]")
        .forEach(function (option) {
            option.remove();
        });
}

function confirmAsNeededMedicationDeactivate(medicationName) {
    return window.confirm(
        "Deactivate " + medicationName + "?\n\n" +
        "It will no longer be offered when logging new As-Needed entries. " +
        "Its history will be preserved, and you can reactivate it later."
    );
}

function renderAsNeededAvailableMedicationList() {
    if (!asNeededAvailableMedicationList) {
        return;
    }

    if (!asNeededAvailableMedications.length) {
        asNeededAvailableMedicationList.innerHTML =
            "<p class=\"as-needed-empty\">No available medications yet. Add one below.</p>";
        return;
    }

    asNeededAvailableMedicationList.innerHTML = "";

    const activeEntries = [];
    const inactiveEntries = [];
    asNeededAvailableMedications.forEach(function (definition, index) {
        (definition.active !== false ? activeEntries : inactiveEntries)
            .push({ definition: definition, index: index });
    });

    function appendRow(container, definition, index) {
        const isActive = definition.active !== false;
        const row = document.createElement("div");
        row.className = "as-needed-available-row";
        const isExpanded = getAsNeededMedicationCompareKey(definition.name) ===
            getAsNeededMedicationCompareKey(expandedAsNeededMedicationName);
        row.classList.toggle("is-expanded", isExpanded);

        const toggleButton = document.createElement("button");
        toggleButton.type = "button";
        toggleButton.className = "as-needed-available-toggle";
        toggleButton.setAttribute("aria-expanded", isExpanded ? "true" : "false");
        toggleButton.setAttribute("aria-label", (isExpanded ? "Collapse " : "Expand ") + definition.name);

        const name = document.createElement("span");
        name.className = "as-needed-available-name";
        name.textContent = definition.name;

        const dose = document.createElement("span");
        dose.className = "as-needed-available-dose";
        dose.textContent = formatAsNeededDose(definition.defaultQuantity, definition.defaultUnit) +
            (asNeededUsingDefaultSamples ? " (example)" : "");
        toggleButton.appendChild(name);
        toggleButton.appendChild(dose);

        const actions = document.createElement("div");
        actions.className = "as-needed-available-actions";

        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.className = "history-action-btn edit as-needed-available-edit-btn";
        editButton.textContent = "Edit";
        editButton.setAttribute("data-index", String(index));

        const statusButton = document.createElement("button");
        statusButton.type = "button";
        statusButton.className = "history-action-btn edit as-needed-available-status-btn";
        statusButton.textContent = isActive ? "Deactivate" : "Reactivate";
        statusButton.setAttribute("data-medication", definition.name);
        statusButton.setAttribute("data-set-active", isActive ? "false" : "true");

        actions.appendChild(editButton);
        actions.appendChild(statusButton);
        row.appendChild(toggleButton);
        row.appendChild(actions);
        container.appendChild(row);
    }

    if (!activeEntries.length) {
        const empty = document.createElement("p");
        empty.className = "as-needed-empty";
        empty.textContent = "No active medications.";
        asNeededAvailableMedicationList.appendChild(empty);
    }

    activeEntries.forEach(function (item) {
        appendRow(asNeededAvailableMedicationList, item.definition, item.index);
    });

    if (inactiveEntries.length) {
        const inactiveGroup = document.createElement("div");
        inactiveGroup.className = "as-needed-inactive-group";
        inactiveGroup.classList.toggle("is-expanded", asNeededInactiveSectionExpanded);

        const groupToggle = document.createElement("button");
        groupToggle.type = "button";
        groupToggle.className = "as-needed-inactive-toggle";
        groupToggle.setAttribute("aria-expanded", asNeededInactiveSectionExpanded ? "true" : "false");
        groupToggle.textContent = "Inactive medications (" + inactiveEntries.length + ")";
        inactiveGroup.appendChild(groupToggle);

        if (asNeededInactiveSectionExpanded) {
            inactiveEntries.forEach(function (item) {
                appendRow(inactiveGroup, item.definition, item.index);
            });
        }

        asNeededAvailableMedicationList.appendChild(inactiveGroup);
    }
}

function addAsNeededAvailableMedication() {
    if (!newAsNeededMedicationInput) {
        return;
    }

    const normalizedName = normalizeAsNeededMedicationName(newAsNeededMedicationInput.value);
    if (!normalizedName) {
        setAsNeededAvailableMedicationStatus("Enter a medication name to add.", true);
        return;
    }

    const compareKey = getAsNeededMedicationCompareKey(normalizedName);
    asNeededUsingDefaultSamples = false;
    const defaultQuantity = normalizeAsNeededDoseQuantity(
        newAsNeededMedicationDefaultQuantity ? newAsNeededMedicationDefaultQuantity.value : 1,
        0
    );
    const defaultUnit = normalizeAsNeededDoseUnit(
        newAsNeededMedicationDefaultUnit ? newAsNeededMedicationDefaultUnit.value : "tablet"
    );

    if (!defaultQuantity) {
        setAsNeededAvailableMedicationStatus("Enter a default quantity greater than zero.", true);
        return;
    }

    const duplicateDefinition = asNeededAvailableMedications.find(function (definition, index) {
        return index !== editingAsNeededMedicationIndex &&
            getAsNeededMedicationCompareKey(definition.name) === compareKey;
    });

    if (duplicateDefinition) {
        setAsNeededAvailableMedicationStatus(
            duplicateDefinition.active === false
                ? duplicateDefinition.name + " is inactive. Reactivate it from Inactive medications instead."
                : normalizedName + " is already available for logging.",
            true
        );
        if (duplicateDefinition.active === false) {
            asNeededInactiveSectionExpanded = true;
            renderAsNeededAvailableMedicationList();
        }
        newAsNeededMedicationInput.value = "";
        return;
    }

    const existingDefinition = editingAsNeededMedicationIndex >= 0
        ? asNeededAvailableMedications[editingAsNeededMedicationIndex]
        : null;
    const originalName = existingDefinition ? existingDefinition.name : "";
    const definition = {
        name: normalizedName,
        defaultQuantity: defaultQuantity,
        defaultUnit: defaultUnit,
        active: existingDefinition ? existingDefinition.active !== false : true
    };

    if (editingAsNeededMedicationIndex >= 0) {
        asNeededAvailableMedications[editingAsNeededMedicationIndex] = definition;
    } else {
        asNeededAvailableMedications.push(definition);
    }

    if (existingDefinition && originalName !== normalizedName) {
        asNeededMedicationHistory.forEach(function (entry) {
            if (entry && typeof entry === "object" && entry.medication === originalName) {
                entry.medication = normalizedName;
            }
        });
        saveData("asNeededMedicationHistory", asNeededMedicationHistory);
        if (isAsNeededLastTakenHidden(originalName)) {
            const carriedNames = getAsNeededLastTakenHiddenNames().filter(function (hiddenName) {
                return getAsNeededMedicationCompareKey(hiddenName) !== getAsNeededMedicationCompareKey(originalName);
            });
            carriedNames.push(normalizedName);
            saveAsNeededLastTakenHiddenNames(carriedNames);
        }
        renderAsNeededMedicationHistory();
    }

    saveAsNeededAvailableMedications();
    renderAsNeededAvailableMedicationList();
    renderAsNeededMedicationChoices();
    setAsNeededAvailableMedicationStatus(
        "✓ " + normalizedName + " is ready for As-Needed logging.",
        false
    );
    newAsNeededMedicationInput.value = "";
    if (newAsNeededMedicationDefaultQuantity) {
        newAsNeededMedicationDefaultQuantity.value = "1";
    }
    if (newAsNeededMedicationDefaultUnit) {
        newAsNeededMedicationDefaultUnit.value = "tablet";
    }
    editingAsNeededMedicationIndex = -1;
    if (asNeededAvailableMedicationFormLabel) {
        asNeededAvailableMedicationFormLabel.textContent = "New As-Needed Medication";
    }
    if (saveAsNeededAvailableMedicationBtn) {
        saveAsNeededAvailableMedicationBtn.textContent = "Add Medication";
    }
    if (cancelAsNeededAvailableMedicationBtn) {
        cancelAsNeededAvailableMedicationBtn.style.display = "none";
    }
    newAsNeededMedicationInput.focus();
}

function setAsNeededMedicationActive(medicationName, active) {
    const compareKey = getAsNeededMedicationCompareKey(medicationName);
    const definition = asNeededAvailableMedications.find(function (item) {
        return getAsNeededMedicationCompareKey(item.name) === compareKey;
    });

    if (!definition) {
        return;
    }

    const label = definition.name;
    if (!active && !confirmAsNeededMedicationDeactivate(label)) {
        return;
    }

    asNeededUsingDefaultSamples = false;
    definition.active = !!active;
    saveAsNeededAvailableMedications();
    renderAsNeededAvailableMedicationList();
    renderAsNeededMedicationChoices();
    setAsNeededAvailableMedicationStatus(
        label + (active ? " reactivated and available for logging." : " deactivated. History preserved."),
        false
    );
}

function openAsNeededMedicationManager() {
    const asNeededContent = document.getElementById("asNeededMedicationContent");
    if (asNeededContent && typeof window.setMedicationSectionExpanded === "function") {
        window.setMedicationSectionExpanded(asNeededContent, true);
    } else if (asNeededContent) {
        asNeededContent.style.display = "block";
    }

    if (newAsNeededMedicationInput) {
        newAsNeededMedicationInput.focus();
    }
}

function getDefaultDateTimeValue() {
    const now = new Date();
    const offset = now.getTimezoneOffset();
    const localTime = new Date(now.getTime() - offset * 60000);
    return localTime.toISOString().slice(0, 16);
}

function formatDateTime(value) {
    if (!value) {
        return "Not logged yet";
    }

    const date = new Date(value);

    if (!isNaN(date.getTime())) {
        return date.toLocaleString([], {
            dateStyle: "medium",
            timeStyle: "short"
        });
    }

    return value;
}

function saveMedicationSchedule() {
    if (window.medicationScheduleCompat && typeof window.medicationScheduleCompat.normalizeMedicationScheduleEvents === "function") {
        personalMedicationSchedule = window.medicationScheduleCompat.normalizeMedicationScheduleEvents(personalMedicationSchedule);
    }

    localStorage.setItem(
        "personalMedicationSchedule",
        JSON.stringify(personalMedicationSchedule)
    );

    if (typeof window.renderMedicationScheduleCards === "function") {
        window.renderMedicationScheduleCards();
    }

    if (typeof window.updateAtAGlanceStatus === "function") {
        window.updateAtAGlanceStatus();
    }
}

const expandedInjectableMedicationIds = new Set();

const mainInjectableDayNames = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday"
];

function getInjectableMedicationRegimenLabel(regimen) {
    if (!regimen || regimen.frequency !== "weekly" ||
        !Number.isInteger(regimen.dayOfWeek) ||
        !mainInjectableDayNames[regimen.dayOfWeek]) {
        return "Weekly schedule not configured";
    }

    return "Every " + mainInjectableDayNames[regimen.dayOfWeek];
}

function renderMainInjectableMedications() {
    const asNeededCard = document.getElementById("asNeededMedicationCard");
    const medicationCenterSection = document.getElementById("medicationCenterSection");
    const cardContainer = asNeededCard && asNeededCard.parentNode
        ? asNeededCard.parentNode
        : (medicationCenterSection ? medicationCenterSection.querySelector(".briefing") : null);

    if (!cardContainer || !asNeededCard) {
        return;
    }

    const existingSection = document.getElementById("mainInjectableMedicationsSection");
    if (existingSection) {
        existingSection.remove();
    }

    const definitionCompat = window.medicationDefinitionCompat || {};
    if (typeof definitionCompat.loadMedicationDefinitions !== "function") {
        return;
    }

    const existingCards = cardContainer.querySelectorAll(".main-injectable-medication-card");
    existingCards.forEach(function (card) {
        card.remove();
    });

    const definitions = definitionCompat.loadMedicationDefinitions().filter(function (definition) {
        return definition && definition.route === "injection" && definition.active !== false;
    });
    const regimens = typeof definitionCompat.loadInjectableMedicationRegimens === "function"
        ? definitionCompat.loadInjectableMedicationRegimens()
        : [];
    const providerCompat = window.injectionProviderCompat || {};
    const getInjectionProvider = typeof providerCompat.getInjectionProvider === "function"
        ? providerCompat.getInjectionProvider
        : null;

    definitions.forEach(function (definition) {
        const isExpanded = expandedInjectableMedicationIds.has(definition.id);
        const contentId = "injectableMedicationContent-" + definition.id;
        const card = document.createElement("section");
        card.className = "card medication-center-card main-injectable-medication-card";
        card.dataset.medicationId = definition.id;

        const heading = document.createElement("h2");
        heading.className = "main-injectable-medication-heading";
        heading.tabIndex = 0;
        heading.setAttribute("role", "button");
        heading.setAttribute("aria-expanded", isExpanded ? "true" : "false");
        heading.setAttribute("aria-controls", contentId);
        heading.setAttribute("aria-label", definition.name + " injectable medication details");

        const headingMain = document.createElement("span");
        headingMain.className = "medication-heading-main";
        const headingTitle = document.createElement("span");
        headingTitle.className = "medication-heading-title";
        headingTitle.textContent = "💉 " + definition.name;
        const headingChevron = document.createElement("span");
        headingChevron.className = "medication-heading-chevron";
        headingChevron.setAttribute("aria-hidden", "true");
        headingChevron.textContent = isExpanded ? "⌄" : "›";
        headingMain.appendChild(headingTitle);
        headingMain.appendChild(headingChevron);
        heading.appendChild(headingMain);

        const regimen = regimens.find(function (candidate) {
            return candidate && candidate.medicationId === definition.id;
        });
        const schedule = document.createElement("span");
        schedule.className = "main-injectable-medication-schedule";
        schedule.textContent = getInjectableMedicationRegimenLabel(regimen);
        heading.appendChild(schedule);

        const content = document.createElement("div");
        content.id = contentId;
        content.className = "main-injectable-medication-content";
        content.style.display = isExpanded ? "grid" : "none";

        const trackingProvider = getInjectionProvider
            ? getInjectionProvider(definition)
            : null;
        if (trackingProvider && typeof trackingProvider.open === "function" &&
            (!trackingProvider.isAvailable || trackingProvider.isAvailable())) {
            const trackingButton = document.createElement("button");
            trackingButton.type = "button";
            trackingButton.className = "main-injectable-medication-tracking-button";
            trackingButton.textContent = "Open Injection Tracking";
            trackingButton.setAttribute("aria-label", "Open injection tracking for " + definition.name);
            trackingButton.addEventListener("click", function () {
                trackingProvider.open();
            });
            content.appendChild(trackingButton);
        }

        heading.addEventListener("click", function () {
            if (expandedInjectableMedicationIds.has(definition.id)) {
                expandedInjectableMedicationIds.delete(definition.id);
            } else {
                expandedInjectableMedicationIds.add(definition.id);
            }
            renderMainInjectableMedications();
        });
        heading.addEventListener("keydown", function (event) {
            if (event.key !== "Enter" && event.key !== " ") {
                return;
            }

            event.preventDefault();
            heading.click();
        });

        card.appendChild(heading);
        card.appendChild(content);
        cardContainer.insertBefore(card, asNeededCard);
    });
}

window.renderMainInjectableMedications = renderMainInjectableMedications;

function getMedicationScheduleGroupById(eventId) {
    if (!eventId || !Array.isArray(personalMedicationSchedule)) {
        return null;
    }

    return personalMedicationSchedule.find(function (group) {
        return group && group.id === eventId;
    }) || null;
}

function getMedicationScheduleGroupDisplayName(group) {
    return group && group.name
        ? group.name
        : (group && group.time ? group.time : "Schedule");
}

function closeScheduleNotesModal() {
    if (!scheduleNotesModal) {
        return;
    }

    scheduleNotesModal.style.display = "none";
    activeScheduleNotesEventId = "";
}

function openScheduleNotesModal(eventId) {
    if (!scheduleNotesModal || !scheduleNotesModalInput || !scheduleNotesModalTitle) {
        return;
    }

    const group = getMedicationScheduleGroupById(eventId);
    if (!group) {
        return;
    }

    activeScheduleNotesEventId = group.id;
    scheduleNotesModalTitle.textContent = getMedicationScheduleGroupDisplayName(group) + " Notes";
    scheduleNotesModalInput.value = group.notes || "";
    scheduleNotesModal.style.display = "flex";

    window.requestAnimationFrame(function () {
        scheduleNotesModalInput.focus();
    });
}

// Parses "YYYY-MM-DDTHH:MM" explicitly; returns null when missing or invalid.
function getAsNeededHistoryTimestamp(entry) {
    const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(entry && entry.dateTime || ""));
    if (!match) {
        return null;
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const hours = Number(match[4]);
    const minutes = Number(match[5]);
    const parsed = new Date(year, month - 1, day, hours, minutes);

    if (parsed.getFullYear() !== year || parsed.getMonth() !== month - 1 ||
        parsed.getDate() !== day || hours > 23 || minutes > 59) {
        return null;
    }

    return parsed.getTime();
}

function isAsNeededHistoryModalOpen() {
    return !!asNeededHistoryModal && asNeededHistoryModal.style.display === "flex";
}

function getAsNeededHistoryEntries() {
    return asNeededMedicationHistory.map(function (entry, index) {
        return { entry: entry, index: index, timestamp: getAsNeededHistoryTimestamp(entry) };
    }).filter(function (item) {
        return item.entry && typeof item.entry === "object";
    }).sort(function (left, right) {
        if (left.timestamp !== null && right.timestamp !== null) {
            return left.timestamp !== right.timestamp
                ? right.timestamp - left.timestamp
                : right.index - left.index;
        }

        if (left.timestamp !== null) {
            return -1;
        }

        if (right.timestamp !== null) {
            return 1;
        }

        return left.index - right.index;
    });
}

function renderAsNeededHistory() {
    if (!asNeededHistoryDisplay) {
        return;
    }

    const items = getAsNeededHistoryEntries();

    if (!items.length) {
        asNeededHistoryDisplay.innerHTML = '<p class="history-empty">No as-needed medications logged yet.</p>';
        if (asNeededHistoryShowMoreButton) {
            asNeededHistoryShowMoreButton.hidden = true;
        }
        return;
    }

    const visibleItems = items.slice(0, asNeededHistoryVisibleCount);

    asNeededHistoryDisplay.innerHTML = "";
    visibleItems.forEach(function (item) {
        const entry = item.entry;
        const dose = getAsNeededOccurrenceDose(entry);
        const medicationName = normalizeAsNeededMedicationName(entry.medication) || "Unknown medication";

        const row = document.createElement("button");
        row.type = "button";
        row.className = "history-entry schedule-history-row as-needed-history-row";
        row.setAttribute("data-history-index", String(item.index));

        const text = document.createElement("span");
        text.className = "as-needed-history-row-text";

        const titleLine = document.createElement("span");
        titleLine.className = "history-entry-body";
        titleLine.textContent = medicationName + " \u00b7 " + formatAsNeededDose(dose.quantity, dose.unit);
        text.appendChild(titleLine);

        const dateLine = document.createElement("span");
        dateLine.className = "history-entry-meta";
        dateLine.textContent = item.timestamp !== null ? formatDateTime(entry.dateTime) : "Date unknown";
        text.appendChild(dateLine);

        const note = String(entry.note || "").trim();
        if (note) {
            const noteLine = document.createElement("span");
            noteLine.className = "history-entry-meta";
            noteLine.textContent = note;
            text.appendChild(noteLine);
        }

        const chevron = document.createElement("span");
        chevron.className = "medication-card-notes-chevron";
        chevron.setAttribute("aria-hidden", "true");
        chevron.textContent = "\u203a";

        row.appendChild(text);
        row.appendChild(chevron);
        asNeededHistoryDisplay.appendChild(row);
    });

    if (asNeededHistoryShowMoreButton) {
        asNeededHistoryShowMoreButton.hidden = items.length <= visibleItems.length;
    }
}

function openAsNeededHistoryModal() {
    if (!asNeededHistoryModal) {
        return;
    }

    asNeededHistoryVisibleCount = AS_NEEDED_HISTORY_INITIAL_COUNT;
    renderAsNeededHistory();
    asNeededHistoryModal.style.display = "flex";

    const content = asNeededHistoryModal.querySelector(".schedule-history-modal-content");
    if (content) {
        content.scrollTop = 0;
    }
}

function closeAsNeededHistoryModal() {
    if (asNeededHistoryModal) {
        asNeededHistoryModal.style.display = "none";
    }
}

function deleteAsNeededHistoryEntryAt(historyIndex) {
    const entry = Number.isInteger(historyIndex) ? asNeededMedicationHistory[historyIndex] : null;
    if (!entry) {
        return false;
    }

    const dose = getAsNeededOccurrenceDose(entry);
    const deleteMessage = "Delete this history entry?\n\n" + normalizeAsNeededMedicationName(entry.medication) +
        "\n" + formatDateTime(entry.dateTime) + " · " +
        formatAsNeededDose(dose.quantity, dose.unit);
    if (!window.confirm(deleteMessage)) {
        return false;
    }

    asNeededMedicationHistory.splice(historyIndex, 1);
    saveData("asNeededMedicationHistory", asNeededMedicationHistory);
    renderAsNeededMedicationHistory();
    return true;
}

function getMedicationHistoryFor(medicationName) {
    return asNeededMedicationHistory.filter(function (entry) {
        return (entry.medication || "") === medicationName;
    });
}

function renderAsNeededMedicationHistory() {
    if (isAsNeededHistoryModalOpen()) {
        renderAsNeededHistory();
    }

    if (!asNeededLastTakenDisplay) {
        return;
    }

    if (!asNeededMedicationHistory.length) {
        asNeededLastTakenDisplay.innerHTML =
            "<h3 class=\"as-needed-history-heading\">As-Needed Medication History — Last Taken</h3>" +
            "<p class=\"as-needed-history-empty\">No as-needed medications logged yet.</p>";
        return;
    }

    const latestByMedication = {};

    asNeededMedicationHistory.forEach(function (entry, index) {
        const medicationName = entry && entry.medication ? String(entry.medication).trim() : "";
        if (!medicationName) {
            return;
        }

        const timestamp = getAsNeededHistoryTimestamp(entry);
        const current = latestByMedication[medicationName];
        // A valid date beats an invalid one; ties and two invalids fall back to array order.
        const isNewer = !current ||
            (timestamp !== null && current.timestamp === null) ||
            (timestamp !== null && current.timestamp !== null && timestamp >= current.timestamp) ||
            (timestamp === null && current.timestamp === null);

        if (isNewer) {
            latestByMedication[medicationName] = { entry: entry, index: index, timestamp: timestamp };
        }
    });

    const medicationNames = Object.keys(latestByMedication).sort(function (a, b) {
        return a.localeCompare(b);
    });

    if (!medicationNames.length) {
        asNeededLastTakenDisplay.innerHTML =
            "<h3 class=\"as-needed-history-heading\">As-Needed Medication History — Last Taken</h3>" +
            "<p class=\"as-needed-history-empty\">No as-needed medications logged yet.</p>";
        return;
    }

    const hiddenNameKeys = {};
    getAsNeededLastTakenHiddenNames().forEach(function (hiddenName) {
        hiddenNameKeys[getAsNeededMedicationCompareKey(hiddenName)] = true;
    });
    const allMedicationNames = medicationNames;
    const hiddenMedicationNames = allMedicationNames.filter(function (name) {
        return hiddenNameKeys[getAsNeededMedicationCompareKey(name)];
    });
    const unhiddenMedicationNames = allMedicationNames.filter(function (name) {
        return !hiddenNameKeys[getAsNeededMedicationCompareKey(name)];
    });
    const favoriteNameKeys = {};
    getAsNeededFavoriteNames().forEach(function (favoriteName) {
        favoriteNameKeys[getAsNeededMedicationCompareKey(favoriteName)] = true;
    });
    // Most recent first; entries without a valid date fall back to log order.
    const byRecency = unhiddenMedicationNames.slice().sort(function (a, b) {
        const left = latestByMedication[a];
        const right = latestByMedication[b];
        if (left.timestamp !== null && right.timestamp !== null && left.timestamp !== right.timestamp) {
            return right.timestamp - left.timestamp;
        }
        if ((left.timestamp === null) !== (right.timestamp === null)) {
            return left.timestamp === null ? 1 : -1;
        }
        return right.index - left.index;
    });
    const recentKeys = {};
    byRecency.slice(0, AS_NEEDED_RECENT_VISIBLE_COUNT).forEach(function (name) {
        recentKeys[getAsNeededMedicationCompareKey(name)] = true;
    });
    const isShownByDefault = function (name) {
        const key = getAsNeededMedicationCompareKey(name);
        return recentKeys[key] || favoriteNameKeys[key];
    };
    const visibleMedicationNames = byRecency.filter(isShownByDefault);
    const olderMedicationNames = byRecency.filter(function (name) {
        return !isShownByDefault(name);
    });
    const escapeLastTakenText = function (text) {
        return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;")
            .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    };

    const emptyVisibleHtml = visibleMedicationNames.length
        ? ""
        : "<p class=\"as-needed-history-empty\">All medications are hidden from Last Taken. Use the section below to show one again, or tap History for all entries.</p>";

    const hiddenGroupHtml = hiddenMedicationNames.length
        ? "<div class=\"as-needed-inactive-group as-needed-hidden-group" + (asNeededHiddenLastTakenExpanded ? " is-expanded" : "") + "\">" +
            "<button type=\"button\" class=\"as-needed-inactive-toggle as-needed-hidden-toggle\" aria-expanded=\"" +
            (asNeededHiddenLastTakenExpanded ? "true" : "false") + "\">Hidden from Last Taken (" + hiddenMedicationNames.length + ")</button>" +
            (asNeededHiddenLastTakenExpanded
                ? hiddenMedicationNames.map(function (name) {
                    return "<div class=\"as-needed-hidden-row\"><span class=\"as-needed-hidden-name\">" + escapeLastTakenText(name) +
                        "</span><button type=\"button\" class=\"history-action-btn edit as-needed-show-btn\" data-medication=\"" +
                        escapeLastTakenText(name) + "\">Show</button></div>";
                }).join("")
                : "") +
            "</div>"
        : "";

    const renderLastTakenEntry = function (medicationName) {
        const latestRecord = latestByMedication[medicationName];
        const latest = latestRecord.entry;
        const historyIndex = latestRecord.index;
        const dose = getAsNeededOccurrenceDose(latest);
        const noteText = latest.note ? String(latest.note) : "";
        const isExpanded = getAsNeededMedicationCompareKey(medicationName) ===
            getAsNeededMedicationCompareKey(expandedAsNeededHistoryMedicationName);
        const isFavorite = !!favoriteNameKeys[getAsNeededMedicationCompareKey(medicationName)];

        return "<div class=\"as-needed-entry" + (isExpanded ? " is-expanded" : "") + "\"><button type=\"button\" class=\"as-needed-history-toggle\" aria-expanded=\"" +
            (isExpanded ? "true" : "false") + "\" aria-label=\"" + (isExpanded ? "Collapse " : "Expand ") + medicationName +
            "\"><strong>" + medicationName + "</strong>" +
            (isFavorite ? "<span class=\"as-needed-favorite-badge\">★ Favorite</span>" : "") +
            "<span class=\"as-needed-history-date\">Last taken: " + formatDateTime(latest.dateTime) +
            "</span><span class=\"as-needed-history-meta\">Dose: " + formatAsNeededDose(dose.quantity, dose.unit) + "</span>" +
            (noteText ? "<span class=\"as-needed-history-meta as-needed-history-note\">Note: " + noteText + "</span>" : "") +
            "<span class=\"as-needed-history-chevron\" aria-hidden=\"true\">›</span></button><div class=\"history-entry-actions\"><button type=\"button\" class=\"history-action-btn edit as-needed-edit-btn\" data-index=\"" +
            historyIndex + "\">Edit</button><button type=\"button\" class=\"history-action-btn edit as-needed-favorite-btn\" data-medication=\"" +
            escapeLastTakenText(medicationName) + "\" data-favorite=\"" + (isFavorite ? "false" : "true") + "\">" +
            (isFavorite ? "Remove Favorite" : "★ Favorite") + "</button><button type=\"button\" class=\"history-action-btn edit as-needed-hide-btn\" data-medication=\"" +
            escapeLastTakenText(medicationName) +
            "\">Hide from Last Taken</button><button type=\"button\" class=\"history-action-btn delete medication-delete-btn as-needed-delete-btn\" data-index=\"" +
            historyIndex + "\" aria-label=\"Delete medication entry\">Delete Entry</button></div></div>";
    };

    const olderGroupHtml = olderMedicationNames.length
        ? "<div class=\"as-needed-inactive-group as-needed-older-group" + (asNeededOlderLastTakenExpanded ? " is-expanded" : "") + "\">" +
            "<button type=\"button\" class=\"as-needed-inactive-toggle as-needed-older-toggle\" aria-expanded=\"" +
            (asNeededOlderLastTakenExpanded ? "true" : "false") + "\">Older medications (" + olderMedicationNames.length + ")</button>" +
            (asNeededOlderLastTakenExpanded ? olderMedicationNames.map(renderLastTakenEntry).join("") : "") +
            "</div>"
        : "";

    asNeededLastTakenDisplay.innerHTML =
        "<h3 class=\"as-needed-history-heading\">As-Needed Medication History — Last Taken</h3>" +
        emptyVisibleHtml +
        visibleMedicationNames.map(renderLastTakenEntry).join("") + olderGroupHtml + hiddenGroupHtml;
}

function resetAsNeededMedicationForm() {
    removeHistoricalMedicationOptions();

    if (asNeededMedicationChoice) {
        const activeMedications = getActiveAsNeededMedications();
        if (activeMedications.length) {
            asNeededMedicationChoice.value = activeMedications[0].name;
        } else {
            asNeededMedicationChoice.value = "custom";
        }
    }

    if (asNeededMedicationNameInput) {
        asNeededMedicationNameInput.value = "";
        asNeededMedicationNameInput.style.display = "none";
    }

    if (asNeededMedicationCount) {
        asNeededMedicationCount.value = "1";
    }

    if (asNeededMedicationUnit) {
        asNeededMedicationUnit.value = "tablet";
    }

    if (asNeededMedicationNote) {
        asNeededMedicationNote.value = "";
    }

    if (asNeededDateTimeFields) {
        asNeededDateTimeFields.style.display = "none";
    }
    if (asNeededDateTimeInput) {
        asNeededDateTimeInput.value = "";
    }

    updateAsNeededMedicationNameInputVisibility();
}

function openAsNeededMedicationModal(historyIndex) {
    editingAsNeededHistoryIndex = Number.isInteger(historyIndex) ? historyIndex : -1;
    resetAsNeededMedicationForm();

    if (editingAsNeededHistoryIndex >= 0) {
        const entry = asNeededMedicationHistory[editingAsNeededHistoryIndex];
        if (!entry) {
            editingAsNeededHistoryIndex = -1;
        } else {
            const historicalMedicationName = normalizeAsNeededMedicationName(entry.medication);
            const hasHistoricalMedicationOption = Array.from(asNeededMedicationChoice.options)
                .some(function (option) {
                    return option.value === historicalMedicationName;
                });

            if (historicalMedicationName && !hasHistoricalMedicationOption) {
                const historicalOption = document.createElement("option");
                historicalOption.value = historicalMedicationName;
                historicalOption.textContent = historicalMedicationName +
                    (getAsNeededMedicationDefinitionByName(historicalMedicationName)
                        ? " (inactive)"
                        : " (historical)");
                historicalOption.dataset.historicalMedication = "true";
                asNeededMedicationChoice.insertBefore(
                    historicalOption,
                    asNeededMedicationChoice.querySelector("option[value=\"custom\"]")
                );
            }

            asNeededMedicationChoice.value = historicalMedicationName;
            updateAsNeededMedicationNameInputVisibility();
            const dose = getAsNeededOccurrenceDose(entry);
            asNeededMedicationCount.value = String(dose.quantity);
            asNeededMedicationUnit.value = dose.unit;
            asNeededMedicationNote.value = entry.note || "";

            if (asNeededDateTimeFields) {
                asNeededDateTimeFields.style.display = "block";
            }
            if (asNeededDateTimeInput) {
                asNeededDateTimeInput.value = entry.dateTime;
            }
        }
    }

    if (asNeededMedicationModalTitle) {
        asNeededMedicationModalTitle.textContent = editingAsNeededHistoryIndex >= 0
            ? "Edit As-Needed Medication Entry"
            : "Log As-Needed Medication";
    }

    if (deleteAsNeededMedicationBtn) {
        deleteAsNeededMedicationBtn.style.display = editingAsNeededHistoryIndex >= 0 ? "block" : "none";
    }

    if (asNeededMedicationModal) {
        asNeededMedicationModal.style.display = "block";
    }

    const asNeededMedicationModalContent = asNeededMedicationModal
        ? asNeededMedicationModal.querySelector(".modal-content")
        : null;
    if (asNeededMedicationModalContent) {
        asNeededMedicationModalContent.scrollTop = 0;
    }

    if (editingAsNeededHistoryIndex >= 0 && asNeededMedicationCount) {
        asNeededMedicationCount.focus({ preventScroll: true });
    } else if (asNeededMedicationChoice && asNeededMedicationChoice.value === "custom" && asNeededMedicationNameInput) {
        asNeededMedicationNameInput.focus();
    } else if (asNeededMedicationChoice) {
        asNeededMedicationChoice.focus();
    }
}

function closeAsNeededMedicationModal() {
    if (asNeededMedicationModal) {
        asNeededMedicationModal.style.display = "none";
    }
    removeHistoricalMedicationOptions();
}

function updateAsNeededMedicationNameInputVisibility() {
    if (!asNeededMedicationChoice || !asNeededMedicationNameInput) {
        return;
    }

    const isCustom = asNeededMedicationChoice.value === "custom";
    asNeededMedicationNameInput.style.display = isCustom ? "block" : "none";
    asNeededMedicationNameInput.required = isCustom;

    if (!isCustom) {
        asNeededMedicationNameInput.value = "";
        const definition = getAsNeededMedicationDefinitionByName(asNeededMedicationChoice.value);
        if (definition && asNeededMedicationCount && asNeededMedicationUnit) {
            asNeededMedicationCount.value = String(definition.defaultQuantity);
            asNeededMedicationUnit.value = definition.defaultUnit;
        }
    }
}

function updateManageMedicationsButtonLabel(isExpanded) {
    if (!manageMedicationsBtn) {
        return;
    }

    manageMedicationsBtn.textContent =
        "Manage Medications " + (isExpanded ? "▼" : "▶");
}

function isMedicationManagementModalOpen() {
    if (!manageMedicationsModal) {
        return false;
    }

    return window.getComputedStyle(manageMedicationsModal).display !== "none";
}

function resetMedicationManagementModalScrollToTop() {
    if (!manageMedicationsModalContent) {
        return;
    }

    manageMedicationsModalContent.scrollTop = 0;
}

function lockMedicationEditorBackgroundScroll() {
    medicationEditorLockedScrollTop = window.scrollY || window.pageYOffset || 0;
    document.documentElement.classList.add("medication-editor-open");
    document.body.classList.add("medication-editor-open");
    document.body.style.top = "-" + medicationEditorLockedScrollTop + "px";
}

function unlockMedicationEditorBackgroundScroll() {
    document.documentElement.classList.remove("medication-editor-open");
    document.body.classList.remove("medication-editor-open");
    document.body.style.top = "";
    window.scrollTo(0, medicationEditorLockedScrollTop);
}

function captureMedicationEditorReturnScrollSnapshot() {
    medicationEditorReturnScrollSnapshot = {
        panelScrollTop: manageMedicationsModalContent ? manageMedicationsModalContent.scrollTop : 0
    };
}

function restoreMedicationEditorReturnScrollSnapshot() {
    if (!medicationEditorReturnScrollSnapshot) {
        return;
    }

    if (manageMedicationsModalContent) {
        manageMedicationsModalContent.scrollTo({
            top: Math.max(0, medicationEditorReturnScrollSnapshot.panelScrollTop || 0),
            behavior: "auto"
        });
    }

    medicationEditorReturnScrollSnapshot = null;
}

function openMedicationManagementModal() {
    if (!manageMedicationsModal) {
        return;
    }

    manageMedicationsModal.style.display = "flex";
    setMedicationScheduleListVisibility(true);
    buildMedicationList();
    resetMedicationManagementModalScrollToTop();
    lockMedicationEditorBackgroundScroll();
    updateManageMedicationsButtonLabel(true);
}

function closeMedicationManagementModal() {
    if (!manageMedicationsModal || !isMedicationManagementModalOpen()) {
        return;
    }

    manageMedicationsModal.style.display = "none";
    medicationEditArea.innerHTML = "";
    medicationEditArea.style.display = "none";
    setMedicationScheduleListVisibility(true);
    setAddScheduleControlsVisibility(true);
    medicationEditorReturnScrollSnapshot = null;
    updateManageMedicationsButtonLabel(false);
    unlockMedicationEditorBackgroundScroll();
}

updateManageMedicationsButtonLabel(false);

if (manageMedicationsBtn) {
    manageMedicationsBtn.addEventListener("click", function (event) {
        if (event) {
            event.preventDefault();
        }

        if (isMedicationManagementModalOpen()) {
            return;
        }

        openMedicationManagementModal();
    });
}

if (closeManageMedicationsModalBtn) {
    closeManageMedicationsModalBtn.addEventListener("click", function (event) {
        if (event) {
            event.preventDefault();
        }

        closeMedicationManagementModal();
    });
}

if (manageMedicationsModal) {
    manageMedicationsModal.addEventListener("touchmove", function (event) {
        if (!manageMedicationsModalContent) {
            return;
        }

        if (!manageMedicationsModalContent.contains(event.target)) {
            event.preventDefault();
        }
    }, {
        passive: false
    });
}

if (scheduleNotesModal) {
    scheduleNotesModal.addEventListener("touchmove", function (event) {
        const content = scheduleNotesModal.querySelector(".schedule-notes-modal-content");
        if (!content) {
            return;
        }

        if (!content.contains(event.target)) {
            event.preventDefault();
        }
    }, {
        passive: false
    });

    scheduleNotesModal.addEventListener("click", function (event) {
        if (event.target === scheduleNotesModal) {
            closeScheduleNotesModal();
        }
    });
}

if (closeScheduleNotesModalBtn) {
    closeScheduleNotesModalBtn.addEventListener("click", function () {
        closeScheduleNotesModal();
    });
}

if (saveScheduleNotesModalBtn) {
    saveScheduleNotesModalBtn.addEventListener("click", function () {
        const group = getMedicationScheduleGroupById(activeScheduleNotesEventId);
        if (!group) {
            closeScheduleNotesModal();
            return;
        }

        group.notes = scheduleNotesModalInput
            ? scheduleNotesModalInput.value
            : "";

        saveMedicationSchedule();

        if (typeof window.buildMedicationList === "function" && isMedicationManagementModalOpen()) {
            window.buildMedicationList();
        }

        closeScheduleNotesModal();
    });
}

window.closeMedicationManagementModal = closeMedicationManagementModal;
window.isMedicationManagementModalOpen = isMedicationManagementModalOpen;
window.openMedicationScheduleNotesModal = openScheduleNotesModal;

const scheduleHistoryModal = document.getElementById("scheduleHistoryModal");
const scheduleHistoryModalTitle = document.getElementById("scheduleHistoryModalTitle");
const scheduleHistoryDisplay = document.getElementById("scheduleHistoryDisplay");
const scheduleHistoryShowMoreButton = document.getElementById("scheduleHistoryShowMoreButton");
const closeScheduleHistoryModalBtn = document.getElementById("closeScheduleHistoryModalBtn");
const scheduleHistoryEditModal = document.getElementById("scheduleHistoryEditModal");
const scheduleHistoryEditModalTitle = document.getElementById("scheduleHistoryEditModalTitle");
const scheduleHistoryEditDateTimeInput = document.getElementById("scheduleHistoryEditDateTimeInput");
const scheduleHistoryEditNote = document.getElementById("scheduleHistoryEditNote");
const saveScheduleHistoryEditBtn = document.getElementById("saveScheduleHistoryEditBtn");
const cancelScheduleHistoryEditBtn = document.getElementById("cancelScheduleHistoryEditBtn");

const SCHEDULE_HISTORY_INITIAL_COUNT = 14;
const SCHEDULE_HISTORY_SHOW_MORE_STEP = 30;
let activeScheduleHistoryPeriod = "";
let activeScheduleHistoryEventId = "";
let activeScheduleHistoryName = "";
let editingScheduleHistoryIndex = -1;
let editingScheduleHistorySnapshot = null;
let scheduleHistoryVisibleCount = SCHEDULE_HISTORY_INITIAL_COUNT;

// Parses "Sat Oct 03 2026" and "9:02 AM" manually; Date string parsing is unreliable on Safari.
function getScheduleHistoryEntryTimestamp(entry) {
    const dateMatch = String(entry && entry.date || "").match(/([A-Za-z]{3})\s+(\d{1,2})\s+(\d{4})/);
    if (!dateMatch) {
        return null;
    }

    const monthIndex = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
        .indexOf(dateMatch[1].toLowerCase());
    if (monthIndex < 0) {
        return null;
    }

    const clock = window.medicationScheduleCompat &&
        typeof window.medicationScheduleCompat.parseClockTimeTo24Hour === "function"
        ? window.medicationScheduleCompat.parseClockTimeTo24Hour(entry.time)
        : "";
    const clockParts = clock ? clock.split(":") : ["0", "0"];

    return new Date(
        Number(dateMatch[3]),
        monthIndex,
        Number(dateMatch[2]),
        Number(clockParts[0]),
        Number(clockParts[1])
    ).getTime();
}

function formatScheduleHistoryDate(entry) {
    const timestamp = getScheduleHistoryEntryTimestamp(entry);
    if (timestamp === null) {
        return String(entry && entry.date || "Unknown date");
    }

    return new Date(timestamp).toLocaleDateString([], {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric"
    });
}

// Editing requires both a parseable date and a parseable clock time; never guess.
function isScheduleHistoryEntryEditable(entry) {
    return getScheduleHistoryEntryTimestamp(entry) !== null &&
        !!window.medicationScheduleCompat.parseClockTimeTo24Hour(entry.time);
}

function getScheduleHistoryEntries(period) {
    const source = Array.isArray(medicationHistory) ? medicationHistory : [];

    return source.map(function (entry, index) {
        return { entry: entry, index: index };
    }).filter(function (item) {
        return item.entry && item.entry.period === period;
    }).sort(function (left, right) {
        const leftTime = getScheduleHistoryEntryTimestamp(left.entry);
        const rightTime = getScheduleHistoryEntryTimestamp(right.entry);

        if (leftTime !== null && rightTime !== null && leftTime !== rightTime) {
            return rightTime - leftTime;
        }

        return right.index - left.index;
    });
}

function renderScheduleHistory() {
    if (!scheduleHistoryDisplay) {
        return;
    }

    const entries = getScheduleHistoryEntries(activeScheduleHistoryPeriod);

    if (!entries.length) {
        scheduleHistoryDisplay.innerHTML = '<p class="history-empty">No history logged for this schedule yet.</p>';
        if (scheduleHistoryShowMoreButton) {
            scheduleHistoryShowMoreButton.hidden = true;
        }
        return;
    }

    const visibleEntries = entries.slice(0, scheduleHistoryVisibleCount);

    scheduleHistoryDisplay.innerHTML = visibleEntries.map(function (item) {
        const entry = item.entry;
        const timeLabel = String(entry.time || "").trim() || "--";
        const rowText = formatScheduleHistoryDate(entry) + " \u00b7 Logged at " + timeLabel;

        if (!isScheduleHistoryEntryEditable(entry)) {
            const plainRow = document.createElement("div");
            plainRow.className = "history-entry";
            const plainText = document.createElement("div");
            plainText.className = "history-entry-body";
            plainText.textContent = rowText;
            plainRow.appendChild(plainText);
            return plainRow.outerHTML;
        }

        const row = document.createElement("button");
        row.type = "button";
        row.className = "history-entry schedule-history-row";
        row.setAttribute("data-history-index", String(item.index));
        row.setAttribute("aria-label", "Edit " + rowText);
        const text = document.createElement("span");
        text.className = "history-entry-body";
        text.textContent = rowText;
        const chevron = document.createElement("span");
        chevron.className = "medication-card-notes-chevron";
        chevron.setAttribute("aria-hidden", "true");
        chevron.textContent = "\u203a";
        row.appendChild(text);
        row.appendChild(chevron);

        return row.outerHTML;
    }).join("");

    if (scheduleHistoryShowMoreButton) {
        scheduleHistoryShowMoreButton.hidden = entries.length <= visibleEntries.length;
    }
}

function closeScheduleHistoryModal() {
    if (!scheduleHistoryModal) {
        return;
    }

    scheduleHistoryModal.style.display = "none";
    closeScheduleHistoryEditModal();
    activeScheduleHistoryPeriod = "";
    activeScheduleHistoryEventId = "";
}

function pad2(value) {
    return String(value).padStart(2, "0");
}

function closeScheduleHistoryEditModal() {
    if (scheduleHistoryEditModal) {
        scheduleHistoryEditModal.style.display = "none";
    }
    if (scheduleHistoryEditNote) {
        scheduleHistoryEditNote.hidden = true;
    }
    editingScheduleHistoryIndex = -1;
    editingScheduleHistorySnapshot = null;
}

function openScheduleHistoryEditModal(index) {
    const entry = Array.isArray(medicationHistory) ? medicationHistory[index] : null;

    if (!scheduleHistoryEditModal || !scheduleHistoryEditDateTimeInput || !entry ||
        entry.period !== activeScheduleHistoryPeriod || !isScheduleHistoryEntryEditable(entry)) {
        return;
    }

    // Local components only; toISOString() would shift to UTC.
    const original = new Date(getScheduleHistoryEntryTimestamp(entry));
    scheduleHistoryEditDateTimeInput.value = original.getFullYear() + "-" +
        pad2(original.getMonth() + 1) + "-" + pad2(original.getDate()) + "T" +
        pad2(original.getHours()) + ":" + pad2(original.getMinutes());

    editingScheduleHistoryIndex = index;
    editingScheduleHistorySnapshot = { date: entry.date, period: entry.period, time: entry.time };

    if (scheduleHistoryEditModalTitle) {
        scheduleHistoryEditModalTitle.textContent = "Edit " + activeScheduleHistoryName + " Entry";
    }

    scheduleHistoryEditModal.style.display = "flex";
}

function saveScheduleHistoryEdit() {
    const snapshot = editingScheduleHistorySnapshot;
    const index = editingScheduleHistoryIndex;
    const current = Array.isArray(medicationHistory) ? medicationHistory[index] : null;

    if (!snapshot || !current || current.date !== snapshot.date ||
        current.period !== snapshot.period || current.time !== snapshot.time) {
        alert("This history entry changed and can no longer be edited. Please reopen History and try again.");
        closeScheduleHistoryEditModal();
        renderScheduleHistory();
        return;
    }

    const match = String(scheduleHistoryEditDateTimeInput ? scheduleHistoryEditDateTimeInput.value : "")
        .match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    if (!match) {
        alert("Please enter a valid date and time.");
        return;
    }

    const edited = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5]));
    if (isNaN(edited.getTime()) || edited.getMonth() !== Number(match[2]) - 1) {
        alert("Please enter a valid date and time.");
        return;
    }

    const newDate = edited.toDateString();
    const newTime = edited.toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit"
    });

    const hasDuplicate = medicationHistory.some(function (entry, entryIndex) {
        return entryIndex !== index && entry && entry.period === snapshot.period && entry.date === newDate;
    });
    if (hasDuplicate) {
        alert("That schedule already has a history entry for this date.");
        return;
    }

    current.date = newDate;
    current.time = newTime;
    localStorage.setItem("medicationHistory", JSON.stringify(medicationHistory));

    const key = activeScheduleHistoryEventId;
    const today = new Date().toDateString();
    const log = medicationLog[key];
    const oldMatchesLog = !!(log && log.logged && log.date === snapshot.date && log.time === snapshot.time);
    let logChanged = false;

    if (oldMatchesLog) {
        if (newDate === today) {
            medicationLog[key] = { logged: true, date: newDate, time: newTime };
        } else if (newDate === snapshot.date) {
            log.time = newTime;
        } else {
            medicationLog[key] = {};
        }
        logChanged = true;
    } else if (newDate === today && !(log && log.logged && log.date === today)) {
        medicationLog[key] = { logged: true, date: newDate, time: newTime };
        logChanged = true;
    }

    if (logChanged) {
        saveMedicationLog();
        if (typeof window.refreshMedicationPeriodStatus === "function") {
            window.refreshMedicationPeriodStatus(key);
        }
    }

    closeScheduleHistoryEditModal();
    renderScheduleHistory();
}

function openScheduleHistoryModal(eventId) {
    if (!scheduleHistoryModal || !window.medicationScheduleCompat ||
        typeof window.medicationScheduleCompat.getMedicationHistoryPeriod !== "function") {
        return;
    }

    activeScheduleHistoryPeriod = window.medicationScheduleCompat.getMedicationHistoryPeriod(eventId);
    activeScheduleHistoryEventId = eventId;
    scheduleHistoryVisibleCount = SCHEDULE_HISTORY_INITIAL_COUNT;

    const group = getMedicationScheduleGroupById(eventId);
    const displayName = group && group.name ? group.name : activeScheduleHistoryPeriod;
    activeScheduleHistoryName = displayName;
    if (scheduleHistoryModalTitle) {
        scheduleHistoryModalTitle.textContent = displayName + " History";
    }

    renderScheduleHistory();
    scheduleHistoryModal.style.display = "flex";

    const content = scheduleHistoryModal.querySelector(".schedule-history-modal-content");
    if (content) {
        content.scrollTop = 0;
    }
}

if (scheduleHistoryModal) {
    scheduleHistoryModal.addEventListener("touchmove", function (event) {
        const content = scheduleHistoryModal.querySelector(".schedule-history-modal-content");
        if (content && !content.contains(event.target)) {
            event.preventDefault();
        }
    }, {
        passive: false
    });

    scheduleHistoryModal.addEventListener("click", function (event) {
        if (event.target === scheduleHistoryModal) {
            closeScheduleHistoryModal();
        }
    });
}

if (closeScheduleHistoryModalBtn) {
    closeScheduleHistoryModalBtn.addEventListener("click", closeScheduleHistoryModal);
}

if (scheduleHistoryShowMoreButton) {
    scheduleHistoryShowMoreButton.addEventListener("click", function () {
        scheduleHistoryVisibleCount += SCHEDULE_HISTORY_SHOW_MORE_STEP;
        renderScheduleHistory();
    });
}

if (scheduleHistoryDisplay) {
    scheduleHistoryDisplay.addEventListener("click", function (event) {
        const editRow = event.target.closest(".schedule-history-row");
        if (!editRow || !scheduleHistoryDisplay.contains(editRow)) {
            return;
        }

        const historyIndex = Number(editRow.getAttribute("data-history-index"));
        if (Number.isInteger(historyIndex)) {
            openScheduleHistoryEditModal(historyIndex);
        }
    });
}

if (scheduleHistoryEditModal) {
    scheduleHistoryEditModal.addEventListener("touchmove", function (event) {
        const content = scheduleHistoryEditModal.querySelector(".schedule-history-modal-content");
        if (content && !content.contains(event.target)) {
            event.preventDefault();
        }
    }, {
        passive: false
    });

    scheduleHistoryEditModal.addEventListener("click", function (event) {
        if (event.target === scheduleHistoryEditModal) {
            closeScheduleHistoryEditModal();
        }
    });
}

if (saveScheduleHistoryEditBtn) {
    saveScheduleHistoryEditBtn.addEventListener("click", saveScheduleHistoryEdit);
}

if (cancelScheduleHistoryEditBtn) {
    cancelScheduleHistoryEditBtn.addEventListener("click", closeScheduleHistoryEditModal);
}

window.openMedicationScheduleHistoryModal = openScheduleHistoryModal;

// Opens the existing history editor for today's taken record without opening the history list.
function openMedicationTakenTimeEditor(eventId) {
    const compat = window.medicationScheduleCompat;
    const log = medicationLog && medicationLog[eventId];

    if (!compat || typeof compat.getMedicationHistoryPeriod !== "function" ||
        !log || !log.logged || log.date !== new Date().toDateString()) {
        alert("No taken time was found for today to edit.");
        return;
    }

    const period = compat.getMedicationHistoryPeriod(eventId);
    const history = Array.isArray(medicationHistory) ? medicationHistory : [];
    let index = -1;

    history.forEach(function (entry, entryIndex) {
        if (entry && entry.period === period && entry.date === log.date &&
            (index === -1 || entry.time === log.time)) {
            index = entryIndex;
        }
    });

    if (index === -1 || !isScheduleHistoryEntryEditable(history[index])) {
        alert("This taken time can't be edited here because no matching history record was found.");
        return;
    }

    const group = getMedicationScheduleGroupById(eventId);
    activeScheduleHistoryPeriod = period;
    activeScheduleHistoryEventId = eventId;
    activeScheduleHistoryName = group && group.name ? group.name : period;

    openScheduleHistoryEditModal(index);

    if (editingScheduleHistoryIndex !== index) {
        return;
    }

    if (scheduleHistoryEditNote) {
        scheduleHistoryEditNote.hidden = false;
    }
}

window.openMedicationTakenTimeEditor = openMedicationTakenTimeEditor;

function buildMedicationList() {

    setMedicationScheduleListVisibility(true);
    medicationEditor.innerHTML = "";
    medicationEditArea.innerHTML = "";
    medicationEditArea.style.display = "none";

    if (!Array.isArray(personalMedicationSchedule)) {
        personalMedicationSchedule = [];
    }

    if (window.medicationScheduleCompat && typeof window.medicationScheduleCompat.normalizeMedicationScheduleEvents === "function") {
        personalMedicationSchedule = window.medicationScheduleCompat.normalizeMedicationScheduleEvents(personalMedicationSchedule);
    }

    const hasRegularSchedules = personalMedicationSchedule.length > 0;
    let firstUseRegularButton = null;

    if (hasRegularSchedules) {
        const scheduleHint = document.createElement("p");
        scheduleHint.className = "medication-editor-hint";
        scheduleHint.innerHTML = "<strong>Manage your Medication Schedule</strong><br>Set up your medication schedule and add medications to each schedule event.";
        medicationEditor.appendChild(scheduleHint);
    } else {
        const firstUseSection = document.createElement("section");
        firstUseSection.className = "medication-schedule-section medication-first-use";

        const firstUseTitle = document.createElement("h4");
        firstUseTitle.className = "medication-schedule-title";
        firstUseTitle.textContent = "Add a Medication";
        firstUseSection.appendChild(firstUseTitle);

        const firstUseDescription = document.createElement("p");
        firstUseDescription.className = "medication-editor-hint";
        firstUseDescription.textContent = "Choose the type of medication to add. A regular medication uses a named time, such as Breakfast, Lunch, Dinner, or Bedtime.";
        firstUseSection.appendChild(firstUseDescription);

        const firstUseActions = document.createElement("div");
        firstUseActions.className = "medication-editor-actions compact-actions";

        firstUseRegularButton = document.createElement("button");
        firstUseRegularButton.type = "button";
        firstUseRegularButton.textContent = "Regular Medication";

        const firstUseInjectableButton = document.createElement("button");
        firstUseInjectableButton.type = "button";
        firstUseInjectableButton.textContent = "Injectable Medication";

        firstUseActions.appendChild(firstUseRegularButton);
        firstUseActions.appendChild(firstUseInjectableButton);
        firstUseSection.appendChild(firstUseActions);
        medicationEditor.appendChild(firstUseSection);

        firstUseInjectableButton.addEventListener("click", function () {
            const addInjectableButton = medicationEditor.querySelector(".injectable-medication-add-btn");
            if (addInjectableButton) {
                addInjectableButton.click();
            }
        });
    }

    const sortedSchedule = window.medicationScheduleCompat && typeof window.medicationScheduleCompat.sortMedicationScheduleItems === "function"
        ? window.medicationScheduleCompat.sortMedicationScheduleItems(personalMedicationSchedule, function (group) {
            return window.medicationScheduleCompat.getMedicationScheduleItemMinutes
                ? window.medicationScheduleCompat.getMedicationScheduleItemMinutes(group, group && group.time)
                : null;
        })
        : personalMedicationSchedule.slice();

    sortedSchedule.forEach(function (group) {

        const groupName = group && group.name ? group.name : (group && group.time ? group.time : "Schedule");

        const section = document.createElement("section");
        section.className = "medication-schedule-section";

        const title = document.createElement("h4");
        title.className = "medication-schedule-title";
        title.textContent = groupName;
        section.appendChild(title);

        const list = document.createElement("ul");
        list.className = "medication-schedule-list";

        if (Array.isArray(group.medications) && group.medications.length) {
            group.medications.forEach(function (medicationName) {
                const item = document.createElement("li");
                item.textContent = medicationName;

                list.appendChild(item);
            });
        } else {
            const emptyItem = document.createElement("li");
            emptyItem.className = "medication-schedule-empty";
            emptyItem.textContent = "No medications yet.";
            list.appendChild(emptyItem);
        }

        section.appendChild(list);

        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.className = "editMedicationBtn";
        editButton.dataset.eventId = group.id;
        editButton.textContent = "Edit " + groupName;
        section.appendChild(editButton);

        medicationEditor.appendChild(section);

    });

    renderInjectableMedicationManagement();

    const addTimeContainer = document.createElement("div");
    addTimeContainer.className = "add-medication-time-block";
    addTimeContainer.id = "addMedicationTimeControls";
    if (!hasRegularSchedules) {
        addTimeContainer.style.display = "none";
    }

    const addTimeLabel = document.createElement("label");
    addTimeLabel.setAttribute("for", "newMedicationTimeInput");
    addTimeLabel.textContent = hasRegularSchedules
        ? "Add Another Medication Schedule"
        : "When do you usually take this medication?";
    addTimeContainer.appendChild(addTimeLabel);

    const addTimeInput = document.createElement("input");
    addTimeInput.type = "text";
    addTimeInput.id = "newMedicationTimeInput";
    if (!hasRegularSchedules) {
        addTimeInput.placeholder = "Example: Breakfast or Early Morning";
    }
    addTimeInput.style.width = "100%";
    addTimeContainer.appendChild(addTimeInput);

    const addTimeButton = document.createElement("button");
    addTimeButton.type = "button";
    addTimeButton.id = "addMedicationTimeBtn";
    addTimeButton.textContent = hasRegularSchedules
        ? "Add Schedule"
        : "Add This Medication Time";
    addTimeContainer.appendChild(addTimeButton);

    medicationEditor.appendChild(addTimeContainer);

    if (firstUseRegularButton) {
        firstUseRegularButton.addEventListener("click", function () {
            addTimeContainer.style.display = "grid";
            addTimeInput.focus();
        });
    }

    addTimeButton.addEventListener("click", function () {
        const normalized = addTimeInput.value.trim();
        if (!normalized) {
            alert("Please enter a schedule time.");
            return;
        }

        const exists = personalMedicationSchedule.some(function (group) {
            const groupName = group && group.name ? group.name : group.time;
            return String(groupName || "").toLowerCase() === normalized.toLowerCase();
        });

        if (exists) {
            alert("That schedule time already exists.");
            return;
        }

        const normalizedClockTime = window.medicationScheduleCompat && typeof window.medicationScheduleCompat.parseClockTimeTo24Hour === "function"
            ? window.medicationScheduleCompat.parseClockTimeTo24Hour(normalized)
            : "";

        personalMedicationSchedule.push({
            id: "event" + Date.now(),
            name: normalized,
            time: normalizedClockTime,
            order: personalMedicationSchedule.length + 1,
            medications: []
        });

        addTimeInput.value = "";
        saveMedicationSchedule();
        buildMedicationList();
    });

    document.querySelectorAll(".editMedicationBtn")
        .forEach(function (button) {

            button.addEventListener("click", function () {

                const group =
                    personalMedicationSchedule.find(
                        item => item.id === this.dataset.eventId
                    );

                if (!group) {
                    return;
                }

                captureMedicationEditorReturnScrollSnapshot();
                setAddScheduleControlsVisibility(false);
                showMedicationEditor(group);
                scrollMedicationEditorIntoView(medicationEditArea);

            });

        });

}

function setAddScheduleControlsVisibility(isVisible) {
    const addTimeContainer = document.getElementById("addMedicationTimeControls");
    if (!addTimeContainer) {
        return;
    }

    addTimeContainer.style.display = isVisible ? "grid" : "none";
}

function setMedicationScheduleListVisibility(isVisible) {
    if (!medicationEditor) {
        return;
    }

    medicationEditor.style.display = isVisible ? "block" : "none";
}

function closeMedicationEditor() {
    medicationEditArea.innerHTML = "";
    medicationEditArea.style.display = "none";
    setMedicationScheduleListVisibility(true);
    setAddScheduleControlsVisibility(true);
    restoreMedicationEditorReturnScrollSnapshot();
    activeMedicationEditorGroupId = "";
    medicationEditorDraftMedications = [];
}

function getMedicationEditorScrollContainer() {
    return manageMedicationsModalContent || null;
}

function scrollMedicationListToTop() {
    const scrollContainer = getMedicationEditorScrollContainer();
    if (scrollContainer) {
        scrollContainer.scrollTo({
            top: 0,
            behavior: "auto"
        });
        return;
    }

}

function scrollMedicationEditorIntoView(targetElement) {
    const target = targetElement || medicationEditArea;
    if (!target) {
        return;
    }

    window.requestAnimationFrame(function () {
        const scrollContainer = getMedicationEditorScrollContainer();
        if (scrollContainer && scrollContainer.scrollHeight > scrollContainer.clientHeight) {
            const containerRect = scrollContainer.getBoundingClientRect();
            const targetRect = target.getBoundingClientRect();

            const scrollTop =
                scrollContainer.scrollTop +
                (targetRect.top - containerRect.top) -
                12;

            scrollContainer.scrollTo({
                top: Math.max(0, scrollTop),
                behavior: "auto"
            });
        }
    });
}

const injectableDayNames = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday"
];

function getMedicationDefinitionCompat() {
    return window.medicationDefinitionCompat || null;
}

function getInjectableMedicationDefinitions() {
    const compat = getMedicationDefinitionCompat();
    if (!compat || typeof compat.loadMedicationDefinitions !== "function") {
        return [];
    }

    return compat.loadMedicationDefinitions().filter(function (definition) {
        return definition && definition.route === "injection";
    });
}

function getInjectableRegimenForMedication(regimens, medicationId) {
    return regimens.find(function (regimen) {
        return regimen && regimen.medicationId === medicationId;
    }) || null;
}

function getInjectableRegimenLabel(regimen) {
    if (!regimen || regimen.frequency !== "weekly" ||
        !Number.isInteger(regimen.dayOfWeek) ||
        !injectableDayNames[regimen.dayOfWeek]) {
        return "Weekly schedule not configured";
    }

    return "Every " + injectableDayNames[regimen.dayOfWeek];
}

function refreshInjectableMedicationPresentation() {
    if (typeof window.renderMedicationScheduleCards === "function") {
        window.renderMedicationScheduleCards();
    }
}

function createInjectableDaySelect(selectedDay) {
    const select = document.createElement("select");
    select.id = "injectableDayOfWeekInput";
    select.className = "medication-edit-input";
    select.setAttribute("aria-label", "Weekly day");

    injectableDayNames.forEach(function (dayName, dayOfWeek) {
        const option = document.createElement("option");
        option.value = String(dayOfWeek);
        option.textContent = dayName;
        select.appendChild(option);
    });

    select.value = Number.isInteger(selectedDay) && selectedDay >= 0 && selectedDay <= 6
        ? String(selectedDay)
        : "5";
    return select;
}

function saveInjectableDefinition(definition, nameInput, daySelect, isNew) {
    const compat = getMedicationDefinitionCompat();
    if (!compat || typeof compat.loadMedicationDefinitions !== "function" ||
        typeof compat.saveMedicationDefinitions !== "function" ||
        typeof compat.loadInjectableMedicationRegimens !== "function" ||
        typeof compat.saveInjectableMedicationRegimens !== "function") {
        return;
    }

    const name = nameInput.value.replace(/\s+/g, " ").trim();
    const dayOfWeek = Number(daySelect.value);
    if (!name) {
        alert("Please enter an injectable medication name.");
        nameInput.focus();
        return;
    }

    if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
        alert("Please select a valid weekly day.");
        daySelect.focus();
        return;
    }

    const definitions = compat.loadMedicationDefinitions();
    const duplicate = definitions.some(function (existing) {
        return existing.active && existing.id !== (definition ? definition.id : "") &&
            String(existing.name || "").trim().toLowerCase() === name.toLowerCase();
    });
    if (duplicate) {
        alert("An active medication with that name already exists.");
        nameInput.focus();
        return;
    }

    const savedDefinition = definition
        ? Object.assign({}, definition, {
            name: name,
            route: "injection"
        })
        : {
            id: compat.generateMedicationDefinitionId(),
            name: name,
            route: "injection",
            active: true
        };
    const nextDefinitions = isNew
        ? definitions.concat(savedDefinition)
        : definitions.map(function (existing) {
            return existing.id === savedDefinition.id ? savedDefinition : existing;
        });

    compat.saveMedicationDefinitions(nextDefinitions);

    const regimens = compat.loadInjectableMedicationRegimens();
    const nextRegimen = {
        medicationId: savedDefinition.id,
        frequency: "weekly",
        dayOfWeek: dayOfWeek
    };
    const nextRegimens = regimens.some(function (regimen) {
        return regimen.medicationId === savedDefinition.id;
    })
        ? regimens.map(function (regimen) {
            return regimen.medicationId === savedDefinition.id ? nextRegimen : regimen;
        })
        : regimens.concat(nextRegimen);
    compat.saveInjectableMedicationRegimens(nextRegimens);

    buildMedicationList();
    refreshInjectableMedicationPresentation();
}

function setInjectableDefinitionActive(definition, isActive) {
    const compat = getMedicationDefinitionCompat();
    if (!compat || typeof compat.loadMedicationDefinitions !== "function" ||
        typeof compat.saveMedicationDefinitions !== "function") {
        return;
    }

    const definitions = compat.loadMedicationDefinitions();
    const duplicateActiveName = isActive && definitions.some(function (existing) {
        return existing.active && existing.id !== definition.id &&
            String(existing.name || "").trim().toLowerCase() ===
            String(definition.name || "").trim().toLowerCase();
    });
    if (duplicateActiveName) {
        alert("An active medication with that name already exists.");
        return;
    }

    compat.saveMedicationDefinitions(definitions.map(function (existing) {
        return existing.id === definition.id
            ? Object.assign({}, existing, { active: isActive })
            : existing;
    }));
    buildMedicationList();
    refreshInjectableMedicationPresentation();
}

function renderInjectableMedicationManagement() {
    const compat = getMedicationDefinitionCompat();
    if (!compat || !medicationEditor ||
        typeof compat.loadMedicationDefinitions !== "function") {
        return;
    }

    const definitions = getInjectableMedicationDefinitions();
    const regimens = typeof compat.loadInjectableMedicationRegimens === "function"
        ? compat.loadInjectableMedicationRegimens()
        : [];
    const section = document.createElement("section");
    section.className = "medication-schedule-section injectable-medication-management";

    const title = document.createElement("h4");
    title.className = "medication-schedule-title";
    title.textContent = "Injectable Medications";
    section.appendChild(title);

    const list = document.createElement("div");
    list.className = "injectable-medication-definition-list";

    if (!definitions.length) {
        const empty = document.createElement("p");
        empty.className = "medication-schedule-empty";
        empty.textContent = "No injectable medications added yet.";
        list.appendChild(empty);
    }

    definitions.forEach(function (definition) {
        const row = document.createElement("div");
        row.className = "injectable-medication-definition-row" +
            (definition.active ? "" : " is-inactive");

        const details = document.createElement("div");
        details.className = "injectable-medication-definition-details";
        const name = document.createElement("strong");
        name.textContent = definition.name;
        const schedule = document.createElement("span");
        schedule.textContent = getInjectableRegimenLabel(
            getInjectableRegimenForMedication(regimens, definition.id)
        );
        details.appendChild(name);
        details.appendChild(schedule);

        const actions = document.createElement("div");
        actions.className = "injectable-medication-definition-actions";
        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.className = "editMedicationBtn";
        editButton.textContent = "Edit " + definition.name;
        editButton.addEventListener("click", function () {
            openInjectableDefinitionEditor(section, definition);
        });
        const toggleButton = document.createElement("button");
        toggleButton.type = "button";
        toggleButton.className = definition.active
            ? "injectable-medication-deactivate-btn"
            : "injectable-medication-activate-btn";
        toggleButton.textContent = definition.active ? "Deactivate" : "Activate";
        toggleButton.setAttribute("aria-label", (definition.active ? "Deactivate " : "Activate ") + definition.name);
        toggleButton.addEventListener("click", function () {
            setInjectableDefinitionActive(definition, !definition.active);
        });
        actions.appendChild(editButton);
        actions.appendChild(toggleButton);

        row.appendChild(details);
        row.appendChild(actions);
        list.appendChild(row);
    });

    section.appendChild(list);

    const addButton = document.createElement("button");
    addButton.type = "button";
    addButton.className = "editMedicationBtn injectable-medication-add-btn";
    addButton.textContent = "Add Injectable Medication";
    addButton.addEventListener("click", function () {
        openInjectableDefinitionEditor(section, null);
    });
    section.appendChild(addButton);
    medicationEditor.appendChild(section);
}

function openInjectableDefinitionEditor(section, definition) {
    const compat = getMedicationDefinitionCompat();
    if (!compat || typeof compat.loadInjectableMedicationRegimens !== "function") {
        return;
    }

    const existingEditor = section.querySelector(".injectable-medication-definition-editor");
    if (existingEditor) {
        existingEditor.remove();
    }

    const regimens = compat.loadInjectableMedicationRegimens();
    const regimen = definition
        ? getInjectableRegimenForMedication(regimens, definition.id)
        : null;
    const editor = document.createElement("div");
    editor.className = "injectable-medication-definition-editor";

    const nameLabel = document.createElement("label");
    nameLabel.setAttribute("for", "injectableMedicationNameInput");
    nameLabel.textContent = "Medication Name";
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.id = "injectableMedicationNameInput";
    nameInput.className = "medication-edit-input";
    nameInput.value = definition ? definition.name : "";

    const routeLabel = document.createElement("label");
    routeLabel.textContent = "Route";
    const routeValue = document.createElement("span");
    routeValue.className = "injectable-medication-route-value";
    routeValue.textContent = "Injection";

    const frequencyLabel = document.createElement("label");
    frequencyLabel.setAttribute("for", "injectableFrequencyInput");
    frequencyLabel.textContent = "Frequency";
    const frequencySelect = document.createElement("select");
    frequencySelect.id = "injectableFrequencyInput";
    frequencySelect.className = "medication-edit-input";
    const weeklyOption = document.createElement("option");
    weeklyOption.value = "weekly";
    weeklyOption.textContent = "Weekly";
    frequencySelect.appendChild(weeklyOption);

    const dayLabel = document.createElement("label");
    dayLabel.setAttribute("for", "injectableDayOfWeekInput");
    dayLabel.textContent = "Day of week";
    const daySelect = createInjectableDaySelect(regimen ? regimen.dayOfWeek : 5);

    const fields = document.createElement("div");
    fields.className = "injectable-medication-definition-fields";
    [[nameLabel, nameInput], [routeLabel, routeValue], [frequencyLabel, frequencySelect], [dayLabel, daySelect]]
        .forEach(function (field) {
            const group = document.createElement("div");
            group.appendChild(field[0]);
            group.appendChild(field[1]);
            fields.appendChild(group);
        });

    const actions = document.createElement("div");
    actions.className = "medication-editor-actions compact-actions";
    const saveButton = document.createElement("button");
    saveButton.type = "button";
    saveButton.className = "editMedicationBtn";
    saveButton.textContent = "Save Injectable";
    saveButton.addEventListener("click", function () {
        if (frequencySelect.value !== "weekly") {
            alert("Please select Weekly frequency.");
            return;
        }
        if (definition && definition.route !== "injection") {
            alert("The medication route must be Injection.");
            return;
        }
        saveInjectableDefinition(definition, nameInput, daySelect, !definition);
    });
    const cancelButton = document.createElement("button");
    cancelButton.type = "button";
    cancelButton.className = "injectable-medication-cancel-btn";
    cancelButton.textContent = "Cancel";
    cancelButton.addEventListener("click", function () {
        editor.remove();
    });
    actions.appendChild(saveButton);
    actions.appendChild(cancelButton);

    editor.appendChild(fields);
    editor.appendChild(actions);
    section.appendChild(editor);
    nameInput.focus();
}

function normalizeMedicationDraftItems(items) {
    if (!Array.isArray(items)) {
        return [];
    }

    return items.map(function (item) {
        return String(item || "").trim();
    }).filter(function (item) {
        return !!item;
    });
}

function medicationDraftHasValue(medicationName) {
    const normalized = String(medicationName || "").trim().toLowerCase();
    if (!normalized) {
        return false;
    }

    return medicationEditorDraftMedications.some(function (item) {
        return String(item || "").trim().toLowerCase() === normalized;
    });
}

function confirmMedicationDraftRemove(medicationName) {
    const label = String(medicationName || "medication").trim() || "medication";
    return window.confirm(
        "Remove Medication?\n\nAre you sure you want to remove " +
        label +
        " from this schedule?"
    );
}

function setMedicationEditorStatusMessage(messageText) {
    medicationEditorStatusMessage = String(messageText || "").trim();

    const statusElement = document.getElementById("medicationDraftStatusMessage");
    if (!statusElement) {
        return;
    }

    if (!medicationEditorStatusMessage) {
        statusElement.textContent = "";
        statusElement.style.display = "none";
        return;
    }

    statusElement.textContent = medicationEditorStatusMessage;
    statusElement.style.display = "block";
}

function syncMedicationDraftsToEditor() {
    const list = document.getElementById("currentMedicationList");
    if (!list) {
        return;
    }

    medicationEditorDraftMedications = normalizeMedicationDraftItems(medicationEditorDraftMedications);
    list.innerHTML = "";

    if (!medicationEditorDraftMedications.length) {
        const emptyState = document.createElement("p");
        emptyState.className = "medication-draft-empty";
        emptyState.textContent = "No medications added yet.";
        list.appendChild(emptyState);
        return;
    }

    medicationEditorDraftMedications.forEach(function (medicationName, index) {
        const row = document.createElement("div");
        row.className = "medication-draft-row";

        const input = document.createElement("input");
        input.type = "text";
        input.className = "medication-edit-input medication-draft-input";
        input.value = medicationName;
        input.setAttribute("aria-label", "Medication " + (index + 1));

        input.addEventListener("input", function () {
            medicationEditorDraftMedications[index] = input.value;
        });

        const removeButton = document.createElement("button");
        removeButton.type = "button";
        removeButton.className = "medication-draft-remove-btn";
        removeButton.textContent = "Remove";
        removeButton.addEventListener("click", function () {
            if (!confirmMedicationDraftRemove(medicationEditorDraftMedications[index])) {
                return;
            }

            medicationEditorDraftMedications.splice(index, 1);
            syncMedicationDraftsToEditor();
        });

        row.appendChild(input);
        row.appendChild(removeButton);
        list.appendChild(row);
    });
}

function addMedicationDraftFromInput() {
    const input = document.getElementById("newMedicationInput");
    if (!input) {
        return false;
    }

    const medicationName = input.value.trim();
    if (!medicationName) {
        return false;
    }

    if (medicationDraftHasValue(medicationName)) {
        input.value = "";
        return false;
    }

    medicationEditorDraftMedications.push(medicationName);
    input.value = "";
    syncMedicationDraftsToEditor();
    setMedicationEditorStatusMessage(
        "✓ " + medicationName + " added. Tap Save to keep this change."
    );

    if (typeof input.blur === "function") {
        input.blur();
    }

    return true;
}

function commitMedicationDraftsToGroup(group) {
    if (!group) {
        return;
    }

    const normalizedDrafts = normalizeMedicationDraftItems(medicationEditorDraftMedications);
    const pendingInput = document.getElementById("newMedicationInput");
    const pendingMedication = pendingInput ? pendingInput.value.trim() : "";

    if (pendingMedication) {
        const isDuplicate = normalizedDrafts.some(function (item) {
            return item.toLowerCase() === pendingMedication.toLowerCase();
        });

        if (!isDuplicate) {
            normalizedDrafts.push(pendingMedication);
        }

        if (pendingInput) {
            pendingInput.value = "";
        }
    }

    group.medications = normalizeMedicationDraftItems(normalizedDrafts);
    medicationEditorDraftMedications = group.medications.slice();

    if (window.medicationCenterCapabilities &&
        typeof window.medicationCenterCapabilities.onMedicationConfigured === "function") {
        group.medications.forEach(function (medicationName) {
            window.medicationCenterCapabilities.onMedicationConfigured(medicationName);
        });
    }
}

function showNotesEditor(group) {

    const groupName = group && group.name ? group.name : (group && group.time ? group.time : "Schedule");

    medicationEditArea.innerHTML = `
<div class="medication-edit-card">
    <h4>${groupName} Notes</h4>

    <label for="groupNotesInput">Schedule Notes</label>
    <textarea
        id="groupNotesInput"
        rows="5"
        class="medication-edit-input"
    >${group.notes || ""}</textarea>

    <div class="medication-editor-actions compact-actions">
        <button id="saveNotesBtn" type="button">Save Notes</button>
        <button id="closeNotesBtn" type="button">Close</button>
    </div>
</div>
`;

    medicationEditArea.style.display = "block";
    setMedicationScheduleListVisibility(false);

    document.getElementById("saveNotesBtn")
        .addEventListener("click", function () {

            group.notes =
                document.getElementById("groupNotesInput").value;

            saveMedicationSchedule();

            showMedicationEditor(group);
            scrollMedicationEditorIntoView(medicationEditArea);

        });

    document.getElementById("closeNotesBtn")
        .addEventListener("click", function () {
            showMedicationEditor(group);
            scrollMedicationEditorIntoView(medicationEditArea);
        });

}

function showMedicationEditor(group) {

    const groupName = group && group.name ? group.name : (group && group.time ? group.time : "Schedule");
    const groupTime = window.medicationScheduleCompat && typeof window.medicationScheduleCompat.parseClockTimeTo24Hour === "function"
        ? window.medicationScheduleCompat.parseClockTimeTo24Hour(group && group.time ? group.time : "")
        : (group && group.time ? group.time : "");

    activeMedicationEditorGroupId = group && group.id ? group.id : "";
    medicationEditorDraftMedications = Array.isArray(group && group.medications)
        ? group.medications.slice()
        : [];
    medicationEditorStatusMessage = "";

    medicationEditArea.innerHTML = `
<div class="medication-edit-card">
    <h4>Editing ${groupName}</h4>

    <div class="medication-edit-grid">
        <div>
            <label for="editScheduleEventNameInput">Schedule Event Name</label>
            <input type="text" id="editScheduleEventNameInput" class="medication-edit-input">
        </div>
        <div>
            <label for="editScheduleEventTimeInput">Scheduled Time</label>
            <input type="time" id="editScheduleEventTimeInput" class="medication-edit-input">
        </div>
    </div>

    <label for="newMedicationInput">New Medication</label>
    <div class="medication-add-medication-row">
        <input type="text" id="newMedicationInput" class="medication-edit-input" autocomplete="off">
        <button id="addMedicationBtn" type="button">Add Medication</button>
    </div>

    <p id="medicationDraftStatusMessage" class="medication-draft-status" style="display: none;" aria-live="polite"></p>

    <div class="medication-current-list-block">
        <label>Existing Medications</label>
        <div id="currentMedicationList" class="medication-current-list" aria-live="polite"></div>
    </div>

    <div class="medication-editor-secondary-actions">
        <button id="openNotesEditorBtn" type="button">Notes</button>
        <button id="deleteScheduleBtn" type="button">Delete Schedule</button>
    </div>

    <div class="medication-editor-actions compact-actions">
        <button id="saveMedicationBtn" type="button">Save</button>
        <button id="cancelMedicationEditBtn" type="button">Cancel</button>
    </div>
</div>
`;

    medicationEditArea.style.display = "block";
    setMedicationScheduleListVisibility(false);

    const editScheduleEventNameInput = document.getElementById("editScheduleEventNameInput");
    const editScheduleEventTimeInput = document.getElementById("editScheduleEventTimeInput");

    if (editScheduleEventNameInput) {
        editScheduleEventNameInput.value = groupName;
    }

    if (editScheduleEventTimeInput) {
        editScheduleEventTimeInput.value = groupTime;
    }

    syncMedicationDraftsToEditor();

    function registerKeyboardVisibilityFocus(inputElement) {
        if (!inputElement) {
            return;
        }

        let pendingFocusScrollId = null;

        inputElement.addEventListener("focus", function () {
            if (pendingFocusScrollId) {
                window.clearTimeout(pendingFocusScrollId);
            }

            pendingFocusScrollId = window.setTimeout(function () {
                pendingFocusScrollId = null;

                if (document.activeElement !== inputElement) {
                    return;
                }

                scrollMedicationEditorIntoView(inputElement);
            }, 120);
        });

        inputElement.addEventListener("blur", function () {
            if (pendingFocusScrollId) {
                window.clearTimeout(pendingFocusScrollId);
                pendingFocusScrollId = null;
            }
        });
    }

    registerKeyboardVisibilityFocus(editScheduleEventNameInput);
    registerKeyboardVisibilityFocus(editScheduleEventTimeInput);

    document.getElementById("addMedicationBtn")
        .addEventListener("click", function () {
            if (!addMedicationDraftFromInput()) {
                alert("Please enter a medication.");
            }

        });

    const newMedicationInput = document.getElementById("newMedicationInput");
    if (newMedicationInput) {
        newMedicationInput.addEventListener("keydown", function (event) {
            if (event.key !== "Enter") {
                return;
            }

            event.preventDefault();

            if (!addMedicationDraftFromInput()) {
                alert("Please enter a medication.");
            }
        });
    }

    document.getElementById("openNotesEditorBtn")
        .addEventListener("click", function () {
            showNotesEditor(group);
            scrollMedicationEditorIntoView(medicationEditArea);
        });

    document.getElementById("deleteScheduleBtn")
        .addEventListener("click", function () {
            const scheduleName = group && group.name ? group.name : "this schedule";
            const confirmDelete = window.confirm(
                "Delete the entire medication schedule \"" + scheduleName + "\"? This will remove its medications, schedule notes, today's logged status, and associated medication history."
            );

            if (!confirmDelete) {
                return;
            }

            personalMedicationSchedule = personalMedicationSchedule.filter(function (entry) {
                return entry && entry.id !== group.id;
            });

            if (group && group.id && medicationLog[group.id]) {
                delete medicationLog[group.id];
                localStorage.setItem("medicationLog", JSON.stringify(medicationLog));
            }

            if (window.medicationScheduleCompat && typeof window.medicationScheduleCompat.getMedicationHistoryPeriod === "function") {
                const historyPeriod = window.medicationScheduleCompat.getMedicationHistoryPeriod(group.id);
                medicationHistory = medicationHistory.filter(function (entry) {
                    return entry && entry.period !== historyPeriod;
                });
                localStorage.setItem("medicationHistory", JSON.stringify(medicationHistory));
            }

            saveMedicationSchedule();
            buildMedicationList();
            closeMedicationEditor();
        });

    document.getElementById("saveMedicationBtn")
        .addEventListener("click", function () {

            const updatedName =
                document.getElementById("editScheduleEventNameInput")
                    .value
                    .trim();

            if (!updatedName) {
                alert("Please enter a schedule event name.");
                return;
            }

            const editedTimeRaw =
                document.getElementById("editScheduleEventTimeInput")
                    .value
                    .trim();

            const normalizedTime = window.medicationScheduleCompat && typeof window.medicationScheduleCompat.parseClockTimeTo24Hour === "function"
                ? window.medicationScheduleCompat.parseClockTimeTo24Hour(editedTimeRaw)
                : editedTimeRaw;

            if (!normalizedTime) {
                alert("Please enter a scheduled time.");
                return;
            }

            group.name = updatedName;
            group.time = normalizedTime;

            commitMedicationDraftsToGroup(group);

            saveMedicationSchedule();

            buildMedicationList();
            restoreMedicationEditorReturnScrollSnapshot();

            alert("Medication list updated.");

        });

    document.getElementById("cancelMedicationEditBtn")
        .addEventListener("click", function () {
            closeMedicationEditor();
        });

}

if (logAsNeededMedicationButton) {
    logAsNeededMedicationButton.addEventListener("click", openAsNeededMedicationModal);
}

if (addAsNeededMedicationButton) {
    addAsNeededMedicationButton.addEventListener("click", openAsNeededMedicationManager);
}

if (saveAsNeededAvailableMedicationBtn) {
    saveAsNeededAvailableMedicationBtn.addEventListener("click", addAsNeededAvailableMedication);
}

if (newAsNeededMedicationInput) {
    newAsNeededMedicationInput.addEventListener("keydown", function (event) {
        if (event.key !== "Enter") {
            return;
        }

        event.preventDefault();
        addAsNeededAvailableMedication();
    });
}

if (cancelAsNeededAvailableMedicationBtn) {
    cancelAsNeededAvailableMedicationBtn.addEventListener("click", function () {
        resetAsNeededAvailableMedicationEditor();
        setAsNeededAvailableMedicationStatus("Medication edit canceled.", false);
        if (newAsNeededMedicationInput) {
            newAsNeededMedicationInput.focus();
        }
    });
}

if (asNeededAvailableMedicationList) {
    asNeededAvailableMedicationList.addEventListener("click", function (event) {
        const groupToggle = event.target.closest(".as-needed-inactive-toggle");
        if (groupToggle && asNeededAvailableMedicationList.contains(groupToggle)) {
            asNeededInactiveSectionExpanded = !asNeededInactiveSectionExpanded;
            renderAsNeededAvailableMedicationList();
            return;
        }

        const toggleButton = event.target.closest(".as-needed-available-toggle");
        if (toggleButton && asNeededAvailableMedicationList.contains(toggleButton)) {
            const row = toggleButton.closest(".as-needed-available-row");
            const medicationName = row
                ? row.querySelector(".as-needed-available-name")
                    .textContent
                : "";
            const isSameMedication = getAsNeededMedicationCompareKey(expandedAsNeededMedicationName) ===
                getAsNeededMedicationCompareKey(medicationName);
            expandedAsNeededMedicationName = isSameMedication ? "" : medicationName;
            renderAsNeededAvailableMedicationList();
            return;
        }

        const editButton = event.target.closest(".as-needed-available-edit-btn");
        if (editButton && asNeededAvailableMedicationList.contains(editButton)) {
            const index = Number(editButton.getAttribute("data-index"));
            const definition = asNeededAvailableMedications[index];
            if (!definition || !newAsNeededMedicationInput) {
                return;
            }

            asNeededUsingDefaultSamples = false;
            editingAsNeededMedicationIndex = index;
            newAsNeededMedicationInput.value = definition.name;
            if (newAsNeededMedicationDefaultQuantity) {
                newAsNeededMedicationDefaultQuantity.value = String(definition.defaultQuantity);
            }
            if (newAsNeededMedicationDefaultUnit) {
                newAsNeededMedicationDefaultUnit.value = definition.defaultUnit;
            }
            if (saveAsNeededAvailableMedicationBtn) {
                saveAsNeededAvailableMedicationBtn.textContent = "Save Medication";
            }
            if (asNeededAvailableMedicationFormLabel) {
                asNeededAvailableMedicationFormLabel.textContent = "Edit As-Needed Medication";
            }
            if (cancelAsNeededAvailableMedicationBtn) {
                cancelAsNeededAvailableMedicationBtn.style.display = "inline-block";
            }
            newAsNeededMedicationInput.focus();
            return;
        }

        const statusButton = event.target.closest(".as-needed-available-status-btn");
        if (!statusButton || !asNeededAvailableMedicationList.contains(statusButton)) {
            return;
        }

        setAsNeededMedicationActive(
            statusButton.getAttribute("data-medication") || "",
            statusButton.getAttribute("data-set-active") === "true"
        );
    });
}

if (asNeededMedicationChoice) {
    asNeededMedicationChoice.addEventListener("change", function () {
        updateAsNeededMedicationNameInputVisibility();

        if (asNeededMedicationChoice.value === "custom" && asNeededMedicationNameInput) {
            asNeededMedicationNameInput.focus();
        }
    });
}

if (saveAsNeededMedicationBtn) {
    saveAsNeededMedicationBtn.addEventListener("click", function () {
        const selectedChoice = asNeededMedicationChoice
            ? asNeededMedicationChoice.value
            : "custom";

        const medicationName = selectedChoice === "custom"
            ? (asNeededMedicationNameInput ? asNeededMedicationNameInput.value.trim() : "")
            : selectedChoice;

        if (!medicationName) {
            alert("Please enter a medication name.");
            return;
        }

        const quantity = normalizeAsNeededDoseQuantity(
            asNeededMedicationCount ? asNeededMedicationCount.value : 1,
            0
        );
        if (!quantity) {
            alert("Please enter a quantity greater than zero.");
            return;
        }

        const existingEntry = editingAsNeededHistoryIndex >= 0
            ? asNeededMedicationHistory[editingAsNeededHistoryIndex]
            : null;
        const editedDateTime = editingAsNeededHistoryIndex >= 0 && asNeededDateTimeInput && asNeededDateTimeInput.value
            ? asNeededDateTimeInput.value
            : "";
        const entry = {
            medication: medicationName,
            dateTime: editedDateTime
                ? editedDateTime
                : (existingEntry && existingEntry.dateTime
                    ? existingEntry.dateTime
                    : getDefaultDateTimeValue()),
            quantity: quantity,
            unit: normalizeAsNeededDoseUnit(
                asNeededMedicationUnit ? asNeededMedicationUnit.value : "tablet"
            ),
            note: asNeededMedicationNote ? asNeededMedicationNote.value.trim() : ""
        };

        if (editingAsNeededHistoryIndex >= 0) {
            asNeededMedicationHistory[editingAsNeededHistoryIndex] = entry;
        } else {
            asNeededMedicationHistory.push(entry);
        }
        saveData("asNeededMedicationHistory", asNeededMedicationHistory);
        closeAsNeededMedicationModal();
        renderAsNeededMedicationHistory();
    });
}

if (asNeededLastTakenDisplay) {
    asNeededLastTakenDisplay.addEventListener("click", function (event) {
        const toggleButton = event.target.closest(".as-needed-history-toggle");
        if (toggleButton && asNeededLastTakenDisplay.contains(toggleButton)) {
            const entry = toggleButton.closest(".as-needed-entry");
            const medicationName = entry
                ? entry.querySelector("strong").textContent
                : "";
            const isSameMedication = getAsNeededMedicationCompareKey(expandedAsNeededHistoryMedicationName) ===
                getAsNeededMedicationCompareKey(medicationName);
            expandedAsNeededHistoryMedicationName = isSameMedication ? "" : medicationName;
            renderAsNeededMedicationHistory();
            return;
        }

        const hideButton = event.target.closest(".as-needed-hide-btn");
        if (hideButton) {
            setAsNeededLastTakenHidden(hideButton.getAttribute("data-medication"), true);
            return;
        }

        const showButton = event.target.closest(".as-needed-show-btn");
        if (showButton) {
            setAsNeededLastTakenHidden(showButton.getAttribute("data-medication"), false);
            return;
        }

        const hiddenToggle = event.target.closest(".as-needed-hidden-toggle");
        if (hiddenToggle) {
            asNeededHiddenLastTakenExpanded = !asNeededHiddenLastTakenExpanded;
            renderAsNeededMedicationHistory();
            return;
        }

        const olderToggle = event.target.closest(".as-needed-older-toggle");
        if (olderToggle) {
            asNeededOlderLastTakenExpanded = !asNeededOlderLastTakenExpanded;
            renderAsNeededMedicationHistory();
            return;
        }

        const favoriteButton = event.target.closest(".as-needed-favorite-btn");
        if (favoriteButton) {
            setAsNeededFavorite(
                favoriteButton.getAttribute("data-medication"),
                favoriteButton.getAttribute("data-favorite") === "true"
            );
            return;
        }

        const editButton = event.target.closest(".as-needed-edit-btn");
        if (editButton) {
            const historyIndex = Number(editButton.getAttribute("data-index"));
            const entry = asNeededMedicationHistory[historyIndex];
            if (!entry) return;
            openAsNeededMedicationModal(historyIndex);
            return;
        }

        const deleteButton = event.target.closest(".medication-delete-btn");
        if (!deleteButton) return;

        deleteAsNeededHistoryEntryAt(Number(deleteButton.getAttribute("data-index")));
    });
}

if (asNeededHistoryRow) {
    asNeededHistoryRow.addEventListener("click", openAsNeededHistoryModal);
}

if (asNeededHistoryDisplay) {
    asNeededHistoryDisplay.addEventListener("click", function (event) {
        const row = event.target.closest(".as-needed-history-row");
        if (!row || !asNeededHistoryDisplay.contains(row)) {
            return;
        }

        const historyIndex = Number(row.getAttribute("data-history-index"));
        if (Number.isInteger(historyIndex) && asNeededMedicationHistory[historyIndex]) {
            openAsNeededMedicationModal(historyIndex);
        }
    });
}

if (asNeededHistoryShowMoreButton) {
    asNeededHistoryShowMoreButton.addEventListener("click", function () {
        asNeededHistoryVisibleCount += AS_NEEDED_HISTORY_SHOW_MORE_STEP;
        renderAsNeededHistory();
    });
}

if (closeAsNeededHistoryModalBtn) {
    closeAsNeededHistoryModalBtn.addEventListener("click", closeAsNeededHistoryModal);
}

if (asNeededHistoryModal) {
    asNeededHistoryModal.addEventListener("touchmove", function (event) {
        const content = asNeededHistoryModal.querySelector(".schedule-history-modal-content");
        if (content && !content.contains(event.target)) {
            event.preventDefault();
        }
    }, {
        passive: false
    });

    asNeededHistoryModal.addEventListener("click", function (event) {
        if (event.target === asNeededHistoryModal) {
            closeAsNeededHistoryModal();
        }
    });
}

if (deleteAsNeededMedicationBtn) {
    deleteAsNeededMedicationBtn.addEventListener("click", function () {
        if (deleteAsNeededHistoryEntryAt(editingAsNeededHistoryIndex)) {
            editingAsNeededHistoryIndex = -1;
            closeAsNeededMedicationModal();
        }
    });
}

if (cancelAsNeededMedicationBtn) {
    cancelAsNeededMedicationBtn.addEventListener("click", closeAsNeededMedicationModal);
}

updateAsNeededMedicationNameInputVisibility();
asNeededAvailableMedications = loadAsNeededAvailableMedications();
renderAsNeededAvailableMedicationList();
renderAsNeededMedicationChoices();
renderAsNeededMedicationHistory();