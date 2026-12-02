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
const addedKeys = [
    "cpapSupplies", "exerciseTypes", "nutritionFoodReference",
    "asNeededLastTakenHiddenMedications", "dailyDiaryDraft",
    "weightProfile", "userHealthProfile", "healthProfile", "bodyMetrics", "userProfile"
];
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

test("version 2 preserves all 32 keys, including absent and distinct empty values", () => {
    const initial = {
        medicationLog: "",
        medicationHistory: "[]",
        personalMedicationSchedule: "null",
        cpapSupplies: "{}",
        exerciseTypes: "[]",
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
    assert.equal(Object.keys(backup.data).length, 32);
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

test("version 1 restores 22 keys, resets five application keys and preserves compatibility keys", () => {
    const initial = Object.fromEntries(addedKeys.map((key) => [key, `synthetic-${key}`]));
    delete initial.userProfile;
    const harness = createHarness(initial);
    const backup = version1Backup();
    assert.equal(harness.api.validateBackup(backup).valid, true);
    assert.equal(harness.api.restoreBackupText(JSON.stringify(backup)).valid, true);
    for (const key of Object.keys(version1Types)) {
        const expected = key === "taskListDate" ? backup.data[key] : JSON.stringify(backup.data[key]);
        assert.equal(harness.values.get(key), expected, key);
    }
    for (const key of addedKeys.slice(0, 5)) assert.equal(harness.values.has(key), false, key);
    for (const key of addedKeys.slice(5)) {
        assert.equal(harness.values.has(key), Object.hasOwn(initial, key), key);
        assert.equal(harness.values.get(key), initial[key], key);
    }
    assert.match(harness.confirmations[0], /diary draft will be reset to defaults/);
    assert.match(harness.confirmations[0], /Compatibility profile data will remain unchanged/);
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
    const cases = [
        { backup: version1Backup(), beforeReload: null, expected: defaults },
        { backup: createHarness().api.createBackup(), beforeReload: null, expected: defaults },
        { backup: createHarness({ exerciseTypes: custom }).api.createBackup(), beforeReload: custom, expected: JSON.parse(custom) },
        { backup: createHarness({ exerciseTypes: "[]" }).api.createBackup(), beforeReload: "[]", expected: [] }
    ];

    for (const scenario of cases) {
        const harness = createHarness({ exerciseTypes: '[{"name":"old","unit":"miles"}]' });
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
        confirm() { return true; },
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

for (const invalidHistory of [false, true]) {
    const mode = invalidHistory ? "read-only" : "normal";
    const initialReferences = [
        { id: "synthetic-b", name: "Synthetic B", serving: { amount: 2, unit: "cup" }, calories: 123, protein: 4, carbs: 5 },
        { id: "synthetic-a", name: "Synthetic A", serving: { amount: 1, unit: "piece" }, calories: 45, protein: 6, carbs: 7 }
    ];
    const initialValues = {
        nutritionFoodReference: JSON.stringify(initialReferences),
        ...(invalidHistory ? { nutritionHistory: '[{"date":"invalid","calories":1}]' } : {})
    };

    test(`${mode} nutrition loads saved food references and preserves them when adding`, () => {
        const harness = createHarness(initialValues);
        const nutrition = initializeNutrition(harness);
        assert.equal(harness.localStorage.getItem("nutritionFoodReference"), initialValues.nutritionFoodReference);
        nutrition.elements.nutritionFoodReferenceButton.listeners.click();
        const list = nutrition.elements.nutritionFoodReferenceList;
        assert.match(list.innerHTML, /Synthetic A/);
        assert.match(list.innerHTML, /Synthetic B/);
        assert.ok(list.innerHTML.indexOf("Synthetic A") < list.innerHTML.indexOf("Synthetic B"));

        nutrition.elements.nutritionFoodReferenceNameInput.value = "Synthetic C";
        nutrition.elements.nutritionFoodReferenceServingAmountInput.value = "3";
        nutrition.elements.nutritionFoodReferenceServingUnitInput.value = "serving";
        nutrition.elements.nutritionFoodReferenceCaloriesInput.value = "90";
        nutrition.elements.nutritionFoodReferenceProteinInput.value = "8";
        nutrition.elements.nutritionFoodReferenceCarbsInput.value = "9";
        nutrition.elements.saveNutritionFoodReferenceBtn.listeners.click();

        const saved = JSON.parse(harness.localStorage.getItem("nutritionFoodReference"));
        assert.equal(saved.length, 3);
        assert.deepEqual(saved.slice(0, 2), [initialReferences[1], initialReferences[0]]);
        assert.deepEqual({ ...saved[2], id: "generated" }, {
            id: "generated", name: "Synthetic C", serving: { amount: 3, unit: "serving" },
            calories: 90, protein: 8, carbs: 9
        });
        assert.ok(saved[2].id);
        const reloaded = initializeNutrition(harness);
        reloaded.elements.nutritionFoodReferenceButton.listeners.click();
        for (const name of ["Synthetic A", "Synthetic B", "Synthetic C"]) {
            assert.ok(reloaded.elements.nutritionFoodReferenceList.innerHTML.includes(name), name);
        }
    });

    test(`${mode} nutrition deletes one saved food reference without losing the others`, () => {
        const harness = createHarness(initialValues);
        const nutrition = initializeNutrition(harness);
        nutrition.elements.nutritionFoodReferenceButton.listeners.click();
        nutrition.clickFoodReference("delete", "1");
        assert.deepEqual(JSON.parse(harness.localStorage.getItem("nutritionFoodReference")), [initialReferences[0]]);
        assert.match(nutrition.elements.nutritionFoodReferenceList.innerHTML, /Synthetic B/);
        assert.doesNotMatch(nutrition.elements.nutritionFoodReferenceList.innerHTML, /Synthetic A/);
        const reloaded = initializeNutrition(harness);
        reloaded.elements.nutritionFoodReferenceButton.listeners.click();
        assert.match(reloaded.elements.nutritionFoodReferenceList.innerHTML, /Synthetic B/);
        assert.doesNotMatch(reloaded.elements.nutritionFoodReferenceList.innerHTML, /Synthetic A/);
    });
}

for (const invalidHistory of [false, true]) {
    const mode = invalidHistory ? "read-only" : "normal";
    test(`${mode} nutrition preserves reference metadata through restore, add, edit, delete and reload`, () => {
        const references = [
            {
                id: "duplicate", name: "Synthetic A",
                serving: { amount: "1.000000000000000001", unit: "cup", extra: { synthetic: true } },
                calories: "12.000000000000000001", protein: 3, carbs: 4,
                extra: { nested: ["keep", { value: 42 }] },
                ...JSON.parse('{"__proto__":{"retained":true}}')
            },
            { id: "duplicate", name: "Synthetic B", serving: { amount: 2, unit: "piece", label: "keep" }, calories: 5, protein: 6, carbs: 7 },
            { name: "Synthetic C", serving: { amount: 1, unit: "serving" }, calories: 8, protein: 9, carbs: 10, extra: "keep" }
        ];
        const raw = JSON.stringify(references);
        const backup = createHarness({ nutritionFoodReference: raw }).api.createBackup();
        const harness = createHarness();
        assert.equal(harness.api.restoreBackupText(JSON.stringify(backup)).valid, true);
        if (invalidHistory) harness.localStorage.setItem("nutritionHistory", '[{"date":"invalid","calories":1}]');
        const historyBefore = harness.localStorage.getItem("nutritionHistory");
        let nutrition = initializeNutrition(harness);
        assert.equal(harness.localStorage.getItem("nutritionFoodReference"), raw);
        nutrition.elements.nutritionFoodReferenceButton.listeners.click();
        for (const name of ["Synthetic A", "Synthetic B", "Synthetic C"]) {
            assert.ok(nutrition.elements.nutritionFoodReferenceList.innerHTML.includes(name), name);
        }

        nutrition.elements.nutritionFoodReferenceNameInput.value = "Synthetic D";
        nutrition.elements.nutritionFoodReferenceServingAmountInput.value = "3";
        nutrition.elements.nutritionFoodReferenceServingUnitInput.value = "serving";
        nutrition.elements.nutritionFoodReferenceCaloriesInput.value = "11";
        nutrition.elements.nutritionFoodReferenceProteinInput.value = "12";
        nutrition.elements.nutritionFoodReferenceCarbsInput.value = "13";
        nutrition.elements.saveNutritionFoodReferenceBtn.listeners.click();
        let saved = JSON.parse(harness.localStorage.getItem("nutritionFoodReference"));
        assert.deepEqual(saved.slice(0, 3), references);

        nutrition.clickFoodReference("edit", "0");
        nutrition.elements.nutritionFoodReferenceNameInput.value = "Synthetic A edited";
        nutrition.elements.nutritionFoodReferenceProteinInput.value = "7";
        nutrition.elements.saveNutritionFoodReferenceBtn.listeners.click();
        references[0].name = "Synthetic A edited";
        references[0].protein = 7;
        saved = JSON.parse(harness.localStorage.getItem("nutritionFoodReference"));
        assert.deepEqual(saved.slice(0, 3), references);
        nutrition.clickFoodReference("delete", "1");
        saved = JSON.parse(harness.localStorage.getItem("nutritionFoodReference"));
        assert.deepEqual(saved.slice(0, 2), [references[0], references[2]]);
        assert.equal(saved[2].name, "Synthetic D");
        assert.equal(harness.localStorage.getItem("nutritionHistory"), historyBefore);

        nutrition = initializeNutrition(harness);
        nutrition.elements.nutritionFoodReferenceButton.listeners.click();
        assert.equal(harness.localStorage.getItem("nutritionHistory"), historyBefore);
        assert.deepEqual(JSON.parse(harness.localStorage.getItem("nutritionFoodReference")), saved);
        assert.match(nutrition.elements.nutritionFoodReferenceList.innerHTML, /Synthetic A edited/);
        assert.doesNotMatch(nutrition.elements.nutritionFoodReferenceList.innerHTML, /Synthetic B/);
        assert.match(nutrition.elements.nutritionFoodReferenceList.innerHTML, /Synthetic C/);
        assert.equal(createHarness({ nutritionFoodReference: harness.localStorage.getItem("nutritionFoodReference") })
            .api.createBackup().data.nutritionFoodReference.rawValue, harness.localStorage.getItem("nutritionFoodReference"));
    });
}

test("invalid or unsafe food references are preserved and block writes independently of nutrition history", () => {
    const invalidValues = [
        "",
        '{"malformed":',
        '{"not":"an array"}',
        '[{"name":"synthetic","serving":{"amount":0}}]',
        '[{"name":"synthetic","serving":{"amount":1},"calories":"bad"}]',
        '[{"name":"synthetic","serving":{"amount":1},"protein":-1}]',
        '[{"name":"synthetic","serving":{"amount":1},"carbs":null}]',
        '[{"name":"synthetic","serving":{"amount":1,"unit":{}}}]',
        '[{"name":"synthetic","serving":{"amount":1}},null]',
        '[{"name":"synthetic","serving":{"amount":1},"extra":123.1234567890123456789}]',
        '[{"name":"synthetic","serving":{"amount":1},"extra":{"key":1,"key":2}}]'
    ];
    for (const invalidHistory of [false, true]) {
        for (const raw of invalidValues) {
            const history = invalidHistory ? '[{"date":"invalid","calories":1}]' : "[]";
            const harness = createHarness({ nutritionFoodReference: raw, nutritionHistory: history });
            const nutrition = initializeNutrition(harness);
            nutrition.elements.nutritionFoodReferenceButton.listeners.click();
            assert.match(nutrition.elements.nutritionFoodReferenceList.innerHTML, /cannot be changed safely/);
            assert.equal(nutrition.elements.saveNutritionFoodReferenceBtn.disabled, true);
            nutrition.elements.saveNutritionFoodReferenceBtn.listeners.click();
            nutrition.clickFoodReference("delete", "0");
            assert.equal(harness.localStorage.getItem("nutritionFoodReference"), raw);
            assert.equal(harness.localStorage.getItem("nutritionHistory"), history);
            assert.equal(nutrition.elements.nutritionLogFoodButton.disabled === true, invalidHistory);
        }
    }
});

test("accepted version 2 unsafe reference metadata remains intact and write-protected after restore", () => {
    const raw = '[{"name":"synthetic","serving":{"amount":1},"extra":123.1234567890123456789}]';
    const backup = createHarness({ nutritionFoodReference: raw }).api.createBackup();
    const destination = createHarness();
    assert.equal(destination.api.restoreBackupText(JSON.stringify(backup)).valid, true);
    const nutrition = initializeNutrition(destination);
    nutrition.elements.nutritionFoodReferenceButton.listeners.click();
    assert.equal(nutrition.elements.saveNutritionFoodReferenceBtn.disabled, true);
    assert.match(nutrition.elements.nutritionFoodReferenceList.innerHTML, /original data has been preserved/);
    assert.equal(destination.localStorage.getItem("nutritionFoodReference"), raw);
    assert.equal(destination.api.createBackup().data.nutritionFoodReference.rawValue, raw);
});

test("imprecise food reference input is rejected without changing saved records", () => {
    const raw = '[{"name":"synthetic","serving":{"amount":1},"calories":1}]';
    const harness = createHarness({ nutritionFoodReference: raw });
    const nutrition = initializeNutrition(harness);
    nutrition.elements.nutritionFoodReferenceButton.listeners.click();
    nutrition.elements.nutritionFoodReferenceNameInput.value = "new synthetic";
    nutrition.elements.nutritionFoodReferenceServingAmountInput.value = "1";
    nutrition.elements.nutritionFoodReferenceServingUnitInput.value = "serving";
    nutrition.elements.nutritionFoodReferenceCaloriesInput.value = "1.000000000000000001";
    nutrition.elements.nutritionFoodReferenceProteinInput.value = "0";
    nutrition.elements.nutritionFoodReferenceCarbsInput.value = "0";
    nutrition.elements.saveNutritionFoodReferenceBtn.listeners.click();
    assert.equal(harness.localStorage.getItem("nutritionFoodReference"), raw);
    assert.match(harness.alerts[0], /precisely representable/);
});

test("failed food reference writes preserve saved data and leave the current list usable", () => {
    const raw = '[{"name":"synthetic","serving":{"amount":1},"calories":1}]';
    const harness = createHarness({ nutritionFoodReference: raw });
    const nutrition = initializeNutrition(harness);
    nutrition.elements.nutritionFoodReferenceButton.listeners.click();
    harness.failure = (operation, key) => {
        if (operation === "set" && key === "nutritionFoodReference") throw new Error("synthetic storage failure");
    };
    nutrition.clickFoodReference("delete", "0");
    assert.equal(harness.localStorage.getItem("nutritionFoodReference"), raw);
    assert.match(harness.alerts[0], /could not be saved/);
    assert.match(nutrition.elements.nutritionFoodReferenceList.innerHTML, /synthetic/);
    harness.failure = null;
    nutrition.clickFoodReference("delete", "0");
    assert.equal(harness.localStorage.getItem("nutritionFoodReference"), "[]");
});

test("external food reference changes prevent stale writes", () => {
    const original = '[{"name":"synthetic","serving":{"amount":1},"calories":1}]';
    const changed = '[{"name":"other synthetic","serving":{"amount":1},"calories":2}]';
    const harness = createHarness({ nutritionFoodReference: original });
    const nutrition = initializeNutrition(harness);
    nutrition.elements.nutritionFoodReferenceButton.listeners.click();
    harness.localStorage.setItem("nutritionFoodReference", changed);
    nutrition.clickFoodReference("delete", "0");
    assert.equal(harness.localStorage.getItem("nutritionFoodReference"), changed);
    assert.match(harness.alerts[0], /changed outside this page/);
    assert.equal(nutrition.elements.saveNutritionFoodReferenceBtn.disabled, true);
});

for (const version of [1, 2]) {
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
        const backup = version === 1
            ? version1Backup()
            : createHarness({ nutritionHistory: JSON.stringify(groups) }).api.createBackup();
        if (version === 1) backup.data.nutritionHistory = groups;
        const harness = createHarness({ nutritionHistory: '[{"date":"2020-01-01","description":"old"}]' });
        const expectedRaw = JSON.stringify(groups);
        let nutrition;
        harness.onReload = () => {
            assert.equal(harness.localStorage.getItem("nutritionHistory"), expectedRaw);
            nutrition = initializeNutrition(harness);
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
    const backup = version === 1 ? version1Backup() : createHarness().api.createBackup();
    if (version === 1) backup.data.nutritionHistory = history;
    else backup.data.nutritionHistory = { present: true, rawValue: JSON.stringify(history) };
    return backup;
}

for (const version of [1, 2]) {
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
        if (version === 2) backup.data.nutritionHistory.rawValue = raw;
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
        harness.failure = null;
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

function nutritionTodayKey() {
    const now = new Date();
    return [
        now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0")
    ].join("-");
}

for (const readOnly of [false, true]) {
    test(`history row and daily totals are rounded like the Today summary${readOnly ? " in read-only mode" : ""} without changing stored data`, () => {
        const today = nutritionTodayKey();
        const history = [
            { id: "a", date: today, description: "a", calories: 100.12345, protein: 2.34567, carbs: 3.45678, fat: 1.04 },
            { id: "b", date: today, description: "b", calories: 50.1, protein: 0.2, carbs: 0.1, fat: 1.04 },
            {
                date: "2020-01-02",
                foods: [
                    { id: "c", description: "c", calories: 0.1, protein: 0.1, carbs: 0.1, fat: 0.1 },
                    { id: "d", description: "d", calories: 0.2, protein: 0.2, carbs: 0.2, fat: 0.2 }
                ]
            }
        ];
        if (readOnly) history.push({ date: today, description: "invalid", calories: "250 kcal" });
        const raw = JSON.stringify(history);
        const harness = createHarness({ nutritionHistory: raw });
        const nutrition = initializeNutrition(harness);

        const rows = nutrition.created
            .map((node) => node.innerHTML || "")
            .filter((html) => html.includes("nutrition-history-totals"))
            .map((html) => /nutrition-history-totals">([^<]*)</.exec(html)[1]);
        assert.deepEqual(rows, [
            "150.2 Kcal · 2.5g Protein · 3.6g Carbs",
            "0.3 Kcal · 0.3g Protein · 0.3g Carbs"
        ]);
        assert.match(nutrition.elements.nutritionCaloriesValue.textContent, /^150\.2 Kcal/);
        assert.match(nutrition.elements.nutritionProteinValue.textContent, /^2\.5 g/);
        assert.match(nutrition.elements.nutritionCarbsValue.textContent, /^3\.6 g/);
        assert.match(nutrition.elements.nutritionFatValue.textContent, /^2\.1 g/);

        nutrition.openDay(today);
        const detail = nutrition.elements.nutritionDayDetailContent.innerHTML;
        for (const total of [
            "<span>150.2 Kcal</span>", "<span>2.5 g Protein</span>",
            "<span>3.6 g Carbohydrates</span>", "<span>2.1 g Fat</span>"
        ]) {
            assert.ok(detail.includes(total), total);
        }
        nutrition.openDay("2020-01-02");
        assert.ok(nutrition.elements.nutritionDayDetailContent.innerHTML.includes("<span>0.3 Kcal</span>"));
        assert.ok(!nutrition.elements.nutritionDayDetailContent.innerHTML.includes("0.30000000000000004"));

        assert.equal(harness.localStorage.getItem("nutritionHistory"), raw);
        const entries = nutrition.window.nutritionStatisticsData.getHistoryEntries();
        assert.equal(entries.length, 4);
        assert.equal(entries[0].calories, 100.12345);
        assert.equal(entries[0].protein, 2.34567);
    });
}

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

test("version 1 restore rolls back reset application keys when a later write fails", () => {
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
