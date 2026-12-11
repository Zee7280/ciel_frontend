// CIEL PK Opportunity Control Centre (admin approvals → Opportunity Requests): tabs, filters and the
// query string the page sends; the server filters, counts, sorts and pages. Plus the card modes for
// drafts / closed rows and the creator reminders by stage.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cc = await import(path.join(root, "src/utils/adminControlCentre.ts"));
const wa = await import(path.join(root, "src/utils/cielWhatsappTemplates.ts"));
const read = (p) => readFileSync(path.join(root, p), "utf8");

test("ten tabs, each with its definition; All Pending is the three pending queues", () => {
    assert.deepEqual(
        cc.CONTROL_TABS.map((t) => t.id),
        ["all", "draft", "pending_faculty", "pending_partner", "pending_admin", "pending", "revision", "published", "closed", "rejected"],
    );
    for (const tab of cc.CONTROL_TABS) assert.ok(tab.hint.length > 20, tab.id);
    assert.match(cc.CONTROL_TABS.find((t) => t.id === "draft").hint, /Saved but not submitted; visible to CIEL PK for oversight only\./);
    assert.match(cc.CONTROL_TABS.find((t) => t.id === "pending").hint, /Drafts and returned records are not included\./);
    assert.deepEqual(cc.PENDING_BUCKETS, ["pending_faculty", "pending_partner", "pending_admin"]);
});

test("?tab= values: today's ids, the old names, and registrations left alone", () => {
    assert.equal(cc.parseControlTabParam("drafts"), "draft");
    assert.equal(cc.parseControlTabParam("approved"), "published");
    assert.equal(cc.parseControlTabParam("ciel"), "pending_admin");
    assert.equal(cc.parseControlTabParam("Pending"), "pending");
    assert.equal(cc.parseControlTabParam("closed"), "closed");
    assert.equal(cc.parseControlTabParam("registrations"), null);
    assert.equal(cc.parseControlTabParam(""), null);
});

test("query string: defaults only, then every filter, empty ones left out", () => {
    const base = { tab: "pending", filters: cc.EMPTY_CONTROL_FILTERS, sort: "newest", page: 1, pageSize: 10 };
    assert.equal(cc.buildControlCentreQuery(base), "tab=pending&sort=newest&page=1&page_size=10");

    const qs = new URLSearchParams(
        cc.buildControlCentreQuery({
            ...base,
            tab: "all",
            sort: "waiting",
            page: 3,
            search: "  CS-2026 ",
            focus: "bb22bf41-998c-4e5c-94f9-80779aeb3720",
            filters: {
                ...cc.EMPTY_CONTROL_FILTERS,
                creators: ["student", "faculty"],
                category: "Community Service",
                sdgs: ["4", "13"],
                sdgTarget: "4.6",
                cities: ["Islamabad", "Lahore"],
                faculty: "Ayesha",
                partner: "without",
                mode: "On site",
                visibility: "public",
                hoursMin: "10",
                hoursMax: "abc",
                teamMin: "",
                teamMax: "6",
                dateField: "faculty_approved",
                dateFrom: "2026-12-01",
                dateTo: "",
            },
        }),
    );
    assert.deepEqual(Object.fromEntries(qs), {
        tab: "all",
        sort: "waiting",
        page: "3",
        page_size: "10",
        q: "CS-2026",
        category: "Community Service",
        sdg: "4,13",
        sdg_target: "4.6",
        city: "Islamabad,Lahore",
        faculty: "Ayesha",
        mode: "On site",
        visibility: "public",
        focus: "bb22bf41-998c-4e5c-94f9-80779aeb3720",
        creator: "student,faculty",
        partner: "without",
        hours_min: "10",
        team_max: "6",
        date_field: "faculty_approved",
        date_from: "2026-12-01",
    });
});

test("quick date ranges use the local calendar", () => {
    const today = new Date(2026, 11, 11); // 11 Dec 2026
    assert.deepEqual(cc.quickDateRange("today", today), { from: "2026-12-11", to: "2026-12-11" });
    assert.deepEqual(cc.quickDateRange("7d", today), { from: "2026-12-05", to: "2026-12-11" });
    assert.deepEqual(cc.quickDateRange("30d", today), { from: "2026-11-12", to: "2026-12-11" });
    assert.deepEqual(cc.quickDateRange("this_month", today), { from: "2026-12-01", to: "2026-12-31" });
    assert.deepEqual(cc.quickDateRange("last_month", today), { from: "2026-11-01", to: "2026-11-30" });
    assert.deepEqual(cc.quickDateRange("last_month", new Date(2027, 0, 5)), { from: "2026-12-01", to: "2026-12-31" });
    assert.deepEqual(cc.quickDateRange("this_year", today), { from: "2026-01-01", to: "2026-12-31" });
    assert.deepEqual(cc.quickDateRange("any", today), { from: "", to: "" });
});

