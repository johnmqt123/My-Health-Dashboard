/**************************************************************************
 * storage.js
 * Shared localStorage helper functions
 **************************************************************************/

function loadData(key, defaultValue) {
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : defaultValue;
}

function saveData(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
}

function hasUnsafeJsonNumbers(text) {
    function canonicalNumber(value) {
        const match = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(value);
        if (!match) return null;
        let digits = (match[2] + (match[3] || "")).replace(/^0+/, "");
        if (!digits) return match[1] ? "-0" : "0";
        const exponent = Number(match[4] || 0) - (match[3] || "").length;
        if (!Number.isSafeInteger(exponent)) return null;
        const trailingZeros = (digits.match(/0+$/) || [""])[0].length;
        digits = digits.slice(0, digits.length - trailingZeros);
        return match[1] + digits + "e" + (exponent + trailingZeros);
    }

    const tokens = /"(?:\\.|[^"\\])*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
    let match;
    while ((match = tokens.exec(text)) !== null) {
        if (match[0][0] === '"') continue;
        const number = Number(match[0]);
        if (!Number.isFinite(number) ||
            canonicalNumber(match[0]) !== canonicalNumber(JSON.stringify(number))) {
            return true;
        }
    }
    return false;
}

function hasDuplicateJsonKeys(text) {
    const tokens = /"(?:\\.|[^"\\])*"|[{}[\],:]/g;
    const stack = [];
    let match;
    while ((match = tokens.exec(text)) !== null) {
        const token = match[0];
        if (token === "{") stack.push({ keys: new Set(), expectingKey: true });
        else if (token === "[") stack.push(null);
        else if (token === "}" || token === "]") stack.pop();
        else if (token === "," && stack.length && stack[stack.length - 1]) {
            stack[stack.length - 1].expectingKey = true;
        } else if (token === ":" && stack.length && stack[stack.length - 1]) {
            stack[stack.length - 1].expectingKey = false;
        } else if (token[0] === '"' && stack.length && stack[stack.length - 1] &&
            stack[stack.length - 1].expectingKey) {
            const keys = stack[stack.length - 1].keys;
            const key = JSON.parse(token);
            if (keys.has(key)) return true;
            keys.add(key);
        }
    }
    return false;
}

function isAmbiguousNutritionRecord(entry) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
    const keys = ["foodEntries", "entries", "foods"].filter(function (key) {
        return Object.prototype.hasOwnProperty.call(entry, key);
    });
    if (!keys.length) return false;
    return keys.length !== 1 || !Array.isArray(entry[keys[0]]) ||
        !entry[keys[0]].every(function (child) {
            return child && typeof child === "object" && !Array.isArray(child);
        });
}

function hasAmbiguousNutritionGroups(history) {
    return Array.isArray(history) && history.some(isAmbiguousNutritionRecord);
}

const NUTRITION_NUTRIENT_ALIASES = {
    calories: ["calories", "kcal"],
    protein: ["protein", "proteinG", "protein_g"],
    carbs: ["carbs", "carbohydrates", "carbohydrate", "carbsG", "carbohydratesG"],
    fat: ["fat", "fatG", "fats"]
};

function nutritionNumberKey(value) {
    if (typeof value !== "number" && typeof value !== "string") return null;
    const text = String(value).trim();
    const match = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/.exec(text);
    const number = Number(text);
    if (!match || !Number.isFinite(number) || number < 0) return null;
    const fractional = match[3] !== undefined ? match[3] : (match[4] || "");
    let digits = ((match[2] || "") + fractional).replace(/^0+/, "");
    if (!digits) return "0";
    if (number === 0) return null;
    const exponent = Number(match[5] || 0) - fractional.length;
    if (!Number.isSafeInteger(exponent)) return null;
    const trailingZeros = (digits.match(/0+$/) || [""])[0].length;
    digits = digits.slice(0, digits.length - trailingZeros);
    return digits + "e" + (exponent + trailingZeros);
}

