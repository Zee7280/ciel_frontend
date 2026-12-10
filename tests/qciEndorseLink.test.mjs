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
    assert.match(api, /publicCall<QciEndorseLinkView>\(`\/public\/qci\/endorse\/\$\{enc\(token\)\}`\)/);
    assert.match(api, /`\/public\/qci\/endorse\/\$\{enc\(token\)\}\/decide`, \{ method: "POST"/);
    // Plain fetch, never the signed-in helper.
    assert.doesNotMatch(link, /authenticatedFetch|ciel_token/);
});

test("three choices on both the dashboard and the email page: endorse, return, reject (each change needs a note)", () => {
    for (const s of ["Endorse and open registration", "Return to team lead", "Reject the event", "Add a short reason so the team lead knows why.", "Add feedback so the team lead knows what to change.", "Rejecting is final"]) {
        assert.ok(ui.includes(s), s);
    }
    assert.match(faculty, /<EndorseDecision\b/);
    assert.match(link, /<EndorseDecision busy=\{busy\} errors=\{errors\} initialMode=\{initialMode\} onDecide=/);
    assert.match(api, /export type QciEndorseAction = "endorse" \| "return" \| "reject";/);
});

test("after a decision the link shows only what happened, never the event details again", () => {
    assert.match(link, /endorsed: \{ title: "Endorsed: registration is open"/);
    assert.match(link, /rejected: \{ title: "Event not endorsed"/);
    assert.match(link, /returned: \{ title: "Returned to the team lead"/);
});

test("rejected and cancelled are final stages with their own labels", () => {
    assert.match(util, /rejected: "Not endorsed",/);
    assert.match(util, /cancelled: "Cancelled",/);
    assert.match(lead, /Delete this event/);
    assert.match(admin, /QCI_STAGE_LABEL/);
});

test("backend: fresh token per send, public controller, reject needs a reason, email buttons point to the page", () => {
    const be = new URL("../../ciel_backend/src/", import.meta.url);
    if (!existsSync(be)) return;
    const svc = readFileSync(new URL("quick-work/open-event/qci-open-event.service.ts", be), "utf8");
    const ctl = readFileSync(new URL("quick-work/open-event/qci-open-event.controller.ts", be), "utf8");
    const mail = readFileSync(new URL("mail/mail.service.ts", be), "utf8");
    assert.match(svc, /const endorseToken = randomBytes\(24\)\.toString\('hex'\);/);
    assert.match(ctl, /@Controller\('public\/qci\/endorse'\)/);
    assert.match(svc, /'Add a short reason so the team lead knows why\.'/);
    assert.match(mail, /\{ do: 'revise' \}/);
    assert.match(mail, /\{ do: 'reject' \}/);
});
