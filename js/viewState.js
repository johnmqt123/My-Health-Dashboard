(function () {
    "use strict";

    const storageKey = "dashboardViewState";
    const tabIdKey = "dashboardViewTabId";
    const sections = [
        ["medicationCenterSection", "medicationCenterCardHeading"],
        ["wakeUpMedicationList", "wakeUpHeading"],
        ["breakfastMedicationList", "breakfastHeading"],
        ["middayMedicationList", "middayHeading"],
        ["dinnerMedicationList", "dinnerHeading"],
        ["eveningMedicationList", "eveningHeading"],
        ["asNeededMedicationContent", "asNeededHeading"],
        ["nutritionHistorySection", "nutritionHistoryButton"],
        ["nutritionGoalsReferenceSection", "nutritionGoalsReferenceButton"],
        ["nutritionStatisticsSection", "nutritionStatisticsButton", true],
        ["weightHistorySection", "weightHistoryButton"],
        ["dailyDiaryHistorySection", "dailyDiaryHistoryButton"],
        ["dailyDiaryFilterPanel", "dailyDiaryFilterToggle", true],
        ["exerciseHistorySection", "exerciseHistoryButton"],
        ["bpHistorySection", "bpHistoryButton"],
        ["bpFilterPanel", "bpFilterToggle", true]
    ];
    const scrollAreas = [
        "nutritionHistoryDisplay", "weightHistoryDisplay", "dailyDiaryHistoryDisplay",
        "exerciseHistoryDisplay", "bpHistoryDisplay"
    ];

    let storage;
    let rawState;
    let tabId;
    try {
        storage = window.sessionStorage;
        rawState = storage.getItem(storageKey);
        tabId = storage.getItem(tabIdKey);
    } catch (error) {
        console.warn("Dashboard view state is unavailable for this session.", error);
        return;
    }

    function isPosition(value) {
        return typeof value === "number" && Number.isFinite(value) && value >= 0;
    }

    function readState(raw) {
        if (!raw) return null;
        try {
            const value = JSON.parse(raw);
            if (!value || value.version !== 1 || !value.sections ||
                typeof value.sections !== "object" || Array.isArray(value.sections) ||
                !isPosition(value.scrollY) || !value.nested ||
                typeof value.nested !== "object" || Array.isArray(value.nested)) {
                throw new Error("Invalid dashboard view state");
            }
            return value;
        } catch (error) {
            console.warn("Saved dashboard view state could not be read.", error);
            return null;
        }
    }

    let copiedFromOpener = false;
    if (tabId && window.opener) {
        try {
            copiedFromOpener = window.opener.sessionStorage.getItem(tabIdKey) === tabId;
        } catch (error) {
            console.warn("The opener's dashboard view state could not be checked; existing state was preserved.", error);
        }
    }
    let storageWritable = true;
    if (!tabId || copiedFromOpener) {
        try {
            const random = new Uint32Array(4);
            window.crypto.getRandomValues(random);
            const newTabId = Array.from(random, function (value) { return value.toString(16).padStart(8, "0"); }).join("");
            if (copiedFromOpener) storage.removeItem(storageKey);
            storage.setItem(tabIdKey, newTabId);
            if (copiedFromOpener) rawState = null;
        } catch (error) {
            storageWritable = false;
            console.warn("Dashboard view state cannot be safely saved in this tab.", error);
        }
    }
    const savedState = copiedFromOpener ? null : readState(rawState);
    let lastSaved = copiedFromOpener ? null : rawState;
    let dirty = false;
    let timer = null;
    let restoring = !!savedState;
    let homeRequested = false;
    let previousScrollRestoration;

    function sectionIsOpen(config) {
        const element = document.getElementById(config[0]);
        return !!element && (config[2] ? !element.hidden : element.style.display !== "none");
    }

    function mainScrollPosition() {
        const body = document.body;
        if (body && body.style.top && window.getComputedStyle(body).position === "fixed") {
            const lockedPosition = -parseFloat(body.style.top);
            if (isPosition(lockedPosition)) return lockedPosition;
        }
        return Math.max(0, window.scrollY || window.pageYOffset || 0);
    }

    function captureState() {
        const openSections = {};
        const nested = {};
        sections.forEach(function (config) {
            openSections[config[0]] = sectionIsOpen(config);
        });
        scrollAreas.forEach(function (id) {
            const element = document.getElementById(id);
            if (element) nested[id] = Math.max(0, element.scrollTop);
        });
        return {
            version: 1,
            sections: openSections,
            scrollY: homeRequested ? 0 : mainScrollPosition(),
            nested: nested
        };
    }

    function saveState() {
        if (!dirty || restoring || !storageWritable) return;
        dirty = false;
        const raw = JSON.stringify(captureState());
        if (raw === lastSaved) return;
        try {
            storage.setItem(storageKey, raw);
            lastSaved = raw;
        } catch (error) {
            storageWritable = false;
            console.warn("Dashboard view state could not be saved.", error);
        }
    }

    function scheduleSave() {
        if (restoring) return;
        dirty = true;
        if (timer !== null) window.clearTimeout(timer);
        timer = window.setTimeout(function () {
            timer = null;
            saveState();
        }, 500);
    }

    function flushSave() {
        if (timer !== null) {
            window.clearTimeout(timer);
            timer = null;
        }
        saveState();
    }

    if (savedState) {
        window.restoringDashboardView = true;
        try {
            sections.forEach(function (config) {
                if (savedState.sections[config[0]] !== true || sectionIsOpen(config)) return;
                const toggle = document.getElementById(config[1]);
                if (toggle) toggle.click();
            });
        } finally {
            window.restoringDashboardView = false;
        }
        if ("scrollRestoration" in window.history) {
            previousScrollRestoration = window.history.scrollRestoration;
            window.history.scrollRestoration = "manual";
        }
    }

    const observer = new MutationObserver(function () {
        if (restoring) return;
        dirty = true;
        flushSave();
    });
    sections.forEach(function (config) {
        const element = document.getElementById(config[0]);
        if (element) observer.observe(element, { attributes: true, attributeFilter: ["style", "hidden"] });
    });

    window.addEventListener("scroll", function () {
        if (homeRequested && mainScrollPosition() <= 1) homeRequested = false;
        scheduleSave();
    }, { passive: true });
    document.addEventListener("scroll", function (event) {
        if (event.target && scrollAreas.indexOf(event.target.id) !== -1) scheduleSave();
    }, true);
    document.addEventListener("click", function (event) {
        if (!event.target.closest("#pageBackToTop")) return;
        homeRequested = true;
        dirty = true;
        flushSave();
    });
    ["touchstart", "wheel", "keydown"].forEach(function (type) {
        window.addEventListener(type, function () { homeRequested = false; }, { passive: true });
    });
    document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "hidden") flushSave();
    });
    window.addEventListener("pagehide", function () {
        flushSave();
        if (previousScrollRestoration !== undefined) {
            window.history.scrollRestoration = previousScrollRestoration;
            previousScrollRestoration = undefined;
        }
    });

    function restoreScrollPositions() {
        window.requestAnimationFrame(function () {
            window.requestAnimationFrame(function () {
                scrollAreas.forEach(function (id) {
                    const element = document.getElementById(id);
                    if (element && isPosition(savedState.nested[id])) element.scrollTop = savedState.nested[id];
                });
                window.scrollTo(0, savedState.scrollY);
                window.requestAnimationFrame(function () { restoring = false; });
            });
        });
    }

    if (savedState) restoreScrollPositions();
}());
