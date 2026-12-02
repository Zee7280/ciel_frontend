// Run: npm test
// QCI open event, phase 2 (CIEL_PK_QCI_Open_Event_v4): live check-in desk, student check-in / out with
// the rotating code, walk-ins, marshals, end of event, and the read-only CIEL PK view.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const dir = "src/components/ciel/community-service/quick-work/open-event";
const util = await import("../src/utils/qciOpenEvent.ts");
const ui = read(`${dir}/QciOpenEventUi.tsx`);
const lead = read(`${dir}/QciOpenEventLead.tsx`);
const join = read(`${dir}/QciOpenEventJoin.tsx`);
const admin = read(`${dir}/QciOpenEventAdmin.tsx`);
const api = read("src/utils/qciOpenEventApi.ts");

test("status, crowd and times follow the design", () => {
    const r = (o) => ({ checkInAt: null, checkOutAt: null, flags: [], ...o });
    assert.equal(util.qciStatusOf(r({}), "live"), "reg");
    assert.equal(util.qciStatusOf(r({ checkInAt: "2026-12-05T04:00:00Z" }), "live"), "onsite");
    assert.equal(util.qciStatusOf(r({ checkInAt: "x", checkOutAt: "y" }), "live"), "left");
    assert.equal(util.qciStatusOf(r({}), "proof"), "noshow");
    assert.equal(util.qciStatusOf(r({ checkInAt: "x" }), "proof"), "noproof");
    const c = util.qciCrowd([r({}), r({ checkInAt: "x" }), r({ checkInAt: "x", checkOutAt: "y" })], "live");
    assert.deepEqual([c.total, c.attended, c.by.reg, c.by.onsite, c.by.left], [3, 2, 1, 1, 1]);
    // 04:05 UTC is 9:05 AM in Pakistan.
    assert.equal(util.qciTimeOf("2026-12-05T04:05:00Z"), "9:05 AM");
    assert.equal(util.qciTimeOf(null), "");
    assert.equal(util.qciFormatHours(165), "2.75");
    assert.equal(util.qciCheckUrl("https://cielpk.com/", "ABCD2345", "123456"), "https://cielpk.com/qci/check/ABCD2345?c=123456");
    assert.deepEqual(util.QCI_STATUS_META.onsite, ["On site", "ok"]);
});

test("lead: start check-in unlocks on time; the desk shows the server's live code, manual check-in and end event", () => {
    assert.match(lead, /disabled=\{busy \|\| !unlocked\}/);
    assert.match(lead, /qciApi\.startCheckin\(e\.id\)/);
    assert.match(lead, /title="Check-in desk"/);
    assert.match(lead, /<LiveQr/);
    assert.match(lead, /No phone or no signal\?/);
    assert.match(lead, /Manual entries are flagged for your review\./);
    assert.match(lead, /qciApi\.present\(e\.id, p\.id\)/);
    assert.match(lead, /title="End the event\?"/);
    assert.match(lead, /Check-in closes and the 48-hour proof window opens for everyone who attended\./);
    assert.match(lead, /Make marshal/);
    // The live code always comes from the server: no code maths on the page.
    assert.match(ui, /qciApi\.live\(eventId\)/);
    assert.doesNotMatch(ui + lead + join, /createHmac|liveCodeFor/);
    assert.match(ui, /The code changes every 30 seconds, so a forwarded screenshot does not work\./);
});

test("student: the QR link checks in at once; check-out always needs a tap; walk-ins consent first", () => {
    assert.ok(existsSync(new URL("../src/app/qci/check/[code]/page.tsx", import.meta.url)));
    const route = read("src/app/qci/check/[code]/page.tsx");
    assert.match(route, /quick-work\?join=\$\{encodeURIComponent\(clean\)\}\$\{live \? `&c=\$\{live\}` : ""\}/);
    assert.match(join, /if \(reg && !reg\.checkInAt\) \{\s*autoTried\.current = true;\s*void scan\("in"\);/);
    assert.doesNotMatch(join, /void scan\("out"\);\s*\}\s*\}, \[view, liveCode/);
    assert.match(join, /if \(walkIn && !consent\)/);
    assert.match(join, /err\.code === "NOT_REGISTERED"/);
    assert.match(join, /"Join at the venue"/);
    assert.match(join, /"You’re checked in"/);
    assert.match(join, /"You’re checked out"/);
    assert.match(join, /Marshal desk/);
    // Location and the phone id go only to the check call.
    assert.match(join, /qciLocation\(\)/);
    assert.match(join, /deviceId: qciDeviceId\(\) \|\| undefined/);
    assert.match(ui, /"You’re checked in" : "You’re checked out"/);
});

test("CIEL PK: list and detail on the admin Quick Community Impact page; read-only until final approval", () => {
    assert.match(api, /adminList: \(\) => call<QciAdminCard\[\]>\("\/admin\/quick-work\/open-events"\)/);
    assert.match(admin, /title="Waiting for faculty"/);
    assert.match(admin, /"Event in progress"/);
    assert.match(admin, /Read-only until the record reaches CIEL PK for final approval\./);
    // Before the record reaches CIEL PK the detail has no actions: the only buttons are final approval,
    // return to faculty and resending the host's code.
    const beforeFinal = admin.slice(admin.indexOf('if (e.stage === "endorse") {'));
    assert.doesNotMatch(beforeFinal, /<button[^>]*onClick/);
    const page = read("src/app/dashboard/admin/quick-work/page.tsx");
    assert.match(page, /return event \? <QciOpenEventAdmin key=\{event\} eventId=\{event\} \/> : <AdminQuickWorkQueue \/>;/);
    assert.match(page, /<QciOpenEventAdminList \/>/);
});

test("backend parity: same flag wording and rules (when the backend repo sits next to this one)", () => {
    const url = new URL("../../ciel_backend/src/quick-work/open-event/qci-open-event.util.ts", import.meta.url);
    if (!existsSync(url)) return;
    const be = readFileSync(url, "utf8");
    for (const s of ["Manual check-in by marshal", "No check-out scan", "GPS outside venue radius", "Phone used by another account", "Walk-in registration"]) assert.ok(be.includes(s), s);
    assert.match(be, /QCI_LIVE_CODE_PERIOD_MS = 30_000/);
    assert.match(be, /QCI_DAILY_MAX_MINUTES = 9 \* 60/);
});
