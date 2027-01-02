// QCI Open Event v6: wording and lists on the faculty, organisation and CIEL PK screens (client prototype v6).
// Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import {
    afterText,
    approvalSteps,
    approvalsSoFar,
    creditSteps,
    finalButtonLabel,
    liveTotals,
    markerRows,
    namesLine,
    orgConfirmedText,
    orgDecisionText,
    readHeadcount,
    reviewLists,
    verificationLine,
} from "../src/components/ciel/community-service/quick-work/qci-v6/faculty/qciV6Review.ts";

const event = { leadName: "Ayesha Khan", facultyName: "Dr. Sana Iqbal", timeMode: "same", online: false, university: "NUST" };
const org = (o) => ({ id: o.name, role: "host", name: "Org", status: "", answeredBy: "", how: "", ...o });
const stats = { registered: 40, capacity: 60, spotsLeft: 20, checkedIn: 30, onsite: 25, left: 5, noshow: 10, noout: 0, verified: 24, flagged: 0, cleared: 4, rejected: 2, credited: 28 };
const timers = (orgName = "", orgId = null) => ({ headcount: { orgName, orgId } });
const row = (r) => ({ id: r.id, registration: "registered", isLead: false, checkInAt: "2027-01-10T05:00:00Z", flags: [], leadDecision: "", status: "verified", inSample: false, facultyRejected: false, ...r });

test("names read naturally", () => {
    assert.equal(namesLine([]), "");
    assert.equal(namesLine(["Edhi"]), "Edhi");
    assert.equal(namesLine(["Edhi", "WWF"]), "Edhi and WWF");
    assert.equal(namesLine(["A", "B", "C"]), "A, B and C");
});

test("approval chain before and after faculty approves", () => {
    const orgs = [org({ name: "Edhi Centre" })];
    const before = approvalSteps({ stage: "endorse", event, orgs, endorsedBy: "" });
    assert.deepEqual(
        before.map((s) => [s.who, s.what, s.state]),
        [
            ["Ayesha Khan", "Event created", "done"],
            ["Dr. Sana Iqbal", "Faculty, deciding now", "now"],
            ["Registration", "Opens by itself", "wait"],
            ["Edhi Centre", "Asked next. Needed to publish", "wait"],
        ],
    );
    const after = approvalSteps({ stage: "open", event, orgs: [org({ name: "Edhi Centre", status: "confirmed" })], endorsedBy: "ciel" });
    assert.equal(after[1].who, "CIEL PK");
    assert.equal(after[1].what, "Approved");
    assert.equal(after[2].what, "Open");
    assert.equal(after[3].what, "Confirmed");
});

test("credit chain: headcount step, no reply in 7 days, published", () => {
    const orgs = [org({ name: "Edhi Centre", status: "confirmed" }), org({ name: "WWF", role: "partner", status: "" })];
    const atFaculty = creditSteps({ stage: "faculty", event, orgs, timers: timers("Edhi Centre", "x"), headcountStatus: "", published: false });
    assert.deepEqual(
        atFaculty.map((s) => s.who),
        ["Dr. Sana Iqbal", "Edhi Centre", "CIEL PK", "Hours", "Published"],
    );
    assert.equal(atFaculty[0].state, "now");
    assert.equal(atFaculty[4].what, "Needs WWF");
    const noReply = creditSteps({ stage: "ciel", event, orgs, timers: timers("Edhi Centre", "x"), headcountStatus: "noreply", published: false });
    assert.equal(noReply[1].what, "Did not reply in 7 days");
    assert.equal(noReply[1].state, "skip");
    assert.equal(noReply[2].state, "now");
    const done = creditSteps({ stage: "approved", event, orgs: [orgs[0]], timers: timers("Edhi Centre", "x"), headcountStatus: "confirmed", published: true });
    assert.equal(done[1].what, "Confirmed the headcount");
    assert.equal(done[4].what, "On the Impact Wall");
    assert.ok(done.every((s) => s.state === "done"));
    const noOrg = creditSteps({ stage: "ciel", event, orgs: [], timers: timers(), headcountStatus: "", published: false });
    assert.deepEqual(
        noOrg.map((s) => s.who),
        ["Dr. Sana Iqbal", "CIEL PK", "Hours", "Published"],
    );
    assert.equal(noOrg[3].what, "By itself");
});

