// All Projects: CIEL PK approves the partner step for a partner who confirmed off-platform but
// never clicked their link. Shown only when the backend says the partner step is open; a note on
// how the partner confirmed is required; reviewer history names it as CIEL PK acting for them.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");

test("the BFF route proxies to the Nest approve-for-partner endpoint", () => {
    const route = read("app/api/v1/admin/opportunities/[id]/approve-for-partner/route.ts");
    assert.match(route, /export async function POST/);
    assert.match(route, /admin\/opportunities\/\$\{encodeURIComponent\(oppId\)\}\/approve-for-partner/);
});

test("All Projects shows 'Approve for partner' only from the backend flag and requires a note", () => {
    const page = read("app/dashboard/admin/projects/page.tsx");
    assert.match(page, /adminCanApproveForPartner: raw\.admin_can_approve_for_partner === true/);
    assert.match(page, /r\.adminCanApproveForPartner && reviewable \?/);
    assert.match(page, /requestWorkflowAction\("approve_for_partner", r\)/);
    assert.match(page, /approve_for_partner: \{ title: "Approve for the partner", label: "Approve for partner", danger: false, reason: true,/);
    assert.match(page, /body: JSON\.stringify\(\{ note: reason \}\)/);
    assert.match(page, /reasonLabel=\{wa\.kind === "approve_for_partner" \? "How did the partner confirm\?" : undefined\}/);
    // Final CIEL approval is still its own action.
    assert.match(page, /r\.adminCanApprove && reviewable \?/);
});

test("reviewer pages show an admin-recorded partner approval as CIEL PK acting for the partner", () => {
    for (const p of [
        "app/dashboard/faculty/approvals/page.tsx",
        "app/dashboard/admin/approvals/page.tsx",
        "app/dashboard/partner/verify/page.tsx",
    ]) {
        assert.match(read(p), /entry\.recordedBy === "admin" && entry\.action === "approved"\) return `CIEL PK approved for \$\{line\} \(confirmed off-platform\)`/, p);
    }
    assert.match(read("utils/facultyApprovals.ts"), /recordedBy\?: "admin" \| null/);
});
