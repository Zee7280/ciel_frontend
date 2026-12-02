// QCI open event: faculty endorse, ask for changes or reject from the email link without signing in.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const dir = "src/components/ciel/community-service/quick-work/open-event";
const page = read("src/app/qci/endorse/[token]/page.tsx");
const link = read(`${dir}/QciEndorseLink.tsx`);
const ui = read(`${dir}/QciOpenEventUi.tsx`);
const faculty = read(`${dir}/QciOpenEventFaculty.tsx`);
const lead = read(`${dir}/QciOpenEventLead.tsx`);
const admin = read(`${dir}/QciOpenEventAdmin.tsx`);
const api = read("src/utils/qciOpenEventApi.ts");
const util = read("src/utils/qciOpenEvent.ts");

test("the email link opens a public page (no sign-in) that keeps only a 48-hex token and preselects revise/reject", () => {
    assert.match(page, /replace\(\/\[\^0-9a-f\]\/g, ""\)\.slice\(0, 48\)/);
    assert.match(page, /want === "reject" \? "reject" : want === "revise" \? "return" : ""/);
    assert.match(page, /robots: \{ index: false, follow: false \}/);
    assert.match(api, /publicCall<QciEndorseLinkView>\(`\/public\/qci\/endorse\/\$\{encodeURIComponent\(token\)\}`\)/);
    assert.match(api, /`\/public\/qci\/endorse\/\$\{encodeURIComponent\(token\)\}\/decide`, \{ method: "POST"/);
    // Plain fetch, never the signed-in helper.
    assert.doesNotMatch(link, /authenticatedFetch|ciel_token/);
});

test("three choices on both the dashboard and the email page: endorse, ask for changes, reject (each change needs a note)", () => {
    for (const s of ["Endorse and open registration", "Ask for changes", ">\n                        Reject\n", "Send back for changes", "Reject the event", "Add a short reason so the lead knows why.", "Add a short note so the lead knows what to change.", "Rejecting is final"]) {
        assert.ok(ui.includes(s), s);
    }
    assert.match(faculty, /<EndorseDecision busy=\{busy\} errors=\{errors\} onDecide=/);
    assert.match(link, /<EndorseDecision busy=\{busy\} errors=\{errors\} initialMode=\{initialMode\} onDecide=/);
    assert.match(api, /export type QciEndorseAction = "endorse" \| "return" \| "reject";/);
});

test("after a decision the link shows only what happened, never the event details again", () => {
    assert.match(link, /endorsed: \{ title: "Endorsed, registration is open"/);
    assert.match(link, /rejected: \{ title: "Event not endorsed"/);
    assert.match(link, /returned: \{ title: "Sent back for changes"/);
    assert.match(link, /\) : e \? \(/);
});

test("rejected is a final stage: lead sees the reason and may delete; faculty and CIEL PK see it; it never counts as ended", () => {
    assert.match(util, /\| "approved" \| "rejected";/);
    assert.match(util, /rejected: "Not endorsed by faculty"/);
    assert.match(util, /rejected: "Rejected"/);
    assert.match(util, /qciEnded = \(stage: QciStage\) => !\["draft", "endorse", "open", "live", "rejected"\]/);
    assert.match(lead, /title="Faculty did not endorse this event"/);
    assert.match(lead, /data-testid="qci-delete-rejected"/);
    assert.match(faculty, /title="You did not endorse this event"/);
    assert.match(admin, /title="Not endorsed by faculty"/);
});

test("backend: fresh token per send, public controller, reject needs a reason, email buttons point to the page", () => {
    const be = new URL("../../ciel_backend/src/", import.meta.url);
    if (!existsSync(be)) return;
    const svc = readFileSync(new URL("quick-work/open-event/qci-open-event.service.ts", be), "utf8");
    const ctl = readFileSync(new URL("quick-work/open-event/qci-open-event.controller.ts", be), "utf8");
    const mail = readFileSync(new URL("mail/mail.service.ts", be), "utf8");
    assert.match(svc, /const endorseToken = randomBytes\(24\)\.toString\('hex'\);/);
    assert.match(ctl, /@Controller\('public\/qci\/endorse'\)/);
    assert.match(svc, /'Add a short reason so the lead knows why\.'/);
    assert.match(mail, /\{ do: 'revise' \}/);
    assert.match(mail, /\{ do: 'reject' \}/);
});
