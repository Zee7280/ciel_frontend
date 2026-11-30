// Run: npm test
// Student final step: the v9 three-part package (Impact flashcard, Detailed report, Evidence) from
// CIEL_PK_Student_Three_Part_Report_Package_v9.html. Shown until CIEL PK approval; the approved
// package (CII analysis, certificate, exports) stays the existing ImpactPackage. Admin / faculty /
// partner packages are untouched.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const dir = "src/app/dashboard/student/report/impact-package/v9";
const chrome = read("src/app/dashboard/student/report/ReportFormChrome.tsx");
const page = read("src/app/dashboard/student/report/page.tsx");
const comp = read(`${dir}/StudentImpactPackageV9.tsx`);
const builder = read(`${dir}/buildStudentPackageV9.ts`);
const css = read(`${dir}/student-package-v9.css`);

test("the student's flash step shows the v9 package until approval, the existing package after", () => {
    assert.match(chrome, /import StudentImpactPackageV9 from "\.\/impact-package\/v9\/StudentImpactPackageV9";/);
    assert.match(chrome, /if \(adminApproved\) return <ImpactPackage data=\{data\} projectData=\{projectData\} audience="student" \/>;/);
    assert.match(chrome, /<StudentImpactPackageV9\s+data=\{data\}\s+projectData=\{projectData\}\s+missingLabels=\{missingLabels\}/);
    // Approval is read the same way the existing package reads it.
    assert.match(chrome, /buildImpactPackageModel\(data, projectData\)\.adminApproved/);
});

test("Add evidence opens Section 7 of the form, only while the report body is editable", () => {
    assert.match(page, /canAddEvidence=\{!isReadOnly && !isTeamMemberAttendanceOnly && !stepperLockedToSummaryOnly\}/);
    assert.match(page, /onAddEvidence=\{\(\) => goJourney\(7\)\}/);
    assert.match(comp, /\{canAdd && onAdd \? \(\s*<button type="button" className="btn" onClick=\{onAdd\} data-testid="spv9-add-evidence">/);
    // The student still submits from the footer: the package has no submit path of its own.
    assert.doesNotMatch(comp, /handleSubmit|onSend/);
});

test("three tabs, one report: flashcard, detailed report and evidence", () => {
    assert.match(comp, /const TABS: Tab\[\] = \["flash", "report", "evidence"\];/);
    assert.match(comp, /tabBtn\("flash", 1, "Impact flashcard", "All nine sections at a glance"\)/);
    assert.match(comp, /tabBtn\("report", 2, "Detailed report", "Every section and subsection"\)/);
    assert.match(comp, /tabBtn\("evidence", 3, "Evidence", "Slideshow of every file", shown\.length\)/);
    // Old "#flash" deep links (project page redirect) still land on the flashcard.
    assert.match(comp, /`#\$\{k\}` === window\.location\.hash/);
});

test("downloads stay locked until CIEL PK approval; evidence is view only", () => {
    assert.match(comp, /pkg\.adminApproved \? \(/);
    assert.match(comp, /disabled title="Available after CIEL PK Super Admin approval"/);
    assert.match(comp, /controlsList="nodownload"/);
    assert.doesNotMatch(comp, /\bdownload=/);
    assert.match(comp, /<span className="pill">View only<\/span>/);
});

test("a blank answer reads Not applicable, never NaN or a raw 0", () => {
    assert.match(comp, /const NA = \(\) => <span className="na">Not applicable<\/span>;/);
    assert.match(comp, /function V\(\{ x \}: \{ x: unknown \}\) \{\s*return filled\(x\) \? <>\{String\(x\)\}<\/> : <NA \/>;/);
    // Blank numbers are "not measured" (Number("") would be 0).
    assert.match(builder, /if \(!raw\) return null;/);
    // Unrated competencies (0) are "Not rated", not 0 / 5.
    assert.match(builder, /n != null && n > 0 \? n : null/);
});

test("builder reads each wizard section from its stored key", () => {
    for (const key of ["section1", "section2", "section3", "section4", "section5", "section6", "section7", "section8", "section9", "section10", "section11"]) {
        assert.match(builder, new RegExp(`data\\.${key}\\b`), key);
    }
    assert.match(builder, /const resources: V9Resource\[\] = rawResources/); // Section 5 = section6
    assert.match(builder, /Section 6 \(stored as section7\)/);
    assert.match(builder, /Section 7 \(stored as section8\)/);
    assert.match(builder, /Section 8 \(stored as section9\)/);
    assert.match(builder, /Section 9 \(stored as section10\)/);
    // Same counted-session rule as the detailed report and the hours clock.
    assert.match(builder, /isLogCountedBeforeFacultyReview\(log\)/);
});

test("the design CSS is scoped to the package and cannot restyle the dashboard", () => {
    assert.doesNotMatch(css, /@page/);
    assert.doesNotMatch(css, /(^|[},])\s*(:root|html|body)\s*[{,]/m);
    // Every innermost rule (inside @media too); keyframe steps are not selectors.
    const selectors = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{[^{}]*\}/g)]
        .map((m) => m[1].trim())
        .filter((sel) => !/^(from|to|\d+%)$/.test(sel));
    assert.ok(selectors.length > 300, `parsed ${selectors.length} rules`);
    for (const sel of selectors) {
        for (const one of sel.split(",")) assert.match(one.trim(), /^\.spv9\b/, one.trim());
    }
    assert.match(css, /@keyframes spv9-vwprog/);
});

test("the display serif ships with the package only", () => {
    assert.ok(existsSync(new URL("../src/app/fonts/fraunces-latin-wght-normal.woff2", import.meta.url)));
    const font = read("src/app/fonts/fraunces.ts");
    assert.match(font, /preload: false/);
    assert.match(font, /variable: "--font-fraunces"/);
    assert.match(comp, /import \{ fraunces \} from "@\/app\/fonts\/fraunces";/);
    assert.match(css, /--display:var\(--font-fraunces\)/);
});
