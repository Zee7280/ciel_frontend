// Run: npm test
// QCI open event, phase 1 (CIEL_PK_QCI_Open_Event_v4): create → faculty endorse → students register.
// The existing Quick Impact Log (`?log=`) is untouched; the open event lives at `?event=` / `?join=`.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const dir = "src/components/ciel/community-service/quick-work/open-event";
const rules = await import("../src/utils/qciOpenEvent.ts");
const lead = read(`${dir}/QciOpenEventLead.tsx`);
const join = read(`${dir}/QciOpenEventJoin.tsx`);
const faculty = read(`${dir}/QciOpenEventFaculty.tsx`);
const ui = read(`${dir}/QciOpenEventUi.tsx`);
const css = read(`${dir}/qci-open-event.css`);

const sample = () => ({
    ...rules.QCI_BLANK_FORM,
    title: "Campus Tree Plantation Drive",
    activityType: "Tree plantation drive",
    eventDate: "2026-12-05",
    startTime: "09:00",
    endTime: "12:00",
    location: "University main lawn, Lahore",
    locationPin: "31.470500,74.409000",
    sdgs: [15, 13],
    breakMinutes: "15",
    leadStudentId: "2022-BBA-041",
    university: "Sample University, Lahore",
    department: "Business Administration",
    facultyName: "Dr. Sana Malik",
    facultyEmail: "sana.malik@university.edu.pk",
});

test("create checks match the design wording (and the backend rules)", () => {
    assert.deepEqual(rules.qciCreateErrors(sample(), "2026-12-01", "ayesha@university.edu.pk"), []);
    const e = rules.qciCreateErrors(
        { ...sample(), title: "", eventDate: "2026-11-01", endTime: "08:00", locationPin: "", capacity: "501", leadStudentId: "", facultyEmail: "Ayesha@university.edu.pk" },
        "2026-12-01",
        "ayesha@university.edu.pk",
    );
    for (const msg of [
        "Enter the event title, type, date and venue.",
        "Open events are created before they happen. For work already completed, use the Quick Impact Log.",
        "Choose an end time after the start time on the same day.",
        "Pin the venue on the map. Check-in uses the pin to confirm students are on site.",
        "Capacity must be a whole number between 2 and 500.",
        "Enter your student ID.",
        "The coordinating faculty email cannot be a participant’s email.",
    ]) {
        assert.ok(e.includes(msg), msg);
    }
    // Online events need no pin.
    assert.deepEqual(rules.qciCreateErrors({ ...sample(), online: true, locationPin: "" }, "2026-12-01", "x@y.pk"), []);
    // The backend uses the same sentences (checked when the backend repo sits next to this one).
    const backendUrl = new URL("../../ciel_backend/src/quick-work/open-event/qci-open-event.util.ts", import.meta.url);
    const backend = existsSync(backendUrl) ? readFileSync(backendUrl, "utf8") : null;
    if (backend) for (const msg of ["Enter the event title, type, date and venue.", "Break minutes must be a whole number shorter than the event.", "Enter a coordinating faculty name and valid email."]) {
        assert.ok(backend.includes(msg), `backend: ${msg}`);
    }
});

test("check-in / check-out windows and formats follow the design", () => {
    assert.equal(rules.winLine(sample()), "Check-in 8:30 AM to 9:30 AM. Check-out any time until 12:30 PM.");
    assert.equal(rules.winShort(sample(), "out"), "Any time, until 12:30 PM");
    assert.equal(rules.winShort({ ...sample(), checkInCloses: "end", checkOutOpens: "15" }, "in"), "8:30 AM to 12:00 PM");
    assert.equal(rules.winLine({ ...sample(), endTime: "" }), "Set the start and end time to see the check-in and check-out windows.");
    assert.equal(rules.t12("13:05"), "1:05 PM");
    assert.equal(rules.longDate("2026-12-02"), "Wed, 2 Dec 2026");
    assert.deepEqual(rules.qciFormToBody(sample()).capacity, 400);
    assert.equal(rules.qciJoinUrl("https://cielpk.com/", "ABCD2345"), "https://cielpk.com/qci/join/ABCD2345");
});