test("review lists: the lead, exceptions the lead resolved, and the system's sample", () => {
    const roster = [
        row({ id: "lead", isLead: true, flags: ["Outside the venue radius"] }),
        row({ id: "a", flags: ["Typed their own leaving time"], leadDecision: "approved", status: "cleared" }),
        row({ id: "b", flags: ["Outside the venue radius"], leadDecision: "", status: "flagged" }),
        row({ id: "c" }),
        row({ id: "d", inSample: true }),
        row({ id: "e", registration: "cancelled" }),
    ];
    const r = reviewLists({ roster, sample: ["d", "c", "zzz"] });
    assert.equal(r.lead.id, "lead");
    assert.deepEqual(r.exceptions.map((x) => x.id), ["a"]);
    assert.deepEqual(r.sample.map((x) => x.id), ["d", "c"]);
    assert.equal(r.autoVerified, 2);
});

test("verification line and live totals per stage", () => {
    assert.equal(verificationLine(stats, false), "24 auto-verified, 4 cleared by lead with a reason, 2 not credited, 10 no-show");
    assert.equal(verificationLine({ ...stats, noout: 3 }, true), "24 auto-verified, 4 cleared by lead with a reason, 2 not credited, 3 did not check out, 10 no-show");
    assert.deepEqual(liveTotals({ stage: "open", stats, event }), [
        [40, "of 60 registered"],
        [20, "spots left"],
    ]);
    assert.deepEqual(liveTotals({ stage: "live", stats, event: { ...event, timeMode: "own" } }), [
        [30, "of 40 checked in"],
        [25, "here now"],
        [5, "checked out"],
        [10, "not arrived"],
    ]);
    const after = liveTotals({ stage: "approved", stats, event });
    assert.deepEqual(after[0], [28, "students credited"]);
    assert.ok(!after.some(([, l]) => l === "need review"), "zero counts are left out");
    assert.deepEqual(liveTotals({ stage: "endorse", stats, event }), []);
});

test("after the report: headings per stage", () => {
    const orgs = [org({ name: "WWF", status: "" })];
    assert.match(afterText({ stage: "host", event, orgs, timers: timers("WWF"), published: false }).intro, /^Faculty approved\. WWF has 7 days to confirm the headcount\./);
    assert.deepEqual(afterText({ stage: "approved", event, orgs, timers: timers(), published: false }), {
        title: "Approved, not published yet",
        intro: "Students have their hours. The event is published as soon as WWF confirms.",
    });
    assert.equal(afterText({ stage: "approved", event, orgs: [], timers: timers(), published: true }).title, "Event published");
    assert.equal(afterText({ stage: "ciel", event, orgs, timers: timers(), published: false }).intro, "Waiting for CIEL PK’s final approval.");
});

