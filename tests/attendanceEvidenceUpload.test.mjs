// Attendance log evidence: several files per session (multi-select + "Add more"), and large videos
// uploaded in parts with a progress bar and per-part retries.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const plan = await import(path.join(root, "src/utils/multipartUploadPlan.ts"));
const ev = await import(path.join(root, "src/utils/attendanceEvidenceFiles.ts"));
const read = (p) => readFileSync(path.join(root, p), "utf8");
const MB = 1024 * 1024;

test("part plan: 8 MB parts covering every byte, numbered from 1, under the S3 part cap", () => {
    const parts = plan.planUploadParts(500 * MB);
    assert.equal(parts.length, 63);
    assert.deepEqual(parts[0], { partNumber: 1, start: 0, end: 8 * MB });
    assert.equal(parts.at(-1).end, 500 * MB);
    for (let i = 1; i < parts.length; i += 1) assert.equal(parts[i].start, parts[i - 1].end);
    assert.ok(plan.planUploadParts(100_000 * MB).length <= 10_000);
    assert.deepEqual(plan.planUploadParts(0), []);
    assert.equal(plan.planUploadParts(3 * MB).length, 1);
    assert.deepEqual([1, 2, 3, 4, 9].map(plan.retryDelayMs), [1000, 2000, 4000, 8000, 15000]);
    assert.equal(plan.uploadedFraction(new Map([[1, 50], [2, 25]]), 100), 0.75);
    assert.equal(plan.uploadedFraction(new Map(), 0), 0);
});

test("evidence files: several at once, no repeats, 500 MB each, at most 10", () => {
    const f = (name, size = MB, lastModified = 1) => ({ name, size, lastModified });
    let r = ev.addEvidenceFiles([], [f("a.jpg"), f("b.mp4", 200 * MB), f("a.jpg")]);
    assert.deepEqual(r.files.map((x) => x.name), ["a.jpg", "b.mp4"]);
    assert.deepEqual(r.rejected, []);
    r = ev.addEvidenceFiles(r.files, [f("big.mov", 501 * MB), f("c.pdf")]);
    assert.deepEqual(r.files.map((x) => x.name), ["a.jpg", "b.mp4", "c.pdf"]);
    assert.match(r.rejected[0], /big\.mov.*500 MB per file/);
    const ten = Array.from({ length: 10 }, (_, i) => f(`p${i}.jpg`));
    r = ev.addEvidenceFiles(ten.slice(0, 9), ten.slice(9).concat([f("x.jpg"), f("y.jpg")]));
    assert.equal(r.files.length, 10);
    assert.match(r.rejected[0], /At most 10 files.*2 files were not added/);
    assert.equal(ev.uploadProgressLabel({ index: 1, total: 3, fraction: 0.456 }), "Uploading file 2 of 3 · 46%");
    assert.equal(ev.uploadProgressLabel({ index: 0, total: 1, fraction: 1 }), "Uploading · 100%");
    assert.equal(ev.evidenceSizeLabel(250 * MB), "250.0 MB");
});

test("every evidence URL of a log, old or new shape", () => {
    const a = "https://b.s3.amazonaws.com/attendance-evidence/u/a.jpg";
    const b = "https://b.s3.amazonaws.com/attendance-evidence/u/b.mp4";
    assert.deepEqual(ev.attendanceEvidenceList({ evidenceUrl: a }), [a]);
    assert.deepEqual(ev.attendanceEvidenceList({ evidenceUrl: a, evidenceUrls: [a, b] }), [a, b]);
    assert.deepEqual(ev.attendanceEvidenceList({ evidence_url: a, evidence_urls: [b, "nope"] }), [a, b]);
    assert.deepEqual(ev.attendanceEvidenceList({ evidence_file: true }), []);
    assert.deepEqual(ev.attendanceEvidenceList(null), []);
});

test("attendance form: multi-select, add more, progress bar, every file sent", () => {
    const form = read("src/app/dashboard/student/engagement/components/AttendanceForm.tsx");
    assert.equal((form.match(/\bmultiple\b/g) || []).length, 2);
    assert.match(form, /data-testid="attendance-evidence-add-more"/);
    assert.match(form, /Add more files/);
    assert.match(form, /multipartBasePath: ATTENDANCE_EVIDENCE_MULTIPART_PATH/);
    assert.match(form, /evidenceUrls: evidenceUrls\.length \? evidenceUrls : undefined/);
    assert.match(form, /uploadProgressLabel\(uploadProgress\)/);
    assert.doesNotMatch(form, /setEvidenceFile\(/);
    const table = read("src/app/dashboard/student/engagement/components/AttendanceSummaryTable.tsx");
    assert.match(table, /data-testid="attendance-evidence-links"/);
    assert.match(table, /onAttachEvidence\(entry\.id, urls\)/);
    // A video chip reads "Video" (not a generic "File") now that sessions mix photos and videos.
    assert.match(table, /if \(kind === "video"\) return "Video";/);
    assert.match(table, /mp4\|m4v\|mov/);
    const section1 = read("src/app/dashboard/student/report/components/Section1Participation.tsx");
    assert.match(section1, /evidenceUrls: added/);
    // Faculty / partner approvals open every file.
    assert.match(read("src/components/engagement/AttendancePendingQueuePanel.tsx"), /<MoreEvidenceLinks urls=\{moreEvidence\} \/>/);
    assert.match(read("src/components/engagement/AttendanceApprovalFlashCard.tsx"), /Open evidence \$\{i \+ 1\} of/);
});

test("uploader: multipart for large files with retries and abort; progress via XHR", () => {
    const up = read("src/utils/presignedFileUpload.ts");
    assert.match(up, /file\.size >= MULTIPART_THRESHOLD_BYTES/);
    for (const step of ["/start", "/parts", "/complete", "/abort"]) assert.ok(up.includes(`\${base}${step}`), step);
    assert.match(up, /attempt >= MULTIPART_PART_ATTEMPTS/);
    assert.match(up, /res\.status === 403\) await sign\(\[part\.partNumber\]\)/);
    assert.match(up, /xhr\.upload\.onprogress/);
    // If the server cannot start / finish a part upload, the file goes up in one piece (as before);
    // a dropped connection is not retried that way.
    assert.match(up, /if \(!\(err instanceof MultipartServerError\)\) throw err;/);
    assert.match(up, /etags\.size === parts\.length/);
    assert.match(up, /getAllResponseHeaders\(\)/);
});
