// SDG linking for every stakeholder: badges link to the goal page, and each dashboard's SDG
// contribution panel counts records the same way as ciel_backend's public ledger (a record counts
// once under every goal it is tagged to, with its full hours).
// Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseSdgNumber, sdgContribution, sdgContributionFromLedger, sdgHref, sdgNumbers, sdgNumbersInOrder } from "../src/utils/sdgContribution.ts";

test("a goal links to its public page", () => {
    assert.equal(sdgHref(4), "/sdgs/4");
    assert.equal(sdgHref(17), "/sdgs/17");
});

test("goal numbers are read from numbers and the labels the app stores", () => {
    for (const [raw, want] of [
        [4, 4],
        ["4", 4],
        ["SDG 4", 4],
        ["sdg-04", 4],
        ["UN SDG 11", 11],
        ["Goal 13: Climate Action", 13],
        ["4.1", 4],
        [17, 17],
    ]) {
        assert.equal(parseSdgNumber(raw), want, String(raw));
    }
    for (const raw of [0, 18, 4.5, "", "Quality Education", "104", null, undefined, {}]) {
        assert.equal(parseSdgNumber(raw), null, String(raw));
    }
    assert.deepEqual(sdgNumbers(["SDG 5", 4, "4", "x", 18, "Goal 3"]), [3, 4, 5]);
    assert.deepEqual(sdgNumbers(null), []);
    // Badges keep the order given, so a record's primary goal stays first.
    assert.deepEqual(sdgNumbersInOrder(["SDG 5", 4, "4", "x", 18, "Goal 3"]), [5, 4, 3]);
    assert.deepEqual(sdgNumbersInOrder(undefined), []);
});

test("approval cards show the listing's goals (primary + supporting) as linked badges", () => {
    const card = read("src/components/ciel/community-service/OpportunityApprovalCard.tsx");
    assert.match(card, /sdgs: sdgNumbersInOrder\(readOpportunitySdgAlignments\(row\)\.map\(\(a\) => a\.sdg_id\)\)/);
    assert.match(card, /<SdgBadges sdgs=\{sdgs\} size="xs" \/>/);
});

test("a record counts once under each goal it names, with its full hours (public-ledger rule)", () => {
    const c = sdgContribution([
        { sdgs: [4, 5], hours: 10, kind: "sci" },
        { sdgs: ["SDG 4", 4], hours: 2.25, kind: "qci" }, // same goal twice: still one record
        { sdgs: [], hours: 7, kind: "sci" },
        { sdgs: ["Quality"], hours: 1, kind: "resources" }, // no valid goal
        { sdgs: [5], hours: null, kind: "resources" },
        { sdgs: [13], hours: -3 }, // negative hours never subtract
    ]);
    assert.deepEqual(c.rows, [
        { goal: 4, records: 2, hours: 12.3, kinds: { sci: 1, qci: 1 } },
        { goal: 5, records: 2, hours: 10, kinds: { sci: 1, resources: 1 } },
        { goal: 13, records: 1, hours: 0, kinds: {} },
    ]);
    assert.equal(c.goalsTouched, 3);
    assert.equal(c.untagged, 2);
    assert.equal(c.total, 6);
    assert.deepEqual(sdgContribution([]), { rows: [], goalsTouched: 0, untagged: 0, total: 0 });
});

test("ledger rows (admin impact summary, public stats) keep their own per-goal numbers", () => {
    const c = sdgContributionFromLedger([
        { number: 5, projects: 1, hours: 8, people_served: 40, partners: 1 },
        { number: 4, projects: 3, attributedHours: 20.04, peopleServed: 12.6 },
        { number: 9, projects: 0, hours: 0 },
        { number: 99, projects: 2 },
    ]);
    assert.deepEqual(c.rows, [
        { goal: 4, records: 3, hours: 20, kinds: {}, people: 13 },
        { goal: 5, records: 1, hours: 8, kinds: {}, people: 40, partners: 1 },
    ]);
    assert.equal(c.goalsTouched, 2);
});

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the goal page shows CIEL's verified figures, not invented ones", () => {
    const page = read("src/app/sdgs/[id]/SDGClient.tsx");
    assert.doesNotMatch(page, /Progress Index|"72%"|Global Status|"Improving"/);
    assert.match(page, /usePlatformStats/);
});