test("CIEL PK approvals so far and the final button", () => {
    const orgs = [
        org({ name: "Edhi Centre", status: "confirmed", answeredBy: "ciel" }),
        org({ name: "WWF", role: "partner", status: "no" }),
    ];
    const list = approvalsSoFar({
        event,
        orgs,
        endorsedBy: "faculty",
        roster: [row({ id: "a", facultyRejected: true })],
        headcountCheck: { orgName: "Edhi Centre", headcount: 28 },
        headcountStatus: "confirmed",
        headcount: 28,
        timers: timers("Edhi Centre"),
    });
    assert.deepEqual(
        list.map((x) => x.text),
        [
            "Dr. Sana Iqbal approved the event before registration opened.",
            "Edhi Centre confirmed it is hosting the event, recorded by CIEL PK by phone.",
            "WWF says it is not involved. The record stays unpublished until this is settled.",
            "Dr. Sana Iqbal approved the record after the lead’s attendance, the exceptions and a random sample, rejecting 1.",
            "Edhi Centre confirmed the event and about 28 students afterwards.",
        ],
    );
    assert.equal(list[2].ok, false);
    const none = approvalsSoFar({ event, orgs: [], endorsedBy: "ciel", roster: [], headcountCheck: { orgName: "", headcount: null }, headcountStatus: "", headcount: null, timers: timers() });
    assert.equal(none[0].text, "CIEL PK approved the event before registration opened.");
    assert.equal(none[2].text, "No organisation was involved.");
    assert.equal(finalButtonLabel([]), "Approve and publish");
    assert.equal(finalButtonLabel([{ status: "confirmed" }]), "Approve and publish");
    assert.equal(finalButtonLabel([{ status: "" }]), "Approve and credit hours");
});

test("organisation page wording: host before the event, partner after it", () => {
    const host = orgDecisionText({ org: { role: "host", name: "Edhi Centre", status: "" }, ended: false, canAskChange: true, event: { online: false } });
    assert.equal(host.title, "Are you hosting this event?");
    assert.equal(host.how, "How are you hosting?");
    assert.equal(host.check, "The date, time and venue are right, and I can answer for Edhi Centre.");
    assert.equal(host.yes, "Yes, we are hosting");
    assert.equal(host.more, "Something is wrong, or we are not involved");
    assert.equal(host.answered, "");
    const partner = orgDecisionText({ org: { role: "partner", name: "WWF", status: "change" }, ended: true, canAskChange: false, event: { online: true } });
    assert.equal(partner.title, "Did you take part in this event?");
    assert.equal(partner.how, "What was your part?");
    assert.equal(partner.check, "The date, time and platform were right, and I can answer for WWF.");
    assert.equal(partner.yes, "Yes, we took part");
    assert.equal(partner.more, "We are not involved");
    assert.match(partner.answered, /^You answered: please change something\. The team lead has been told\./);
    assert.equal(orgDecisionText({ org: { role: "host", name: "X", status: "" }, ended: true, canAskChange: false, event: { online: false } }).yes, "Yes, we hosted it");
    assert.equal(orgDecisionText({ org: { role: "partner", name: "X", status: "" }, ended: false, canAskChange: true, event: { online: false } }).yes, "Yes, we are taking part");
});

test("organisation page after confirming: totals only, published or on hold", () => {
    const base = { org: { name: "Edhi Centre" }, totals: { registered: 40, checkedIn: 31 }, waitingNames: [], published: false };
    assert.deepEqual(orgConfirmedText({ ...base, stage: "open" }), { title: "You’re confirmed", intro: "40 students registered so far." });
    assert.equal(orgConfirmedText({ ...base, stage: "live" }).intro, "31 of 40 registered students have checked in.");
    assert.equal(orgConfirmedText({ ...base, stage: "approved", waitingNames: ["WWF"] }).intro, "It is published once WWF confirms too.");
    assert.equal(orgConfirmedText({ ...base, stage: "approved", published: true }).title, "Your event is published");
});

test("headcount must be a whole number from 0 to 5000", () => {
    assert.deepEqual(readHeadcount("45"), { value: 45 });
    assert.deepEqual(readHeadcount(" 0 "), { value: 0 });
    for (const bad of ["", "4.5", "-1", "5001", "abc"]) assert.deepEqual(readHeadcount(bad), { error: "Enter a whole number." });
});

test("marked by hand: widest first, bar against the cap", () => {
    const rows = markerRows({ cap: 15, markers: [{ userId: "1", name: "Ali", count: 3 }, { userId: "2", name: "Sara", count: 15 }, { userId: "3", name: "Bilal", count: 16 }] });
    assert.deepEqual(rows.map((r) => [r.name, r.pct, r.over]), [
        ["Bilal", 100, true],
        ["Sara", 100, false],
        ["Ali", 20, false],
    ]);
});
