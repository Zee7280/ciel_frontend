// Run: npm test
// Revised CII analyser (CIEL_PK_CII_Analyser_Revised): five views, badge progression, source packet with
// inspected originals, the 40-question bank with criterion links, and the review decision record.
// None of it changes a mark, the CII or the badge: the backend stays the scoring authority.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const dir = "src/components/ciel/community-service";
const analyser = read(`${dir}/CommunityCiiAnalyser.tsx`);
const panels = read(`${dir}/CiiAnalyserPanels.tsx`);
const bankPanel = read(`${dir}/CiiQuestionBankPanel.tsx`);
const guide = read(`${dir}/CiiLevelGuide.tsx`);
const bank = await import("../src/utils/ciiQuestionBank.ts");

test("five views, each panel kept mounted so unsaved marks survive a switch", () => {
    for (const [id, label] of [["assessment", "Assessment"], ["badges", "Badge progression"], ["packet", "Source packet"], ["bank", "40-question bank"], ["decision", "Review decision"]]) {
        assert.match(analyser, new RegExp(`\\{ id: "${id}", label: "${label}" \\}`));
        assert.match(analyser, new RegExp(`hidden=\\{tab !== "${id}"\\} data-tab="${id}"`));
    }
    // Assessment keeps the AI criteria and the seven manual evidence marks; Review decision keeps approval.
    const at = (s) => analyser.indexOf(s);
    assert.ok(at('data-tab="assessment"') < at("AI ANALYSIS · ADMIN ONLY") && at("ADMIN MANUAL LAYER") < at('data-tab="badges"'));
    assert.ok(at('data-tab="decision"') < at("CIEL PK FINAL AUTHORITY"));
    assert.match(analyser, /<button type="button" className="secondary" onClick=\{goApproval\}>/);
});

test("the 40-question bank: 40 questions, every criterion linked, links open the bank", () => {
    assert.equal(bank.CII_QUESTION_BANK.length, 40);
    assert.equal(new Set(bank.CII_QUESTION_BANK.map((q) => q.id)).size, 40);
    assert.deepEqual(bank.questionsForCriterion("1", "hoursRequirement").map((q) => q.id), ["M04-Q04"]);
    assert.deepEqual(bank.questionsForCriterion("7", "coverage").map((q) => q.id), ["M26-Q01", "M26-Q09"]);
    assert.deepEqual(bank.questionsForCriterion("9", "followUpRetention").map((q) => q.id), ["M06-Q03", "M25-Q13"]);
    assert.equal(bank.questionsForCriterion("9", "nope").length, 0);
    assert.equal(bank.filterQuestionBank("", "4B").every((q) => q.dim === "4B"), true);
    assert.deepEqual(bank.filterQuestionBank("m05-q01", "").map((q) => q.id), ["M05-Q01"]);
    assert.match(guide, /window\.dispatchEvent\(new CustomEvent\(CII_FIND_QUESTION_EVENT, \{ detail: q\.id \}\)\)/);
    assert.match(analyser, /const onFind = \(\) => setTab\("bank"\);/);
    assert.match(bankPanel, /window\.addEventListener\(CII_FIND_QUESTION_EVENT, onFind\)/);
    assert.match(bankPanel, /Coverage adds no\s+points to the project CII\./);
});

