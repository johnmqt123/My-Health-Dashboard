const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "js", "viewState.js"), "utf8");
const key = "dashboardViewState";
const panels = {
    medicationCenterSection: ["medicationCenterCardHeading"],
    wakeUpMedicationList: ["wakeUpHeading"],
    breakfastMedicationList: ["breakfastHeading"],
    middayMedicationList: ["middayHeading"],
    dinnerMedicationList: ["dinnerHeading"],
    eveningMedicationList: ["eveningHeading"],
    asNeededMedicationContent: ["asNeededHeading"],
    nutritionHistorySection: ["nutritionHistoryButton"],
    nutritionGoalsReferenceSection: ["nutritionGoalsReferenceButton"],
    nutritionStatisticsSection: ["nutritionStatisticsButton", true],
    weightHistorySection: ["weightHistoryButton"],
    dailyDiaryHistorySection: ["dailyDiaryHistoryButton"],
    dailyDiaryFilterPanel: ["dailyDiaryFilterToggle", true],
    exerciseHistorySection: ["exerciseHistoryButton"],
    bpHistorySection: ["bpHistoryButton"],
    bpFilterPanel: ["bpFilterToggle", true]
};
const scrollAreas = [
    "nutritionHistoryDisplay", "weightHistoryDisplay", "dailyDiaryHistoryDisplay",
    "exerciseHistoryDisplay", "bpHistoryDisplay"
];
let nextTabId = 0;

function createHarness(options = {}) {
    const values = options.values || new Map();
    const health = new Map([
        ["nutritionHistory", '[{"description":"meal","calories":123}]'],
        ["medicationHistory", '[{"medication":"example"}]']
    ]);
    const elements = {};
    const observers = [];
    const windowEvents = {};
    const documentEvents = {};
    const timers = new Map();
    const frames = [];
    const warnings = [];
    const clicks = [];
    let timerId = 0;
    let writes = 0;

    function on(events, name, callback) {
        (events[name] ||= []).push(callback);
    }
    function fire(events, name, event = {}) {
        (events[name] || []).forEach(callback => callback(event));
    }
    function notify(element) {
        observers.forEach(observer => {
            if (observer.elements.includes(element)) observer.callback([]);
        });
    }
    for (const [id, [toggle, hidden]] of Object.entries(panels)) {
        const element = { id, style: { display: hidden ? "" : "none" }, hidden: !!hidden };
        elements[id] = element;
        elements[toggle] = {
            id: toggle,
            click() {
                clicks.push(toggle);
                if (hidden) element.hidden = !element.hidden;
                else element.style.display = element.style.display === "none" ? "block" : "none";
                notify(element);
            }
        };
    }
    scrollAreas.forEach(id => { elements[id] = { id, scrollTop: 0 }; });
    const document = {
        body: { style: { top: "", position: "static" } },
        readyState: "complete",
        visibilityState: "visible",
        getElementById(id) { return elements[id] || null; },
        addEventListener(name, callback) { on(documentEvents, name, callback); }
    };
    const sessionStorage = {
        getItem(name) {
            if (options.failRead) throw new Error("storage blocked");
            return values.has(name) ? values.get(name) : null;
        },
        setItem(name, value) {
            if (options.failWrite) throw new Error("storage blocked");
            if (name === key) writes++;
            values.set(name, value);
        },
        removeItem(name) { values.delete(name); }
    };
    const window = {
        sessionStorage,
        opener: options.opener || null,
        crypto: {
            getRandomValues(array) {
                array[0] = ++nextTabId;
                return array;
            }
        },
        history: { scrollRestoration: "auto" },
        scrollY: 0,
        pageYOffset: 0,
        getComputedStyle(element) { return { position: element.style.position }; },
        addEventListener(name, callback) { on(windowEvents, name, callback); },
        setTimeout(callback) { const id = ++timerId; timers.set(id, callback); return id; },
        clearTimeout(id) { timers.delete(id); },
        requestAnimationFrame(callback) { frames.push(callback); },
        scrollTo(x, y) {
            this.scrollY = y;
            fire(windowEvents, "scroll");
        }
    };
    if (options.failAccess) {
        Object.defineProperty(window, "sessionStorage", { get() { throw new Error("storage blocked"); } });
    }
    class MutationObserver {
        constructor(callback) { this.callback = callback; this.elements = []; observers.push(this); }
        observe(element) { this.elements.push(element); }
    }
    const context = vm.createContext({
        document, window, MutationObserver,
        performance: { getEntriesByType() { return [{ type: options.navigation || "reload" }]; } },
        console: { warn(...args) { warnings.push(args); } },
        localStorage: {
            getItem(name) { return health.get(name) || null; },
            setItem() { throw new Error("Health storage must not be modified"); },
            removeItem() { throw new Error("Health storage must not be modified"); }
        }
    });
    vm.runInContext(source, context);

    return {
        values, elements, health, window, document, warnings, clicks,
        get writes() { return writes; },
        frames() { while (frames.length) frames.shift()(); },
        timers() {
            const pending = Array.from(timers.values());
            timers.clear();
            pending.forEach(callback => callback());
        },
        scroll(y) { window.scrollY = y; fire(windowEvents, "scroll"); },
        nested(id, top) {
            elements[id].scrollTop = top;
            fire(documentEvents, "scroll", { target: elements[id] });
        },
        windowEvent(name) { fire(windowEvents, name); },
        documentEvent(name, event) { fire(documentEvents, name, event); },
        home() {
            fire(documentEvents, "click", { target: { closest(selector) { return selector === "#pageBackToTop"; } } });
        }
    };
}

