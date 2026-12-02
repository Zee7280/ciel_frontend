// Run: npm test
// QCI open event, design review against CIEL_PK_QCI_Open_Event_v4: the summary counts and record trail,
// the live window notes, the exit sign, faculty / CIEL PK draft screens, and the flow fixes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const dir = "src/components/ciel/community-service/quick-work/open-event";
const util = await import("../src/utils/qciOpenEvent.ts");
const ui = read(`${dir}/QciOpenEventUi.tsx`);
const lead = read(`${dir}/QciOpenEventLead.tsx`);
const close = read(`${dir}/QciOpenEventClose.tsx`);
const join = read(`${dir}/QciOpenEventJoin.tsx`);
const faculty = read(`${dir}/QciOpenEventFaculty.tsx`);
const admin = read(`${dir}/QciOpenEventAdmin.tsx`);
const host = read(`${dir}/QciHostConfirm.tsx`);
const api = read("src/utils/qciOpenEventApi.ts");

test("summary: checked in and proof from check-in on, verified and person-hours after, and the record trail", () => {
    for (const s of ["<span>checked in</span>", "<span>proof received</span>", "<span>verified students</span>", "<span>person-hours</span>", "Record trail ({s.trail.length})"]) {
        assert.ok(ui.includes(s), s);
    }
    assert.match(ui, /\{at >= 3 && s\.stats \?/);
    assert.match(ui, /\{at >= 4 && s\.stats \?/);
    // Every stakeholder's page passes the server's counts and trail.
    for (const page of [lead, join, faculty, admin]) assert.match(page, /stats: view\.stats,\s*trail: view\.trail,/);
    // "Draft · viewing as Team lead" (design subtitle).
    for (const [page, role] of [[lead, "Team lead"], [join, "Student"], [faculty, "Faculty"], [admin, "CIEL PK"]]) assert.ok(page.includes(`· viewing as ${role}`), role);
});

test("event facts follow the design: host confirms, platform for online events, flashcard rows always shown", () => {
    assert.match(ui, /e\.hostConfirms \? " \(confirms after the event\)" : ""/);
    assert.equal(util.qciWhere({ online: true, location: "Zoom" }), "Zoom");
    assert.equal(util.qciWhere({ online: true, location: "" }), "Online event");
    assert.equal(util.qciWhere({ online: false, location: "Main lawn" }), "Main lawn");
    assert.doesNotMatch(ui + lead + join + faculty + admin, /e\.online \? "Online event" : e\.location/);
    assert.match(ui, /<Row k="SDGs">\{e\.sdgs\.length \? <SdgList list=\{e\.sdgs\} names \/> : ""\}<\/Row>\s*<Row k="Host">\{e\.host\}<\/Row>/);
    // Flags show on roster rows only after the event (design).
    assert.match(ui, /const flags = qciEnded\(stage\) && p\.checkInAt \? \(p\.flags \?\? \[\]\) : \[\];/);
});

test("live: the live code is fetched one request at a time; the lead's desk has the exit sign, 15 more minutes and the mic note", () => {
    assert.doesNotMatch(ui, /setNonce/);
    assert.match(ui, /load\(Math\.max\(1, r\.secondsLeft\) \* 1000 \+ 200\)/);
    for (const s of ["Show exit sign", "Give 15 more minutes to check out", "Say it on the mic:", "It takes five seconds, and your hours depend on it."]) assert.ok(lead.includes(s), s);
    for (const s of ["Leaving?", "Scan out first.", "Hold this up at the exit or put it on a screen. The code keeps changing."]) assert.ok(ui.includes(s), s);
    assert.match(api, /extendCheckout: \(id: string\) => call<QciLeadView>\(`\/quick-work\/open-events\/\$\{encodeURIComponent\(id\)\}\/checkout\/extend`/);
    // Marshals are appointed while registration is open, not on the live desk.
    assert.match(lead, /<Roster rows=\{view\.roster\} stage="live" \/>/);
});

test("student: the design's window notes, walk-in warning before consent, and the real status after approval", () => {
    for (const s of [
        "Check-in opens at ${t12(w.inOpen)}.",
        "Check-in closed at ${t12(w.inClose)}. Ask a marshal to mark you present.",
        "Check-in is open until ${t12(w.inClose)}${left(w.inClose - T)}.",
        "Check-out opens at ${t12(w.outOpen)}. Leaving earlier? Tell a marshal.",
        "Check-out closed at ${t12(w.outClose)}. Your team lead will confirm when you left.",
        "Check-out is open until ${t12(w.outClose)}${left(w.outClose - T)}.",
        "Registering at the venue is recorded as a walk-in and reviewed by the lead.",
        "Check back when the lead shares the link.",
    ]) {
        assert.ok(join.includes(s), s);
    }
    assert.ok(join.indexOf("Registering at the venue is recorded as a walk-in") < join.indexOf("{consentBoxes}\n                            {codeBox(\"in\", \"Register and check in\", true)}"));
    assert.match(join, /approved && !credited && \(status === "verified" \|\| status === "cleared"\) \? "Not credited" : qciStatusLabel\(status, e\.stage\)/);
});

test("lead closing the record: flagged students' photos, save status, the design's upload messages", () => {
    assert.match(close, /\{p\.proofUrl \? \(/);
    assert.match(close, /alt=\{`Proof photo of \$\{p\.name\}`\}/);
    assert.ok(close.includes('{dirty ? "Unsaved changes" : savedAt ? `Saved ${savedAt}` : ""}'));
    assert.ok(close.includes("Only ${QCI_CLOSE_MAX.evidence} files per event; ${all.length - room} skipped."));
    assert.ok(close.includes("${file.name} is larger than ${EVIDENCE_MAX_MB} MB."));
    assert.ok(close.includes("Math.max(1, Math.round(n / 1024))} KB"));
});

test("faculty and CIEL PK see a sent-back draft as the design's empty state; notes need only a few words", () => {
    assert.ok(faculty.includes('title="No request yet" intro="You are asked to endorse the event once the team lead sends it."'));
    assert.ok(admin.includes('title="Not with CIEL PK yet" intro="CIEL PK sees the event once faculty has endorsed it, and gives the final approval at the end."'));
    assert.ok(ui.includes('"Add a short note so the lead knows what to change."'));
    assert.doesNotMatch(faculty, /at least 8 characters/);
});

test("host email cannot be the lead's own (it may be the faculty's); the host link shows no details once the host step is over", () => {
    const form = { ...util.QCI_BLANK_FORM, host: "Green Society", hostEmail: "Lead@Uni.example", facultyEmail: "sana@uni.example" };
    const msg = "The host email must be the host organisation’s, not yours.";
    assert.ok(util.qciCreateErrors(form, "2026-12-01", "lead@uni.example").includes(msg));
    assert.ok(!util.qciCreateErrors({ ...form, hostEmail: "Sana@Uni.example" }, "2026-12-01", "x@uni.example").includes(msg));
    assert.ok(!util.qciCreateErrors({ ...form, hostEmail: "info@green.example" }, "2026-12-01", "lead@uni.example").includes(msg));
    assert.match(host, /const closed = Boolean\(view && view\.stage !== "host"\);/);
    assert.ok(host.includes('"This link is no longer active"'));
});

test("pin on map: the shared Google map picker sets the pin; the lat/long box and radius stay", () => {
    assert.match(lead, /const LocationPicker = dynamic\(\(\) => import\("@\/components\/ui\/LocationPicker"\), \{\s*ssr: false,/);
    assert.match(lead, /<LocationPicker initialLocation=\{pinPoint\(v\.locationPin\)\} onLocationSelect=\{pinFromMap\} \/>/);
    assert.match(lead, /locationPin: `\$\{loc\.lat\.toFixed\(6\)\},\$\{loc\.lng\.toFixed\(6\)\}`/);
    assert.match(lead, /location: f\.location\.trim\(\) \? f\.location : \(loc\.address \?\? ""\)\.slice\(0, 180\)/);
    assert.ok(lead.includes('id="evPin"') && lead.includes('id="evRadius"'));
    // Inside the map the form's control reset is undone, so the map's own buttons keep their colours.
    const css = read(`${dir}/qci-open-event.css`);
    assert.ok(css.includes(".qcio .mappick button,.qcio .mappick input,.qcio .mappick select,.qcio .mappick textarea{font:revert-layer;color:revert-layer}"));
});
