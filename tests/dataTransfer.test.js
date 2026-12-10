const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "js", "dataTransfer.js"), "utf8");
const storageSource = fs.readFileSync(path.join(__dirname, "..", "js", "storage.js"), "utf8");
const nutritionSource = fs.readFileSync(path.join(__dirname, "..", "js", "nutritionCenter.js"), "utf8");
const exerciseSource = fs.readFileSync(path.join(__dirname, "..", "js", "exercise.js"), "utf8");
const cpapSource = fs.readFileSync(path.join(__dirname, "..", "js", "cpapSupplies.js"), "utf8");
const version1Types = {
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
    taskListDate: "string"
};
const newerApplicationKeys = [
    "cpapSupplies", "exerciseTypes", "nutritionFoodReference",
    "asNeededLastTakenHiddenMedications", "dailyDiaryDraft", "asNeededFavoriteMedications"
];
const compatibilityKeys = ["weightProfile", "userHealthProfile", "healthProfile", "bodyMetrics", "userProfile"];
const addedKeys = newerApplicationKeys.concat(compatibilityKeys);
const allKeys = Object.keys(version1Types).concat(addedKeys);

function createHarness(initialValues = {}, withFileInput = false) {
    const values = new Map(Object.entries(initialValues));
    const alerts = [];
    const confirmations = [];
    const harness = {
        values, alerts, confirmations, failure: null, reloads: 0,
        shareSupported: false, shareError: null, shares: 0, downloads: 0
    };
    const localStorage = {
        getItem(key) {
            if (harness.failure) harness.failure("get", key);
            return values.has(key) ? values.get(key) : null;
        },
        setItem(key, value) {
            if (harness.failure) harness.failure("set", key, String(value));
            values.set(key, String(value));
        },
        removeItem(key) {
            if (harness.failure) harness.failure("remove", key);
            values.delete(key);
        }
    };
    const window = {
        alert(message) { alerts.push(message); },
        confirm(message) {
            confirmations.push(message);
            return harness.confirm !== false;
        },
        setTimeout(callback) { callback(); },
        location: { reload() {
            harness.reloads += 1;
            if (harness.onReload) harness.onReload();
        } }
    };
    const fileInput = {
        listeners: {},
        addEventListener(event, callback) { this.listeners[event] = callback; },
        click() {}
    };
    const backupButton = {
        listeners: {},
        addEventListener(event, callback) { this.listeners[event] = callback; }
    };
    class FakeFileReader {
        constructor() { this.listeners = {}; }
        addEventListener(event, callback) { this.listeners[event] = callback; }
        readAsText(file) {
            this.result = file.text;
            this.listeners.load();
        }
    }
    const context = vm.createContext({
        localStorage,
        window,
        FileReader: FakeFileReader,
        File: class FakeFile {},
        Blob: class FakeBlob {},
        URL: { createObjectURL() { return "synthetic"; }, revokeObjectURL() {} },
        navigator: {
            canShare() { return harness.shareSupported; },
            async share() {
                harness.shares += 1;
                if (harness.shareError) throw harness.shareError;
            }
        },
        document: {
            body: { appendChild() {} },
            createElement() {
                return { click() { harness.downloads += 1; }, remove() {} };
            },
            getElementById(id) {
                if (id === "backupDataButton") return backupButton;
                if (withFileInput && id === "restoreDataFileInput") return fileInput;
                if (withFileInput && id === "restoreDataButton") {
                    return { addEventListener() {} };
                }
                return null;
            }
        }
    });
    vm.runInContext(storageSource, context);
    vm.runInContext(source, context);
    harness.api = window.backupRestore;
    harness.localStorage = localStorage;
    harness.clickBackup = () => backupButton.listeners.click();
    harness.selectFile = (text) => fileInput.listeners.change({
        target: { files: [{ text }], value: "synthetic.json" }
    });
    return harness;
}

function version1Backup() {
    const data = {};
    for (const [key, type] of Object.entries(version1Types)) {
        data[key] = type === "array" ? [] : type === "object" ? { synthetic: true } : "synthetic date";
    }
    data.personalMedicationSchedule = [{ time: "Wake Up", medications: ["synthetic"] }];
    data.todayTasks = [{ text: "synthetic", completed: false }];
    return {
        backupFormat: "johns-assistant-backup",
        backupFormatVersion: 1,
        application: "John's Assistant",
        createdAt: "2025-01-01T00:00:00.000Z",
        data
    };
}

function serializedValues(harness) {
    return Object.fromEntries([...harness.values.entries()].sort());
}

function earlierVersion2Backup(initialValues = {}) {
    const backup = createHarness(initialValues).api.createBackup();
    delete backup.data.asNeededFavoriteMedications;
    return backup;
}

test("earlier version 2 restores all 32 sections and preserves present or absent favorites", () => {
    const sourceValues = {
        medicationLog: '{"saved":true}',
        medicationHistory: '[{"name":"saved"}]',
        exerciseTypes: "[]",
        weightProfile: '{"height":72}',
        taskListDate: "saved date"
    };
    const backup = earlierVersion2Backup(sourceValues);
    assert.equal(Object.keys(backup.data).length, 32);

    for (const favorites of [' [ "existing favorite" ] ', null]) {
        const initial = Object.fromEntries(
            allKeys.filter((key) => key !== "asNeededFavoriteMedications")
                .map((key) => [key, "stale value"])
        );
        if (favorites !== null) initial.asNeededFavoriteMedications = favorites;
        initial.unrelated = "leave alone";
        const destination = createHarness(initial);
        const writes = [];
        destination.failure = (operation, key) => {
            if (operation !== "get") writes.push(key);
        };

        assert.equal(destination.api.restoreBackupText(JSON.stringify(backup)).valid, true);
        for (const key of Object.keys(backup.data)) {
            const entry = backup.data[key];
            assert.equal(destination.values.has(key), entry.present, key);
            if (entry.present) assert.equal(destination.values.get(key), entry.rawValue, key);
        }
        assert.equal(destination.values.has("asNeededFavoriteMedications"), favorites !== null);
        if (favorites !== null) assert.equal(destination.values.get("asNeededFavoriteMedications"), favorites);
        assert.ok(!writes.includes("asNeededFavoriteMedications"));
        assert.equal(destination.values.get("unrelated"), "leave alone");
        assert.match(destination.confirmations[0], /Favorite medications will remain unchanged/);
        assert.equal(destination.reloads, 1);
    }
});

test("earlier version 2 rejects other missing or unknown sections before writes", () => {
    for (const change of ["missing", "unknown", "both"]) {
        const backup = earlierVersion2Backup();
        if (change !== "unknown") delete backup.data.medicationLog;
        if (change !== "missing") backup.data.unexpectedKey = { present: false };
        const destination = createHarness({ asNeededFavoriteMedications: '["existing"]' });
        const before = serializedValues(destination);
        const writes = [];
        destination.failure = (operation, key) => {
            if (operation !== "get") writes.push(key);
        };

        const result = destination.api.restoreBackupText(JSON.stringify(backup));

        assert.equal(result.valid, false, change);
        assert.deepEqual(serializedValues(destination), before);
        assert.deepEqual(writes, []);
        assert.equal(destination.confirmations.length, 0);
        assert.equal(destination.reloads, 0);
    }
});

test("current version 2 replaces or removes favorites according to their presence marker", () => {
    for (const favorites of ['["saved"]', null]) {
        const source = favorites === null ? {} : { asNeededFavoriteMedications: favorites };
        const backup = createHarness(source).api.createBackup();
        const destination = createHarness({ asNeededFavoriteMedications: '["existing"]' });

        assert.equal(destination.api.restoreBackupText(JSON.stringify(backup)).valid, true);
        assert.equal(destination.localStorage.getItem("asNeededFavoriteMedications"), favorites);
        assert.doesNotMatch(destination.confirmations[0], /Favorite medications will remain unchanged/);
    }
});

test("current version 2 rejects malformed favorites sections before writes", () => {
    const variants = [
        null, {}, { present: "false" }, { present: false, rawValue: "[]" },
        { present: false, extra: true }, { present: true }, { present: true, rawValue: 3 },
        { present: true, rawValue: "{" }, { present: true, rawValue: "{}" },
        { present: true, rawValue: '["valid",1]' }
    ];
    const destination = createHarness({ asNeededFavoriteMedications: '["existing"]' });
    const before = serializedValues(destination);
    const writes = [];
    destination.failure = (operation, key) => {
        if (operation !== "get") writes.push(key);
    };
    for (const section of variants) {
        const backup = earlierVersion2Backup();
        backup.data.asNeededFavoriteMedications = section;
        const result = destination.api.restoreBackupText(JSON.stringify(backup));
        assert.equal(result.valid, false, JSON.stringify(section));
        assert.match(result.error, /asNeededFavoriteMedications/);
        assert.deepEqual(serializedValues(destination), before);
    }
    assert.deepEqual(writes, []);
    assert.equal(destination.confirmations.length, 0);
    assert.equal(destination.reloads, 0);
});

test("earlier version 2 restore failure rolls back changes without touching favorites", () => {
    const backup = earlierVersion2Backup({
        medicationLog: '{"new":true}',
        medicationHistory: '[{"name":"new"}]'
    });
    for (const favorites of [' ["existing"] ', null]) {
        const initial = {
            medicationLog: '{"original":true}',
            medicationHistory: '[{"name":"original"}]',
            cpapSupplies: '{"original":true}',
            lastRestoreTimestamp: "previous"
        };
        if (favorites !== null) initial.asNeededFavoriteMedications = favorites;
        const destination = createHarness(initial);
        const before = serializedValues(destination);
        let failed = false;
        const writes = [];
        destination.failure = (operation, key) => {
            if (operation !== "get") writes.push(key);
            if (!failed && operation === "set" && key === "medicationHistory") {
                failed = true;
                throw new Error("simulated failure");
            }
        };

        const result = destination.api.restoreBackupText(JSON.stringify(backup));

        assert.equal(failed, true);
        assert.match(result.error, /Existing data was restored/);
        assert.deepEqual(serializedValues(destination), before);
        assert.ok(!writes.includes("asNeededFavoriteMedications"));
        assert.equal(destination.reloads, 0);
    }
});