test("one chip per filter in use; removing a chip clears just that filter", () => {
    const f = {
        ...cc.EMPTY_CONTROL_FILTERS,
        creators: ["faculty"],
        sdgs: ["4"],
        sdgTarget: "4.6",
        hoursMin: "10",
        hoursMax: "20",
        teamMax: "5",
        dateField: "returned",
        dateFrom: "2026-12-01",
    };
    const chips = cc.activeFilterChips(f, (id) => (id === "4" ? "Quality Education" : ""));
    assert.deepEqual(
        chips.map((c) => c.label),
        ["Creator: Faculty", "SDG 4 · Quality Education", "Target 4.6", "Hours: 10–20 hours", "Team size: ≤ 5 students", "Returned-for-revision date: from 2026-12-01"],
    );
    assert.deepEqual(cc.activeFilterChips(cc.EMPTY_CONTROL_FILTERS), []);
    const noSdg = cc.clearFilterChip(f, "sdgs");
    assert.deepEqual(noSdg.sdgs, []);
    assert.equal(noSdg.sdgTarget, "", "a target without its SDG goes too");
    assert.deepEqual([cc.clearFilterChip(f, "hours").hoursMin, cc.clearFilterChip(f, "hours").hoursMax], ["", ""]);
    assert.deepEqual(cc.clearFilterChip(f, "creators").creators, []);
    assert.equal(cc.clearFilterChip(f, "dates").dateFrom, "");
});

test("creator, SDG and city are multi-selects", () => {
    const f = {
        ...cc.EMPTY_CONTROL_FILTERS,
        creators: ["student", "organization"],
        sdgs: ["13", "4"],
        sdgTarget: "4.6",
        cities: ["Islamabad", "Lahore"],
    };
    assert.deepEqual(
        cc.activeFilterChips(f).map((c) => c.label),
        ["Creator: Student, Partner / NGO / organization", "SDGs: 4, 13", "Target 4.6", "City: Islamabad, Lahore"],
    );
    assert.ok(!cc.CONTROL_CREATORS.some((c) => c.id === "all"), "no ticks means all creators");
    assert.deepEqual(cc.sdgTargetsFor(["4.6", "13.1", "1.2"], ["4", "13"]), ["4.6", "13.1"]);
    assert.deepEqual(cc.sdgTargetsFor(["4.6", "13.1"], []), ["4.6", "13.1"]);
    assert.deepEqual(cc.withSdgs(f, ["4"]), { sdgs: ["4"], sdgTarget: "4.6" });
    assert.deepEqual(cc.withSdgs(f, ["13"]), { sdgs: ["13"], sdgTarget: "" }, "target 4.6 goes when SDG 4 is unticked");
    const page = readFileSync(new URL("../src/app/dashboard/admin/approvals/page.tsx", import.meta.url), "utf8");
    for (const label of ["Creator", "SDG", "City"]) {
        assert.match(page, new RegExp(`<MultiSelectFilter<[A-Za-z]+>\\s*label="${label}"`), `${label} is a multi-select`);
    }
});

test("institution and department are multi-selects sent one param per name", () => {
    const f = {
        ...cc.EMPTY_CONTROL_FILTERS,
        institutions: ["University of Engineering & Technology, Lahore", "COMSATS University Islamabad"],
        departments: ["Computer Science"],
    };
    const qs = new URLSearchParams(cc.buildControlCentreQuery({ tab: "all", sort: "newest", page: 1, pageSize: 10, filters: f }));
    assert.deepEqual(qs.getAll("institution"), ["University of Engineering & Technology, Lahore", "COMSATS University Islamabad"]);
    assert.deepEqual(qs.getAll("department"), ["Computer Science"]);
    assert.deepEqual(
        cc.activeFilterChips(f).map((c) => c.label),
        ["Institution: University of Engineering & Technology, Lahore; COMSATS University Islamabad", "Department: Computer Science"],
    );
    assert.deepEqual(cc.clearFilterChip(f, "institutions").institutions, []);
    assert.deepEqual(cc.EMPTY_CONTROL_FACETS.institutions, []);
    const page = readFileSync(new URL("../src/app/dashboard/admin/approvals/page.tsx", import.meta.url), "utf8");
    for (const label of ["Institution", "Department"]) {
        assert.match(page, new RegExp(`<MultiSelectFilter<string>\\s*label="${label}"`), `${label} is a multi-select`);
    }
});

