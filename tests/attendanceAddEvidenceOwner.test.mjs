// Run: npm test
// Reported: after logging attendance, the card showed "NO EVIDENCE" but no "Add evidence" (or delete)
// button, while the banner said "Use Add evidence on each card below". The page decided ownership by
// matching prefixed seat ids (lead:… / member:idx:…), which can miss; the server decides by the seat
// owner's user id. The card now also trusts the seat owner id the server sends with each log.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const s1 = readFileSync(new URL("../src/app/dashboard/student/report/components/Section1Participation.tsx", import.meta.url), "utf8");
const table = readFileSync(new URL("../src/app/dashboard/student/engagement/components/AttendanceSummaryTable.tsx", import.meta.url), "utf8");

test("the seat owner (server participant.studentId) can add evidence / delete, same rule as the API", () => {
    assert.match(s1, /function attendanceSeatOwnerUserId\(entry: unknown\)/);
    assert.match(s1, /participant\?\.studentId/);
    assert.match(
        s1,
        /const seatOwner = attendanceSeatOwnerUserId\(entry\);\s*if \(currentUserId && seatOwner && seatOwner === currentUserId\) return true;/,
    );
    // The Team Lead proxy rule and the old id matching stay as they were.
    assert.match(s1, /entry\?\.loggedByRole === "team_lead" &&\s*entry\?\.loggedByUserId === currentUserId/);
    assert.match(s1, /return selfIds\.some\(\(sid\) => engagementParticipantIdsMatch\(entry\.participantId, sid\)\);/);
    // The card still shows Add evidence only for a missing, unlocked, permitted entry.
    assert.match(table, /const showAttach = missingEvidence && !isLocked && !!canAttach && !!onAttachEvidence;/);
    assert.match(table, /return canDeleteEntry \? canDeleteEntry\(entry\) : true;/);
});

test("upload and delete call the API with the server's own seat id when the log carries it", () => {
    assert.match(s1, /function attendanceEntrySeatId\(entry: unknown, fallbackParticipantId\?: string \| null\)/);
    assert.match(s1, /participant\?: \{ id\?: unknown \}/);
    assert.equal((s1.match(/const realId = attendanceEntrySeatId\(entry, participantId\);/g) || []).length, 2);
    assert.match(s1, /`\/api\/v1\/engagement\/\$\{realId\}\/attendance\/\$\{entryId\}\/evidence`/);
    assert.match(s1, /`\/api\/v1\/engagement\/\$\{realId\}\/attendance\/\$\{entryId\}`/);
});

test("the banner only says 'Add evidence on each card' when every listed session can take it", () => {
    assert.match(s1, /const shownMissingFixable = isAttendanceFormLocked\s*\? 0/);
    assert.match(s1, /\{shownMissingFixable === shownMissingEvidence \? \(/);
    assert.match(s1, /Only the student who logged these sessions/);
    // The submit gate is unchanged.
    assert.match(s1, /\(\) => attendanceSessionsWithoutEvidence\(attendanceLogs\),/);
});
