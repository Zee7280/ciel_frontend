// CIEL PK Project & Report Centre (admin Community Service → Community Service Projects): the eight
// report statuses plus In approval / Live progress, the query the page sends (the server filters,
// counts, sorts and pages), status-specific filters only with their tab, chips, card wording, CSV
// and the saved view.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rc = await import(path.join(root, "src/utils/reportCentre.ts"));
const read = (p) => readFileSync(path.join(root, p), "utf8");

const TODAY = "2026-12-12";

function row(over = {}) {
    return {
        key: "report:r1",
        project_id: "p1",
        opportunity_code: "CS-2026-AB12",
        report_id: "r1",
        report_code: "CIEL-CUI-2026-0001",
        title: "Clean Water Drive",
        category: "Structured CE",
        institution: "COMSATS University Islamabad",
        department: "Computer Science",
        program: "BS Computer Science",
        instructor: "Dr. Ayesha Khan",
        partner: "Green Pakistan Foundation",
        creator_type: "student",
        owner_name: "Ali Raza",
        owner_email: "ali@example.test",
        owner_whatsapp: null,
        owner_role: "team_lead",
        work_types: ["Community Service"],
        sdgs: ["6"],
        sdg_target: "6.1",
        city: "Islamabad",
        mode: "On site",
        visibility: "restricted",
        required_hours: 16,
        team_size: 2,
        members: [
            { name: "Ali", logged_hours: 16, approved_hours: 16, pending_sessions: 0, sessions: 2 },
            { name: "Sara", logged_hours: 16, approved_hours: 8, pending_sessions: 1, sessions: 2 },
        ],
        sections_complete: 4,
        sections_total: 10,
        progress_pct: 40,
        incomplete_sections: ["Outcomes", "Resources", "Partnerships", "Evidence"],
        status: "in_progress",
        raw_status: "draft",
        admin_feedback: null,
        close_reason: null,
        published_at: "2026-11-01T05:00:00.000Z",
        start_date: "2026-11-05",
        end_date: "2026-11-30",
        report_deadline: "2027-01-29",
        last_activity_at: "2026-12-10T06:00:00.000Z",
        submitted_at: null,
        returned_at: null,
        verified_at: null,
        closed_at: null,
        payment: "not_applicable",
        cii_score: null,
        cii_badge: null,
        certificate_code: null,
        follow_up_due: null,
        follow_up: "not_scheduled",
        resources: ["not_declared"],
        last_reminder_at: null,
        ...over,
    };
}

test("eight report statuses with the spec definitions, then In approval and Live progress", () => {
    assert.deepEqual(
        rc.REPORT_CENTRE_TABS.map((t) => t.id),
        ["all", "not_started", "in_progress", "ready", "under_review", "action_required", "verified", "closed"],
    );
    assert.deepEqual(
        rc.REPORT_CENTRE_TABS.map((t) => t.label),
        ["All projects", "Not started", "In progress", "Ready to submit", "Under review", "Action required", "Verified", "Closed / archived"],
    );
    for (const t of rc.REPORT_CENTRE_TABS) assert.ok(t.hint.length > 30, t.id);
    assert.match(rc.REPORT_CENTRE_TABS[0].hint, /One row per project\/report instance\./);
    // A closed listing nobody reported on has no recorded reason; a closed report keeps its reason.
    assert.match(rc.REPORT_CENTRE_TABS.at(-1).hint, /no reason recorded/);
    const centre = read("src/components/ciel/community-service/ReportCentre.tsx");
    assert.match(centre, /\{ id: "approval", label: "In approval", count: approvalCount \}/);
    assert.match(centre, /\{ id: "tracking", label: "Live progress" \}/);
});

test("?tab= values: today's ids, the old Projects tabs, and All projects by default", () => {
    assert.equal(rc.parseProjectsTab(""), "all");
    assert.equal(rc.parseProjectsTab("approval"), "approval");
    assert.equal(rc.parseProjectsTab("tracking"), "tracking");
    assert.equal(rc.parseProjectsTab("progress"), "in_progress");
    assert.equal(rc.parseProjectsTab("active"), "under_review");
    assert.equal(rc.parseProjectsTab("Verified"), "verified");
    assert.equal(rc.parseProjectsTab("closed"), "closed");
    assert.equal(rc.parseProjectsTab("ready"), "ready");
    assert.equal(rc.parseProjectsTab("nonsense"), "all");
    const page = read("src/app/dashboard/admin/community-service/page.tsx");
    assert.match(page, /const projectTab = parseProjectsTab\(innerTab\);/);
    assert.match(page, /<ReportCentre\s+tab=\{projectTab\}/);
    // The home tile still deep-links to In approval.
    assert.match(page, /\?view=projects&tab=approval/);
});

