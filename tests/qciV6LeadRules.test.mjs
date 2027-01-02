// QCI Open Event v6, team lead: pin reading, the form body, window wording and the report check.
// Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import {
    QCI_V6_BLANK_FORM,
    advSummary,
    dtoOf,
    endEventText,
    flagPool,
    formWindowLine,
    nextAsk,
    pinHintState,
    pinOf,
    readPin,
    reportDto,
    reportErrors,
    returnedBy,
    t12,
    whatsappShareUrl,
} from "../src/components/ciel/community-service/quick-work/qci-v6/lead/qciV6LeadRules.ts";

test("readPin takes plain coordinates and full Google Maps links", () => {
    assert.equal(readPin(" 31.5204, 74.3587 "), "31.5204, 74.3587");
    assert.equal(readPin("https://www.google.com/maps/place/X/@31.520400,74.358700,17z/data=!3d31.5211!4d74.3599"), "31.521100,74.359900");
    assert.equal(readPin("https://www.google.com/maps/@31.52,74.35,15z"), "31.520000,74.350000");
    assert.equal(readPin("https://maps.app.goo.gl/abc"), "https://maps.app.goo.gl/abc");
    assert.deepEqual(pinOf("31.5204,74.3587"), [31.5204, 74.3587]);
    assert.equal(pinOf("95,10"), null);
    assert.equal(pinHintState(""), "empty");
    assert.equal(pinHintState("https://maps.app.goo.gl/abc"), "bad");
    assert.equal(pinHintState("https://www.google.com/maps/@31.52,74.35,15z"), "pinned");
});

test("dtoOf sends only changed keys and leaves half-typed numbers out", () => {
    const f = { ...QCI_V6_BLANK_FORM, title: "Tree drive", capacity: "", breakMinutes: "1.5", sdgs: [15], sdgWhy: { 15: "Shade", 3: "stale" } };
    assert.deepEqual(dtoOf(f, ["title"]), { title: "Tree drive" });
    const all = dtoOf(f);
    assert.equal("capacity" in all, false);
    assert.equal("breakMinutes" in all, false);
    assert.deepEqual(all.sdgWhy, { 15: "Shade" });
    assert.equal(all.radiusMeters, 150);
    const why = dtoOf(f, ["sdgWhy"]);
    assert.deepEqual(why.sdgs, [15]);
    const withOrg = dtoOf({ ...f, orgs: [{ key: "a", role: "host", name: "Parks", contact: "Sara", email: " s@p.org ", phone: "" }] }, ["orgs"]);
    assert.deepEqual(withOrg.orgs, [{ role: "host", name: "Parks", contact: "Sara", email: "s@p.org" }]);
    assert.equal(dtoOf({ ...f, locationPin: "https://www.google.com/maps/@31.52,74.35,15z" }, ["locationPin"]).locationPin, "31.520000,74.350000");
});

test("the window line follows the prototype for both ways of counting time", () => {
    const base = { ...QCI_V6_BLANK_FORM, startTime: "10:00", endTime: "13:00" };
    assert.equal(formWindowLine(base), "Students scan once, between 9:30 AM and 10:30 AM. Everyone who does gets 3 h. No check-out.");
    assert.equal(formWindowLine({ ...base, breakMinutes: "30", checkInClosesAfter: "60" }), "Students scan once, between 9:30 AM and 11:00 AM. Everyone who does gets 2 h 30 min. No check-out.");
    assert.equal(
        formWindowLine({ ...base, timeMode: "own" }),
        "Students can scan in any time from 9:30 AM to 1:00 PM, and scan out when they leave. They get exactly the time they spent.",
    );
    assert.equal(formWindowLine({ ...base, endTime: "" }), "Set the start and end time to see when check-in is open.");
    assert.equal(advSummary({ checkInOpensBefore: "15", online: false, radiusMeters: "300" }), "Check-in opens 15 min before, within 300 m");
    assert.equal(advSummary({ checkInOpensBefore: "15", online: true, radiusMeters: "300" }), "Check-in opens 15 min before");
    assert.equal(t12("00:05"), "12:05 AM");
});

test("lead wording: next step, sent back by, WhatsApp share", () => {
    assert.equal(nextAsk([]), "Faculty approves, then registration opens.");
    assert.equal(nextAsk([{ name: "Parks " }, { name: "" }, { name: "WWF" }]), "Faculty approves, then registration opens. Parks and WWF must confirm before it is published.");
    assert.equal(returnedBy("ciel", "Dr Sana"), "CIEL PK");
    assert.equal(returnedBy("faculty", "Dr Sana"), "Dr Sana");
    assert.equal(
        whatsappShareUrl("Tree drive", "Sat, 9 Jan 2027", "https://x/qci/join/AB"),
        `https://wa.me/?text=${encodeURIComponent("Tree drive, Sat, 9 Jan 2027. Register here: https://x/qci/join/AB")}`,
    );
});

test("end-event text counts students who did not scan out and no-shows", () => {
    assert.equal(
        endEventText({ timeMode: "own", stats: { onsite: 5 }, notArrived: 2, leadIn: true, leadOnsite: true }),
        "Check-in closes and you write the summary. 4 students did not scan out. Each is asked for their leaving time, and you check it. 2 students who did not check in will be no-shows.",
    );
    assert.equal(
        endEventText({ timeMode: "same", stats: { onsite: 5 }, notArrived: 0, leadIn: false, leadOnsite: false }),
        "Check-in closes and you write the summary. You have not checked in yourself. Faculty will have to decide on your attendance.",
    );
});

test("flag pool and the report check", () => {
    const row = (o) => ({ isLead: false, checkInAt: "2027-01-09T05:00:00Z", status: "flagged", flags: ["Walk-in registration"], facultyRejected: false, ...o });
    const pool = flagPool([row({}), row({ isLead: true }), row({ status: "noout" }), row({ flags: [] }), row({ checkInAt: null }), row({ status: "cleared" })]);
    assert.equal(pool.length, 2);
    const r = { summary: "", sdgWhy: { 15: "" }, peopleTarget: "0", peopleReached: "x", visibility: "Public with consent", evidence: [{ url: "u", view: "", name: "a.jpg", type: "image/jpeg", size: 1, caption: "" }], consent: true, honest: false };
    assert.deepEqual(
        reportErrors(r, [15], 2).map((e) => e.field),
        ["summary", "sdgWhy.15", "evidence", "peopleReached", "peopleTarget", "flags", "declaration"],
    );
    const body = reportDto({ ...r, peopleTarget: "", peopleReached: "40" }, [15]);
    assert.equal(body.peopleTarget, null);
    assert.equal(body.peopleReached, 40);
    assert.deepEqual(body.evidence, [{ url: "u", name: "a.jpg", type: "image/jpeg", size: 1, caption: "" }]);
    assert.equal("peopleReached" in reportDto(r, [15]), false);
});
