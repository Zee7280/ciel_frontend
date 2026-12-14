// University → Community Service → Faculty Allocation & Monitoring Access: tabs, counts,
// filters, activity log and the CSV access register.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const f = await import(path.join(root, "src/utils/facultyAllocation.ts"));
const read = (p) => readFileSync(path.join(root, p), "utf8");

const row = (over) => ({
    id: over.id,
    faculty_user_id: over.faculty_user_id ?? `u-${over.id}`,
    faculty_name: over.faculty_name ?? `Faculty ${over.id}`,
    faculty_email: over.faculty_email ?? `${over.id}@bnu.edu.pk`,
    role: over.role ?? "head_of_department",
    role_label: (over.role ?? "head_of_department") === "head_of_department" ? "Head of Department" : "University Monitor",
    department: over.department ?? "School of Management Sciences",
    scope: over.scope ?? over.department ?? "School of Management Sciences",
    status: over.status ?? "pending",
    expires_on: over.expires_on ?? null,
    reason: over.reason ?? null,
    created_at: over.created_at ?? "2026-12-10T09:00:00Z",
    history: over.history ?? [],
    ...over,
});

const rows = [
    row({ id: "a", status: "active" }),
    row({ id: "b", role: "university_monitor", department: null, scope: "All departments", status: "active" }),
    row({ id: "c", status: "pending", department: "School of Education", scope: "School of Education" }),
    row({ id: "d", status: "revoked" }),
    row({ id: "e", status: "expired", role: "university_monitor", department: null, scope: "All departments" }),
];

test("tabs and their counts follow the design", () => {
    assert.deepEqual(
        f.ALLOCATION_TABS.map((t) => t.label),
        ["All Allocations", "Awaiting Acceptance", "Department Heads", "University Monitors", "Revoked / Expired", "Publishing authority"],
    );
    assert.deepEqual(f.allocationTabCounts(rows), { all: 5, awaiting: 1, heads: 1, monitors: 1, revoked: 2 });
    const ids = (tab) => rows.filter((r) => f.inAllocationTab(r, tab)).map((r) => r.id);
    assert.deepEqual(ids("heads"), ["a"]);
    assert.deepEqual(ids("monitors"), ["b"]);
    assert.deepEqual(ids("awaiting"), ["c"]);
    assert.deepEqual(ids("revoked"), ["d", "e"]);
    assert.deepEqual(ids("publishing"), []);
});

test("older publishing links still open the publishing-authority tab", () => {
    for (const old of ["requested", "authorized", "history"]) assert.equal(f.parseAllocationTab(old), "publishing");
    assert.equal(f.parseAllocationTab("heads"), "heads");
    assert.equal(f.parseAllocationTab(""), "all");
    assert.equal(f.parseAllocationTab("bogus"), "all");
});

test("search, department and role filters", () => {
    const ids = (filters) => rows.filter((r) => f.matchesAllocationFilters(r, { ...f.EMPTY_ALLOCATION_FILTERS, ...filters })).map((r) => r.id);
    assert.deepEqual(ids({}), ["a", "b", "c", "d", "e"]);
    assert.deepEqual(ids({ search: "C@BNU" }), ["c"]);
    assert.deepEqual(ids({ search: "faculty b" }), ["b"]);
    assert.deepEqual(ids({ department: "School of Education" }), ["c"]);
    assert.deepEqual(ids({ department: "All departments" }), ["b", "e"]);
    assert.deepEqual(ids({ role: "university_monitor" }), ["b", "e"]);
    assert.deepEqual(f.allocationScopeOptions(rows), ["School of Education", "School of Management Sciences", "All departments"]);
});

test("activity log lists every change, newest first", () => {
    const log = f.allocationActivity([
        row({
            id: "x",
            faculty_name: "Dr. Sana",
            history: [
                { at: "2026-12-10T09:00:00Z", action: "created", by: "BNU Admin", note: "Department oversight" },
                { at: "2026-12-12T09:00:00Z", action: "revoked", by: "BNU Admin", note: "Term ended" },
            ],
        }),
    ]);
    assert.deepEqual(
        log.map((l) => l.title),
        ["Monitoring access revoked", "Invitation created"],
    );
    assert.match(log[0].detail, /Dr\. Sana · Head of Department · School of Management Sciences · by BNU Admin · “Term ended”/);
});

test("CSV access register: header, a row, and formula cells defused", () => {
    const csv = f.allocationRegisterCsv([rows[0], row({ id: "z", faculty_name: "=HYPERLINK(1)", expires_on: "2027-06-30" })]).split("\n");
    assert.equal(csv[0], f.ALLOCATION_CSV_HEADER.join(","));
    assert.match(csv[1], /^Faculty a,a@bnu\.edu\.pk,Head of Department,School of Management Sciences,Active,2026-12-10,,/);
    assert.match(csv[2], /^"'=HYPERLINK\(1\)",/);
    assert.match(csv[2], /,2027-06-30,/);
});

test("the university hub renders the allocation page and keeps the publishing authority", () => {
    const hub = read("src/app/dashboard/partner/community-service/UniversityCommunityServiceHub.tsx");
    assert.match(hub, /<UniversityFacultyAllocation\s/);
    assert.match(hub, /title="Publishing authority"/);
    assert.match(hub, /authoriseFacultyEmail\(/);
    const page = read("src/components/ciel/community-service/UniversityFacultyAllocation.tsx");
    for (const label of [
        "Faculty Allocation &amp; Monitoring Access",
        "University-controlled access",
        "Manage allocations",
        "Export access register",
        "Faculty login · role switcher preview",
        "Permission boundaries",
        "Allocation activity log",
        "Allocate faculty",
    ]) {
        assert.ok(page.includes(label), label);
    }
    assert.ok(page.includes("/api/v1/partners/community-service/faculty-allocations"));
    assert.doesNotMatch(page, /Sample Faculty/, "no prototype sample data");
});