test("the 40-question bank: per-question package answers saved to the Admin review record, then locked", () => {
    // Design wording and controls.
    for (const text of ["UNIVERSITY INTELLIGENCE", "40-question evidence map", "Search questions", "Report dimension", "All dimensions", "Export question annex",
        "Interpretation and package answer", "Support status", "Answer, limitation or inapplicability reason", "Save package answer", "No project answer saved."]) {
        assert.ok(bankPanel.includes(text), text);
    }
    assert.match(bankPanel, /\["Fully supported", "Partially supported", "Unsupported", "Not applicable"\]/);
    assert.match(bankPanel, /Cite a source for the supported answer\./);
    assert.match(bankPanel, /format: "cii-project-question-annex"/);
    // Saved through the same Admin review-record endpoint (revision checked); editable only before the lock.
    assert.match(analyser, /\{ action: "answer", questionId, answerStatus, answerReason, answerRefs \},\s+`answer:\$\{questionId\}`,\s+"Package answer saved\. The project score is unchanged\.",/);
    assert.match(analyser, /answers=\{reviewRecord\?\.answers \?\? \{\}\}/);
    assert.ok(analyser.includes("canEdit={isCielPk && !readOnly && !locked && reviewRecord != null}"));
    assert.match(panels, /export function ciiAnswerSources\(/);
    // The backend accepts exactly the same 40 IDs and statuses (checked when the backend repo sits next to this one).
    const backendUrl = new URL("../../ciel_backend/src/reports/cii-review-record.ts", import.meta.url);
    if (existsSync(backendUrl)) {
        const be = readFileSync(backendUrl, "utf8");
        const block = be.slice(be.indexOf("CII_BANK_QUESTION_IDS"), be.indexOf("];", be.indexOf("CII_BANK_QUESTION_IDS")));
        assert.deepEqual([...block.matchAll(/'(M\d+-Q\d+)'/g)].map((m) => m[1]), bank.CII_QUESTION_BANK.map((q) => q.id));
        for (const st of ["Fully supported", "Partially supported", "Unsupported", "Not applicable", "Cite a source for the supported answer."]) assert.ok(be.includes(st), st);
    }
});

test("source packet: same evidence ids as the package; inspection is advisory and Admin-only", () => {
    assert.match(analyser, /const pkg = useMemo\(\(\) => \(report \? buildStudentPackageV9\(report as unknown as ReportData\) : null\), \[report\]\);/);
    assert.match(analyser, /canInspect=\{isCielPk && !readOnly && !locked && reviewRecord != null\}/);
    assert.match(analyser, /const reviewRecordPath = `\$\{cielBase\}\/cii-v4-5\/review-record`;/);
    assert.match(analyser, /if \(!isCielPk \|\| !reportId\) return;/);
    assert.match(analyser, /expectedRevision: reviewRecord\?\.revision \?\? 0/);
    // Same key rule as the backend (URL without the signed query string).
    assert.match(panels, /return String\(urlOrName \|\| ""\)\.trim\(\)\.split\(\/\[\?#\]\/\)\[0\]\.slice\(0, 1000\);/);
    assert.match(panels, /it does not change a\s+mark and does not block Approve/);
    assert.match(analyser, /detail: `\$\{inspectedCount\} of \$\{inspectable\.length\} inspected\. Advisory: it does not block Approve\.`/);
});

test("review decision: requirements, concern record, feedback preview and history; only an open concern holds Approve", () => {
    for (const label of [
        "Signed flashcard, nine sections and complete original inventory",
        "Each participant meets the configured hours",
        "All report-quality decisions recorded",
        "All original files inspected by the reviewer",
        "All seven manual evidence decisions recorded",
        "Material integrity and harm issues cleared",
        "Named reviewer and final confirmation",
    ]) {
        assert.ok(analyser.includes(`label: "${label}"`), label);
    }
    assert.match(analyser, /\|\| !dim7Complete \|\| concernOpen \|\| \(!confirmAuthority && !locked\)\}/);
    assert.match(analyser, /<CiiReviewHistory items=\{historyItems\} rubricVersion=\{rubricVersion\} \/>/);
    assert.match(analyser, /\.\.\.\(reviewRecord\?\.events \?\? \[\]\),/);
    assert.match(panels, /<option value="open">Open concern: approval waits for a resolution<\/option>/);
});

test("badge progression: six levels with the certificate badge art, priority table, participant view", () => {
    assert.equal((panels.match(/^\s+level: \d,$/gm) || []).length, 6);
    assert.match(panels, /src=\{CII_FINAL_BADGE_SRC\[b\.level\]\}/);
    assert.match(analyser, /<CiiBadgeLevels currentLevel=\{currentBadge\?\.numericLevel \?\? candidateBadge\?\.numericLevel \?\? null\} \/>/);
    assert.match(analyser, /score: sec\.dimension === "7" \? evPts : typeof sec\.score === "number" \? sec\.score : null,/);
    // No R4 rounding or R4 section minima are introduced.
    assert.doesNotMatch(panels, /nearest five|12\/15/);
});

test("revised design shell: header, tabs always shown, project line, summary and package flow above every tab", () => {
    for (const text of ["Structured community service", "Community Impact Index", "Project assessment &amp; badge progression", "Review framework",
        "Open impact package", "Review decision", "· nearest five", "AI report quality", "Super Admin evidence", "manual checks",
        "Submitted impact package", "1 · Student submission", "2 · AI report marks", "3 · Admin evidence marks", "4 · Combined score and badge",
        "Awaiting both subtotals", "View submitted package", "Waiting for AI marks", "Awaiting complete review"]) {
        assert.ok(analyser.includes(text), text);
    }
    // The tab bar sits directly under the header, outside any "analysis exists" condition, so the
    // 40-question bank and the Source packet open before the AI assessment has run.
    const at = (x) => analyser.indexOf(x);
    assert.ok(at('className="cii-rv-mast"') < at('data-testid="cii-tabs"') && at('data-testid="cii-tabs"') < at('className="cii-rv-projecthead"'));
    assert.ok(at('className="cii-rv-projecthead"') < at('data-testid="decision-strip"') && at('data-testid="decision-strip"') < at('className="cii-rv-flow"'));
    assert.doesNotMatch(analyser, /\{ciiV45 \? \(\s*<section className="analyser-work">/);
    assert.match(analyser, /data-testid="cii-no-analysis"/);
    // Bank filter uses the design's short dimension names.
    assert.equal(bank.CII_BANK_DIMENSION_NAMES["4A"], "Activities & reach");
    assert.equal(bank.CII_BANK_DIMENSION_NAMES["7"], "Manual evidence");
});
