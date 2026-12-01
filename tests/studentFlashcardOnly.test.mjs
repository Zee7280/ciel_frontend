// Run: npm test
// Student side: the final step shows the flashcard only. No compiled "Report summary" card above it,
// no Evidence gallery tab in the student's package (or its package viewer), and no wall link to it.
// Admin / faculty / partner packages keep every tab; the student still submits from the footer.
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

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const page = read("src/app/dashboard/student/report/page.tsx");
const pkg = read("src/app/dashboard/student/report/impact-package/ImpactPackage.tsx");
const viewer = read("src/app/dashboard/student/report/impact-package/CielPackageViewer.tsx");
const wall = read("src/app/dashboard/student/paths/community-service/CommunityImpactWall.tsx");
const html = read("public/ciel-impact-package.html");

test("the final step renders no compiled summary card; the flashcard and footer submit stay", () => {
    assert.doesNotMatch(page, /<ReportCompiledSummary/);
    assert.match(page, /<ReportFlashCard/);
    assert.match(page, /needsRevision \? "Resubmit report" : "Submit report"/);
});

test("the student's package has no evidence tab; other audiences keep it", () => {
    assert.match(pkg, /\.filter\(\(id\) => id !== "evidence" \|\| audience !== "student"\)/);
    assert.match(pkg, /const evidenceTabOn = tabs\.includes\("evidence"\);/);
    // The (v9) flashcard's evidence button opens the evidence tab only where that tab exists.
    assert.match(pkg, /onOpenEvidence=\{evidenceTabOn \? \(\) => go\("evidence"\) : undefined\}/);
});

test("package viewer tabs: student flashcard only (detailed report after approval), reviewers unchanged", async () => {
    // The viewer module imports React components; check the rule in source and by behaviour of the helper body.
    assert.match(viewer, /if \(role === "student"\) return opts\.adminApproved \? \["flash", "report"\] : \["flash"\];/);
    assert.match(viewer, /return \["flash", "report", "evidence"\];\s*\}/);
});

test("the Community Impact Wall has no Evidence link into the student package", () => {
    assert.doesNotMatch(wall, /studentImpactPackageHref\(flash\.projectId, "evidence"\)/);
    assert.match(wall, /label="View package"/);
});

test("viewer keyboard navigation skips hidden tabs", () => {
    assert.match(html, /const tabs=\['flash','report','evidence'\]\.filter\(t=>!\$\('#tab-'\+t\)\.hidden\),n=tabs\.length;/);
});

test("clamping a student's ?view=evidence lands on the flashcard", async () => {
    const { clampImpactPackageTab } = await import("../src/app/dashboard/student/report/impact-package/impactPackageTabs.ts");
    assert.equal(clampImpactPackageTab("evidence", ["flash"]), "flash");
    assert.equal(clampImpactPackageTab("evidence", ["flash", "report", "evidence"]), "evidence");
});