test("query: names as repeated params, ids as comma lists, status filters only with their tab", () => {
    const filters = {
        ...rc.EMPTY_REPORT_CENTRE_FILTERS,
        q: "  water ",
        institution: ["COMSATS University Islamabad", "Bahria University, Lahore"],
        creator: ["student", "faculty"],
        sdg: ["6", "13"],
        team_size: "1-2",
        progress: "26-50",
        incomplete_section: "Evidence",
        date_field: "end",
        date_from: "2026-11-01",
        attendance: "pending",
        score: "85+",
        badge: ["Changemaker"],
    };
    const p = new URLSearchParams(rc.buildReportCentreQuery("in_progress", filters, { quick: "low", sort: "deadline", page: 2 }));
    assert.equal(p.get("status"), "in_progress");
    assert.equal(p.get("q"), "water");
    assert.deepEqual(p.getAll("institution"), ["COMSATS University Islamabad", "Bahria University, Lahore"]);
    assert.equal(p.get("creator"), "student,faculty");
    assert.equal(p.get("sdg"), "6,13");
    assert.equal(p.get("team_size"), "1-2");
    assert.equal(p.get("progress"), "26-50");
    assert.equal(p.get("incomplete_section"), "Evidence");
    assert.equal(p.get("date_field"), "end");
    assert.equal(p.get("date_from"), "2026-11-01");
    assert.equal(p.get("attendance"), "pending");
    // Verified-tab filters are not sent from In progress.
    assert.equal(p.get("score"), null);
    assert.equal(p.get("badge"), null);
    assert.equal(p.get("quick"), "low");
    assert.equal(p.get("sort"), "deadline");
    assert.equal(p.get("page"), "2");
    const v = new URLSearchParams(rc.buildReportCentreQuery("verified", filters));
    assert.equal(v.get("score"), "85+");
    assert.deepEqual(v.getAll("badge"), ["Changemaker"]);
    assert.equal(v.get("attendance"), null);
    const all = new URLSearchParams(rc.buildReportCentreQuery("all", rc.EMPTY_REPORT_CENTRE_FILTERS, { exportAll: true }));
    assert.equal(all.get("status"), null);
    assert.equal(all.get("export"), "1");
    assert.equal(all.get("page"), null);
    assert.equal(all.get("date_field"), null);
});

test("status-specific filters per tab, as in the spec", () => {
    const keys = (s) => (rc.STATUS_FILTERS[s] ?? []).map((f) => f.label);
    assert.deepEqual(keys("not_started"), ["Project lifecycle", "Attendance recorded", "Days since publication"]);
    assert.deepEqual(keys("in_progress"), ["Inactivity duration", "Attendance status", "Submission blocker"]);
    assert.deepEqual(keys("ready"), ["Payment status"]);
    assert.deepEqual(keys("under_review"), ["Review duration", "Payment status"]);
    assert.deepEqual(keys("action_required"), ["Days awaiting correction"]);
    assert.deepEqual(keys("verified"), ["CII badge", "CII score", "Certificate status", "Follow-up status"]);
    assert.deepEqual(keys("closed"), []);
    const cleared = rc.withoutStatusFilters({ ...rc.EMPTY_REPORT_CENTRE_FILTERS, idle: "7", badge: ["x"], city: ["Lahore"] });
    assert.equal(cleared.idle, "");
    assert.deepEqual(cleared.badge, []);
    assert.deepEqual(cleared.city, ["Lahore"]);
});

test("fourteen smart monitoring alerts and four sorts", () => {
    assert.equal(rc.REPORT_CENTRE_QUICK_FILTERS.length, 14);
    assert.deepEqual(
        rc.REPORT_CENTRE_SORTS.map((s) => s.label),
        ["Recent activity", "Oldest activity", "Nearest deadline", "Lowest completion"],
    );
    assert.equal(rc.REPORT_SECTION_NAMES.length, 10);
});

