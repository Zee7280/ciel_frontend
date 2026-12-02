// Run: npm test
// QCI open event, phase 3 (CIEL_PK_QCI_Open_Event_v4): proof, closing the record, faculty review,
// host confirmation and CIEL PK final approval (hours on each verified student's Quick Impact Log).
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const dir = "src/components/ciel/community-service/quick-work/open-event";
const util = await import("../src/utils/qciOpenEvent.ts");
const close = read(`${dir}/QciOpenEventClose.tsx`);
const join = read(`${dir}/QciOpenEventJoin.tsx`);
const faculty = read(`${dir}/QciOpenEventFaculty.tsx`);
const admin = read(`${dir}/QciOpenEventAdmin.tsx`);
const host = read(`${dir}/QciHostConfirm.tsx`);
const ui = read(`${dir}/QciOpenEventUi.tsx`);

test("closing the record: design wording, in order (same rules as the server)", () => {
    const ok = { summary: "We planted 600 saplings.", evidence: [{ caption: "Group" }], peopleReached: "350", peopleTarget: "400", flaggedWaiting: 0, consent: true, honest: true };
    assert.deepEqual(util.qciCloseErrors(ok), []);
    assert.deepEqual(util.qciCloseErrors({ ...ok, summary: " ", evidence: [], peopleReached: "-1", peopleTarget: "0", flaggedWaiting: 2, honest: false }), [
        "Describe what the group did.",
        "Attach at least one event photo or document.",
        "People reached must be a non-negative whole number.",
        "People target must be a whole number of 1 or more, or leave it empty.",
        "Clear or reject every flagged student: 2 still waiting.",
        "Confirm evidence consent and the attendance declaration.",
    ]);
    assert.deepEqual(util.qciCloseErrors({ ...ok, evidence: [{ caption: "" }] }), ["Add a short caption to each evidence file."]);
    assert.equal(util.qciStatusLabel("noproof", "proof"), "Proof pending");
    assert.equal(util.qciStatusLabel("verified", "approved"), "Hours credited");
    assert.equal(util.qciStatusOf({ checkInAt: "x", status: "cleared" }, "faculty"), "cleared");
});

test("lead: close the event record, flags, leaving time, flashcard check, then submitted", () => {
    for (const text of [
        'title="Close the event record"',
        "What did the group do?",
        "Target people to reach",
        "People reached",
        "Evidence visibility",
        "Add event photos or supporting documents",
        "Students needing your review",
        "Use event end time where check-out is missing",
        "Clear all shown",
        "Left at",
        "Proof still pending",
        "I have permission to share this evidence and have protected participants’ privacy.",
        "I confirm this event took place as described, and the attendance I cleared is accurate.",
        "Review and submit to faculty",
        "Check the event flashcard",
        "Nothing is submitted until you select Submit.",
        "Submit event record",
        '"Event record approved" : "Event record submitted"',
    ]) assert.ok(close.includes(text), text);
    assert.match(close, /uploadFileViaPresign\(qciRecordPresignPath\(e\.id\), file\)/);
    assert.match(close, /qciApi\.decide\(e\.id, items\)/);
    assert.match(close, /qciApi\.submitRecord\(e\.id\)/);
});

test("student: one photo + caption + declaration; replace; then the record and credited hours", () => {
    for (const text of ["Take or choose one photo", "One line: what are you doing in this photo?", "I took part in this event myself, and I have not claimed these hours in another service log or academic report.", "Submit proof", "Replace proof", "hours added to your Quick Impact Log", "No proof was added before the lead submitted the record, so no hours are credited for this event."]) {
        assert.ok(join.includes(text), text);
    }
    assert.match(join, /accept="image\/\*"/);
    assert.match(join, /const sha256 = await qciFileHash\(proof\.file\)/);
    assert.match(join, /uploadFileViaPresign\(qciProofPresignPath\(e\.id\), proof\.file\)/);
    // The pass lights "Proof added" and "Credited" from the server's facts.
    assert.match(ui, /\["proof", "Proof added", Boolean\(att\?\.hasProof\)/);
    assert.match(ui, /const credited = e\.stage === "approved" && \(att\?\.creditedMinutes \?\? 0\) > 0;/);
});

test("faculty: review the record once (exceptions + random sample), reject, approve or send back", () => {
    for (const text of ['title="Review the event record"', "Exceptions resolved by the lead", "Random sample of auto-verified students", "Drawn by the system, not chosen by the lead.", "I have reviewed the event record, the exceptions and the sample.", "Approve event record", "Send back to lead"]) {
        assert.ok(faculty.includes(text), text);
    }
    assert.match(faculty, /qciApi\.facultyReject\(e\.id, regId, on\)/);
    assert.match(ui, />Rejected by you</);
    assert.match(ui, />Rejected by lead</);
});

test("host: public link + one-time code, no account; CIEL PK: audit view and final approval", () => {
    assert.ok(existsSync(new URL("../src/app/qci/host/[token]/page.tsx", import.meta.url)));
    assert.match(host, /qciHostApi\.confirm\(token, clean\)/);
    assert.doesNotMatch(host, /authenticatedFetch/);
    for (const text of ['title="Final approval"', "Verification signals", "Exceptions and how they were resolved", "Approvals so far", "confirmed the event through a secure link and one-time code.", "no more than 9 hours per student, and no time claimed twice.", "Give final approval", "Return to faculty", "Send the host a new link and code"]) {
        assert.ok(admin.includes(text), text);
    }
    assert.match(admin, /qciApi\.adminDecide\(e\.id, \{ action: "approve", confirm: true \}\)/);
});

test("backend parity (when the backend repo sits next to this one)", () => {
    const url = new URL("../../ciel_backend/src/quick-work/open-event/qci-open-event.util.ts", import.meta.url);
    if (!existsSync(url)) return;
    const be = readFileSync(url, "utf8");
    for (const s of ["Describe what the group did.", "Attach at least one event photo or document.", "Add a short caption to each evidence file.", "Confirm evidence consent and the attendance declaration.", "Same photo as another student"]) assert.ok(be.includes(s), s);
    const svc = readFileSync(new URL("../../ciel_backend/src/quick-work/open-event/qci-open-event.service.ts", import.meta.url), "utf8");
    assert.match(svc, /claimConflicts\(/);
    assert.match(svc, /openEventId: event\.id/);
});
