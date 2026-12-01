import assert from "node:assert/strict";
import test from "node:test";
import { clampImpactPackageTab, tabFromPackageQuery } from "./impactPackageTabs";
import {
    buildImpactPackageModel,
    impactPackageCanDownload,
    impactPackageCanViewEvidence,
    shouldShowImpactPackageAnalysis,
    shouldShowImpactPackageCertificate,
    shouldShowImpactPackageDetailedReport,
    shouldShowImpactPackageSectionScores,
} from "./buildImpactPackageModel";

const locked = (admin_status: string) =>
    ({ ciiV45: { finalCII: 72 }, ciiV45Lock: { locked: true }, admin_status }) as never;

test("analysis report goes to student, faculty, university and admin after approval only", () => {
    for (const a of ["student", "faculty", "university"] as const) {
        assert.equal(shouldShowImpactPackageAnalysis(a, locked("approved")), true, a);
        assert.equal(shouldShowImpactPackageAnalysis(a, locked("pending")), false, a);
    }
    assert.equal(shouldShowImpactPackageAnalysis("admin", locked("pending")), true);
});

test("student analysis hides section-wise CII; admin faculty university keep the grid", () => {
    assert.equal(shouldShowImpactPackageSectionScores("student"), false);
    for (const a of ["admin", "faculty", "university"] as const) {
        assert.equal(shouldShowImpactPackageSectionScores(a), true, a);
    }
});

test("partner / NGO and public never get the analysis report", () => {
    assert.equal(shouldShowImpactPackageAnalysis("partner", locked("approved")), false);
    assert.equal(shouldShowImpactPackageAnalysis("public", locked("approved")), false);
});

test("no analysis tab when CII is not locked", () => {
    const d = { ciiV45: { finalCII: 72 }, ciiV45Lock: null, admin_status: "approved" } as never;
    assert.equal(shouldShowImpactPackageAnalysis("faculty", d), false);
});

test("evidence matrix matches backend: restricted is view-only for student/admin/faculty/university", () => {
    for (const role of ["student", "admin", "faculty", "university"] as const) {
        assert.equal(impactPackageCanViewEvidence(role, "restricted" as never, false), true, role);
        assert.equal(impactPackageCanViewEvidence(role, "restricted" as never, true), true, role);
        assert.equal(impactPackageCanDownload(role, "restricted" as never, true), role === "admin", role);
        assert.equal(impactPackageCanDownload(role, "private" as never, true), role === "admin", role);
    }
    // Private: the student and Super Admin only.
    for (const role of ["student", "admin"] as const) assert.equal(impactPackageCanViewEvidence(role, "private" as never, true), true, role);
    for (const role of ["faculty", "university", "partner", "public"] as const) assert.equal(impactPackageCanViewEvidence(role, "private" as never, true), false, role);
    assert.equal(impactPackageCanViewEvidence("partner", "restricted" as never, true), false);
    assert.equal(impactPackageCanViewEvidence("public", "restricted" as never, true), false);
    for (const role of ["student", "admin", "faculty", "university", "partner", "public"] as const) {
        assert.equal(impactPackageCanViewEvidence(role, "public" as never, false), true, role);
        assert.equal(impactPackageCanDownload(role, "public" as never, true), true, role);
        assert.equal(impactPackageCanDownload(role, "public" as never, false), role === "admin", `${role} needs consent`);
    }
});

test("flash Participation chips split live attendance logs per teammate", () => {
    const leadId = "9bd564fb-abf4-404c-951e-866f7cb56c6d";
    const memberId = "6dda5269-8d24-4ae7-8a7c-b22fe7aab087";
    const model = buildImpactPackageModel({
        project_id: "p1",
        required_hours: 16,
        section1: {
            participation_type: "team",
            team_lead: {
                id: leadId,
                name: "FATIMA KHALID",
                fullName: "FATIMA KHALID",
                email: "fatimaknawaz786@gmail.com",
                hours: 0,
            },
            team_members: [
                {
                    id: memberId,
                    name: "Aiman Azam",
                    fullName: "Alina Azam",
                    email: "f2023-159@bnu.edu.pk",
                    hours: 0,
                },
            ],
            attendance_logs: [
                { date: "2026-09-01", hours: 9, participantId: `lead:${leadId}` },
                { date: "2026-09-02", hours: 8, participantId: `lead:${leadId}` },
                { date: "2026-09-01", hours: 8, participantId: `member:0:${memberId}` },
                { date: "2026-09-02", hours: 8, participantId: `member:0:${memberId}` },
            ],
        },
    } as never);
    const chips = model.tiles[0].chips.map((c) => c.text);
    assert.deepEqual(chips, [
        "FATIMA KHALID 17 / 16 h",
        "Alina Azam 16 / 16 h",
    ]);
    assert.equal(chips.some((t) => /remaining/i.test(t)), false);
});