test("card mode follows the server's lifecycle bucket", () => {
    assert.equal(cc.readLifecycleBucket({ lifecycle_bucket: "closed" }), "closed");
    assert.equal(cc.readLifecycleBucket({ lifecycle_bucket: "nonsense" }), "other");
    assert.equal(cc.readLifecycleBucket(null), "other");
    assert.equal(cc.cardModeForBucket("draft"), "draft");
    assert.equal(cc.cardModeForBucket("closed"), "closed");
    assert.equal(cc.cardModeForBucket("revision"), "revision");
    assert.equal(cc.cardModeForBucket("pending_partner"), "pending");
    assert.equal(cc.cardModeForBucket("published"), "decided");
    assert.equal(cc.cardModeForBucket("rejected"), "decided");
});

test("revision reminder: who returned it, why, and what to do", () => {
    const text = wa.revisionOpportunityReminderWhatsappText({
        studentName: "Sara Ahmed",
        projectTitle: "Food Bank Volunteering",
        code: "CS-2026-C920",
        returnedBy: "your faculty member",
        reason: "Add a weekly schedule.",
    });
    assert.ok(text.startsWith("Dear Sara Ahmed,\n\nYour opportunity “Food Bank Volunteering” has been returned for revision by your faculty member on CIEL PK."));
    assert.match(text, /🆔 Opportunity ID: CS-2026-C920/);
    assert.match(text, /📝 Requested changes: Add a weekly schedule\./);
    assert.match(text, /▪️ Resubmit it so the approval process can continue\./);
    assert.ok(text.endsWith("Team CIEL PK\n🌐 cielpk.com"));
    const bare = wa.revisionOpportunityReminderWhatsappText({});
    assert.ok(bare.startsWith("Dear Student,\n\nYour opportunity has been returned for revision on CIEL PK."));
    assert.ok(!bare.includes("undefined") && !bare.includes("🆔") && !bare.includes("📝"));
});