function parseNutritionDate(value, time) {
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
    if (typeof value === "number") {
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? null : date;
    }
    if (typeof value !== "string" || !value.trim()) return null;
    const text = value.trim();
    const us = /^(\d{1,2})\/(\d{1,2})\/(\d{1,4})(?=$|T|[ ,])/.exec(text);
    const iso = /^(\d{4})([-/])(\d{1,2})\2(\d{1,2})(?=$|T|[ ,])/.exec(text);
    const monthNames = ["jan", "feb", "mar", "apr", "may", "jun",
        "jul", "aug", "sep", "oct", "nov", "dec"];
    const monthFirst = /\b([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})\b/.exec(text);
    const dayFirst = /\b(\d{1,2})[ -]([A-Za-z]+)[ -](\d{4})\b/.exec(text);
    const named = monthFirst || dayFirst;
    if (!us && !iso && !named) return null;
    if (us || iso || named) {
        const monthName = named ? (monthFirst ? named[1] : named[2]).slice(0, 3).toLowerCase() : "";
        const year = Number(us ? us[3] : iso ? iso[1] : named[3]);
        const month = us ? Number(us[1]) : iso ? Number(iso[3]) : monthNames.indexOf(monthName) + 1;
        const day = Number(us ? us[2] : iso ? iso[4] : monthFirst ? named[2] : named[1]);
        const date = new Date(year, month - 1, day);
        const expectedYear = year >= 0 && year < 100 ? year + 1900 : year;
        if (date.getFullYear() !== expectedYear || date.getMonth() !== month - 1 ||
            date.getDate() !== day) return null;
        if ((us && us[0].length === text.length) || (iso && iso[0].length === text.length)) return date;
    }
    const timeText = time ? String(time).trim() : "";
    const date = new Date(timeText ? text + " " + timeText : text);
    return Number.isNaN(date.getTime()) ? null : date;
}

function getNutritionNutrientAmounts(item) {
    const amounts = {};
    const valid = Object.keys(NUTRITION_NUTRIENT_ALIASES).every(function (metric) {
        let key = null;
        amounts[metric] = 0;
        return NUTRITION_NUTRIENT_ALIASES[metric].every(function (alias) {
            if (!Object.prototype.hasOwnProperty.call(item, alias)) return true;
            const next = nutritionNumberKey(item[alias]);
            if (next === null || (key !== null && key !== next)) return false;
            key = next;
            amounts[metric] = Number(item[alias]);
            return true;
        });
    });
    return valid ? amounts : null;
}

// Returns the nutrient amounts of each food in one stored record, or null if the record is invalid.
function getValidNutritionRecordAmounts(entry) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry) ||
        isAmbiguousNutritionRecord(entry)) return null;
    const groupKey = ["foodEntries", "entries", "foods"].find(function (key) {
        return Object.prototype.hasOwnProperty.call(entry, key);
    });
    const items = groupKey ? entry[groupKey] : [entry];
    const records = [];
    for (let index = 0; index < items.length; index += 1) {
        const item = items[index];
        let date;
        if (!groupKey) {
            date = parseNutritionDate(entry.date, entry.time);
        } else if (Object.prototype.hasOwnProperty.call(item, "date")) {
            date = parseNutritionDate(item.date, item.time);
        } else {
            date = parseNutritionDate(entry.date, item.time === undefined ? entry.time : item.time) ||
                parseNutritionDate(entry.date, entry.time);
        }
        const amounts = date ? getNutritionNutrientAmounts(item) : null;
        if (!amounts) return null;
        records.push(amounts);
    }
    return records;
}

function isValidNutritionRecord(entry) {
    return getValidNutritionRecordAmounts(entry) !== null;
}

function isValidNutritionHistory(history) {
    if (!Array.isArray(history)) return false;
    const totals = { calories: 0, protein: 0, carbs: 0, fat: 0 };
    for (let index = 0; index < history.length; index += 1) {
        const records = getValidNutritionRecordAmounts(history[index]);
        if (!records) return false;
        records.forEach(function (amounts) {
            Object.keys(totals).forEach(function (metric) {
                totals[metric] += amounts[metric];
            });
        });
    }
    return Object.keys(totals).every(function (metric) {
        return Number.isFinite(totals[metric] * 10);
    });
}

function loadInjectionHistory(storageKey, defaultValue) {
    const data = loadData(storageKey, defaultValue);
    return Array.isArray(data) ? data : defaultValue;
}

function saveInjectionHistory(storageKey, historyArray) {
    saveData(storageKey, historyArray);
    return historyArray;
}

function createInjectionEntry(entry) {
    const source = entry || {};
    return {
        date: source.date || "",
        time: source.time || "",
        dose: source.dose || "",
        site: source.site || "",
        notes: source.notes || ""
    };
}

function updateInjectionEntry(historyArray, index, entry) {
    if (!Array.isArray(historyArray)) {
        return historyArray;
    }

    if (index < 0 || index >= historyArray.length) {
        return historyArray;
    }

    historyArray[index] = createInjectionEntry(entry);
    return historyArray;
}

function deleteInjectionEntry(historyArray, index) {
    return removeHistoryEntry(historyArray, index);
}

function confirmHistoryDelete() {
    return window.confirm("Delete this history entry?");
}

function removeHistoryEntry(historyArray, index) {
    if (!Array.isArray(historyArray)) {
        return historyArray;
    }

    if (index < 0 || index >= historyArray.length) {
        return historyArray;
    }

    historyArray.splice(index, 1);
    return historyArray;
}
