// Run: npm test
// Section 4.3 "One optional measurable result": a named unit for "Other", a live before → after
// preview, and a clear list of what is still missing.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

registerHooks({
    resolve(specifier, context, nextResolve) {
        try {
            return nextResolve(specifier, context);
        } catch (error) {
            if (specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier)) return nextResolve(`${specifier}.ts`, context);
            throw error;
        }
    },
});

const { simpleMeasureIssues, simpleMeasureDelta, simpleMeasureUnitLabel, simpleMeasureChangeLine } = await import(
    "../src/app/dashboard/student/report/utils/section4Streamlined.ts"
);
const ui = readFileSync(new URL("../src/app/dashboard/student/report/components/Section4Streamlined.tsx", import.meta.url), "utf8");

const full = { simple: true, metric: "Classroom charts", unit: "Other", unit_other: "charts", baseline: "10", endline: "20", measurement_explanation: "Counted in week 1 and week 6" };

test("Other needs a unit name; the named unit is what the student sees", () => {
    const issues = simpleMeasureIssues({ ...full, unit_other: "" });
    assert.deepEqual(issues.map((i) => i.field), ["measurable_outcomes.0.unit_other"]);
    assert.deepEqual(simpleMeasureIssues(full), []);
    assert.equal(simpleMeasureUnitLabel(full), "charts");
    assert.equal(simpleMeasureUnitLabel({ unit: "kg" }), "kg");
    assert.match(simpleMeasureChangeLine(full), /^Classroom charts: 10 → 20 = \+10 charts \(\+100\.0%\)/);
});

test("live preview needs only the two numbers; a blank is not a zero", () => {
    assert.equal(simpleMeasureDelta({ baseline: "", endline: "20" }), null);
    assert.equal(simpleMeasureDelta({ baseline: "x", endline: "20" }), null);
    assert.deepEqual(simpleMeasureDelta({ baseline: "10", endline: "20", unit: "Other", unit_other: "charts" }), { before: 10, after: 20, diff: 10, pct: 100, unit: "charts", points: false });
    const pts = simpleMeasureDelta({ baseline: "60", endline: "72", unit: "%" });
    assert.equal(pts.points, true);
    assert.equal(pts.pct, null);
    assert.equal(simpleMeasureDelta({ baseline: "0", endline: "5" }).pct, null);
});

test("the block shows the unit name box, the preview and the missing list", () => {
    assert.match(ui, /data-ciel-measure>/);
    assert.match(ui, /String\(simple\?\.unit \|\| ""\) === "Other" \? \(/);
    assert.match(ui, /err\("measurable_outcomes\.0\.unit_other"\)/);
    assert.match(ui, /setSimple\(\{ unit: v, \.\.\.\(v === "Other" \? \{\} : \{ unit_other: "" \}\) \}\)/);
    assert.match(ui, /data-ciel-measure-preview/);
    assert.match(ui, /To keep this result, add:/);
    assert.match(ui, /Student-reported, not independently verified\. Attribution not established\./);
});

test("an old 'Other (Specify)' unit is not carried over as the unit name", () => {
    const rules = readFileSync(new URL("../src/app/dashboard/student/report/utils/section4Streamlined.ts", import.meta.url), "utf8");
    assert.match(rules, /SIMPLE_MEASURE_UNITS\.includes\(txt\(row\.unit\)\) \|\| \/\^other\\b\/i\.test\(txt\(row\.unit\)\) \? txt\(row\.unit_other\)/);
});