test("version 2 preserves all 33 keys, including absent and distinct empty values", () => {
    const initial = {
        medicationLog: "",
        medicationHistory: "[]",
        personalMedicationSchedule: "null",
        cpapSupplies: "{}",
        exerciseTypes: "[]",
        asNeededFavoriteMedications: '["synthetic favorite"]',
        dailyDiaryDraft: '{"date":"2025-01-02","text":""}',
        weightProfile: '{"height":72}',
        healthProfile: "[]",
        bodyMetrics: '"legacy value"',
        taskListDate: "",
        unrelated: "leave alone",
        lastBackupTimestamp: "local metadata"
    };
    const sourceHarness = createHarness(initial);
    const backup = sourceHarness.api.createBackup();
    assert.equal(backup.backupFormatVersion, 2);
    assert.deepEqual(Object.keys(backup.data).sort(), [...allKeys].sort());
    assert.equal(Object.keys(backup.data).length, 33);
    assert.equal(backup.data.medicationLog.rawValue, "");
    assert.equal(backup.data.personalMedicationSchedule.rawValue, "null");
    assert.equal(backup.data.nutritionFoodReference.present, false);

    const destination = createHarness({
        nutritionFoodReference: '["stale"]',
        weightProfile: '{"height":60}',
        unrelated: "leave alone",
        lastBackupTimestamp: "local metadata"
    });
    const result = destination.api.restoreBackupText(JSON.stringify(backup));
    assert.equal(result.valid, true);
    assert.equal(destination.reloads, 1);
    for (const key of allKeys) {
        assert.equal(destination.values.has(key), Object.hasOwn(initial, key), key);
        if (Object.hasOwn(initial, key)) assert.equal(destination.values.get(key), initial[key], key);
    }
    assert.equal(destination.values.get("unrelated"), "leave alone");
    assert.equal(destination.values.get("lastBackupTimestamp"), "local metadata");
    assert.match(destination.values.get("lastRestoreTimestamp"), /^\d{4}-\d{2}-\d{2}T/);
    assert.equal(JSON.stringify(destination.api.createBackup().data), JSON.stringify(backup.data));
});

test("version 2 restore removes multiple categories recorded as absent", () => {
    const absentKeys = [
        "nutritionFoodReference", "asNeededLastTakenHiddenMedications",
        "dailyDiaryDraft", "asNeededFavoriteMedications"
    ];
    const backup = createHarness({ medicationLog: '{"backedUp":true}' }).api.createBackup();
    for (const key of absentKeys) assert.equal(backup.data[key].present, false, key);

    const initial = Object.fromEntries(absentKeys.map((key) => [key, "stale value"]));
    initial.unrelated = "leave alone";
    const destination = createHarness(initial);
    const result = destination.api.restoreBackupText(JSON.stringify(backup));

    assert.equal(result.valid, true);
    for (const key of absentKeys) assert.equal(destination.values.has(key), false, key);
    assert.equal(destination.values.get("unrelated"), "leave alone");
    assert.match(destination.confirmations[0], /removing data that was absent when the backup was created/);
});

test("version 2 round-trips a present value for every supported key", () => {
    const values = {};
    for (const [key, type] of Object.entries(version1Types)) {
        values[key] = type === "array" ? "[]" :
            type === "object" ? '{"synthetic":true}' : "synthetic date";
    }
    Object.assign(values, {
        cpapSupplies: '{"machine":{"lastDate":""}}',
        exerciseTypes: '[{"name":"synthetic","unit":"minutes"}]',
        nutritionFoodReference: '[{"name":"synthetic","serving":{"amount":1,"unit":"serving"}}]',
        asNeededLastTakenHiddenMedications: '["synthetic"]',
        asNeededFavoriteMedications: '["synthetic favorite"]',
        dailyDiaryDraft: '{"date":"2025-01-02","text":"synthetic"}',
        weightProfile: '{"height":72}',
        userHealthProfile: '{"heightFeet":6}',
        healthProfile: '{"heightIn":72}',
        bodyMetrics: '{"height_inches":72}',
        userProfile: '{"height":72}'
    });
    const backup = createHarness(values).api.createBackup();
    const destination = createHarness();
    assert.equal(destination.api.restoreBackupText(JSON.stringify(backup)).valid, true);
    for (const key of allKeys) assert.equal(destination.values.get(key), values[key], key);
});

test("version 1 restores 22 keys and preserves all six newer application and five compatibility keys", () => {
    const initial = Object.fromEntries(addedKeys.map((key) => [key, `synthetic-${key}`]));
    initial.asNeededFavoriteMedications = '["synthetic favorite"]';
    const harness = createHarness(initial);
    const backup = version1Backup();
    assert.equal(harness.api.validateBackup(backup).valid, true);
    assert.equal(harness.api.restoreBackupText(JSON.stringify(backup)).valid, true);
    for (const key of Object.keys(version1Types)) {
        const expected = key === "taskListDate" ? backup.data[key] : JSON.stringify(backup.data[key]);
        assert.equal(harness.values.get(key), expected, key);
    }
    for (const key of newerApplicationKeys.concat(compatibilityKeys)) {
        assert.equal(harness.values.has(key), true, key);
        assert.equal(harness.values.get(key), initial[key], key);
    }
    assert.match(harness.confirmations[0], /Only the 22 data categories contained in this backup will be replaced/);
    assert.match(harness.confirmations[0], /Newer application categories and compatibility-profile data will remain unchanged/);
});

test("exercise initialization after restore recreates defaults only for an absent list", () => {
    const defaults = [
        { name: "Stationary Bike", unit: "minutes" },
        { name: "E-Bike Ride", unit: "miles" },
        { name: "Walking", unit: "miles" },
        { name: "Running", unit: "miles" },
        { name: "Swimming", unit: "laps" },
        { name: "Strength Training", unit: "minutes" },
        { name: "Hiking", unit: "miles" }
    ];
    const custom = '[{"name":"synthetic","unit":"reps"}]';
    const existing = '[{"name":"old","unit":"miles"}]';
    const cases = [
        { backup: version1Backup(), beforeReload: existing, expected: JSON.parse(existing) },
        { backup: createHarness().api.createBackup(), beforeReload: null, expected: defaults },
        { backup: createHarness({ exerciseTypes: custom }).api.createBackup(), beforeReload: custom, expected: JSON.parse(custom) },
        { backup: createHarness({ exerciseTypes: "[]" }).api.createBackup(), beforeReload: "[]", expected: [] }
    ];

    for (const scenario of cases) {
        const harness = createHarness({ exerciseTypes: existing });
        harness.onReload = () => {
            assert.equal(harness.localStorage.getItem("exerciseTypes"), scenario.beforeReload);
            const historyBefore = harness.localStorage.getItem("exerciseHistory");
            const logBefore = harness.localStorage.getItem("exerciseLog");
            const cpapIds = [
                "cpapMachineDisplay", "cpapMaskFrameDisplay", "cpapMaskCushionDisplay",
                "cpapHoseTubingDisplay", "cpapDisposableFilterDisplay", "cpapWaterTankDisplay"
            ];
            const cpapDisplays = Object.fromEntries(cpapIds.map((id) => [id, { textContent: "" }]));
            const context = vm.createContext({
                localStorage: harness.localStorage,
                document: { getElementById(id) { return cpapDisplays[id] || null; } },
                window: {}
            });
            vm.runInContext(storageSource, context);
            vm.runInContext(exerciseSource, context);
            vm.runInContext(cpapSource, context);
            context.window.initExerciseCenter();
            context.window.initCpapSupplies();
            assert.deepEqual(JSON.parse(harness.localStorage.getItem("exerciseTypes")), scenario.expected);
            assert.equal(harness.localStorage.getItem("exerciseHistory"), historyBefore);
            assert.equal(harness.localStorage.getItem("exerciseLog"), logBefore);
            assert.deepEqual(cpapIds.map((id) => cpapDisplays[id].textContent), Array(6).fill("Not recorded"));
            assert.equal(harness.localStorage.getItem("cpapSupplies"), null);
        };
        assert.equal(harness.api.restoreBackupText(JSON.stringify(scenario.backup)).valid, true);
        assert.equal(harness.reloads, 1);
    }
});