test("flash Participation chips do not dump pooled hours onto the team lead", () => {
    const leadId = "lead-1";
    const memberId = "member-1";
    const model = buildImpactPackageModel({
        project_id: "p1",
        required_hours: 16,
        section1: {
            participation_type: "team",
            team_lead: { id: leadId, fullName: "Fatima Khalid", hours: 0 },
            team_members: [{ id: memberId, fullName: "Alina Azam", hours: 0 }],
            attendance_logs: [
                { date: "2026-09-01", hours: 16, participantId: `member:0:${memberId}` },
            ],
        },
    } as never);
    const chips = model.tiles[0].chips.map((c) => c.text);
    assert.equal(chips[0], "Fatima Khalid 0 / 16 h · remaining");
    assert.equal(chips[1], "Alina Azam 16 / 16 h");
});


test("admin sees the analysis tab once a score exists, even before locking", () => {
    const d = { ciiV45: { finalCII: 64 }, ciiV45Lock: null, admin_status: "pending" } as never;
    assert.equal(shouldShowImpactPackageAnalysis("admin", d), true);
    assert.equal(shouldShowImpactPackageAnalysis("faculty", d), false);
    const diagnosticOnly = { ciiV45: { diagnosticCII: null, baseCII: 70 }, ciiV45Lock: null, admin_status: "pending" } as never;
    assert.equal(shouldShowImpactPackageAnalysis("admin", diagnosticOnly), true);
});

test("flashcard CII label shows the display score before Admin lock", () => {
    const pending = buildImpactPackageModel({
        project_id: "p-cii",
        ciiV45: { diagnosticCII: 57.9, baseCII: 57.9 },
        ciiV45Lock: null,
        admin_status: "pending",
    } as never);
    assert.equal(pending.ciiLabel, "CII 58/100");
    assert.equal(pending.ciiPending, false);

    const empty = buildImpactPackageModel({ project_id: "p-empty" } as never);
    assert.equal(empty.ciiLabel, "CII: not issued");
    assert.equal(empty.ciiPending, true);
});

test("student detailed report waits for Super Admin approval; reviewers keep it", () => {
    assert.equal(shouldShowImpactPackageDetailedReport("student", false), false);
    assert.equal(shouldShowImpactPackageDetailedReport("student", true), true);
    for (const a of ["faculty", "admin", "university", "partner", "public"] as const) {
        assert.equal(shouldShowImpactPackageDetailedReport(a, false), true, a);
        assert.equal(shouldShowImpactPackageDetailedReport(a, true), true, a);
    }
});

test("certificate is student-only after Super Admin approval", () => {
    assert.equal(shouldShowImpactPackageCertificate("student", false), false);
    assert.equal(shouldShowImpactPackageCertificate("student", true), true);
    for (const a of ["faculty", "admin", "university", "partner", "public"] as const) {
        assert.equal(shouldShowImpactPackageCertificate(a, false), false, a);
        assert.equal(shouldShowImpactPackageCertificate(a, true), false, a);
    }
});

test("clampImpactPackageTab falls back to flash when the requested tab is hidden", () => {
    assert.equal(clampImpactPackageTab("report", ["flash", "evidence"]), "flash");
    assert.equal(clampImpactPackageTab("evidence", ["flash", "evidence"]), "evidence");
    assert.equal(clampImpactPackageTab("report", ["flash", "report", "evidence"]), "report");
});

test("wall deep-links map onto Impact Package tabs", () => {
    assert.equal(tabFromPackageQuery("v17"), "report");
    assert.equal(tabFromPackageQuery("report"), "report");
    assert.equal(tabFromPackageQuery("print"), "report");
    assert.equal(tabFromPackageQuery("evidence"), "evidence");
    assert.equal(tabFromPackageQuery("package"), "flash");
    assert.equal(tabFromPackageQuery("flash"), "flash");
    assert.equal(tabFromPackageQuery("certificate"), "certificate");
    assert.equal(tabFromPackageQuery(null, "#report"), "report");
});

