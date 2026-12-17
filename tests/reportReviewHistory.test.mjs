// Report revisions: the student and the admin see which revision a report is on and every note
// in full. Reported: "revision k bad student side and admin side b nai pata lagtaa kn c revision
// hwii hai" — Make editable showed nothing on the report page, the admin box always opened empty,
// and the note was cleared once the student resubmitted.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rh = await import(path.join(root, "src/utils/reportReviewHistory.ts"));
const read = (p) => readFileSync(path.join(root, p), "utf8");

const note1 = "Kindly make the necessary corrections and resubmit your report.\n\nRegards,\nCIEL PK Admin";
const history = [
    { kind: "unlocked", at: "2026-12-16T18:58:00.000Z", by_role: "admin", by_name: "Fatima", note: note1, round: 1 },
    { kind: "resubmitted", at: "2026-12-17T08:00:00.000Z", by_role: "student", note: null, round: 1 },
    { kind: "revision", at: "2026-12-17T10:00:00.000Z", by_role: "admin", by_name: null, note: "Add photos", round: 2 },
];

test("open send-back, revision count and the answered round", () => {
    assert.equal(rh.revisionCount(history), 2);
    assert.equal(rh.openSendBack(history).round, 2);
    assert.equal(rh.openSendBack(history.slice(0, 2)), null);
    const answered = rh.answeredSendBack(history.slice(0, 2));
    assert.equal(answered.sendBack.note, note1);
    assert.equal(rh.answeredSendBack(history), null);
    assert.deepEqual(rh.readReviewHistory([null, { kind: "x" }, "y"]), []);
    assert.equal(rh.readReviewHistory("nope").length, 0);
});

test("Make editable (draft + open unlock) counts as sent back; a fresh draft does not", () => {
    assert.equal(rh.isReportReopenedByAdmin({ status: "draft", admin_status: "pending", review_history: history.slice(0, 1) }), true);
    assert.equal(rh.isReportReopenedByAdmin({ status: "Draft", review_history: history.slice(0, 1) }), true);
    assert.equal(rh.isReportReopenedByAdmin({ status: "draft", admin_status: "pending", review_history: [] }), false);
    // Resubmitted: under review again, not reopened.
    assert.equal(rh.isReportReopenedByAdmin({ status: "submitted", review_history: history.slice(0, 2) }), false);
    // An open Reject is the revision state, not a reopened draft.
    assert.equal(rh.isReportReopenedByAdmin({ status: "revision", review_history: history }), false);
    // Sent back = revision state OR reopened draft, in the shared lifecycle helper.
    const state = read("src/utils/reportRevisionState.ts");
    assert.match(state, /return isReportReturnedForRevision\(report\) \|\| isReportReopenedByAdmin\(report\);/);
});

test("titles name the revision; time is shown in Pakistan time", () => {
    assert.equal(rh.reviewEventTitle(history[0]), "Revision 1: reopened for editing");
    assert.equal(rh.reviewEventTitle(history[2]), "Revision 2: sent back for changes");
    assert.equal(rh.reviewEventTitle(history[1]), "Revision 1: student resubmitted");
    assert.equal(rh.reviewEventWho(history[0]), "CIEL PK (Fatima)");
    assert.equal(rh.reviewEventWho(history[1]), "Student");
    assert.match(rh.formatReviewEventTime("2026-12-16T18:58:00.000Z"), /16 Dec 2026.*23:58/);
    assert.equal(rh.formatReviewEventTime(null), "date not recorded");
});

test("student report page: notice shows on Make editable too, with the revision number and earlier history", () => {
    const chrome = read("src/app/dashboard/student/report/ReportFormChrome.tsx");
    assert.match(chrome, /if \(!isReportSentBackToStudent\(data\)\) return null;/);
    assert.match(chrome, /data-testid="report-revision-round"/);
    assert.match(chrome, /data-testid="report-revision-earlier"/);
    assert.match(chrome, /CIEL PK reopened this report for changes/);
    const ws = read("src/app/dashboard/student/paths/community-service/CommunityServiceWorkspace.tsx");
    assert.match(ws, /if \(isReportSentBackToStudent\(row\)\) return "action";/);
    assert.match(ws, /`REVISION \$\{open\.round\} REQUIRED`/);
});

test("admin verify page: what was asked, the full history, and the note box capped at the API limit", () => {
    const page = read("src/app/dashboard/admin/reports/verify/[reportId]/page.tsx");
    assert.match(page, /<AdminReviewHistoryPanel history=\{readReviewHistory\(report\.review_history\)\} \/>/);
    assert.match(page, /data-testid="admin-review-open"/);
    assert.match(page, /data-testid="admin-review-answered"/);
    assert.match(page, /maxLength=\{DECISION_NOTE_MAX\}/);
    assert.match(page, /const DECISION_NOTE_MAX = 2000;/);
    assert.match(page, /disabled=\{isVerifying \|\| isReportSentBackToStudent\(report\)\}/);
    const dto = readFileSync(path.join(root, "../ciel_backend/src/admin/dto/admin-report-verify.dto.ts"), "utf8");
    assert.equal((dto.match(/@MaxLength\(2000\)/g) || []).length, 2);
    const be = readFileSync(path.join(root, "../ciel_backend/src/reports/student-reports.service.ts"), "utf8");
    assert.match(be, /review_history: reviewHistoryForResponse\(report\),/);
});

test("student hub counts a reopened report as a report action, not as in progress", () => {
    const hub = read("src/app/dashboard/student/paths/community-service/page.tsx");
    assert.match(hub, /st\.includes\("revision"\) \|\| p\.report_reopened === true/);
    assert.match(hub, /p\.report_reopened !== true &&/);
    const be = readFileSync(path.join(root, "../ciel_backend/src/students/students.service.ts"), "utf8");
    assert.match(be, /\.\.\.\(reportReopened \? \{ report_reopened: true \} : \{\}\)/);
});
