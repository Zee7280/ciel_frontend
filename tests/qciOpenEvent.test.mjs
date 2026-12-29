// Run: npm test
// QCI Express V11 (open event): the pure rules the screens use for instant feedback, and the wiring
// that keeps the one-tap / one-code design (no GPS, no check-out, no per-student proof).
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const dir = "src/components/ciel/community-service/quick-work/open-event";
const util = await import("../src/utils/qciOpenEvent.ts");
const ui = read(`${dir}/QciOpenEventUi.tsx`);
const lead = read(`${dir}/QciOpenEventLead.tsx`);
const join = read(`${dir}/QciOpenEventJoin.tsx`);
const faculty = read(`${dir}/QciOpenEventFaculty.tsx`);
const admin = read(`${dir}/QciOpenEventAdmin.tsx`);
const api = read("src/utils/qciOpenEventApi.ts");
const css = read(`${dir}/qci-open-event.css`);

const form = () => ({
    title: "Campus Plantation Drive",
    activityType: "Environmental conservation",
    description: "Plant native trees along the main walkway.",
    need: "The campus has very little shade.",
    beneficiaryGroups: ["Youth / students"],
    peopleTarget: "100",
    eventDate: "2030-06-10",
    startTime: "09:00",
    endTime: "12:00",
    breakMinutes: "",
    mode: "Physical",
    location: "University campus",
    city: "Lahore",
    capacity: "100",
    audience: "university",
    facultyName: "Faculty Supervisor",
    facultyEmail: "faculty@uni.edu.pk",
    hasHost: false,
    host: "",
    hostType: "University department",
    hostContact: "",
    hostEmail: "",
    hostRoles: [],
    partnerRequired: false,
    sdgs: [13],
    fundsAny: false,
    fundKinds: [],
    fundAmount: "",
    fundSources: "",
});

test("create form: three steps, each names what is missing", () => {
    assert.deepEqual(util.eventStepErrors(form(), "2030-06-01"), [[], [], []]);
    const [a, b, c] = util.eventStepErrors({ ...form(), title: "", beneficiaryGroups: [], endTime: "08:00", capacity: "3001", sdgs: [] }, "2030-06-01");
    assert.deepEqual(a, [["title", "Give the event a short title."], ["beneficiaryGroups", "Choose at least one."]]);
    assert.deepEqual(b, [["endTime", "Must be after the start."], ["capacity", "Enter a number from 1 to 3000."]]);
    assert.deepEqual(c, [["sdgs", "Choose at least one goal."]]);
    // A required partner needs a contact; planned funds need a kind.
    const [, b2, c2] = util.eventStepErrors({ ...form(), hasHost: true, host: "Green Society", partnerRequired: true, fundsAny: true }, "2030-06-01");
    assert.deepEqual(b2, [["hostEmail", "Needed to ask for their confirmation."]]);
    assert.deepEqual(c2, [["fundKinds", "Choose at least one."]]);
});

test("create form: a QCI event gives 1 to 3 hours of volunteer time", () => {
    const msg = util.QCI_EVENT_DURATION_MESSAGE;
    const step2 = (p) => util.eventStepErrors({ ...form(), ...p }, "2030-06-01")[1];
    assert.deepEqual(step2({ endTime: "12:30" }), [["endTime", msg]]);
    assert.deepEqual(step2({ endTime: "09:45" }), [["endTime", msg]]);
    assert.deepEqual(step2({ endTime: "10:00", breakMinutes: "15" }), [["endTime", msg]]);
    assert.deepEqual(step2({ endTime: "12:30", breakMinutes: "30" }), []);
    assert.deepEqual(step2({ endTime: "10:00" }), []);
    assert.match(lead, /1 to 3 hours per volunteer/);
});

test("hours: end − start − breaks; typed hours stay between 1 minute and the maximum", () => {
    assert.equal(util.scheduledMinutes({ startTime: "09:00", endTime: "12:00", breakMinutes: "30" }), 150);
    assert.equal(util.scheduledMinutes({ startTime: "12:00", endTime: "09:00", breakMinutes: 0 }), null);
    assert.equal(util.fmtMinutes(150), "2h 30m");
    assert.deepEqual(util.readHours("2", "0", 150), { minutes: 120 });
    assert.deepEqual(util.readHours("3", "0", 150), { error: "Enter a time between 1 minute and 2h 30m." });
    assert.ok("error" in util.readHours("0", "0", 150));
});

test("wrap-up: a number, a photo and the attendance confirmation are required; funds need records", () => {
    const r = {
        status: "As planned",
        changeNote: "",
        summary: "Volunteers planted 20 saplings.",
        results: [{ n: "20", what: "saplings planted" }],
        peopleReached: "",
        difference: "Shade along the walkway.",
        sdgs: [13],
        hostPart: "",
        hostNote: "",
        next: "",
        fundsAny: false,
        fundKinds: [],
        cash: "",
        inkind: "",
        sources: "",
        records: false,
        photos: 1,
        listChecked: true,
    };
    assert.deepEqual(util.reportStepErrors(r, { hasPartner: false, onList: 10 }), [[], [], []]);
    const [, b, c] = util.reportStepErrors({ ...r, results: [{ n: "0", what: "x" }], photos: 0, listChecked: false, fundsAny: true }, { hasPartner: true, onList: 10 });
    assert.deepEqual(b.map((x) => x[0]), ["results", "hostPart"]);
    assert.deepEqual(c.map((x) => x[0]), ["rfKinds", "rfCash", "rfSources", "rfRecords", "photos", "listChecked"]);
});