test("sectionsComplete reflects real content instead of always reading 0 / 9", () => {
    const empty = buildImpactPackageModel({ project_id: "p-empty", required_hours: 16 } as never);
    assert.equal(empty.sectionsTotal, 9);
    assert.equal(empty.sectionsComplete, 0);

    const full = buildImpactPackageModel(
        {
            project_id: "p-full",
            required_hours: 16,
            section1: {
                participation_type: "individual",
                attendance_logs: [{ date: "2026-09-01", hours: 4, participantId: "lead:u1" }],
            },
            section2: { problem_statement: "Clean water access is limited in the target community." },
            section3: { student_contribution_intent_statement: "We mapped the gap against SDG 6." },
            section4: {
                activity_blocks: [{ title: "Well repair", primary_category: "infrastructure" }],
            },
            section5: { observed_change: "Access improved for 40 households." },
            section6: { use_resources: "no" },
            section7: { has_partners: "no" },
            section9: { reflection_biggest_learning: "Coordination with the community took longer than planned." },
            section10: { continuation_details: "The local committee will maintain the well going forward." },
        } as never,
        undefined,
        [{ url: "https://example.com/evidence.jpg", name: "Evidence.jpg" }],
    );
    assert.equal(full.sectionsTotal, 9);
    assert.equal(full.sectionsComplete, 9);
});

test("a report sent back by CIEL PK reads as CHANGES REQUESTED, not as awaiting review", () => {
    // Admin "request revision": status=revision + admin_status=rejected + the admin's note.
    const returned = buildImpactPackageModel({
        project_id: "p1",
        status: "revision",
        admin_status: "rejected",
        feedback: "Section 4 reach is not supported by the attendance sheet. Fix and resubmit.",
    } as never);
    assert.equal(returned.returnedForRevision, true);
    assert.equal(returned.submitted, true);
    assert.match(returned.statusTitle, /^CHANGES REQUESTED/);
    assert.match(returned.statusDetail, /Section 4 reach is not supported/);

    const waiting = buildImpactPackageModel({ project_id: "p1", status: "submitted", admin_status: "pending" } as never);
    assert.equal(waiting.returnedForRevision, false);
    assert.match(waiting.statusTitle, /Awaiting CIEL PK review/);

    const published = buildImpactPackageModel({ project_id: "p1", status: "verified", admin_status: "approved" } as never);
    assert.equal(published.returnedForRevision, false);
    assert.match(published.statusTitle, /^PUBLISHED/);

    // Faculty "reject" ends the process; it is not a revision the student can act on.
    const ended = buildImpactPackageModel({ project_id: "p1", status: "rejected", faculty_status: "rejected" } as never);
    assert.equal(ended.returnedForRevision, false);
});

test("flashcard shows photo/data consent, outcome confidence, in-kind resources and the follow-up plan", () => {
    const model = buildImpactPackageModel({
        project_id: "p1",
        section2: { problem_statement: "Low reading.", risk_consent: "written" },
        section5: { measurable_outcomes: [{ metric: "Reading", baseline: "35", endline: "71", confidence_level: ["Directly measured"] }] },
        section6: { use_resources: "yes", resources: [{ type: "Books", amount: "20", unit: "items", sources: [] }] },
        section10: { continuation_status: "yes", continuation_details: "Teachers keep it.", followup_plan: "yes", followup_due_date: "2027-02-01" },
    } as never);
    const chips = (n: number) => (model.tiles.find((tile) => tile.n === n)?.chips || []).map((chip) => chip.text);
    assert.ok(chips(2).some((t) => /consent/i.test(t)), "photo / data consent chip");
    assert.ok(chips(4).includes("Confidence: Directly measured"));
    const resources = model.tiles.find((tile) => tile.n === 5);
    assert.match(String(resources?.text), /In-kind resources: 20 items · Books/);
    assert.equal(resources?.hasContent, true);
    assert.ok(chips(9).includes("Follow-up planned · 2027-02-01"));
});

test("flashcard team-hours: an approved-only stored metric lower than the logged hours does not win", () => {
    const logs = Array.from({ length: 20 }, (_, i) => ({ id: `l${i}`, date: "2026-10-16", hours: 4, approval_status: i < 12 ? "approved" : "pending" }));
    const tile = (stored: number) =>
        buildImpactPackageModel({
            project_id: "p1",
            required_hours: 16,
            section1: { participation_type: "individual", attendance_logs: logs, metrics: { total_verified_hours: stored } },
        } as never).metrics.find((m) => m.label === "team-hours logged")?.value;
    assert.match(String(tile(48)), /^80\b/, "48 approved-only vs 80 logged → 80");
    assert.match(String(tile(96)), /^96\b/, "a higher stored count is kept");
    assert.match(String(tile(0)), /^80\b/);
});