function initializeNutrition(harness) {
    const elements = {};
    const created = [];
    const notices = [];
    for (const id of [
        "nutritionCard", "nutritionDescriptionInput", "nutritionMealInput",
        "nutritionCaloriesInput", "nutritionProteinInput", "nutritionCarbsInput",
        "nutritionFatInput", "nutritionDateInput", "nutritionTimeInput",
        "nutritionNoteInput", "saveNutritionBtn", "nutritionHistoryDisplay",
        "nutritionDayDetailContent", "nutritionLogFoodButton", "nutritionHistoryButton",
        "nutritionGoalsReferenceButton", "nutritionFoodReferenceButton",
        "nutritionCaloriesValue", "nutritionProteinValue", "nutritionCarbsValue",
        "nutritionFatValue", "nutritionFoodReferenceList", "nutritionFoodReferenceNameInput",
        "nutritionFoodReferenceServingAmountInput", "nutritionFoodReferenceServingUnitInput",
        "nutritionFoodReferenceCaloriesInput", "nutritionFoodReferenceProteinInput",
        "nutritionFoodReferenceCarbsInput", "nutritionFoodReferenceFormTitle", "saveNutritionFoodReferenceBtn"
    ]) {
        let value = "";
        elements[id] = {
            get value() { return value; },
            set value(next) { value = String(next); },
            listeners: {},
            style: {},
            classList: { add() {}, remove() {} },
            appendChild() {},
            addEventListener(event, callback) { this.listeners[event] = callback; },
            focus() {}
        };
    }
    elements.nutritionCard.appendChild = (node) => { notices.push(node); };
    const mealOptions = ["", "Breakfast", "Lunch", "Dinner", "Snack", "Other"]
        .map((value) => ({ value }));
    let mealValue = "";
    Object.defineProperty(elements.nutritionMealInput, "value", {
        get() { return mealValue; },
        set(value) {
            const text = String(value);
            mealValue = mealOptions.some((option) => option.value === text) ? text : "";
        }
    });
    elements.nutritionMealInput.options = mealOptions;
    elements.nutritionMealInput.appendChild = (option) => {
        mealOptions.push(option);
        option.remove = () => { mealOptions.splice(mealOptions.indexOf(option), 1); };
    };
    let timeValue = "";
    Object.defineProperty(elements.nutritionTimeInput, "value", {
        get() { return timeValue; },
        set(value) {
            const text = String(value);
            timeValue = /^([01]\d|2[0-3]):[0-5]\d$/.test(text) ? text : "";
        }
    });
    elements.nutritionLogModal = {
        style: {},
        querySelector() { return { textContent: "", scrollTop: 0 }; }
    };
    elements.nutritionDayDetailModal = {
        style: {},
        querySelector() { return {}; },
        addEventListener() {}
    };
    const window = {
        alert(message) { harness.alerts.push(message); },
        confirm() {
            if (harness.onNutritionConfirm) harness.onNutritionConfirm();
            return true;
        },
        setInterval() { return 1; },
        setTimeout(callback) { callback(); },
        scrollTo() {},
        matchMedia() { return { matches: true }; },
        innerWidth: 400
    };
    const context = vm.createContext({
        localStorage: harness.localStorage,
        window,
        requestAnimationFrame(callback) { callback(); },
        document: {
            getElementById(id) { return elements[id] || null; },
            createElement() {
                const node = {
                    attributes: {},
                    setAttribute(name, value) { this.attributes[name] = value; },
                    appendChild() {},
                    classList: { add() {} },
                    style: {}
                };
                created.push(node);
                return node;
            },
            documentElement: { classList: { add() {}, remove() {} } },
            body: { classList: { add() {}, remove() {} }, style: {} }
        }
    });
    vm.runInContext(storageSource, context);
    vm.runInContext(nutritionSource, context);
    window.initNutritionCenter();
    return {
        window, elements, created, notices,
        openDay(day) {
            const row = { getAttribute() { return day; }, classList: { add() {}, remove() {} } };
            elements.nutritionHistoryDisplay.listeners.click({
                target: { closest(selector) { return selector === ".nutrition-history-row" ? row : null; } }
            });
        },
        clickEntry(action, key) {
            const button = { getAttribute() { return key; } };
            elements.nutritionDayDetailContent.listeners.click({
                target: { closest(selector) {
                    return selector === `.nutrition-entry-${action}-button` ? button : null;
                } }
            });
        },
        clickFoodReference(action, key) {
            const row = { getAttribute() { return key; } };
            elements.nutritionFoodReferenceList.listeners.click({
                target: { closest(selector) {
                    if (selector === ".nutrition-food-reference-row") return row;
                    return selector === `.nutrition-food-reference-${action}` ? {} : null;
                } }
            });
        }
    };
}

for (const version of [1, 2, "2 earlier"]) {
    test(`version ${version} preserves grouped nutrition through reload, edit, and deletion`, () => {
        const now = new Date();
        const today = [
            now.getFullYear(),
            String(now.getMonth() + 1).padStart(2, "0"),
            String(now.getDate()).padStart(2, "0")
        ].join("-");
        const groups = ["foodEntries", "entries", "foods"].map((key, index) => ({
            date: today,
            source: { synthetic: index },
            totals: { calories: 9999, protein: 9999 },
            [key]: [
                {
                    id: "duplicate-id", description: `synthetic ${index}`, calories: 100.12345,
                    proteinG: 2.34567, carbs: 3.45678, fat: 4.56789,
                    notes: "synthetic note", mealCategory: "Lunch", extra: { retained: true },
                    ...JSON.parse('{"__proto__":{"synthetic":"retained"}}')
                },
                {
                    entryId: `second-${index}`, date: today, name: "second synthetic",
                    kcal: "50.5625", protein: 1.25, carbs: 2.5,
                    fat: "3.7500000000000000001", extra: index
                }
            ]
        }));
        const source = { nutritionHistory: JSON.stringify(groups) };
        const backup = version === 1 ? version1Backup() :
            version === "2 earlier" ? earlierVersion2Backup(source) : createHarness(source).api.createBackup();
        if (version === 1) backup.data.nutritionHistory = groups;
        const favorites = ' [ "existing favorite" ] ';
        const initial = { nutritionHistory: '[{"date":"2020-01-01","description":"old"}]' };
        if (version === "2 earlier") initial.asNeededFavoriteMedications = favorites;
        const harness = createHarness(initial);
        const expectedRaw = JSON.stringify(groups);
        let nutrition;
        harness.onReload = () => {
            assert.equal(harness.localStorage.getItem("nutritionHistory"), expectedRaw);
            nutrition = initializeNutrition(harness);
            if (version === "2 earlier") {
                assert.equal(harness.localStorage.getItem("asNeededFavoriteMedications"), favorites);
            }
        };
        assert.equal(harness.api.restoreBackupText(JSON.stringify(backup)).valid, true);
        for (let reload = 0; reload < 2; reload += 1) {
            assert.deepEqual(JSON.parse(harness.localStorage.getItem("nutritionHistory")), groups);
            const entries = nutrition.window.nutritionStatisticsData.getHistoryEntries();
            assert.equal(entries.length, 6);
            assert.equal(entries[0].id, "duplicate-id");
            assert.equal(entries[0].dayKey, today);
            assert.equal(entries[0].calories, 100.12345);
            assert.equal(entries[0].protein, 2.34567);
            assert.equal(entries[0].notes, "synthetic note");
            assert.equal(entries[1].id, "second-0");
            const todayTotals = JSON.parse(harness.localStorage.getItem("nutritionToday"));
            assert.equal(todayTotals.calories, Math.round(3 * (100.12345 + 50.5625) * 10) / 10);
            assert.equal(todayTotals.protein, Math.round(3 * (2.34567 + 1.25) * 10) / 10);
            nutrition = initializeNutrition(harness);
        }
        for (let index = 0; index < groups.length; index += 1) {
            const key = ["foodEntries", "entries", "foods"][index];
            nutrition.openDay(today);
            assert.match(nutrition.elements.nutritionDayDetailContent.innerHTML,
                new RegExp(`data-entry-id="${index}:0"`));
            nutrition.clickEntry("edit", `${index}:0`);
            assert.equal(nutrition.elements.nutritionDateInput.value, today);
            nutrition.elements.nutritionDescriptionInput.value = `edited ${index}`;
            nutrition.elements.saveNutritionBtn.listeners.click();
            groups[index][key][0].description = `edited ${index}`;
            assert.deepEqual(JSON.parse(harness.localStorage.getItem("nutritionHistory")), groups);
            nutrition.openDay(today);
            nutrition.clickEntry("delete", `${index}:1`);
            groups[index][key].splice(1, 1);
            assert.deepEqual(JSON.parse(harness.localStorage.getItem("nutritionHistory")), groups);
        }
        nutrition = initializeNutrition(harness);
        assert.deepEqual(JSON.parse(harness.localStorage.getItem("nutritionHistory")), groups);
        assert.equal(nutrition.window.nutritionStatisticsData.getHistoryEntries().length, 3);
    });
}

test("unsafe grouped nutrition numbers, duplicate fields and ambiguous groups are rejected before restore writes", () => {
    for (const version of [1, 2]) {
        const group = [{ date: "2025-01-02", foodEntries: [{ id: "a", calories: "UNSAFE_NUMBER" }] }];
        const raw = JSON.stringify(group).replace('"UNSAFE_NUMBER"', "123.1234567890123456789");
        const backup = version === 1 ? version1Backup() : createHarness().api.createBackup();
        if (version === 1) backup.data.nutritionHistory = group;
        else backup.data.nutritionHistory = { present: true, rawValue: raw };
        const text = version === 1
            ? JSON.stringify(backup).replace('"UNSAFE_NUMBER"', "123.1234567890123456789")
            : JSON.stringify(backup);
        const harness = createHarness({ nutritionHistory: '[{"date":"2025-01-01","description":"original"}]' });
        const before = serializedValues(harness);
        assert.equal(harness.api.restoreBackupText(text).valid, false);
        assert.deepEqual(serializedValues(harness), before);
        assert.equal(harness.confirmations.length, 0);

        const duplicateRaw = '[{"date":"2025-01-02","foodEntries":[{"id":"a","calories":1,"calories":2}]}]';
        const duplicateBackup = version === 1 ? version1Backup() : createHarness().api.createBackup();
        if (version === 1) duplicateBackup.data.nutritionHistory = "DUPLICATE_HISTORY";
        else duplicateBackup.data.nutritionHistory = { present: true, rawValue: duplicateRaw };
        const duplicateText = version === 1
            ? JSON.stringify(duplicateBackup).replace('"DUPLICATE_HISTORY"', duplicateRaw)
            : JSON.stringify(duplicateBackup);
        assert.equal(harness.api.restoreBackupText(duplicateText).valid, false);
        assert.deepEqual(serializedValues(harness), before);
        assert.equal(harness.confirmations.length, 0);

        const duplicateSection = JSON.stringify(version === 1 ? version1Backup() : createHarness().api.createBackup())
            .replace('"data":{', '"data":{"nutritionHistory":null,');
        assert.equal(harness.api.restoreBackupText(duplicateSection).valid, false);
        assert.deepEqual(serializedValues(harness), before);
        assert.equal(harness.confirmations.length, 0);

        const ambiguous = [{ date: "2025-01-02", foodEntries: [], foods: [] }];
        if (version === 1) backup.data.nutritionHistory = ambiguous;
        else backup.data.nutritionHistory = { present: true, rawValue: JSON.stringify(ambiguous) };
        assert.equal(harness.api.restoreBackupText(JSON.stringify(backup)).valid, false);
        assert.deepEqual(serializedValues(harness), before);
        assert.equal(harness.confirmations.length, 0);
    }
});