test("routes: the open event sits beside the Quick Impact Log without changing it", () => {
    const page = read("src/app/dashboard/student/paths/community-service/quick-work/page.tsx");
    assert.match(page, /if \(log\) return <QuickWorkLogForm logId=\{log\} \/>;/);
    assert.match(page, /if \(event\) return <QciOpenEventLead eventId=\{event\} \/>;/);
    assert.match(page, /if \(join\) return <QciOpenEventJoin key=\{join\} code=\{join\} liveCode=\{/);
    const short = read("src/app/qci/join/[code]/page.tsx");
    assert.match(short, /redirect\(`\/dashboard\/student\/paths\/community-service\/quick-work\?join=\$\{encodeURIComponent\(clean\)\}`\)/);
    const fac = read("src/app/dashboard/faculty/quick-work/page.tsx");
    assert.match(fac, /return event \? <QciOpenEventFaculty eventId=\{event\} \/> : <FacultyQuickWorkQueuePage \/>;/);
    assert.match(fac, /<QciOpenEventFacultyList \/>/);
    const dash = read("src/app/dashboard/student/paths/community-service/quick-work/QuickWorkDashboard.tsx");
    assert.match(dash, /href=\{`\$\{QUICK_WORK_HREF\}\?event=new`\}/);
    assert.match(dash, /<QciOpenEventMine \/>/);
});

test("design screens: create, sent to faculty, registration open, endorse, invite and pass", () => {
    assert.match(lead, /title="Set up an open event" intro="Describe it once\. Students register, check in and add proof themselves\." step="Step 1 of 7"/);
    assert.match(lead, /Send to faculty for endorsement/);
    assert.match(lead, /title="Sent to faculty"/);
    assert.match(lead, /Withdraw and edit/);
    assert.match(lead, /title="Registration is open"/);
    assert.match(lead, /<QRCode value=\{joinUrl\}/);
    assert.match(faculty, /title="Endorse this event\?"/);
    // The endorse choices live in the shared EndorseDecision (dashboard and the no-sign-in email page).
    assert.match(faculty, /<EndorseDecision /);
    assert.match(ui, /Endorse and open registration/);
    assert.match(faculty, /Send back to lead/);
    assert.match(join, /"You’re invited",/);
    assert.match(join, /"You’re registered",/);
    assert.match(join, /Register for this event/);
    assert.match(join, /Cancel my registration/);
    assert.match(ui, /\["reg", "Registered", registered, 3, -7/);
    assert.match(ui, /Which route should I use\?/);
    // The prototype's role switcher and demo controls are not part of the app.
    for (const src of [lead, join, faculty, ui]) assert.doesNotMatch(src, /Prototype remote|Reset demo|Fill with a sample event/);
});

test("privacy: the roster carries no email or phone; the student's own mobile shows only on their form", () => {
    // The roster rows and the person row (the live QR and scan dialogs that follow mention "phone" only as the device).
    assert.doesNotMatch(ui.slice(ui.indexOf("export function PersonRow"), ui.indexOf("/**\n * The check-in desk QR")), /email|phone/i);
    assert.match(join, /value=\{me\?\.phone \|\| ""\} disabled/);
    const api = read("src/utils/qciOpenEventApi.ts");
    // proofUrl: a signed photo link the lead gets only for flagged rows while closing the record.
    assert.match(api, /export type QciRosterRow = \{ id: string; name: string; studentId: string; department: string; isLead: boolean; walkIn: boolean; registeredAt: string; proofUrl\?: string \} & Partial<QciAttendance>;/);
    const att = api.slice(api.indexOf("export type QciAttendance"), api.indexOf("export type QciRosterRow"));
    assert.doesNotMatch(att, /email|phone|lat|lng|distance|deviceHash/i);
    assert.match(api, /export type QciDeskRow = \{ id: string; name: string; studentId: string; checkedIn: boolean \};/);
});

test("the design CSS is scoped to .qcio and uses the app's fonts", () => {
    const selectors = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{[^{}]*\}/g)]
        .map((m) => m[1].trim())
        .filter((s) => s && !/^(from|to|\d+%)(\s*,\s*(from|to|\d+%))*$/.test(s));
    assert.ok(selectors.length > 150, `parsed ${selectors.length} rules`);
    for (const sel of selectors) for (const one of sel.split(",")) assert.match(one.trim(), /^\.qcio\b/, one.trim());
    assert.doesNotMatch(css, /@font-face|base64/);
    assert.match(css, /--serif:var\(--font-fraunces\)/);
    assert.match(css, /--font:var\(--font-outfit\)/);
    assert.doesNotMatch(css, /@keyframes (?!qcio-)/);
});

test("a new event autosaves right away (the view is set after the draft is created)", () => {
    assert.match(lead, /const created = await qciApi\.create\(\{\}\);\s*setId\(created\.event\.id\);[\s\S]{0,140}setView\(created\);/);
    assert.match(lead, /if \(!dirty \|\| !form \|\| view\?\.event\.stage !== "draft"\) return;/);
});

test("a blocked send is shown beside the button; faculty mail and notice finish before the reply; badge counts open events", () => {
    const lead = readFileSync(new URL("../src/components/ciel/community-service/quick-work/open-event/QciOpenEventLead.tsx", import.meta.url), "utf8");
    const at = (x) => lead.indexOf(x);
    assert.ok(at('<Errors errors={errors} id="errBoxSend" />') > 0 && at('<Errors errors={errors} id="errBoxSend" />') < at('data-testid="qci-send"'));
    assert.equal((lead.match(/getElementById\("errBoxSend"\)/g) || []).length, 2);
    const api = readFileSync(new URL("../src/utils/quickWorkApi.ts", import.meta.url), "utf8");
    assert.match(api, /"\/api\/v1\/faculty\/quick-work\/open-events\/pending-count"/);
    const fac = readFileSync(new URL("../src/components/ciel/community-service/quick-work/open-event/QciOpenEventFaculty.tsx", import.meta.url), "utf8");
    assert.match(fac, /qciApi\.endorse\(e\.id, \{ action, note: text \|\| undefined \}\)\);\s*window\.dispatchEvent\(new CustomEvent\(QUICK_WORK_FACULTY_PENDING_EVENT\)\)/);
    const backendUrl = new URL("../../ciel_backend/src/quick-work/open-event/qci-open-event.service.ts", import.meta.url);
    if (existsSync(backendUrl)) {
        const be = readFileSync(backendUrl, "utf8");
        assert.doesNotMatch(be, /void this\.(notify|mailService)/);
        assert.match(be, /await this\.mailService\s*\?\.sendQciOpenEventEndorsementRequest/);
    }
});

