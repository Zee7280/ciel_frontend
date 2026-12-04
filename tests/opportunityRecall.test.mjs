// Student opportunity approval flow: "Recall & Edit" takes a submitted opportunity back from the
// reviewer holding it; reviewers' history shows a recall as the student's action, not a revision.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");

test("the recall BFF route proxies to the Nest recall endpoint", () => {
    const route = read("app/api/v1/student/opportunity/[id]/recall/route.ts");
    assert.match(route, /export async function POST/);
    assert.match(route, /student\/opportunity\/\$\{encodeURIComponent\(oppId\)\}\/recall/);
});

test("Recall & Edit shows only while a reviewer holds it, confirms first, then opens the form", () => {
    const card = read("app/dashboard/student/paths/community-service/CommunityServiceCreate.tsx");
    assert.match(card, /const canRecall = tab === "review" && \(reviewerRole === "faculty" \|\| reviewerRole === "partner" \|\| reviewerRole === "admin"\)/);
    assert.match(card, /\/api\/v1\/student\/opportunity\/\$\{encodeURIComponent\(op\.id\)\}\/recall/);
    assert.match(card, /canRecall && confirmRecall \?/);
    assert.match(card, /router\.push\(editHref\)/);
    // After a recall the card says the student has it, not that a reviewer asked for changes.
    assert.match(card, /recalled for editing/);
    assert.match(card, /"Recalled — Editing"/);
});

test("reviewer pages label a recall as the student's action", () => {
    for (const p of [
        "app/dashboard/faculty/approvals/page.tsx",
        "app/dashboard/admin/approvals/page.tsx",
        "app/dashboard/partner/verify/page.tsx",
    ]) {
        assert.match(read(p), /entry\.action === "recalled"\) return `Student recalled it from \$\{line\} to edit`/, p);
    }
    assert.match(read("utils/facultyApprovals.ts"), /"revision_requested" \| "recalled"/);
});