test("unsafe existing grouped nutrition is not rewritten during initialization", () => {
    const raw = '[{"date":"2025-01-02","foodEntries":[{"calories":123.1234567890123456789}]}]';
    const harness = createHarness({ nutritionHistory: raw, nutritionToday: '{"calories":42}' });
    const before = serializedValues(harness);
    initializeNutrition(harness);
    assert.deepEqual(serializedValues(harness), before);
    assert.equal(harness.alerts.length, 0);
});

test("editing grouped nutrition rejects imprecise entered numbers without changing storage", () => {
    const now = new Date();
    const today = [
        now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0")
    ].join("-");
    const raw = JSON.stringify([{
        date: today, foodEntries: [{ id: "synthetic", description: "food", calories: 1, protein: 2, carbs: 3 }]
    }]);
    const harness = createHarness({ nutritionHistory: raw });
    const nutrition = initializeNutrition(harness);
    nutrition.openDay(today);
    nutrition.clickEntry("edit", "0:0");
    const before = serializedValues(harness);
    nutrition.elements.nutritionCaloriesInput.value = "123.1234567890123456789";
    nutrition.elements.saveNutritionBtn.listeners.click();
    assert.deepEqual(serializedValues(harness), before);
    assert.match(harness.alerts[0], /cannot be preserved safely/);
});

test("flat nutrition entries remain editable and deletable alongside grouped history", () => {
    const now = new Date();
    const today = [
        now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0")
    ].join("-");
    const group = { date: today, source: "synthetic", entries: [{ id: "child", calories: 1 }] };
    const flat = { id: "flat", date: today, description: "flat food", calories: 2, protein: 3, carbs: 4, fat: 5 };
    const harness = createHarness({ nutritionHistory: JSON.stringify([group, flat]) });
    const nutrition = initializeNutrition(harness);
    nutrition.openDay(today);
    nutrition.clickEntry("edit", "1:-1");
    nutrition.elements.nutritionDescriptionInput.value = "edited flat";
    nutrition.elements.saveNutritionBtn.listeners.click();
    let history = JSON.parse(harness.localStorage.getItem("nutritionHistory"));
    assert.deepEqual(history[0], group);
    assert.equal(history[1].id, "flat");
    assert.equal(history[1].description, "edited flat");
    nutrition.openDay(today);
    nutrition.clickEntry("delete", "1:-1");
    history = JSON.parse(harness.localStorage.getItem("nutritionHistory"));
    assert.deepEqual(history, [group]);
});

function nutritionBackup(version, history) {
    const backup = version === 1 ? version1Backup() :
        version === "2 earlier" ? earlierVersion2Backup() : createHarness().api.createBackup();
    if (version === 1) backup.data.nutritionHistory = history;
    else backup.data.nutritionHistory = { present: true, rawValue: JSON.stringify(history) };
    return backup;
}

for (const version of [1, 2, "2 earlier"]) {
    test(`version ${version} preserves flat history and metadata across initialization and edits`, () => {
        const now = new Date();
        const today = [
            now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"),
            String(now.getDate()).padStart(2, "0")
        ].join("-");
        const flat = {
            entryId: "synthetic-flat", date: today, name: "flat food",
            calories: 100.12345, kcal: "100.123450", proteinG: "2.34567",
            carbsG: 3.45678, fatG: "4.567890000000000001",
            note: "original note", notes: "alternate metadata",
            meal: "Brunch", mealCategory: "alternate meal", time: "7:30",
            extra: { synthetic: true }, ...JSON.parse('{"__proto__":{"retained":true}}')
        };
        const group = {
            source: { retained: true }, totals: { calories: 9999 },
            foods: [{ id: "child", date: today, description: "child", calories: 10 }]
        };
        const history = [flat, group];
        const backup = nutritionBackup(version, history);
        const raw = JSON.stringify(history, null, 2);
        if (version !== 1) backup.data.nutritionHistory.rawValue = raw;
        const harness = createHarness({ nutritionHistory: "[]" });
        assert.equal(harness.api.restoreBackupText(JSON.stringify(backup)).valid, true);
        const restoredRaw = version === 1 ? JSON.stringify(history) : raw;
        assert.equal(harness.localStorage.getItem("nutritionHistory"), restoredRaw);
        let historyWrites = 0;
        harness.failure = (operation, key) => {
            if (operation === "set" && key === "nutritionHistory") historyWrites += 1;
        };
        let nutrition = initializeNutrition(harness);
        nutrition = initializeNutrition(harness);
        assert.equal(historyWrites, 0);
        assert.equal(harness.localStorage.getItem("nutritionHistory"), restoredRaw);
        assert.equal(nutrition.window.nutritionStatisticsData.getHistoryEntries()[0].calories, 100.12345);
        nutrition.openDay(today);
        nutrition.clickEntry("edit", "0:-1");
        assert.equal(nutrition.elements.nutritionFatInput.value, "4.567890000000000001");
        assert.equal(nutrition.elements.nutritionMealInput.value, "Brunch");
        assert.equal(nutrition.elements.nutritionTimeInput.value, "");
        nutrition.elements.nutritionDescriptionInput.value = "edited flat";
        nutrition.elements.nutritionCaloriesInput.value = "99.12345";
        nutrition.elements.nutritionNoteInput.value = "edited note";
        nutrition.elements.nutritionMealInput.value = "Dinner";
        nutrition.elements.saveNutritionBtn.listeners.click();
        flat.description = "edited flat";
        flat.calories = 99.12345;
        flat.kcal = 99.12345;
        flat.note = "edited note";
        flat.meal = "Dinner";
        assert.deepEqual(JSON.parse(harness.localStorage.getItem("nutritionHistory")), history);
        assert.equal(historyWrites, 1);
        nutrition.openDay(today);
        nutrition.clickEntry("edit", "0:-1");
        nutrition.elements.nutritionFatInput.value = "4.56789";
        nutrition.elements.saveNutritionBtn.listeners.click();
        flat.fatG = 4.56789;
        assert.deepEqual(JSON.parse(harness.localStorage.getItem("nutritionHistory")), history);
        nutrition.openDay(today);
        nutrition.clickEntry("delete", "1:0");
        group.foods.splice(0, 1);
        assert.deepEqual(JSON.parse(harness.localStorage.getItem("nutritionHistory")), history);
        nutrition.openDay(today);
        nutrition.clickEntry("delete", "0:-1");
        assert.deepEqual(JSON.parse(harness.localStorage.getItem("nutritionHistory")), [group]);
    });

    test(`version ${version} validates grouped and flat effective dates`, () => {
        const keys = ["foodEntries", "entries", "foods"];
        const valid = keys.map((key) => ({ [key]: [{ date: "2024-02-29", calories: 1 }] }))
            .concat(keys.map((key) => ({
                date: "1/2/2025", [key]: [{ calories: 2 }, { date: "2024-02-29", calories: 3 }]
            })))
            .concat(keys.map((key) => ({ [key]: [] })))
            .concat([
                { date: 0, calories: 4 },
                { date: "Thu, 29 Feb 2024 12:00:00 GMT", calories: 5 },
                { date: "1/2/2025, 1:15:00 PM", calories: 6 },
                { date: "unused legacy metadata", foodEntries: [{ date: "2000-02-29", calories: 7 }] }
            ]);
        const backup = nutritionBackup(version, valid);
        assert.equal(createHarness({ nutritionHistory: JSON.stringify(valid) }).api.createBackup().backupFormatVersion, 2);
        const harness = createHarness();
        assert.equal(harness.api.validateBackup(backup).valid, true);
        assert.equal(harness.api.restoreBackupText(JSON.stringify(backup)).valid, true);
        const nutrition = initializeNutrition(harness);
        const entries = nutrition.window.nutritionStatisticsData.getHistoryEntries();
        assert.equal(entries.length, 13);
        assert.equal(entries[0].dayKey, "2024-02-29");
        assert.equal(entries[3].dayKey, "2025-01-02");
        assert.equal(entries[4].dayKey, "2024-02-29");
        assert.deepEqual(JSON.parse(harness.localStorage.getItem("nutritionHistory")), valid);

        const invalid = [
            [{ foods: [{ calories: 1 }] }],
            [{ date: "2025-01-02", foodEntries: [{ date: "invalid", calories: 1 }] }],
            [{ date: "2025-01-02", entries: [{ date: null, calories: 1 }] }],
            [{ date: "2025-01-02", entries: [{ date: "", calories: 1 }] }],
            [{ date: "2025-01-02", foods: [{ date: "2025-02-29", calories: 1 }] }],
            [{ date: "2025-01-02", foods: [{ date: "2024-02-30", calories: 1 }] }],
            [{ date: "2025-01-02", foods: [{ date: "2025-02-30T12:00:00Z", calories: 1 }] }],
            [{ date: "2025-01-02", foods: [{ date: "2/30/2025 12:00", calories: 1 }] }],
            [{ date: "2025-01-02", foods: [{ date: "Feb 30, 2025", calories: 1 }] }],
            [{ date: "2025-01-02", foods: [{ date: "2025/02/30", calories: 1 }] }],
            [{ date: "1900-02-29", calories: 1 }]
        ];
        const destination = createHarness({ medicationLog: '{"original":true}' });
        const before = serializedValues(destination);
        for (const history of invalid) {
            const result = destination.api.restoreBackupText(JSON.stringify(nutritionBackup(version, history)));
            assert.equal(result.valid, false, JSON.stringify(history));
            assert.deepEqual(serializedValues(destination), before);
        }
        assert.equal(destination.confirmations.length, 0);
        assert.equal(destination.reloads, 0);
    });

    test(`version ${version} validates all nutrition nutrient aliases before restore`, () => {
        const aliases = [
            ["calories", "kcal"], ["protein", "proteinG", "protein_g"],
            ["carbs", "carbohydrates", "carbohydrate", "carbsG", "carbohydratesG"],
            ["fat", "fatG", "fats"]
        ];
        const badValues = ["250 kcal", "", "  ", null, true, [], {}, -1, "Infinity", "1e309", "1e-5000"];
        const destination = createHarness({ medicationLog: '{"original":true}' });
        const before = serializedValues(destination);
        for (const keys of aliases) {
            for (const key of keys) {
                for (const value of badValues) {
                    for (const grouped of [false, true]) {
                        const item = { date: "2025-01-02", [key]: value };
                        const history = grouped ? [{ foodEntries: [item] }] : [item];
                        const result = destination.api.restoreBackupText(JSON.stringify(nutritionBackup(version, history)));
                        assert.equal(result.valid, false, `${key}: ${JSON.stringify(value)}, grouped=${grouped}`);
                        assert.deepEqual(serializedValues(destination), before);
                    }
                }
            }
            const conflict = [{ date: "2025-01-02", [keys[0]]: 1, [keys[1]]: "1.000000000000000001" }];
            assert.equal(destination.api.restoreBackupText(JSON.stringify(nutritionBackup(version, conflict))).valid, false);
            const equivalent = [{ date: "2025-01-02", [keys[0]]: 1, [keys[1]]: "1.000" }];
            assert.equal(destination.api.validateBackup(nutritionBackup(version, equivalent)).valid, true);
        }
        for (const value of [0, "0", " 7.25 ", ".5", "1e2"]) {
            assert.equal(destination.api.validateBackup(nutritionBackup(version, [
                { date: "2025-01-02", calories: value }
            ])).valid, true);
        }
        assert.equal(destination.api.validateBackup(nutritionBackup(version, [
            { date: "2025-01-02" }
        ])).valid, true);
        const overflowing = [
            { date: "2025-01-02", calories: 1e307 },
            { date: "2025-01-03", calories: 1e307 }
        ];
        assert.equal(destination.api.restoreBackupText(JSON.stringify(nutritionBackup(version, overflowing))).valid, false);
        assert.deepEqual(serializedValues(destination), before);
        assert.equal(destination.confirmations.length, 0);
        assert.equal(destination.reloads, 0);
    });
}

