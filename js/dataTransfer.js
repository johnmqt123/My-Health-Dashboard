/*
 * dataTransfer.js
 * Backup and restore for the application's persisted data.
 */

(function () {
    const BACKUP_FORMAT = "johns-assistant-backup";
    const BACKUP_FORMAT_VERSION = 2;
    const APPLICATION_NAME = "John's Assistant";
    const LAST_BACKUP_STORAGE_KEY = "lastBackupTimestamp";
    const LAST_RESTORE_STORAGE_KEY = "lastRestoreTimestamp";
    const VERSION_1_STORAGE_KEYS = [
        "medicationLog",
        "medicationHistory",
        "personalMedicationSchedule",
        "asNeededAvailableMedications",
        "asNeededMedicationHistory",
        "medicationDefinitions",
        "injectableMedicationRegimens",
        "injectableInjectionHistory",
        "zepboundInjectionHistory",
        "weightLog",
        "weightHistory",
        "bpLog",
        "bpHistory",
        "exerciseLog",
        "exerciseHistory",
        "dailyDiaryEntries",
        "nutritionToday",
        "nutritionHistory",
        "nutritionGoalsReference",
        "personalProfile",
        "todayTasks",
        "taskListDate"
    ];
    const COMPATIBILITY_STORAGE_KEYS = [
        "weightProfile",
        "userHealthProfile",
        "healthProfile",
        "bodyMetrics",
        "userProfile"
    ];
    const ADDITIONAL_APPLICATION_KEYS = [
        "cpapSupplies",
        "exerciseTypes",
        "nutritionFoodReference",
        "asNeededLastTakenHiddenMedications",
        "asNeededFavoriteMedications",
        "dailyDiaryDraft"
    ];
    const STORAGE_KEYS = VERSION_1_STORAGE_KEYS.concat(ADDITIONAL_APPLICATION_KEYS, COMPATIBILITY_STORAGE_KEYS);

    const EXPECTED_TYPES = {
        medicationLog: "object",
        medicationHistory: "array",
        personalMedicationSchedule: "array",
        asNeededAvailableMedications: "array",
        asNeededMedicationHistory: "array",
        medicationDefinitions: "array",
        injectableMedicationRegimens: "array",
        injectableInjectionHistory: "array",
        zepboundInjectionHistory: "array",
        weightLog: "object",
        weightHistory: "array",
        bpLog: "object",
        bpHistory: "array",
        exerciseLog: "array",
        exerciseHistory: "array",
        dailyDiaryEntries: "array",
        nutritionToday: "object",
        nutritionHistory: "array",
        nutritionGoalsReference: "object",
        personalProfile: "object",
        todayTasks: "array",
        taskListDate: "string",
        cpapSupplies: "object",
        exerciseTypes: "array",
        nutritionFoodReference: "array",
        asNeededLastTakenHiddenMedications: "array",
        asNeededFavoriteMedications: "array",
        dailyDiaryDraft: "object",
        weightProfile: "object",
        userHealthProfile: "object",
        healthProfile: "object",
        bodyMetrics: "object",
        userProfile: "object"
    };

    const backupRestoreStatus = document.getElementById("backupRestoreStatus");

    function formatActivityTimestamp(value) {
        if (!value) {
            return "Never";
        }

        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? "Never" : date.toLocaleString([], {
            dateStyle: "short",
            timeStyle: "short"
        });
    }

    function renderActivityStatus() {
        if (!backupRestoreStatus) {
            return;
        }

        backupRestoreStatus.textContent = "Last Backup: " +
            formatActivityTimestamp(localStorage.getItem(LAST_BACKUP_STORAGE_KEY)) +
            "  Last Restore: " +
            formatActivityTimestamp(localStorage.getItem(LAST_RESTORE_STORAGE_KEY));
    }

    function recordBackupActivity() {
        localStorage.setItem(LAST_BACKUP_STORAGE_KEY, new Date().toISOString());
        renderActivityStatus();
    }

    function getRawStorageData() {
        const data = {};

        STORAGE_KEYS.forEach(function (key) {
            const rawValue = localStorage.getItem(key);
            data[key] = rawValue === null
                ? { present: false }
                : { present: true, rawValue: rawValue };
        });

        return data;
    }

    function createBackup() {
        const backup = {
            backupFormat: BACKUP_FORMAT,
            backupFormatVersion: BACKUP_FORMAT_VERSION,
            application: APPLICATION_NAME,
            createdAt: new Date().toISOString(),
            data: getRawStorageData()
        };
        const validation = validateBackup(backup);
        if (!validation.valid) {
            throw new Error(validation.error);
        }
        return backup;
    }

    function getValueType(value) {
        if (value === null) {
            return "null";
        }

        if (Array.isArray(value)) {
            return "array";
        }

        if (value !== null && typeof value === "object") {
            return "object";
        }

        return typeof value;
    }

    function isValidDiaryDate(value) {
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || "").trim());
        if (!match) {
            return false;
        }
        const year = Number(match[1]);
        const month = Number(match[2]) - 1;
        const day = Number(match[3]);
        const date = new Date(year, month, day);
        return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day;
    }

    function validateStoredValue(key, value) {
        const nullableKeys = [
            "personalMedicationSchedule", "todayTasks", "personalProfile",
            "nutritionGoalsReference", "cpapSupplies", "exerciseTypes",
            "nutritionFoodReference", "asNeededLastTakenHiddenMedications", "dailyDiaryDraft"
        ];
        if (value === null && nullableKeys.indexOf(key) !== -1) {
            return true;
        }
        if (getValueType(value) !== EXPECTED_TYPES[key]) {
            return false;
        }

        const objectEntryKeys = [
            "medicationHistory", "personalMedicationSchedule", "asNeededMedicationHistory",
            "injectableInjectionHistory", "zepboundInjectionHistory", "weightHistory",
            "bpHistory", "exerciseLog", "exerciseHistory", "dailyDiaryEntries",
            "nutritionHistory", "todayTasks"
        ];
        if (objectEntryKeys.indexOf(key) !== -1 &&
            !value.every(function (entry) { return getValueType(entry) === "object"; })) {
            return false;
        }
        if (key === "personalMedicationSchedule") {
            return value.every(function (entry) {
                return !Object.prototype.hasOwnProperty.call(entry, "medications") ||
                    (Array.isArray(entry.medications) && entry.medications.every(function (medication) {
                        return typeof medication === "string";
                    }));
            });
        }
        if (key === "todayTasks") {
            return value.every(function (task) {
                return typeof task.text === "string" &&
                    (task.completed === undefined || typeof task.completed === "boolean");
            });
        }
        if (key === "dailyDiaryEntries") {
            const seenDates = new Set();
            return value.every(function (entry) {
                const date = String(entry.date || "").trim();
                if (!isValidDiaryDate(date) || seenDates.has(date)) {
                    return false;
                }
                seenDates.add(date);
                return true;
            });
        }
        if (key === "nutritionHistory") {
            return isValidNutritionHistory(value);
        }
        if (key === "exerciseTypes") {
            return value.every(function (type) {
                if (typeof type === "string") {
                    return !!type.trim();
                }
                return getValueType(type) === "object" &&
                    typeof type.name === "string" && !!type.name.trim() &&
                    (type.unit === undefined ||
                        ["minutes", "miles", "laps", "reps"].indexOf(type.unit) !== -1);
            });
        }
        if (key === "nutritionFoodReference") {
            return value.every(function (food) {
                return getValueType(food) === "object" &&
                    typeof food.name === "string" && !!food.name.trim() &&
                    getValueType(food.serving) === "object" &&
                    food.serving.amount !== "" && food.serving.amount !== null &&
                    Number.isFinite(Number(food.serving.amount)) && Number(food.serving.amount) > 0;
            });
        }
        if (key === "asNeededLastTakenHiddenMedications") {
            return value.every(function (name) { return typeof name === "string"; });
        }
        if (key === "asNeededFavoriteMedications") {
            return value.every(function (name) { return typeof name === "string"; });
        }
        if (key === "dailyDiaryDraft") {
            return typeof value.date === "string" && value.date === value.date.trim() &&
                isValidDiaryDate(value.date) && typeof value.text === "string";
        }
        return true;
    }

    function isEarlierVersion2Backup(backup) {
        return backup.backupFormatVersion === 2 &&
            !Object.prototype.hasOwnProperty.call(backup.data, "asNeededFavoriteMedications");
    }

    function getBackupStorageKeys(backup) {
        if (backup.backupFormatVersion === 1) {
            return VERSION_1_STORAGE_KEYS;
        }
        return isEarlierVersion2Backup(backup)
            ? STORAGE_KEYS.filter(function (key) { return key !== "asNeededFavoriteMedications"; })
            : STORAGE_KEYS;
    }

    function validateBackup(backup) {
        if (!backup || typeof backup !== "object" || Array.isArray(backup)) {
            return { valid: false, error: "The backup root must be a JSON object." };
        }

        if (backup.backupFormat !== BACKUP_FORMAT) {
            return { valid: false, error: "This file is not a John's Assistant backup." };
        }

        if (backup.backupFormatVersion !== 1 &&
            backup.backupFormatVersion !== BACKUP_FORMAT_VERSION) {
            return { valid: false, error: "This backup version is not supported." };
        }

        if (backup.application !== APPLICATION_NAME) {
            return { valid: false, error: "This backup belongs to an unsupported application." };
        }

        if (typeof backup.createdAt !== "string" || !backup.createdAt ||
            Number.isNaN(Date.parse(backup.createdAt))) {
            return { valid: false, error: "The backup creation timestamp is invalid." };
        }

        if (!backup.data || typeof backup.data !== "object" || Array.isArray(backup.data)) {
            return { valid: false, error: "The backup data section is missing or invalid." };
        }

        const keys = getBackupStorageKeys(backup);
        if (backup.backupFormatVersion === BACKUP_FORMAT_VERSION &&
            Object.keys(backup.data).some(function (key) { return keys.indexOf(key) === -1; })) {
            return { valid: false, error: "The backup contains an unsupported data section." };
        }
        for (let index = 0; index < keys.length; index += 1) {
            const key = keys[index];
            if (!Object.prototype.hasOwnProperty.call(backup.data, key)) {
                return { valid: false, error: "The backup is missing the " + key + " data section." };
            }

            const value = backup.data[key];
            if (backup.backupFormatVersion === 1) {
                if (getValueType(value) !== EXPECTED_TYPES[key] || !validateStoredValue(key, value)) {
                    return { valid: false, error: "The " + key + " data section has invalid data." };
                }
                continue;
            }

            if (getValueType(value) !== "object" ||
                !Object.prototype.hasOwnProperty.call(value, "present") ||
                typeof value.present !== "boolean") {
                return { valid: false, error: "The " + key + " data section has an invalid presence marker." };
            }
            if (Object.keys(value).some(function (field) {
                return field !== "present" && field !== "rawValue";
            })) {
                return { valid: false, error: "The " + key + " data section has an unsupported field." };
            }
            if (!value.present) {
                if (Object.prototype.hasOwnProperty.call(value, "rawValue")) {
                    return { valid: false, error: "The absent " + key + " data section contains a value." };
                }
                continue;
            }
            if (!Object.prototype.hasOwnProperty.call(value, "rawValue") ||
                typeof value.rawValue !== "string") {
                return { valid: false, error: "The " + key + " data section has an invalid stored value." };
            }
            if (key !== "taskListDate" &&
                (value.rawValue !== "" || key === "personalMedicationSchedule" || key === "todayTasks")) {
                let parsedValue;
                try {
                    parsedValue = JSON.parse(value.rawValue);
                } catch (error) {
                    return { valid: false, error: "The " + key + " stored value is not valid JSON." };
                }
                const isCompatibilityKey = COMPATIBILITY_STORAGE_KEYS.indexOf(key) !== -1;
                if (!isCompatibilityKey && !validateStoredValue(key, parsedValue)) {
                    return { valid: false, error: "The " + key + " stored value has invalid data." };
                }
                if (key === "nutritionHistory" &&
                    (hasUnsafeJsonNumbers(value.rawValue) || hasDuplicateJsonKeys(value.rawValue))) {
                    return { valid: false, error: "The nutritionHistory stored value cannot be preserved safely." };
                }
            }
        }

        return { valid: true, backup: backup };
    }

    function reportBackupComplete(message) {
        try {
            recordBackupActivity();
        } catch (error) {
            window.alert(message + "\n\nThe backup activity status could not be updated.");
            return;
        }
        window.alert(message);
    }

    async function downloadBackup() {
        let backup;
        try {
            backup = createBackup();
        } catch (error) {
            const detail = error && typeof error.message === "string"
                ? error.message
                : "Saved data could not be read.";
            window.alert("Backup could not be created.\n\n" + detail);
            return;
        }

        const json = JSON.stringify(backup, null, 2);
        const date = new Date().toISOString().slice(0, 10);
        const filename = "johns-assistant-backup-" + date + ".json";

        let file;
        try {
            file = new File([json], filename, { type: "application/json" });
        } catch (error) {
            file = null;
        }

        if (file && navigator.share && navigator.canShare) {
            let canShareFile = false;
            try {
                canShareFile = navigator.canShare({ files: [file] });
            } catch (error) {
                canShareFile = false;
            }

            if (canShareFile) {
                let shared = false;
                try {
                    await navigator.share({
                        files: [file],
                        title: filename
                    });
                    shared = true;
                } catch (error) {
                    if (error && error.name === "AbortError") {
                        return;
                    }
                }
                if (shared) {
                    reportBackupComplete("Backup shared successfully.");
                    return;
                }
            }
        }

        const blob = new Blob([json], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(function () {
            URL.revokeObjectURL(url);
        }, 1000);
        reportBackupComplete("Backup downloaded successfully.");
    }

    function captureRawStorage(keys) {
        const rawValues = {};
        keys.forEach(function (key) {
            rawValues[key] = localStorage.getItem(key);
        });
        return rawValues;
    }

    function restoreRawStorage(rawValues, changedKeys) {
        let failed = false;

        // Remove changed values first so quota errors do not prevent restoring larger originals.
        changedKeys.forEach(function (key) {
            try {
                localStorage.removeItem(key);
            } catch (error) {
                failed = true;
            }
        });
        changedKeys.forEach(function (key) {
            if (rawValues[key] !== null) {
                try {
                    localStorage.setItem(key, rawValues[key]);
                } catch (error) {
                    failed = true;
                }
            }
        });
        return !failed;
    }

    function replaceStorage(backup) {
        const keys = getBackupStorageKeys(backup);
        let previousValues;
        try {
            previousValues = captureRawStorage(keys.concat([LAST_RESTORE_STORAGE_KEY]));
        } catch (error) {
            return { valid: false, error: "Restore failed because existing data could not be read. No data was changed." };
        }

        const changedKeys = [];
        const changes = keys.map(function (key) {
            const entry = backup.data[key];
            const value = backup.backupFormatVersion === 1
                ? (key === "taskListDate" ? entry : JSON.stringify(entry))
                : (entry.present ? entry.rawValue : null);
            return { key: key, value: value };
        }).filter(function (change) {
            return previousValues[change.key] !== change.value;
        });

        try {
            changes.filter(function (change) {
                return change.value === null;
            }).concat(changes.filter(function (change) {
                return change.value !== null;
            })).forEach(function (change) {
                if (change.value === null) {
                    localStorage.removeItem(change.key);
                } else {
                    localStorage.setItem(change.key, change.value);
                }
                changedKeys.push(change.key);
            });
            const timestamp = new Date().toISOString();
            if (previousValues[LAST_RESTORE_STORAGE_KEY] !== timestamp) {
                localStorage.setItem(LAST_RESTORE_STORAGE_KEY, timestamp);
                changedKeys.push(LAST_RESTORE_STORAGE_KEY);
            }
        } catch (error) {
            if (!restoreRawStorage(previousValues, changedKeys)) {
                return {
                    valid: false,
                    error: "Restore failed, and the previous data could not be fully restored. Some data may have changed."
                };
            }
            return { valid: false, error: "Restore failed. Existing data was restored." };
        }

        return { valid: true };
    }

    function hasUnsafeVersion1NutritionData(text) {
        const strings = /"(?:\\.|[^"\\])*"/g;
        let match;
        while ((match = strings.exec(text)) !== null) {
            if (JSON.parse(match[0]) !== "nutritionHistory") continue;
            let index = strings.lastIndex;
            while (/\s/.test(text[index] || "")) index += 1;
            if (text[index] !== ":") continue;
            index += 1;
            while (/\s/.test(text[index] || "")) index += 1;
            if (text[index] !== "[") continue;
            const start = index;
            let depth = 0;
            let inString = false;
            let escaped = false;
            for (; index < text.length; index += 1) {
                const character = text[index];
                if (inString) {
                    if (escaped) escaped = false;
                    else if (character === "\\") escaped = true;
                    else if (character === '"') inString = false;
                } else if (character === '"') {
                    inString = true;
                } else if (character === "[" || character === "{") {
                    depth += 1;
                } else if (character === "]" || character === "}") {
                    depth -= 1;
                    if (depth === 0) break;
                }
            }
            const rawValue = text.slice(start, index + 1);
            if (hasUnsafeJsonNumbers(rawValue) || hasDuplicateJsonKeys(rawValue)) return true;
        }
        return false;
    }

    function restoreBackupText(text) {
        let parsed;
        try {
            parsed = JSON.parse(text);
        } catch (error) {
            return { valid: false, error: "The selected file is not valid JSON." };
        }

        if (hasDuplicateJsonKeys(text)) {
            return { valid: false, error: "The backup contains duplicate fields and cannot be restored safely." };
        }

        const validation = validateBackup(parsed);
        if (!validation.valid) {
            return validation;
        }

        if (parsed.backupFormatVersion === 1 && hasUnsafeVersion1NutritionData(text)) {
            return { valid: false, error: "The nutritionHistory data cannot be preserved safely." };
        }

        const confirmation = parsed.backupFormatVersion === 1
            ? "Restore this version 1 backup?\n\nOnly the 22 data categories contained in this backup will be replaced. Newer application categories and compatibility-profile data will remain unchanged."
            : isEarlierVersion2Backup(parsed)
                ? "Restore this earlier version 2 backup?\n\nThe data included in the backup will be replaced, including removing data that was absent when the backup was created. Favorite medications will remain unchanged."
            : "Restore this backup?\n\nThis will replace saved John's Assistant data, including removing data that was absent when the backup was created.";
        if (!window.confirm(confirmation)) {
            return { canceled: true };
        }

        const result = replaceStorage(validation.backup);
        if (!result.valid) {
            return result;
        }

        window.alert("Backup restored successfully. The application will reload.");
        window.location.reload();
        return { valid: true };
    }

    function handleRestoreFile(event) {
        const file = event.target.files && event.target.files[0];
        event.target.value = "";
        if (!file) {
            return;
        }

        const reader = new FileReader();
        reader.addEventListener("load", function () {
            const result = restoreBackupText(String(reader.result || ""));
            if (result.valid || result.canceled) {
                return;
            }

            window.alert("Backup could not be restored.\n\n" + result.error);
        });
        reader.addEventListener("error", function () {
            window.alert("Backup rejected. The selected file could not be read. Existing data was not changed.");
        });
        reader.readAsText(file);
    }

    const backupButton = document.getElementById("backupDataButton");
    const restoreButton = document.getElementById("restoreDataButton");
    const restoreFileInput = document.getElementById("restoreDataFileInput");

    if (backupButton) {
        backupButton.addEventListener("click", downloadBackup);
    }

    if (restoreButton && restoreFileInput) {
        restoreButton.addEventListener("click", function () {
            restoreFileInput.click();
        });
        restoreFileInput.addEventListener("change", handleRestoreFile);
    }

    renderActivityStatus();

    window.backupRestore = {
        storageKeys: STORAGE_KEYS.slice(),
        createBackup: createBackup,
        validateBackup: validateBackup,
        restoreBackupText: restoreBackupText
    };
}());
