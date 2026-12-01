// Run: npm test
// Phase 1a analyser review aids: five-level guide, level picker, next-badge outlook, step progress.
// None of these may change a mark: the points are always weight × anchor factor.
import { test } from "node:test";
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

const { CII_V45_DIMENSIONS } = await import("../src/utils/communityCiiAnalyser.ts");
const { levelGuideFor, LEVEL_PERCENT } = await import("../src/utils/ciiLevelGuide.ts");
const { levelOptions, nextBadgeOutlook } = await import("../src/utils/ciiAnalyserView.ts");
const { diffCriterionEdits, markInputText, markRowsFor } = await import("../src/utils/ciiModerationView.ts");

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("every R3 criterion has a level guide: five descriptions for 1–8, scorer guidance for 9", () => {
    for (const dim of CII_V45_DIMENSIONS) {
        for (const c of dim.criteria) {
            const guide = levelGuideFor(dim.id, c.key);
            assert.ok(guide, `${dim.id}.${c.key} has a guide`);
            if (dim.id === "9") {
                assert.equal(guide.levels, null);
                assert.ok(guide.note && guide.note.length > 40, `${dim.id}.${c.key} has scorer guidance`);
            } else {
                assert.equal(guide.levels.length, 5, `${dim.id}.${c.key} has five levels`);
                guide.levels.forEach((t) => assert.ok(t.trim().length > 10));
            }
        }
    }
    assert.deepEqual([...LEVEL_PERCENT], [0, 50, 70, 85, 100]);
    assert.equal(levelGuideFor("1", "role"), null, "R1 keys have no guide");
});

test("level options are the exact anchor points and keep an earlier typed mark visible", () => {
    const opts = levelOptions(2, "1.7");
    assert.deepEqual(
        opts.map((o) => o.value),
        ["0", "1", "1.4", "1.7", "2"],
    );
    assert.equal(opts[3].label, "Strong (85%) · 1.7 / 2");
    assert.deepEqual(
        levelOptions(3, "2.55").map((o) => o.value),
        ["0", "1.5", "2.1", "2.55", "3"],
    );
    const earlier = levelOptions(2, "1.37");
    assert.equal(earlier[0].value, "1.37");
    assert.match(earlier[0].label, /Earlier mark 1\.37 \/ 2/);
    assert.equal(earlier.length, 6);
    const blank = levelOptions(4, "");
    assert.equal(blank[0].value, "");
    assert.equal(blank[0].label, "Choose a level");
});

test("choosing a level sends the same points the server accepts; choosing the AI level is no change", () => {
    const section = { criterionScores: [{ criterion: "attendanceValidity", maximumPoints: 2, score: 1.4, aiScore: 1.4 }] };
    const rows = markRowsFor(section);
    assert.deepEqual(diffCriterionEdits(rows, { attendanceValidity: "1.7" }).edits, { attendanceValidity: 1.7 });
    assert.deepEqual(diffCriterionEdits(rows, { attendanceValidity: "1.4" }).changed, []);
    const edited = markRowsFor({ criterionScores: [{ criterion: "x", maximumPoints: 2, score: 1.7, aiScore: 1.4, adminEdited: true }] });
    assert.deepEqual(diffCriterionEdits(edited, { x: "1.4" }).edits, { x: null }, "picking the AI level restores it");
});

const SECTIONS = [
    {
        dimension: "4B",
        score: 11.7,
        criterionScores: [
            { criterion: "observedChange", maximumPoints: 4, score: 3.4 },
            { criterion: "measurementQuality", maximumPoints: 3, score: 2.1 },
            { criterion: "objectiveAttainment", maximumPoints: 2, score: 2 },
        ],
    },
    { dimension: "9", score: 8.5, criterionScores: [{ criterion: "followUpRetention", maximumPoints: 3, score: 2.55 }] },
    { dimension: "7", score: null, criterionScores: [{ criterion: "outcomes", maximumPoints: 3, score: null }] },
];

test("next badge: distance to the next band and the largest one-level steps", () => {
    const o = nextBadgeOutlook({ composite: 82.6, sections: SECTIONS, evidenceScore: 12.3 });
    assert.equal(o.current.level, 5);
    assert.equal(o.next.level, 6);
    assert.equal(o.gap, 7.4);
    assert.deepEqual(
        o.moves.map((m) => [m.criterion, m.gain, m.fromLevel, m.toLevel]),
        [
            ["observedChange", 0.6, "Strong", "Exceptional"],
            ["measurementQuality", 0.45, "Sound", "Strong"],
            ["followUpRetention", 0.45, "Strong", "Exceptional"],
        ],
    );
    assert.equal(o.movesTotal, 1.5);
    assert.equal(o.remaining, 5.9);
    assert.deepEqual(
        o.l6Checks.map((c) => [c.label, c.ok]),
        [
            ["CII at least 90/100", false],
            ["Measured Change at least 12/15", false],
            ["Sustainability at least 8/10", true],
            ["Admin evidence at least 12/15", true],
        ],
    );
    const low = nextBadgeOutlook({ composite: 64, sections: SECTIONS, evidenceScore: null });
    assert.equal(low.next.level, 4);
    assert.equal(low.gap, 6);
    assert.deepEqual(low.l6Checks, []);
    assert.equal(nextBadgeOutlook({ composite: 93, sections: [], evidenceScore: 13 }).next, null);
    assert.equal(nextBadgeOutlook({ composite: null, sections: [], evidenceScore: null }), null);
});

test("analyser wiring: level select instead of a number box, guides, step progress, next badge", () => {
    const marks = read("src/components/ciel/community-service/CiiCriterionMarks.tsx");
    assert.doesNotMatch(marks, /type="number"/);
    assert.match(marks, /levelOptions\(weight, value\)/);
    assert.match(marks, /<CiiLevelGuide/);
    const page = read("src/components/ciel/community-service/CommunityCiiAnalyser.tsx");
    assert.match(page, /<CiiNextBadgePanel outlook=\{nextBadge\} \/>/);
    assert.match(page, /dimension="7"[\s\S]{0,120}criterion=\{c\.key\}/);
    // Progress now lives in the revised design's "Submitted impact package" stages.
    for (const key of ["submission", "ai", "evidence", "combined"]) assert.match(page, new RegExp(`\\{stepDetail\\.${key}\\}`));
});

test("Restore AI mark: a float AI score (3 × 0.7 = 2.0999…) lands on the Good level, not an 'Earlier mark'", () => {
    const raw = 3 * 0.7;
    assert.notEqual(String(raw), "2.1");
    const opts = levelOptions(3, markInputText(raw));
    assert.equal(opts.length, 5);
    assert.ok(opts.some((o) => o.value === "2.1"));
    const rows = markRowsFor({ criterionScores: [{ criterion: "c", maximumPoints: 3, score: 2.55, aiScore: raw, adminEdited: true }] });
    assert.deepEqual(diffCriterionEdits(rows, { c: markInputText(raw) }).edits, { c: null });
    const page = read("src/components/ciel/community-service/CommunityCiiAnalyser.tsx");
    assert.match(page, /onRestore=\{\(criterion, aiScore\) =>[\s\S]{0,160}markInputText\(aiScore\)/);
    assert.doesNotMatch(page, /String\(aiScore\)/);
});