test("chips name each value and remove only that one", () => {
    const filters = { ...rc.EMPTY_REPORT_CENTRE_FILTERS, creator: ["ciel"], city: ["Lahore", "Karachi"], idle: "14" };
    const chips = rc.reportCentreChips("action_required", filters);
    assert.deepEqual(
        chips.map((c) => c.label),
        ["Creator: CIEL PK", "City: Lahore", "City: Karachi", "Days awaiting correction: 14+ days"],
    );
    const next = rc.removeReportCentreChip(filters, chips[1]);
    assert.deepEqual(next.city, ["Karachi"]);
    assert.deepEqual(rc.reportCentreChips("verified", filters).map((c) => c.label), ["Creator: CIEL PK", "City: Lahore", "City: Karachi"]);
});

test("card windows and outcome text follow the report window", () => {
    assert.deepEqual(rc.windowLabels(row(), TODAY), { attendance: "Clock-in closed", report: "48 days left to report", tone: "grace" });
    assert.equal(rc.windowLabels(row({ report_deadline: "2026-12-01" }), TODAY).report, "Overdue · contact CIEL");
    assert.equal(rc.windowLabels(row({ start_date: "2027-01-01", end_date: "2027-01-10" }), TODAY).attendance, "Not yet open");
    assert.equal(rc.windowLabels(row({ status: "under_review" }), TODAY).report, "Submitted · under review");
    assert.equal(rc.hoursMetCount(row()), 1);
    assert.deepEqual(rc.cardOutcome(row(), TODAY), {
        title: "Outstanding requirements",
        text: "Outcomes, Resources, Partnerships · Verified hours incomplete",
    });
    assert.equal(rc.cardOutcome(row({ status: "ready" }), TODAY).text, "Formally submit report");
    assert.equal(rc.cardOutcome(row({ status: "verified", cii_score: 82, cii_badge: "Changemaker" }), TODAY).text, "CII 82 · Changemaker");
    assert.match(rc.cardOutcome(row({ status: "closed", report_id: null }), TODAY).text, /no reason recorded/);
    assert.equal(rc.cardOutcome(row({ status: "closed", close_reason: "Duplicate report" }), TODAY).text, "Duplicate report");
    assert.equal(rc.reportCentreHref(row()), "/dashboard/admin/reports/verify/r1");
    assert.equal(rc.reportCentreHref(row({ report_id: null })), "/opportunities/p1");
});

test("CSV has one line per row and neutralises formula cells", () => {
    const csv = rc.reportCentreCsv([row({ title: '=HYPERLINK("x")', partner: "Green, Clean" })]).split("\n");
    assert.equal(csv.length, 2);
    assert.equal(csv[0].split(",")[0], "Opportunity code");
    assert.match(csv[1], /"'=HYPERLINK\(""x""\)"/);
    assert.match(csv[1], /"Green, Clean"/);
    assert.match(csv[1], /In progress/);
});

test("saved view: unknown keys dropped, bad JSON ignored", () => {
    assert.equal(rc.parseSavedView("not json"), null);
    const view = rc.parseSavedView(
        JSON.stringify({ tab: "progress", filters: { city: ["Lahore", 5], q: "x", evil: "y" }, quick: "overdue", sort: "bogus", layout: "table" }),
    );
    assert.equal(view.tab, "in_progress");
    assert.deepEqual(view.filters.city, ["Lahore"]);
    assert.equal(view.filters.q, "x");
    assert.equal("evil" in view.filters, false);
    assert.equal(view.quick, "overdue");
    assert.equal(view.sort, "recent");
    assert.equal(view.layout, "table");
    assert.equal(rc.parseSavedView(JSON.stringify({ tab: "approval" })).tab, "all");
});

test("the page reminds through the existing tracking route; MultiSelectFilter is shared", () => {
    const centre = read("src/components/ciel/community-service/ReportCentre.tsx");
    assert.match(centre, /const API = "\/api\/v1\/admin\/community-service\/report-centre";/);
    assert.match(centre, /postRemindNow\("admin", target\.projectId, target\.email\)/);
    assert.match(centre, /Bulk reminder/);
    assert.match(centre, /Select all matching/);
    assert.match(centre, /Export CSV/);
    assert.match(centre, /Save view/);
    assert.match(read("src/app/dashboard/admin/approvals/page.tsx"), /import MultiSelectFilter from "@\/components\/admin\/MultiSelectFilter";/);
});