test("nutrition initialization preserves an absent or empty history key", () => {
    for (const initial of [{}, { nutritionHistory: "" }]) {
        const harness = createHarness(initial);
        let writes = 0;
        harness.failure = (operation, key) => {
            if (operation === "set" && key === "nutritionHistory") writes += 1;
        };
        initializeNutrition(harness);
        initializeNutrition(harness);
        assert.equal(writes, 0);
        assert.equal(harness.localStorage.getItem("nutritionHistory"),
            Object.prototype.hasOwnProperty.call(initial, "nutritionHistory") ? "" : null);
    }
});

test("invalid existing nutrition history is preserved without startup writes", () => {
    const raw = '[{"date":"2025-01-02","foodEntries":[{"calories":"250 kcal"}]}]';
    const harness = createHarness({ nutritionHistory: raw, nutritionToday: '{"calories":42}' });
    const before = serializedValues(harness);
    initializeNutrition(harness);
    assert.deepEqual(serializedValues(harness), before);
    assert.equal(harness.alerts.length, 0);
});

test("malformed nutrition history remains unchanged and is reported as read-only", () => {
    const raw = '[{"date":';
    const harness = createHarness({ nutritionHistory: raw, nutritionToday: '{"calories":42}' });
    const before = serializedValues(harness);
    const nutrition = initializeNutrition(harness);

    assert.deepEqual(serializedValues(harness), before);
    assert.equal(nutrition.elements.nutritionLogFoodButton.disabled, true);
    assert.match(nutrition.notices[0].textContent, /cannot be preserved safely/);
    nutrition.elements.nutritionLogFoodButton.listeners.click();
    assert.notEqual(nutrition.elements.nutritionLogModal.style.display, "flex");
});

function nutritionTodayKey() {
    const now = new Date();
    return [
        now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0")
    ].join("-");
}

function fillSyntheticNutritionForm(nutrition, description) {
    nutrition.elements.nutritionDescriptionInput.value = description;
    nutrition.elements.nutritionCaloriesInput.value = "100.25";
    nutrition.elements.nutritionProteinInput.value = "3.25";
    nutrition.elements.nutritionCarbsInput.value = "4.5";
    nutrition.elements.nutritionFatInput.value = "1.5";
}

test("external nutrition history changes prevent stale adds, edits, and deletes", () => {
    const today = nutritionTodayKey();
    const original = JSON.stringify([{ date: today, description: "original", calories: 1 }]);
    const external = JSON.stringify([{ date: today, description: "external", calories: 2 }]);
    for (const action of ["add", "edit", "delete", "delete during confirmation"]) {
        const harness = createHarness({ nutritionHistory: original });
        const nutrition = initializeNutrition(harness);
        const totals = harness.localStorage.getItem("nutritionToday");
        if (action === "add") {
            nutrition.elements.nutritionLogFoodButton.listeners.click();
            fillSyntheticNutritionForm(nutrition, "new");
        } else {
            nutrition.openDay(today);
            if (action === "edit") {
                nutrition.clickEntry("edit", "0:-1");
                nutrition.elements.nutritionDescriptionInput.value = "edited";
            }
        }

        if (action === "delete during confirmation") {
            harness.onNutritionConfirm = () => harness.localStorage.setItem("nutritionHistory", external);
        } else {
            harness.localStorage.setItem("nutritionHistory", external);
        }
        if (action.startsWith("delete")) nutrition.clickEntry("delete", "0:-1");
        else nutrition.elements.saveNutritionBtn.listeners.click();

        assert.equal(harness.localStorage.getItem("nutritionHistory"), external, action);
        assert.equal(harness.localStorage.getItem("nutritionToday"), totals, action);
        assert.match(harness.alerts[harness.alerts.length - 1], /changed.*Reload/i, action);
    }
});

test("normal nutrition add, edit and delete persist across reloads", () => {
    const harness = createHarness();
    let nutrition = initializeNutrition(harness);
    nutrition.elements.nutritionLogFoodButton.listeners.click();
    fillSyntheticNutritionForm(nutrition, "synthetic meal");
    nutrition.elements.saveNutritionBtn.listeners.click();
    let history = JSON.parse(harness.localStorage.getItem("nutritionHistory"));
    assert.equal(history.length, 1);
    assert.equal(history[0].description, "synthetic meal");
    assert.equal(history[0].calories, 100.3);
    assert.equal(nutrition.elements.nutritionLogModal.style.display, "none");
    assert.match(nutrition.elements.nutritionCaloriesValue.textContent, /^100\.3 Kcal/);

    nutrition = initializeNutrition(harness);
    assert.equal(nutrition.window.nutritionStatisticsData.getHistoryEntries().length, 1);
    nutrition.openDay(nutritionTodayKey());
    nutrition.clickEntry("edit", "0:-1");
    nutrition.elements.nutritionDescriptionInput.value = "synthetic edited meal";
    nutrition.elements.saveNutritionBtn.listeners.click();
    nutrition = initializeNutrition(harness);
    history = JSON.parse(harness.localStorage.getItem("nutritionHistory"));
    assert.equal(history.length, 1);
    assert.equal(history[0].description, "synthetic edited meal");
    assert.equal(nutrition.window.nutritionStatisticsData.getHistoryEntries()[0].description, "synthetic edited meal");

    nutrition.openDay(nutritionTodayKey());
    nutrition.clickEntry("delete", "0:-1");
    nutrition = initializeNutrition(harness);
    assert.deepEqual(JSON.parse(harness.localStorage.getItem("nutritionHistory")), []);
    assert.equal(nutrition.window.nutritionStatisticsData.getHistoryEntries().length, 0);
    assert.equal(JSON.parse(harness.localStorage.getItem("nutritionToday")).calories, 0);
});

test("failed nutrition history write retains the form and active history for safe retry", () => {
    const original = JSON.stringify([{ date: nutritionTodayKey(), description: "original synthetic", calories: 10 }]);
    const harness = createHarness({ nutritionHistory: original });
    const nutrition = initializeNutrition(harness);
    const totals = harness.localStorage.getItem("nutritionToday");
    nutrition.elements.nutritionLogFoodButton.listeners.click();
    fillSyntheticNutritionForm(nutrition, "synthetic retry");
    harness.failure = (operation, key) => {
        if (operation === "set" && key === "nutritionHistory") throw new Error("synthetic quota");
    };
    nutrition.elements.saveNutritionBtn.listeners.click();
    assert.equal(harness.localStorage.getItem("nutritionHistory"), original);
    assert.equal(harness.localStorage.getItem("nutritionToday"), totals);
    assert.equal(nutrition.window.nutritionStatisticsData.getHistoryEntries().length, 1);
    assert.equal(nutrition.elements.nutritionLogModal.style.display, "flex");
    assert.equal(nutrition.elements.nutritionDescriptionInput.value, "synthetic retry");
    assert.equal(nutrition.elements.nutritionCaloriesInput.value, "100.25");
    assert.equal(nutrition.elements.nutritionProteinInput.value, "3.25");
    assert.equal(nutrition.elements.nutritionCarbsInput.value, "4.5");
    assert.equal(nutrition.elements.nutritionFatInput.value, "1.5");
    assert.match(harness.alerts[0], /not saved.*Please try again/);

    harness.failure = null;
    nutrition.elements.saveNutritionBtn.listeners.click();
    const history = JSON.parse(harness.localStorage.getItem("nutritionHistory"));
    assert.equal(history.length, 2);
    assert.equal(history.filter((entry) => entry.description === "synthetic retry").length, 1);
    assert.equal(initializeNutrition(harness).window.nutritionStatisticsData.getHistoryEntries().length, 2);
});