test("the site's own stats route passes each goal's partners through to the goal page", () => {
    const route = read("src/app/api/v1/public/platform-stats/route.ts");
    assert.match(route, /partners: it\.partners\.filter\(/);
    assert.match(route, /\.\.\.\(s\.partners != null \? \{ partners: normalizeCount\(s\.partners, 0\) \} : \{\}\)/);
});

test("every stakeholder impact view shows the SDG contribution panel", () => {
    for (const p of [
        "src/app/dashboard/student/paths/community-service/CommunityImpactWall.tsx",
        "src/components/ciel/community-service/FacultyImpactWall.tsx",
        "src/components/ciel/community-service/UniversityImpactWall.tsx",
        "src/app/dashboard/admin/impact-summary/page.tsx",
    ]) {
        assert.match(read(p), /<SdgContributionPanel\b/, p);
    }
});

test("partner report cards read sdg_goals first, so the goal locked in at opportunity creation is shown", () => {
    const page = read("src/app/dashboard/partner/reports/page.tsx");
    assert.match(page, /if \(Array\.isArray\(r\.sdg_goals\) && r\.sdg_goals\.length\) return normalizeSdgsList\(r\.sdg_goals\);/);
});

test("the student's own flashcards (wall + portfolio) show the goals locked in at opportunity creation", () => {
    // The listing's `sdgs` is only Section 3 rows (keyed `goal_number`); `sdg_goals` starts with the
    // opportunity's locked goals. Both student flashcards read `sdg_goals` first.
    for (const p of [
        "src/app/dashboard/student/paths/community-service/CommunityImpactWall.tsx",
        "src/app/dashboard/student/impact/StudentImpactPortfolioTable.tsx",
    ]) {
        const src = read(p);
        assert.match(src, /function reportSdgGoals\(r: \{ sdg_goals\?: unknown; sdgs\?: unknown \}\): number\[\] \{\n    const goals = sdgNumbers\(r\.sdg_goals\);\n    return goals\.length \? goals : sdgNumbers\(r\.sdgs\);/, p);
        assert.match(src, /o\.goal_number \?\? o\.goalNumber \?\? o\.sdg_id/, p);
        assert.doesNotMatch(src, /sdgNumbers\(r\.sdgs\)\.length|const sdgs = sdgNumbers\(r\.sdgs\);/, p);
    }
});

test("the homepage spotlight shows every goal of the top community record", () => {
    assert.doesNotMatch(read("src/components/ShowcaseSpotlight.tsx"), /community\.sdgs\.slice\(0, 2\)/);
});

test("admin side: ranking flashcard / library and the impact-wall CSV list every SDG", () => {
    const screens = read("src/components/ciel/community-service/national-ranking/StudioScreens.tsx");
    assert.match(screens, /packageSdgLabels\(project\)\.join\(" · "\)/);
    assert.match(screens, /packageSdgLabels\(p\)\.map\(\(label\) => <span key=\{label\} className="labelchip gray">/);
    assert.match(read("src/components/ciel/community-service/national-ranking/studio-types.ts"), /sdgs\?: number\[\];/);
    assert.match(read("src/app/dashboard/admin/community-service/page.tsx"), /String\(c\.hours \|\| 0\),\n\s+awardCardSdgLine\(c\),/);
});

test("report Section 3.1 says the registered SDGs come from the opportunity (any creator), not from admin", () => {
    assert.match(read("src/app/dashboard/student/report/components/Section3SDGMapping.tsx"), /Locked · from the opportunity/);
    assert.match(read("src/app/dashboard/student/report/impact-package/v9/StudentImpactPackageV9.tsx"), /tag="Locked, from the opportunity"/);
});