test("the page asks the server for one page of one tab, with no 500-row cap or client filtering", () => {
    const page = read("src/app/dashboard/admin/approvals/page.tsx");
    assert.match(page, /authenticatedFetch\(`\/api\/v1\/admin\/opportunities\/control-centre\?\$\{qs\}`/);
    assert.doesNotMatch(page, /QUEUE_LIMIT/);
    assert.doesNotMatch(page, /approval-queue/);
    assert.match(page, /mode: cardModeForBucket\(bucket\),/);
    assert.match(page, /currentPage=\{controlPage\}\s*totalPages=\{controlTotalPages\}\s*onPageChange=\{setControlPage\}\s*totalItems=\{controlTotal\}/);
    // A `?tab=drafts` (or any control tab) link opens the Opportunity Requests tab, not registrations.
    assert.match(page, /if \(requestedTab \|\| opportunityId\) setActiveTab\("projects"\);/);
    // Drafts get the draft reminder; published / closed / rejected get none.
    assert.match(page, /if \(bucket === "published" \|\| bucket === "closed" \|\| bucket === "rejected"\) return "";/);
    assert.match(page, /return draftOpportunityReminderWhatsappText\(\{ studentName, projectTitle: title \}\);/);
    // The BFF needs its own route: admin/opportunities/[id] would take "control-centre" as an id.
    const route = path.join(root, "src/app/api/v1/admin/opportunities/control-centre/route.ts");
    assert.ok(existsSync(route));
    assert.match(readFileSync(route, "utf8"), /proxyToNest\(req, "admin\/opportunities\/control-centre"/);
});

test("approval card: a draft locks every reviewer; a closed listing says Closed", () => {
    const card = read("src/components/ciel/community-service/OpportunityApprovalCard.tsx");
    assert.match(card, /export type ApprovalCardMode = "pending" \| "revision" \| "decided" \| "waiting" \| "draft" \| "closed";/);
    assert.match(card, /const isDraft = lower\(row\.status\) === "draft" \|\| mode === "draft";/);
    assert.match(card, /if \(isDraft\) cursor\.value = true;/);
    assert.match(card, /statusTitle = "Draft — not submitted";/);
    assert.match(card, /statusTitle = "Closed";/);
});

test("category, mode and visibility list every form choice, plus anything else found in the data", () => {
    assert.deepEqual(cc.mergeFilterOptions(cc.CONTROL_MODE_OPTIONS, ["On site"], cc.modeKey), ["On site", "Remote", "Hybrid"]);
    assert.deepEqual(cc.mergeFilterOptions(cc.CONTROL_MODE_OPTIONS, ["onsite", "on-site", "Field trip"], cc.modeKey), ["On site", "Remote", "Hybrid", "Field trip"]);
    assert.deepEqual(cc.mergeFilterOptions(cc.CONTROL_VISIBILITY_OPTIONS, ["restricted"]), ["public", "restricted"]);
    const categories = cc.mergeFilterOptions(cc.CONTROL_CATEGORY_OPTIONS, ["community service", "Tree Census"]);
    assert.equal(categories.length, cc.CONTROL_CATEGORY_OPTIONS.length + 1);
    assert.equal(categories.at(-1), "Tree Census");
    const page = read("src/app/dashboard/admin/approvals/page.tsx");
    assert.match(page, /const modeOptions = mergeFilterOptions\(CONTROL_MODE_OPTIONS, controlFacets\.modes, modeKey\);/);
    assert.match(page, /\{modeOptions\.map\(\(m\) => \(/);
    assert.match(page, /\{categoryOptions\.map\(\(c\) => \(/);
    assert.match(page, /\{visibilityOptions\.map\(\(v\) => \(/);
});

test("headline cards and the Control Centre's own search box", () => {
    assert.deepEqual(
        cc.CONTROL_KPIS.map((k) => k.label),
        ["All opportunities", "Drafts", "Pending approvals", "Overdue approvals", "Institutions"],
    );
    assert.deepEqual(cc.CONTROL_KPIS.map((k) => k.tab ?? null), ["all", "draft", "pending", null, null]);
    const page = read("src/app/dashboard/admin/approvals/page.tsx");
    assert.match(page, /if \(data\?\.kpis\) setControlKpis\(data\.kpis as ControlKpis\);/);
    assert.match(page, /Within global filters/);
    assert.match(page, /placeholder="Search opportunity ID, title, creator, faculty, institution or partner…"/);
    // The header search box is for registrations only now.
    assert.match(page, /\{activeTab === "registrations" \? \(\s*<div className="relative w-full md:w-72">/);
    // The activity-type filter carries the spec's name.
    assert.match(page, /Community work type\s*<select/);
});

test("opportunity category: the spec's four choices, sent as one list; other modules get a link", () => {
    assert.deepEqual(
        cc.CONTROL_OPPORTUNITY_CATEGORIES.map((c) => c.label),
        ["Coursework", "FYP", "Quick Community Impact", "Structured CE"],
    );
    const qs = new URLSearchParams(
        cc.buildControlCentreQuery({
            tab: "all",
            sort: "newest",
            page: 1,
            pageSize: 10,
            filters: { ...cc.EMPTY_CONTROL_FILTERS, opportunityCategories: ["coursework", "structured_ce"] },
        }),
    );
    assert.equal(qs.get("opportunity_category"), "coursework,structured_ce");
    const f = { ...cc.EMPTY_CONTROL_FILTERS, opportunityCategories: ["fyp", "quick_impact"] };
    assert.deepEqual(cc.activeFilterChips(f).map((c) => c.label), ["Category: FYP, Quick Community Impact"]);
    assert.deepEqual(cc.clearFilterChip(f, "opportunityCategories").opportunityCategories, []);
    assert.deepEqual(
        cc.categoriesOutsideList(["structured_ce", "fyp"]).map((c) => c.href),
        ["/dashboard/admin/path-submissions?tab=fyp-thesis"],
    );
    const page = read("src/app/dashboard/admin/approvals/page.tsx");
    assert.match(page, /<MultiSelectFilter<OpportunityCategory>\s*label="Opportunity category"/);
    assert.match(page, /data-control-category-note/);
});

test("the date filter is one box: which date, then the period", () => {
    assert.equal(cc.CONTROL_DATE_FIELDS[0].label, "Created date");
    assert.ok(cc.CONTROL_DATE_FIELDS.every((d) => d.label.endsWith(" date")));
    const page = read("src/app/dashboard/admin/approvals/page.tsx");
    assert.match(page, /<legend[^>]*>Date filter<\/legend>/);
    assert.match(page, /Which date\s*<select/);
    assert.match(page, /Period\s*<select/);
    assert.doesNotMatch(page, /^\s*Range\s*$/m);
});