test("failed Today totals write commits the new meal only once and refresh repairs totals", () => {
    const harness = createHarness();
    const nutrition = initializeNutrition(harness);
    const oldTotals = harness.localStorage.getItem("nutritionToday");
    nutrition.elements.nutritionLogFoodButton.listeners.click();
    fillSyntheticNutritionForm(nutrition, "synthetic committed");
    let totalsWrites = 0;
    harness.failure = (operation, key) => {
        if (operation === "set" && key === "nutritionToday") {
            totalsWrites += 1;
            throw new Error("synthetic quota");
        }
    };
    nutrition.elements.saveNutritionBtn.listeners.click();
    const history = JSON.parse(harness.localStorage.getItem("nutritionHistory"));
    assert.equal(history.length, 1);
    assert.equal(history[0].description, "synthetic committed");
    assert.equal(harness.localStorage.getItem("nutritionToday"), oldTotals);
    assert.equal(nutrition.window.nutritionStatisticsData.getHistoryEntries().length, 1);
    assert.equal(nutrition.elements.nutritionLogModal.style.display, "none");
    assert.equal(totalsWrites, 1);
    assert.match(harness.alerts[0], /was saved.*Today totals could not be saved/);

    const failedRefresh = initializeNutrition(harness);
    assert.equal(failedRefresh.window.nutritionStatisticsData.getHistoryEntries().length, 1);
    assert.match(failedRefresh.elements.nutritionCaloriesValue.textContent, /^100\.3 Kcal/);
    assert.match(harness.alerts[1], /recalculated but could not be saved/);
    harness.failure = null;
    initializeNutrition(harness);
    assert.equal(JSON.parse(harness.localStorage.getItem("nutritionHistory")).length, 1);
    assert.equal(JSON.parse(harness.localStorage.getItem("nutritionToday")).calories, 100.3);
});

test("grouped edit and delete history failures preserve active records and metadata for retry", () => {
    const group = {
        date: nutritionTodayKey(), metadata: { synthetic: true },
        foods: [
            { id: "a", description: "synthetic a", calories: 1.2345, extra: { keep: true } },
            { id: "b", description: "synthetic b", calories: 2 }
        ]
    };
    const original = JSON.stringify([group]);
    const harness = createHarness({ nutritionHistory: original });
    let nutrition = initializeNutrition(harness);
    nutrition.openDay(nutritionTodayKey());
    nutrition.clickEntry("edit", "0:0");
    nutrition.elements.nutritionDescriptionInput.value = "synthetic edited";
    harness.failure = (operation, key) => {
        if (operation === "set" && key === "nutritionHistory") throw new Error("synthetic quota");
    };
    nutrition.elements.saveNutritionBtn.listeners.click();
    assert.equal(harness.localStorage.getItem("nutritionHistory"), original);
    assert.equal(nutrition.window.nutritionStatisticsData.getHistoryEntries()[0].description, "synthetic a");
    assert.equal(nutrition.elements.nutritionLogModal.style.display, "flex");
    assert.equal(nutrition.elements.nutritionDescriptionInput.value, "synthetic edited");
    harness.failure = null;
    nutrition.elements.saveNutritionBtn.listeners.click();
    group.foods[0].description = "synthetic edited";
    assert.deepEqual(JSON.parse(harness.localStorage.getItem("nutritionHistory")), [group]);

    nutrition = initializeNutrition(harness);
    nutrition.openDay(nutritionTodayKey());
    const beforeDelete = harness.localStorage.getItem("nutritionHistory");
    harness.failure = (operation, key) => {
        if (operation === "set" && key === "nutritionHistory") throw new Error("synthetic quota");
    };
    nutrition.clickEntry("delete", "0:0");
    assert.equal(harness.localStorage.getItem("nutritionHistory"), beforeDelete);
    assert.equal(nutrition.window.nutritionStatisticsData.getHistoryEntries().length, 2);
    assert.match(harness.alerts[harness.alerts.length - 1], /not deleted/);
    harness.failure = null;
    nutrition.clickEntry("delete", "0:0");
    group.foods.splice(0, 1);
    assert.deepEqual(JSON.parse(harness.localStorage.getItem("nutritionHistory")), [group]);
    assert.equal(initializeNutrition(harness).window.nutritionStatisticsData.getHistoryEntries().length, 1);
});

test("Today totals failures do not undo grouped edits or deletions", () => {
    const group = {
        date: nutritionTodayKey(), extra: { retained: true },
        entries: [
            { description: "synthetic first", calories: 1.2345, extra: { retained: true } },
            { description: "synthetic second", calories: 2 }
        ]
    };
    const harness = createHarness({ nutritionHistory: JSON.stringify([group]) });
    let nutrition = initializeNutrition(harness);
    nutrition.openDay(nutritionTodayKey());
    nutrition.clickEntry("edit", "0:0");
    nutrition.elements.nutritionDescriptionInput.value = "synthetic changed";
    harness.failure = (operation, key) => {
        if (operation === "set" && key === "nutritionToday") throw new Error("synthetic quota");
    };
    nutrition.elements.saveNutritionBtn.listeners.click();
    group.entries[0].description = "synthetic changed";
    assert.deepEqual(JSON.parse(harness.localStorage.getItem("nutritionHistory")), [group]);
    assert.equal(nutrition.elements.nutritionLogModal.style.display, "none");
    assert.match(harness.alerts[harness.alerts.length - 1], /was saved.*Today totals/);

    harness.failure = null;
    nutrition = initializeNutrition(harness);
    nutrition.openDay(nutritionTodayKey());
    harness.failure = (operation, key) => {
        if (operation === "set" && key === "nutritionToday") throw new Error("synthetic quota");
    };
    nutrition.clickEntry("delete", "0:0");
    group.entries.splice(0, 1);
    assert.deepEqual(JSON.parse(harness.localStorage.getItem("nutritionHistory")), [group]);
    assert.match(harness.alerts[harness.alerts.length - 1], /was deleted.*Today totals/);
    harness.failure = null;
    nutrition = initializeNutrition(harness);
    assert.equal(nutrition.window.nutritionStatisticsData.getHistoryEntries().length, 1);
    assert.equal(JSON.parse(harness.localStorage.getItem("nutritionToday")).calories, 2);
});

test("an invalid stored nutrition entry puts the card in read-only mode without disabling it", () => {
    const today = nutritionTodayKey();
    const validFlat = {
        id: "valid-flat", date: today, description: "valid flat",
        calories: 100, protein: 5, carbs: 10, fat: 2, extra: { keep: true }
    };
    const validGroup = {
        source: "synthetic",
        foods: [{ id: "valid-child", date: today, description: "valid child", calories: 50.5, protein: 1, carbs: 2, fat: 0 }]
    };
    const invalid = [
        { date: today, description: "bad nutrient", calories: "250 kcal" },
        { date: "2025-02-30", description: "bad date", calories: 1 },
        { date: today, foodEntries: [{ calories: 1 }], foods: [] },
        null,
        { date: today, description: "negative", calories: -5 },
        { description: "missing date", calories: 1 }
    ];
    const raw = JSON.stringify([validFlat].concat(invalid, [validGroup]));
    const harness = createHarness({
        nutritionHistory: raw,
        nutritionToday: '{"calories":42,"protein":0,"carbs":0,"fat":0}'
    });
    const before = serializedValues(harness);
    let nutrition = initializeNutrition(harness);

    assert.deepEqual(serializedValues(harness), before);
    assert.equal(harness.alerts.length, 0);
    assert.equal(nutrition.notices.length, 1);
    assert.match(nutrition.notices[0].textContent,
        /^6 saved nutrition entries could not be validated and are excluded from totals\. Nothing was changed\./);
    assert.equal(nutrition.notices[0].attributes.role, "status");

    assert.equal(nutrition.elements.nutritionLogFoodButton.disabled, true);
    for (const id of ["nutritionHistoryButton", "nutritionGoalsReferenceButton", "nutritionFoodReferenceButton"]) {
        assert.equal(typeof nutrition.elements[id].listeners.click, "function", id);
    }
    assert.equal(typeof nutrition.elements.nutritionHistoryDisplay.listeners.click, "function");

    assert.match(nutrition.elements.nutritionCaloriesValue.textContent, /^150\.5 Kcal/);
    assert.match(nutrition.elements.nutritionProteinValue.textContent, /^6 g/);
    assert.match(nutrition.elements.nutritionCarbsValue.textContent, /^12 g/);
    const entries = nutrition.window.nutritionStatisticsData.getHistoryEntries();
    assert.deepEqual(Array.from(entries.map((entry) => entry.id)), ["valid-flat", "valid-child"]);

    nutrition.openDay(today);
    const detail = nutrition.elements.nutritionDayDetailContent.innerHTML;
    assert.ok(detail.includes("valid flat") && detail.includes("valid child"));
    assert.ok(detail.includes("<span>150.5 Kcal</span>"));
    for (const hidden of ["bad nutrient", "bad date", "negative", "missing date",
        "nutrition-entry-edit-button", "nutrition-entry-delete-button"]) {
        assert.ok(!detail.includes(hidden), hidden);
    }

    nutrition.elements.nutritionLogFoodButton.listeners.click();
    assert.notEqual(nutrition.elements.nutritionLogModal.style.display, "flex");
    nutrition.elements.nutritionDescriptionInput.value = "synthetic attempt";
    nutrition.elements.nutritionCaloriesInput.value = "1";
    nutrition.elements.nutritionProteinInput.value = "1";
    nutrition.elements.nutritionCarbsInput.value = "1";
    nutrition.elements.saveNutritionBtn.listeners.click();
    nutrition.clickEntry("delete", "0:-1");
    assert.deepEqual(serializedValues(harness), before);

    const alertsBefore = harness.alerts.length;
    nutrition = initializeNutrition(harness);
    assert.equal(harness.alerts.length, alertsBefore);
    assert.equal(nutrition.notices.length, 1);
    assert.deepEqual(serializedValues(harness), before);
    assert.equal(harness.localStorage.getItem("nutritionHistory"), raw);
});

