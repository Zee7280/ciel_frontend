// The student "Generate my Package" button (and its "Submit package" shortcut) was removed from the
// student side. The student still submits with the footer "Submit report" button, through the same
// gate and "Submit Report?" confirmation, and can still open the package with "Open package viewer".
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(path.join(root, p), "utf8");

const reportPage = read("src/app/dashboard/student/report/page.tsx");
const chrome = read("src/app/dashboard/student/report/ReportFormChrome.tsx");
const impactPackage = read("src/app/dashboard/student/report/impact-package/ImpactPackage.tsx");
const section11 = read("src/app/dashboard/student/report/components/Section11Summary.tsx");

test("Generate my Package is gone from the student side", () => {
    assert.equal(existsSync(path.join(root, "src/app/dashboard/student/report/impact-package/GenerateMyPackage.tsx")), false);
    for (const src of [impactPackage, chrome, reportPage, section11]) {
        assert.doesNotMatch(src, /GenerateMyPackage|Generate my Package|data-testid="generate-my-package"|data-testid="submit-package"/);
    }
    const body = chrome.slice(chrome.indexOf("export function ReportFlashCard("));
    // The student's package is the v9 design, before and after approval.
    assert.match(body, /<StudentImpactPackageV9\s/);
    assert.doesNotMatch(body, /<ImpactPackage\b/);
    assert.doesNotMatch(impactPackage, /\bsubmit\?: /);
});

test("the footer Submit report button still submits on the package step, through the same gate", () => {
    assert.match(reportPage, /needsRevision \? "Resubmit report" : "Submit report"/);
    assert.match(reportPage, /onClick=\{handleNext\}/);
    assert.match(reportPage, /const handleSubmit = async/);
    assert.match(reportPage, /setIsConfirmOpen\(true\);/);
    assert.match(reportPage, /Yes, Submit Report/);
});

test("the student can still open the package viewer", () => {
    assert.match(impactPackage, /<OpenPackageViewerButton data=\{data\} projectData=\{projectData\} audience=\{audience\} model=\{model\} \/>/);
});
