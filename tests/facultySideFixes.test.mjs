// Run: npm test
// Faculty side review (Faculty Side doc): the hero "Impact areas" card is a link, and
// "Revision with student" reads the API's revision list (the history list never contains them).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const home = read("src/app/dashboard/faculty/page.tsx");
const hook = read("src/app/dashboard/faculty/community-service/useFacultyCommunityServiceData.ts");

test("faculty dashboard: every hero card is clickable; Impact areas scrolls to its section", () => {
    assert.match(home, /\{ value: "4", label: "Impact areas", href: "#impact-areas" \}/);
    assert.match(home, /<div id="impact-areas" className="scroll-mt-24" \/>\s*<MockupSectionHead\s+title="Impact Areas"/);
    const heroStats = home.slice(home.indexOf("stats={["), home.indexOf("rightStat="));
    assert.equal((heroStats.match(/label: "/g) || []).length, 4);
    assert.equal((heroStats.match(/href: "/g) || []).length, 4);
});

test("Revision with student: fetched from ?status=revision, minus rows already pending or in drafts", () => {
    assert.match(hook, /const revisionQs = new URLSearchParams\(\{ status: "revision" \}\);/);
    assert.match(hook, /revisionQs\.set\("faculty_email", facultyEmail\);/);
    assert.match(hook, /\/api\/v1\/faculty\/approvals\?\$\{revisionQs\.toString\(\)\}/);
    assert.match(hook, /setRevisionOppRows\(normalizeFacultyApprovalsResponse\(revisions\)\.filter\(isPersonalApproval\)\);/);
    assert.match(hook, /new Set\(\[\.\.\.pendingOppRows, \.\.\.linkedDraftRows\]\.map\(\(row\) => row\.id\)\)/);
    // A failed revision fetch never empties the rest of the hub.
    assert.match(hook, /revisionQs\.toString\(\)\}`, \{\}, \{ redirectToLogin: false \}\)\s*\.then\(\(r\) => \(r\?\.ok \? r\.json\(\) : null\)\)\s*\.catch\(\(\) => null\)/);
});