test("read-only mode also covers unrepresentable numbers and non-list history without crashing", () => {
    const today = nutritionTodayKey();
    const unsafe = `[{"date":"${today}","description":"valid record","calories":123.1234567890123456789}]`;
    for (const raw of [unsafe, '{"synthetic":true}', "null"]) {
        const harness = createHarness({ nutritionHistory: raw, nutritionToday: '{"calories":42}' });
        const before = serializedValues(harness);
        const nutrition = initializeNutrition(harness);
        assert.deepEqual(serializedValues(harness), before, raw);
        assert.equal(harness.alerts.length, 0, raw);
        assert.equal(nutrition.notices.length, 1, raw);
        assert.match(nutrition.notices[0].textContent, /cannot be preserved safely/, raw);
        assert.equal(nutrition.elements.nutritionLogFoodButton.disabled, true, raw);
        assert.equal(typeof nutrition.elements.nutritionHistoryButton.listeners.click, "function", raw);
        assert.equal(nutrition.window.nutritionStatisticsData.getHistoryEntries().length, raw === unsafe ? 1 : 0, raw);
    }
});

test("a fully valid nutrition history keeps the card fully editable", () => {
    const today = nutritionTodayKey();
    const raw = JSON.stringify([{ id: "valid", date: today, description: "valid", calories: 1, protein: 1, carbs: 1, fat: 1 }]);
    const harness = createHarness({ nutritionHistory: raw });
    const nutrition = initializeNutrition(harness);
    assert.equal(harness.alerts.length, 0);
    assert.equal(nutrition.notices.length, 0);
    assert.notEqual(nutrition.elements.nutritionLogFoodButton.disabled, true);
    assert.ok(harness.values.has("nutritionToday"));
    nutrition.openDay(today);
    const detail = nutrition.elements.nutritionDayDetailContent.innerHTML;
    assert.ok(detail.includes("nutrition-entry-edit-button") && detail.includes("nutrition-entry-delete-button"));
    assert.equal(harness.localStorage.getItem("nutritionHistory"), raw);
});

test("invalid backups are rejected before confirmation or storage changes", () => {
    const harness = createHarness({ medicationLog: '{"original":true}' });
    const good = JSON.parse(JSON.stringify(harness.api.createBackup()));
    const variants = [
        "not JSON",
        JSON.stringify({ ...good, backupFormatVersion: 3 }),
        JSON.stringify({ ...good, createdAt: "invalid" }),
        JSON.stringify({ ...good, data: { ...good.data, unexpectedKey: { present: false } } }),
        JSON.stringify({ ...good, data: { ...good.data, userProfile: undefined } }),
        JSON.stringify({ ...good, data: { ...good.data, userProfile: { present: "false" } } }),
        JSON.stringify({ ...good, data: { ...good.data, userProfile: { present: false, rawValue: "" } } }),
        JSON.stringify({ ...good, data: { ...good.data, userProfile: { present: false, extra: true } } }),
        JSON.stringify({ ...good, data: { ...good.data, userProfile: { present: true, rawValue: 3 } } }),
        JSON.stringify({ ...good, data: { ...good.data, userProfile: { present: true, rawValue: "{" } } }),
        JSON.stringify({ ...good, data: { ...good.data, exerciseTypes: { present: true, rawValue: "{}" } } }),
        JSON.stringify({ ...version1Backup(), data: { ...version1Backup().data, todayTasks: {} } })
    ];
    const before = serializedValues(harness);
    for (const text of variants) {
        assert.equal(harness.api.restoreBackupText(text).valid, false, text);
        assert.deepEqual(serializedValues(harness), before);
    }
    assert.equal(harness.confirmations.length, 0);
    assert.equal(harness.reloads, 0);
});

test("startup-unsafe values are rejected in both versions before any changes", () => {
    const invalidValues = [
        ["personalMedicationSchedule", ""],
        ["todayTasks", ""],
        ["medicationLog", "null"],
        ["bpLog", "null"],
        ["exerciseHistory", "null"],
        ["weightHistory", "[null]"],
        ["bpHistory", "[null]"],
        ["exerciseLog", "[null]"],
        ["medicationHistory", "[null]"],
        ["asNeededMedicationHistory", "[null]"],
        ["nutritionHistory", "[null]"],
        ["nutritionHistory", '[{"description":"synthetic"}]'],
        ["dailyDiaryEntries", '[{"date":"2025-02-30","text":"synthetic"}]'],
        ["dailyDiaryEntries", '[{"date":"2025-01-01","text":"a"},{"date":"2025-01-01","text":"b"}]'],
        ["personalMedicationSchedule", '[{"medications":"invalid"}]'],
        ["todayTasks", "[null]"],
        ["todayTasks", '[{"text":123}]'],
        ["dailyDiaryDraft", '{"date":"synthetic"}'],
        ["dailyDiaryDraft", '{"date":"2025-02-30","text":"synthetic"}'],
        ["asNeededFavoriteMedications", "null"],
        ["asNeededFavoriteMedications", '[null]'],
        ["asNeededFavoriteMedications", '[1]'],
        ["nutritionFoodReference", '[{"name":"synthetic"}]'],
        ["exerciseTypes", '[{"name":"synthetic","unit":"invalid"}]']
    ];
    const harness = createHarness({ medicationLog: '{"original":true}' });
    const good = JSON.parse(JSON.stringify(harness.api.createBackup()));
    const before = serializedValues(harness);
    for (const [key, rawValue] of invalidValues) {
        const backup = JSON.parse(JSON.stringify(good));
        backup.data[key] = { present: true, rawValue };
        const result = harness.api.restoreBackupText(JSON.stringify(backup));
        assert.equal(result.valid, false, key + ": " + rawValue);
        assert.match(result.error, new RegExp(key));
        assert.deepEqual(serializedValues(harness), before);
    }

    for (const [key, value] of [
        ["personalMedicationSchedule", [{ medications: "invalid" }]],
        ["todayTasks", [null]],
        ["medicationLog", null],
        ["exerciseHistory", [null]],
        ["dailyDiaryEntries", [{ date: "invalid", text: "synthetic" }]],
        ["nutritionHistory", [{ description: "synthetic" }]]
    ]) {
        const backup = version1Backup();
        backup.data[key] = value;
        const result = harness.api.restoreBackupText(JSON.stringify(backup));
        assert.equal(result.valid, false, key);
        assert.match(result.error, new RegExp(key));
        assert.deepEqual(serializedValues(harness), before);
    }
    assert.equal(harness.confirmations.length, 0);
    assert.equal(harness.reloads, 0);
});

test("supported legacy lists and empty startup values remain restorable", () => {
    const harness = createHarness({
        personalMedicationSchedule: "null",
        todayTasks: "null",
        exerciseTypes: '["Walking"]',
        asNeededAvailableMedications: '["synthetic"]',
        nutritionHistory: '[{"date":"1/2/2025","description":"synthetic"},{"date":"2025-02-03","description":"synthetic"}]',
        dailyDiaryEntries: '[{"date":"2025-01-02","text":"synthetic"}]',
        medicationLog: ""
    });
    const backup = harness.api.createBackup();
    assert.equal(harness.api.validateBackup(backup).valid, true);
    assert.equal(createHarness().api.restoreBackupText(JSON.stringify(backup)).valid, true);
});

test("malformed saved JSON cannot be exported as a valid version 2 backup", () => {
    const harness = createHarness({ userProfile: "{" });
    assert.throws(() => harness.api.createBackup(), /userProfile.*not valid JSON/);
});

test("backup reports unsafe startup data without sharing or downloading", async () => {
    const harness = createHarness({ personalMedicationSchedule: "" });
    harness.shareSupported = true;
    await harness.clickBackup();
    assert.equal(harness.shares, 0);
    assert.equal(harness.downloads, 0);
    assert.match(harness.alerts[0], /personalMedicationSchedule.*not valid JSON/);
});

test("canceling a valid restore makes no changes", () => {
    const harness = createHarness({ medicationLog: '{"original":true}' });
    harness.confirm = false;
    const before = serializedValues(harness);
    assert.equal(harness.api.restoreBackupText(JSON.stringify(version1Backup())).canceled, true);
    assert.deepEqual(serializedValues(harness), before);
});

test("snapshot read failure is reported without changing storage", () => {
    const harness = createHarness({ medicationLog: '{"original":true}' });
    const before = serializedValues(harness);
    harness.failure = (operation, key) => {
        if (operation === "get" && key === "lastRestoreTimestamp") throw new Error("read failure");
    };
    const result = harness.api.restoreBackupText(JSON.stringify(version1Backup()));
    assert.match(result.error, /could not be read.*No data was changed/);
    assert.deepEqual(serializedValues(harness), before);
});