test("open panels and main and nested scroll positions survive a same-tab reload", () => {
    const first = createHarness();
    assert.equal(first.writes, 0);
    first.elements.medicationCenterCardHeading.click();
    first.elements.wakeUpHeading.click();
    first.elements.nutritionHistoryButton.click();
    first.elements.bpHistoryButton.click();
    first.elements.bpFilterToggle.click();
    first.scroll(840);
    first.nested("nutritionHistoryDisplay", 175);
    first.timers();
    const saved = first.values.get(key);
    const reloaded = createHarness({ values: first.values });
    assert.equal(reloaded.values.get(key), saved, "initialization must not overwrite saved state");
    reloaded.frames();
    for (const id of ["medicationCenterSection", "wakeUpMedicationList", "nutritionHistorySection", "bpHistorySection"]) {
        assert.equal(reloaded.elements[id].style.display, "block", id);
    }
    assert.equal(reloaded.elements.bpFilterPanel.hidden, false);
    assert.equal(reloaded.window.scrollY, 840);
    assert.equal(reloaded.elements.nutritionHistoryDisplay.scrollTop, 175);
    assert.equal(reloaded.window.history.scrollRestoration, "manual");
    assert.equal(reloaded.writes, 0);
    assert.deepEqual([...reloaded.health], [...first.health]);
    reloaded.elements.nutritionHistoryButton.click();
    reloaded.windowEvent("pagehide");
    assert.equal(reloaded.window.history.scrollRestoration, "auto");
    const closedReload = createHarness({ values: first.values });
    closedReload.frames();
    assert.equal(closedReload.elements.nutritionHistorySection.style.display, "none");
});

test("background and return without reload do not reopen panels or change position", () => {
    const view = createHarness();
    view.elements.exerciseHistoryButton.click();
    view.scroll(540);
    view.document.visibilityState = "hidden";
    view.documentEvent("visibilitychange");
    const writes = view.writes;
    const clicks = view.clicks.length;
    view.document.visibilityState = "visible";
    view.documentEvent("visibilitychange");
    view.windowEvent("pageshow");
    assert.equal(view.window.scrollY, 540);
    assert.equal(view.clicks.length, clicks);
    assert.equal(view.writes, writes);
});

test("new tabs start at home, including when a browser copies an opener's session storage", () => {
    const original = createHarness();
    original.elements.nutritionHistoryButton.click();
    original.scroll(300);
    original.timers();
    const independent = createHarness({ navigation: "navigate" });
    assert.equal(independent.elements.nutritionHistorySection.style.display, "none");
    assert.equal(independent.window.scrollY, 0);
    assert.equal(independent.writes, 0);
    const copied = new Map(original.values);
    const opener = { sessionStorage: original.window.sessionStorage };
    const newTab = createHarness({ values: copied, opener, navigation: "navigate" });
    assert.equal(newTab.elements.nutritionHistorySection.style.display, "none");
    assert.equal(copied.has(key), false);
    assert.ok(original.values.has(key));
    assert.notEqual(copied.get("dashboardViewTabId"), original.values.get("dashboardViewTabId"));
    const reload = createHarness({ values: copied, opener, navigation: "reload" });
    reload.frames();
    assert.equal(reload.window.scrollY, 0);
    assert.equal(reload.elements.nutritionHistorySection.style.display, "none");
});

