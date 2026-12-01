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

test("the student's flash step shows the v9 package before and after approval", () => {
    assert.match(chrome, /import StudentImpactPackageV9 from "\.\/impact-package\/v9\/StudentImpactPackageV9";/);
    assert.match(chrome, /<StudentImpactPackageV9\s+data=\{data\}\s+projectData=\{projectData\}\s+missingLabels=\{missingLabels\}/);
    // The old package is no longer the student's approved view (faculty / admin still use it).
    assert.doesNotMatch(chrome, /import ImpactPackage from|<ImpactPackage\b/);
});

test("after approval the v9 package adds the CII analysis and the certificate, same rules as before", () => {
    assert.match(comp, /const showAnalysis = shouldShowImpactPackageAnalysis\("student", data\);/);
    assert.match(comp, /const showCertificate = shouldShowImpactPackageCertificate\("student", pkg\.adminApproved\);/);
    assert.match(comp, /\{showAnalysis \? tabBtn\("analysis", 4, "CII analysis"/);
    assert.match(comp, /\{showCertificate \? tabBtn\("certificate", showAnalysis \? 5 : 4, "Certificate"/);
    assert.match(comp, /<ImpactAnalysisPanel data=\{data\} title=\{pkg\.project\.title\} audience="student" \/>/);
    assert.match(comp, /<ImpactPackageCertificate data=\{data\} projectData=\{projectData\} \/>/);
    // A deep link to a view that is not open yet lands on the flashcard.
    assert.match(comp, /const tab: Tab = tabs\.includes\(tabState\) \? tabState : "flash";/);
    // v9 resets never reach into the analysis sheet or the certificate.
    assert.match(css, /\.spv9 p:where\(:not\(\.spv9-host \*\)\)/);
    assert.doesNotMatch(css, /\.spv9 (h1|p|ul|img)\s*[,{]/);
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

test("before CIEL PK approval the student sees the flashcard only; report and evidence tabs are disabled", () => {
    assert.match(comp, /const locked = !pkg\.adminApproved;/);
    assert.match(comp, /locked\s*\? \["flash"\]/);
    // Closed tabs render, but disabled with the approval note.
    assert.match(comp, /disabled=\{closed\}/);
    assert.match(comp, /<small>\{closed \? "Opens after CIEL PK approval" : sub\}<\/small>/);
    // Their content is not even in the page until approval.
    assert.match(comp, /\{locked \? null : \(\s*<>\s*<section role="tabpanel" id="spv9-panel-report"/);
    // Flashcard "Full section" and "Open the evidence slideshow" are disabled too.
    assert.match(comp, /onOpen=\{locked \? undefined : openSection\}/);
    assert.match(comp, /onGoEvidence=\{locked \? undefined : \(\) => setTab\("evidence", \{ top: true \}\)\}/);
    assert.match(comp, /disabled=\{!onOpen\}/);
    assert.match(comp, /disabled=\{evidenceClosed\}/);
    // While the report is editable, the flashcard still offers Add evidence (opens Section 7).
    assert.match(comp, /\{evidenceClosed && canAdd && onAdd \? \(\s*<button type="button" className="btn btn-small" onClick=\{onAdd\} data-testid="spv9-flash-add-evidence">/);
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

test("faculty, admin and partner package pages show the v9 flashcard on their Impact flashcard tab", () => {
    const pkg = read("src/app/dashboard/student/report/impact-package/ImpactPackage.tsx");
    assert.match(pkg, /import \{ PackageDetailedReportV9, PackageFlashcardV9 \} from "\.\/v9\/StudentImpactPackageV9";/);
    // Outside the .ipkg root, so the two stylesheets never meet.
    assert.match(pkg, /<div className="view" hidden=\{tab !== "flash"\} data-testid="ipkg-flash-v9">\s*<PackageFlashcardV9/);
    assert.match(pkg, /onOpenReport=\{tabs\.includes\("report"\) \? \(\) => go\("report"\) : undefined\}/);
    assert.doesNotMatch(pkg, /<article className="flash" id="flashcard-capture"/);
    // The reader's own privacy wording (not "only you").
    assert.match(comp, /: "Only the student and CIEL PK Super Admin can open the files\./);
    // PNG / print export clones the v9 card without the .ipkg wrapper.
    const exp = read("src/app/dashboard/student/report/utils/flashcardExport.ts");
    assert.match(exp, /if \(source\.classList\.contains\("spv9"\)\) \{/);
    assert.match(comp, /className=\{`spv9 \$\{fraunces\.variable\}`\} id="flashcard-capture"/);
});

test("printing: the reviewer flashcard prints its isolated clone; the student PDF prints the package alone", () => {
    const pkg = read("src/app/dashboard/student/report/impact-package/ImpactPackage.tsx");
    // Flash tab: no `ipkg-printing` (it would hide the v9 card, which sits outside .ipkg).
    assert.match(pkg, /if \(tab === "flash"\) \{\s*void printExhibitionFlashcard\(model\.title\);\s*return;\s*\}/);
    // The v9 detailed report (also outside .ipkg) prints with the v9 rules; other tabs keep ipkg-printing.
    assert.match(pkg, /const printClass = tab === "report" \? "spv9-printing" : "ipkg-printing";/);
    const print = read(`${dir}/student-package-v9-print.css`);
    assert.match(comp, /import "\.\/student-package-v9-print\.css";/);
    // The export clone's print rules ship with the package (reviewer pages do not load the report CSS).
    assert.match(print, /body\.cer-print-flash > \*:not\(#cer-flash-print-root\) \{ display: none !important; \}/);
    assert.match(print, /#cer-flash-print-root \{\s*position: absolute;\s*left: -12000px;/);
    // Student "Download PDF": body.spv9-printing for one print, removed on afterprint.
    assert.match(print, /body\.spv9-printing \.spv9-root \* \{ visibility: visible; \}/);
    assert.match(comp, /document\.body\.classList\.add\("spv9-printing"\);/);
    assert.match(comp, /document\.body\.classList\.remove\("spv9-printing"\);/);
    // After approval the student can also save the flashcard PNG again.
    assert.match(comp, /onClick=\{\(\) => void downloadExhibitionFlashcard\(pkg\.project\.title\)\} data-testid="spv9-save-png"/);
    assert.match(comp, /<div className=\{`spv9 \$\{fraunces\.variable\}`\} id="flashcard-capture">/);
});

test("reviewer copy matches the Private rule (Student + Super Admin open the files)", () => {
    const pkg = read("src/app/dashboard/student/report/impact-package/ImpactPackage.tsx");
    assert.doesNotMatch(pkg, /Student, Super Admin, Faculty, University can view\. Internal verification only/);
    assert.match(pkg, /<td>Student and CIEL PK Super Admin open the files\. Faculty and University see the privacy status, not the files\. Partner \/ NGO never\.<\/td>/);
    // Locked note for the student, plain note for reviewers.
    assert.match(comp, /The detailed report and the evidence files open after CIEL PK Super Admin approval\./);
});

test("faculty, admin and partner package pages show the v9 detailed report; shareable copies drop contact details", () => {
    const pkg = read("src/app/dashboard/student/report/impact-package/ImpactPackage.tsx");
    assert.doesNotMatch(pkg, /<ImpactPackageDetailedReport\b/);
    assert.match(pkg, /\{tab === "report" && showDetailedReport \? \(\s*<div className="view" data-testid="ipkg-report-v9">\s*<PackageDetailedReportV9/);
    // "View" on a file opens that page's own evidence tab (its access rules stay).
    assert.match(pkg, /onOpenEvidence=\{evidenceTabOn \? \(\) => go\("evidence"\) : undefined\}/);
    assert.match(comp, /<div className=\{`spv9 spv9-root \$\{fraunces\.variable\}`\} data-testid="package-report-v9">/);
    // Partner / NGO / public: CNIC, mobile, WhatsApp and emails removed; non-public files lose links and names.
    assert.match(comp, /return audience === "partner" \|\| audience === "public" \? redactV9ForShareable\(p\) : p;/);
    assert.match(builder, /lead: \{ \.\.\.p\.s1\.lead, cnic: hide\(p\.s1\.lead\.cnic\), mobile: hide\(p\.s1\.lead\.mobile\) \}/);
    assert.match(builder, /members: p\.s1\.members\.map\(\(m\) => \(\{ \.\.\.m, email: hide\(m\.email\) \}\)\)/);
    assert.match(builder, /const partner = \(x: V9Partner\): V9Partner => \(\{ \.\.\.x, contact: hide\(x\.contact\), whatsapp: hide\(x\.whatsapp\), email: hide\(x\.email\) \}\);/);
    assert.match(builder, /followUp: \{ \.\.\.p\.s9\.followUp, email: hide\(p\.s9\.followUp\.email\) \}/);
    assert.match(builder, /evidence: filesLocked \? p\.evidence\.map\(\(e\) => \(\{ \.\.\.e, url: "", file: undefined, name: `\$\{e\.id\} \(private file\)` \}\)\) : p\.evidence,/);
});