test("write and remove failures roll back prior changes and preserve missing keys", () => {
    for (const failingOperation of ["set", "remove"]) {
        const harness = createHarness({
            medicationLog: '{"original":true}',
            medicationHistory: '[{"name":"original"}]',
            cpapSupplies: '{"original":true}',
            lastRestoreTimestamp: "previous",
            unrelated: "untouched"
        });
        const backup = JSON.parse(JSON.stringify(createHarness({
            medicationLog: '{"new":true}',
            medicationHistory: '[{"name":"new"}]'
        }).api.createBackup()));
        const before = serializedValues(harness);
        let failed = false;
        harness.failure = (operation, key) => {
            const target = failingOperation === "set" ? "medicationHistory" : "cpapSupplies";
            if (!failed && operation === failingOperation && key === target) {
                failed = true;
                throw new Error("simulated failure");
            }
        };
        const result = harness.api.restoreBackupText(JSON.stringify(backup));
        assert.equal(failed, true);
        assert.match(result.error, /Existing data was restored/);
        assert.deepEqual(serializedValues(harness), before);
        assert.equal(harness.reloads, 0);
    }
});

test("rollback never touches a key whose restore operation failed", () => {
    const cases = [
        { operation: "set", key: "medicationHistory" },
        { operation: "remove", key: "cpapSupplies" },
        { operation: "set", key: "lastRestoreTimestamp" }
    ];
    for (const scenario of cases) {
        const harness = createHarness({
            medicationLog: '{"original":true}',
            medicationHistory: '[{"name":"original"}]',
            cpapSupplies: '{"original":true}',
            lastRestoreTimestamp: "previous"
        });
        const backup = createHarness({
            medicationLog: '{"new":true}',
            medicationHistory: '[{"name":"new"}]'
        }).api.createBackup();
        const before = serializedValues(harness);
        const operations = [];
        harness.failure = (operation, key) => {
            operations.push([operation, key]);
            if (operation === scenario.operation && key === scenario.key) {
                throw new Error("persistent simulated failure");
            }
        };
        const result = harness.api.restoreBackupText(JSON.stringify(backup));
        assert.match(result.error, /Existing data was restored/, scenario.key);
        assert.deepEqual(serializedValues(harness), before, scenario.key);
        assert.deepEqual(
            operations.filter(([operation, key]) => operation !== "get" && key === scenario.key),
            [[scenario.operation, scenario.key]],
            scenario.key
        );
    }
});

test("version 1 restore rolls back changes and preserves newer categories when a later write fails", () => {
    const initial = Object.fromEntries(addedKeys.map((key) => [key, `synthetic-${key}`]));
    initial.medicationLog = '{"original":true}';
    const harness = createHarness(initial);
    const before = serializedValues(harness);
    let failed = false;
    harness.failure = (operation, key) => {
        if (!failed && operation === "set" && key === "medicationHistory") {
            failed = true;
            throw new Error("simulated failure");
        }
    };
    const result = harness.api.restoreBackupText(JSON.stringify(version1Backup()));
    assert.equal(failed, true);
    assert.match(result.error, /Existing data was restored/);
    assert.deepEqual(serializedValues(harness), before);
    assert.equal(harness.reloads, 0);
});

test("successful sharing with timestamp failure never starts a download", async () => {
    const harness = createHarness();
    harness.shareSupported = true;
    harness.failure = (operation, key) => {
        if (operation === "set" && key === "lastBackupTimestamp") {
            throw new Error("timestamp failure");
        }
    };
    await harness.clickBackup();
    assert.equal(harness.shares, 1);
    assert.equal(harness.downloads, 0);
    assert.equal(harness.values.has("lastBackupTimestamp"), false);
    assert.match(harness.alerts[0], /Backup shared successfully/);
    assert.match(harness.alerts[0], /activity status could not be updated/);
});

test("download reports timestamp failure without hiding successful export", async () => {
    const harness = createHarness();
    harness.failure = (operation, key) => {
        if (operation === "set" && key === "lastBackupTimestamp") {
            throw new Error("timestamp failure");
        }
    };
    await harness.clickBackup();
    assert.equal(harness.shares, 0);
    assert.equal(harness.downloads, 1);
    assert.match(harness.alerts[0], /Backup downloaded successfully/);
    assert.match(harness.alerts[0], /activity status could not be updated/);
});

test("backup sharing, cancellation, and fallback retain their normal behavior", async () => {
    const shared = createHarness();
    shared.shareSupported = true;
    await shared.clickBackup();
    assert.equal(shared.shares, 1);
    assert.equal(shared.downloads, 0);
    assert.match(shared.values.get("lastBackupTimestamp"), /^\d{4}-\d{2}-\d{2}T/);
    assert.match(shared.alerts[0], /Backup shared successfully/);

    const canceled = createHarness();
    canceled.shareSupported = true;
    canceled.shareError = Object.assign(new Error("canceled"), { name: "AbortError" });
    await canceled.clickBackup();
    assert.equal(canceled.downloads, 0);
    assert.equal(canceled.values.has("lastBackupTimestamp"), false);
    assert.equal(canceled.alerts.length, 0);

    const fallback = createHarness();
    fallback.shareSupported = true;
    fallback.shareError = new Error("sharing unavailable");
    await fallback.clickBackup();
    assert.equal(fallback.shares, 1);
    assert.equal(fallback.downloads, 1);
    assert.match(fallback.values.get("lastBackupTimestamp"), /^\d{4}-\d{2}-\d{2}T/);
    assert.match(fallback.alerts[0], /Backup downloaded successfully/);
});

test("timestamp write failure also rolls back the restored data", () => {
    const harness = createHarness({ medicationLog: '{"original":true}', lastRestoreTimestamp: "previous" });
    const before = serializedValues(harness);
    let failed = false;
    harness.failure = (operation, key) => {
        if (!failed && operation === "set" && key === "lastRestoreTimestamp") {
            failed = true;
            throw new Error("timestamp failure");
        }
    };
    const result = harness.api.restoreBackupText(JSON.stringify(version1Backup()));
    assert.match(result.error, /Existing data was restored/);
    assert.deepEqual(serializedValues(harness), before);
});

test("timestamp write failure keeps a previously absent restore timestamp absent", () => {
    const harness = createHarness({ medicationLog: '{"original":true}' });
    const before = serializedValues(harness);
    let failed = false;
    harness.failure = (operation, key) => {
        if (!failed && operation === "set" && key === "lastRestoreTimestamp") {
            failed = true;
            throw new Error("timestamp failure");
        }
    };

    const result = harness.api.restoreBackupText(JSON.stringify(version1Backup()));

    assert.equal(failed, true);
    assert.match(result.error, /Existing data was restored/);
    assert.deepEqual(serializedValues(harness), before);
    assert.equal(harness.values.has("lastRestoreTimestamp"), false);
});

test("rollback continues after a rollback remove failure and reports incomplete recovery", () => {
    const originalHistory = '[{"name":"original"}]';
    const harness = createHarness({ medicationHistory: originalHistory });
    let restoring = false;
    harness.failure = (operation, key) => {
        if (!restoring && operation === "set" && key === "personalMedicationSchedule") {
            restoring = true;
            throw new Error("restore failure");
        }
        if (restoring && operation === "remove" && key === "medicationLog") {
            throw new Error("rollback remove failure");
        }
    };

    const result = harness.api.restoreBackupText(JSON.stringify(version1Backup()));

    assert.match(result.error, /could not be fully restored.*Some data may have changed/);
    assert.equal(harness.values.get("medicationLog"), '{"synthetic":true}');
    assert.equal(harness.values.get("medicationHistory"), originalHistory);
    assert.equal(harness.reloads, 0);
});

test("quota failure frees changed values before restoring larger originals", () => {
    const harness = createHarness({
        medicationLog: JSON.stringify({ original: "m".repeat(30) }),
        medicationHistory: '[{"name":"original"}]',
        cpapSupplies: JSON.stringify({ original: "c".repeat(30) })
    });
    const before = serializedValues(harness);
    const quota = [...harness.values.values()].reduce((total, value) => total + value.length, 0) + 10;
    const backup = createHarness({
        medicationLog: JSON.stringify({ replacement: "m".repeat(45) }),
        medicationHistory: JSON.stringify([{ name: "h".repeat(100) }])
    }).api.createBackup();
    harness.failure = (operation, key, value) => {
        if (operation !== "set") return;
        const used = [...harness.values.values()].reduce((total, item) => total + item.length, 0);
        const previous = harness.values.get(key) || "";
        if (used - previous.length + value.length > quota) throw new Error("quota exceeded");
    };
    const result = harness.api.restoreBackupText(JSON.stringify(backup));
    assert.match(result.error, /Existing data was restored/);
    assert.deepEqual(serializedValues(harness), before);
});

test("rollback continues after a failure and explicitly reports incomplete recovery", () => {
    const harness = createHarness({
        medicationLog: '{"original":true}',
        medicationHistory: '[{"name":"original"}]'
    });
    let restoring = false;
    harness.failure = (operation, key) => {
        if (!restoring && operation === "set" && key === "personalMedicationSchedule") {
            restoring = true;
            throw new Error("restore failure");
        }
        if (restoring && operation === "set" && key === "medicationLog") {
            throw new Error("rollback failure");
        }
    };
    const result = harness.api.restoreBackupText(JSON.stringify(version1Backup()));
    assert.match(result.error, /could not be fully restored.*Some data may have changed/);
    assert.equal(harness.values.get("medicationHistory"), '[{"name":"original"}]');
    assert.equal(harness.reloads, 0);
});

test("file restore reports incomplete rollback without claiming data was unchanged", () => {
    const harness = createHarness({ medicationLog: '{"original":true}' }, true);
    let restoring = false;
    harness.failure = (operation, key) => {
        if (!restoring && operation === "set" && key === "medicationHistory") {
            restoring = true;
            throw new Error("restore failure");
        }
        if (restoring && operation === "set" && key === "medicationLog") {
            throw new Error("rollback failure");
        }
    };
    harness.selectFile(JSON.stringify(version1Backup()));
    assert.match(harness.alerts[0], /could not be fully restored/);
    assert.doesNotMatch(harness.alerts[0], /data was not changed/);
});