test("later navigation in a tab with an opener preserves its own view", () => {
    const parent = createHarness();
    parent.elements.nutritionHistoryButton.click();
    parent.scroll(300);
    parent.timers();
    const opener = { sessionStorage: parent.window.sessionStorage };
    const child = createHarness({ values: new Map(parent.values), opener, navigation: "navigate" });
    assert.equal(child.elements.nutritionHistorySection.style.display, "none");
    child.elements.bpHistoryButton.click();
    child.scroll(720);
    child.timers();
    const saved = child.values.get(key);

    const returned = createHarness({ values: child.values, opener, navigation: "navigate" });
    returned.frames();
    assert.equal(returned.values.get(key), saved);
    assert.equal(returned.elements.bpHistorySection.style.display, "block");
    assert.equal(returned.window.scrollY, 720);
});

test("an inaccessible opener does not erase the current tab's view", () => {
    const first = createHarness();
    first.elements.nutritionHistoryButton.click();
    first.scroll(450);
    first.timers();
    const opener = {};
    Object.defineProperty(opener, "sessionStorage", { get() { throw new Error("cross-origin"); } });
    const returned = createHarness({ values: first.values, opener, navigation: "navigate" });
    returned.frames();
    assert.equal(returned.elements.nutritionHistorySection.style.display, "block");
    assert.equal(returned.window.scrollY, 450);
    assert.ok(returned.warnings.length > 0);
});

test("older saved view state without a tab marker is preserved", () => {
    const first = createHarness();
    first.elements.bpHistoryButton.click();
    first.scroll(360);
    first.timers();
    first.values.delete("dashboardViewTabId");
    const returned = createHarness({
        values: first.values,
        opener: { sessionStorage: first.window.sessionStorage },
        navigation: "navigate"
    });
    returned.frames();
    assert.equal(returned.elements.bpHistorySection.style.display, "block");
    assert.equal(returned.window.scrollY, 360);
});

test("scroll changes are debounced and pagehide flushes the latest position", () => {
    const view = createHarness();
    view.scroll(100);
    view.scroll(200);
    view.scroll(300);
    assert.equal(view.writes, 0);
    view.timers();
    assert.equal(view.writes, 1);
    view.scroll(420);
    view.windowEvent("pagehide");
    assert.equal(view.writes, 2);
    assert.equal(JSON.parse(view.values.get(key)).scrollY, 420);
});

test("inaccessible storage and invalid saved state do not interrupt the app", () => {
    for (const options of [{ failAccess: true }, { failRead: true }, { values: new Map([[key, "{broken"]]) }]) {
        const view = createHarness(options);
        assert.equal(view.elements.nutritionHistorySection.style.display, "none");
        assert.ok(view.warnings.length > 0);
    }
    const blockedWrites = createHarness({ failWrite: true });
    blockedWrites.elements.nutritionHistoryButton.click();
    blockedWrites.scroll(120);
    blockedWrites.timers();
    assert.equal(blockedWrites.elements.nutritionHistorySection.style.display, "block");
    assert.ok(blockedWrites.warnings.length > 0);
});

test("home action records home even if backgrounding interrupts smooth scrolling", () => {
    const view = createHarness();
    view.elements.nutritionHistoryButton.click();
    view.scroll(900);
    view.timers();
    view.home();
    view.scroll(400);
    view.document.visibilityState = "hidden";
    view.documentEvent("visibilitychange");
    assert.equal(JSON.parse(view.values.get(key)).scrollY, 0);
    const reloaded = createHarness({ values: view.values });
    reloaded.frames();
    assert.equal(reloaded.window.scrollY, 0);
    assert.equal(reloaded.elements.nutritionHistorySection.style.display, "block");
});

test("modal scroll locking saves the underlying dashboard position, not the editor", () => {
    const view = createHarness();
    view.document.body.style.position = "fixed";
    view.document.body.style.top = "-620px";
    view.scroll(0);
    view.windowEvent("pagehide");
    assert.equal(JSON.parse(view.values.get(key)).scrollY, 620);
    assert.deepEqual(view.clicks, []);
});