test("participant badges, timeline and exports follow the design", () => {
    assert.deepEqual(util.attendanceLabel("registered", "open", false), { label: "Registered", tone: "" });
    assert.deepEqual(util.attendanceLabel("registered", "proof", true), { label: "Asked to be added", tone: "warn" });
    assert.deepEqual(util.attendanceLabel("present", "proof", false), { label: "Checked in", tone: "good" });
    assert.deepEqual(util.attendanceLabel("removed", "faculty", false), { label: "Not credited", tone: "bad" });
    assert.deepEqual([...util.QCI_TIMELINE], ["Create", "Register & check in", "Wrap up", "Verify", "Recognize"]);
    assert.equal(util.qciTimelineAt("live"), 1);
    assert.equal(util.qciTimelineAt("host"), 3);
    // Exported cells cannot run as spreadsheet formulas.
    assert.equal(util.csvCell("=SUM(A1)"), `"'=SUM(A1)"`);
    assert.equal(util.toCsv([["a", 'b"c']]), `"a","b""c"`);
});

test("calendar file: UTC times from PKT, alarms, escaped text, folded lines", () => {
    const start = util.pktInstant("2030-06-10", "09:00");
    const ics = util.qciIcs({ uid: "e1-event@cielpk.com", start, end: start + 3 * 3600000, summary: "Drive, campus; day", description: "Line 1\nLine 2", location: "Lawn", alarms: ["-P1D", "-PT2H"], now: start });
    assert.match(ics, /DTSTART:20300610T040000Z/);
    assert.ok(ics.includes('SUMMARY:Drive\\, campus\\; day'));
    assert.match(ics, /DESCRIPTION:Line 1\\nLine 2/);
    assert.equal((ics.match(/BEGIN:VALARM/g) || []).length, 2);
    assert.ok(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75));
});

test("one code on the day: the student enters 4 digits once; nothing else is asked", () => {
    assert.match(api, /checkIn: \(id: string, code: string\) =>/);
    assert.match(api, /\/check-in`, \{ method: "POST"/);
    assert.match(join, /inputMode="numeric"/);
    assert.match(join, /maxLength=\{4\}/);
    // No GPS, device id, check-out or per-student photo anywhere on the student side.
    for (const s of ["geolocation", "deviceId", "checkOut", "proof/presign"]) assert.ok(!join.includes(s), s);
    assert.match(ui, /export function BigCodeModal/);
});

test("team lead: three create steps with a live preview, the code card, and a three-step wrap-up with reasons for every exception", () => {
    for (const s of ['"The event", "When, where, who", "Goals & support"', "Live preview · what students see", '"Attendance", "What happened", "Support & proof"', "Live preview · impact snapshot", "Send for endorsement", "Submit for approval"]) {
        assert.ok(lead.includes(s), s);
    }
    assert.match(ui, /label="Reason \(required\)"/);
    assert.match(ui, /You cannot change your own record here\./);
    assert.match(api, /participants\/bulk`/);
    assert.match(api, /standard-hours`, \{ method: "PUT"/);
});

test("faculty reviews the exceptions and the team lead’s own hours; CIEL PK records external verification before releasing hours", () => {
    assert.match(faculty, /Exceptions \(/);
    assert.match(faculty, /I reviewed the event summary, the attendance exceptions and the team lead’s own hours/);
    assert.match(admin, /Alternative documentary verification accepted/);
    assert.match(admin, /Final approval and release recognition/);
    assert.match(admin, /toCsv\(/);
});

test("privacy and scope: styles stay inside .qcx; participants never receive anyone else’s record or contacts", () => {
    const selectors = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{/g)]
        .map((m) => m[1].trim())
        .filter((sel) => !sel.startsWith("@"));
    assert.ok(selectors.length > 50);
    for (const sel of selectors) for (const part of sel.split(",")) assert.ok(part.trim().startsWith(".qcx"), part);
    assert.match(api, /registration: QciMyRegistration \| null;/);
    assert.doesNotMatch(api.slice(api.indexOf("export type QciJoinView"), api.indexOf("export type QciDraft")), /roster|facultyEmail|eventCode/);
});

test("backend parity (when the backend repo sits next to this one)", () => {
    const be = new URL("../../ciel_backend/src/quick-work/open-event/", import.meta.url);
    if (!existsSync(be)) return;
    const svc = readFileSync(new URL("qci-open-event.service.ts", be), "utf8");
    const u = readFileSync(new URL("qci-open-event.util.ts", be), "utf8");
    assert.match(u, /export const QCI_CODE_OPENS_BEFORE_MIN = 30;/);
    assert.match(u, /export const QCI_CODE_MAX_WRONG = 5;/);
    assert.match(svc, /That code does not match\. Check the screen at the venue\./);
    assert.match(svc, /Add a short reason\./);
    for (const t of util.QCI_TYPES) assert.ok(u.includes(`'${t}'`), t);
});
