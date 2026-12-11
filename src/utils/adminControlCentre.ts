/**
 * CIEL PK Opportunity Control Centre (admin approvals page, "Opportunity Requests"): tabs,
 * filters and the query string for `GET /api/v1/admin/opportunities/control-centre`. The server
 * does the filtering, counting, sorting and paging; this module only describes and encodes them.
 * No imports, so `node --test` can load it directly.
 */

export type ControlTab =
    | "all"
    | "draft"
    | "pending_faculty"
    | "pending_partner"
    | "pending_admin"
    | "pending"
    | "revision"
    | "published"
    | "closed"
    | "rejected";

/** Where one opportunity sits (`lifecycle_bucket` on each row). */
export type LifecycleBucket = Exclude<ControlTab, "all" | "pending"> | "other";

export const CONTROL_TABS: { id: ControlTab; label: string; hint: string }[] = [
    { id: "all", label: "All", hint: "Every opportunity on CIEL PK, whatever its status." },
    { id: "draft", label: "Drafts", hint: "Saved but not submitted; visible to CIEL PK for oversight only." },
    { id: "pending_faculty", label: "Pending Faculty", hint: "Submitted and waiting for the faculty member's approval." },
    {
        id: "pending_partner",
        label: "Pending Partner",
        hint: "Waiting for the partner organization's approval, or the executing organization's portal confirmation.",
    },
    { id: "pending_admin", label: "Pending CIEL PK", hint: "Faculty and partner steps are done; waiting for CIEL PK final approval." },
    {
        id: "pending",
        label: "All Pending",
        hint: "Pending Faculty + Pending Partner + Pending CIEL PK. Drafts and returned records are not included.",
    },
    { id: "revision", label: "Action Required", hint: "Formally returned to the creator for correction; waiting for resubmission." },
    { id: "published", label: "Published", hint: "Approved by CIEL PK and listed, including hidden or expired listings." },
    { id: "closed", label: "Closed", hint: "Published, then closed by CIEL PK. The approval record is kept." },
    { id: "rejected", label: "Rejected", hint: "Permanently rejected by faculty, the partner or CIEL PK." },
];

export const PENDING_BUCKETS: LifecycleBucket[] = ["pending_faculty", "pending_partner", "pending_admin"];

const TAB_IDS = CONTROL_TABS.map((t) => t.id) as string[];

/** Old `?tab=` values the page and e-mails used, mapped to today's tabs. */
const TAB_ALIASES: Record<string, ControlTab> = {
    drafts: "draft",
    faculty: "pending_faculty",
    partner: "pending_partner",
    ciel: "pending_admin",
    action: "revision",
    action_required: "revision",
    approved: "published",
    live: "published",
};

/** A `?tab=` (or `?queue=`) value as a control tab, or null when it is not one (e.g. `registrations`). */
export function parseControlTabParam(raw: string | null | undefined): ControlTab | null {
    const value = String(raw ?? "")
        .trim()
        .toLowerCase();
    if (!value) return null;
    if (TAB_IDS.includes(value)) return value as ControlTab;
    return TAB_ALIASES[value] ?? null;
}

export type ControlSort = "newest" | "oldest" | "waiting" | "updated" | "start" | "title";

export const CONTROL_SORTS: { id: ControlSort; label: string }[] = [
    { id: "newest", label: "Newest created" },
    { id: "oldest", label: "Oldest created" },
    { id: "waiting", label: "Longest waiting" },
    { id: "updated", label: "Recently updated" },
    { id: "start", label: "Upcoming start date" },
    { id: "title", label: "Title A → Z" },
];

export type ControlDateField =
    | "created"
    | "updated"
    | "start"
    | "end"
    | "faculty_approved"
    | "partner_approved"
    | "admin_approved"
    | "returned"
    | "rejected";

/** Which date the Date filter's period applies to. */
export const CONTROL_DATE_FIELDS: { id: ControlDateField; label: string }[] = [
    { id: "created", label: "Created date" },
    { id: "updated", label: "Last updated date" },
    { id: "start", label: "Project start date" },
    { id: "end", label: "Project end date" },
    { id: "faculty_approved", label: "Faculty approval date" },
    { id: "partner_approved", label: "Partner approval date" },
    { id: "admin_approved", label: "CIEL PK approval date" },
    { id: "returned", label: "Returned-for-revision date" },
    { id: "rejected", label: "Rejection date" },
];

export type ControlCreator = "student" | "faculty" | "organization" | "ciel";

/** Creator multi-select options; none ticked means all creators. */
export const CONTROL_CREATORS: { id: ControlCreator; label: string }[] = [
    { id: "student", label: "Student" },
    { id: "faculty", label: "Faculty" },
    { id: "organization", label: "Partner / NGO / organization" },
    { id: "ciel", label: "CIEL PK" },
];

export type OpportunityCategory = "coursework" | "fyp" | "quick_impact" | "structured_ce";

/**
 * Spec "Opportunity category". This list holds Structured CE (community service) opportunities
 * only; the other three are separate modules with their own admin pages (`href`).
 */
export const CONTROL_OPPORTUNITY_CATEGORIES: { id: OpportunityCategory; label: string; href?: string }[] = [
    { id: "coursework", label: "Coursework", href: "/dashboard/admin/path-submissions?tab=course-project" },
    { id: "fyp", label: "FYP", href: "/dashboard/admin/path-submissions?tab=fyp-thesis" },
    { id: "quick_impact", label: "Quick Community Impact", href: "/dashboard/admin/quick-work" },
    { id: "structured_ce", label: "Structured CE" },
];

/** The chosen categories that live in other modules, so not in this list. */
export function categoriesOutsideList(selected: OpportunityCategory[]) {
    return CONTROL_OPPORTUNITY_CATEGORIES.filter((c) => c.href && selected.includes(c.id));
}

/** Array filters are multi-selects: empty means "all". */
export type ControlFilters = {
    creators: ControlCreator[];
    opportunityCategories: OpportunityCategory[];
    category: string;
    sdgs: string[];
    sdgTarget: string;
    cities: string[];
    institutions: string[];
    departments: string[];
    faculty: string;
    partner: "all" | "with" | "without";
    mode: string;
    visibility: string;
    hoursMin: string;
    hoursMax: string;
    teamMin: string;
    teamMax: string;
    dateField: ControlDateField;
    dateFrom: string;
    dateTo: string;
};

export const EMPTY_CONTROL_FILTERS: ControlFilters = {
    creators: [],
    opportunityCategories: [],
    category: "",
    sdgs: [],
    sdgTarget: "",
    cities: [],
    institutions: [],
    departments: [],
    faculty: "",
    partner: "all",
    mode: "",
    visibility: "",
    hoursMin: "",
    hoursMax: "",
    teamMin: "",
    teamMax: "",
    dateField: "created",
    dateFrom: "",
    dateTo: "",
};

export type ControlFacets = {
    categories: string[];
    cities: string[];
    modes: string[];
    visibilities: string[];
    sdg_targets: string[];
    faculty: string[];
    institutions: string[];
    departments: string[];
};

export const EMPTY_CONTROL_FACETS: ControlFacets = {
    categories: [],
    cities: [],
    modes: [],
    visibilities: [],
    sdg_targets: [],
    faculty: [],
    institutions: [],
    departments: [],
};

export type ControlCounts = Record<ControlTab, number>;

/** Headline cards (within the filters; the tab does not narrow them). */
export type ControlKpis = { all: number; drafts: number; pending: number; overdue: number; institutions: number };

export const CONTROL_KPIS: { id: keyof ControlKpis; label: string; hint: string; tab?: ControlTab }[] = [
    { id: "all", label: "All opportunities", hint: "Every opportunity, including drafts.", tab: "all" },
    { id: "drafts", label: "Drafts", hint: "Saved but not submitted.", tab: "draft" },
    { id: "pending", label: "Pending approvals", hint: "Waiting for faculty, the partner or CIEL PK.", tab: "pending" },
    {
        id: "overdue",
        label: "Overdue approvals",
        hint: "Pending longer than allowed: faculty and partner 5 days, CIEL PK 2 days.",
    },
    { id: "institutions", label: "Institutions", hint: "Distinct universities / colleges / schools behind these opportunities." },
];

/** The create forms' fixed choices (student, faculty and partner forms), so every option shows
 * even before any opportunity uses it. */
export const CONTROL_MODE_OPTIONS = ["On site", "Remote", "Hybrid"] as const;
export const CONTROL_VISIBILITY_OPTIONS = ["public", "restricted"] as const;
export const CONTROL_CATEGORY_OPTIONS = [
    "Community Service",
    "Volunteer Activity",
    "Awareness Campaign",
    "Training / Teaching",
    "Research",
    "Research / Survey Support",
    "Technical Support",
    "Technical / Professional Support",
    "Environmental Action",
    "Corporate CSR",
    "Corporate CSR Activity",
    "Fundraising / Resource Mobilization",
] as const;

/** Same value for the server's mode filter: "On site", "onsite" and "on-site" are one mode. */
export const modeKey = (value: string) => value.toLowerCase().replace(/[^a-z]/g, "");
const plainKey = (value: string) => value.trim().toLowerCase();

/** The fixed choices first, then any other value found in the data (old spellings, custom types). */
export function mergeFilterOptions(
    fixed: readonly string[],
    fromData: readonly string[],
    key: (value: string) => string = plainKey,
): string[] {
    const seen = new Set(fixed.map(key));
    const extra = fromData.filter((value) => {
        const k = key(value);
        if (!value.trim() || seen.has(k)) return false;
        seen.add(k);
        return true;
    });
    return [...fixed, ...extra];
}

const isNonNegativeNumber = (value: string) => value.trim() !== "" && Number.isFinite(Number(value)) && Number(value) >= 0;

/** Query string for the control-centre endpoint; empty filters are left out. */
export function buildControlCentreQuery(input: {
    tab: ControlTab;
    filters: ControlFilters;
    sort: ControlSort;
    search?: string;
    page: number;
    pageSize: number;
    focus?: string;
}): string {
    const f = input.filters;
    const params = new URLSearchParams();
    params.set("tab", input.tab);
    params.set("sort", input.sort);
    params.set("page", String(Math.max(1, Math.trunc(input.page) || 1)));
    params.set("page_size", String(input.pageSize));
    const text: [string, string][] = [
        ["q", input.search ?? ""],
        ["category", f.category],
        ["sdg", f.sdgs.join(",")],
        ["sdg_target", f.sdgTarget],
        ["city", f.cities.join(",")],
        ["faculty", f.faculty],
        ["mode", f.mode],
        ["visibility", f.visibility],
        ["focus", input.focus ?? ""],
    ];
    for (const [key, value] of text) {
        if (value.trim()) params.set(key, value.trim());
    }
    if (f.creators.length > 0) params.set("creator", f.creators.join(","));
    // One param per name: an institution name may itself hold a comma.
    for (const name of f.institutions) params.append("institution", name);
    for (const name of f.departments) params.append("department", name);
    if (f.opportunityCategories.length > 0) params.set("opportunity_category", f.opportunityCategories.join(","));
    if (f.partner !== "all") params.set("partner", f.partner);
    const numbers: [string, string][] = [
        ["hours_min", f.hoursMin],
        ["hours_max", f.hoursMax],
        ["team_min", f.teamMin],
        ["team_max", f.teamMax],
    ];
    for (const [key, value] of numbers) {
        if (isNonNegativeNumber(value)) params.set(key, value.trim());
    }
    if (f.dateFrom || f.dateTo) {
        params.set("date_field", f.dateField);
        if (f.dateFrom) params.set("date_from", f.dateFrom);
        if (f.dateTo) params.set("date_to", f.dateTo);
    }
    return params.toString();
}

export type QuickDateRange = "any" | "today" | "7d" | "30d" | "this_month" | "last_month" | "this_year";

export const QUICK_DATE_RANGES: { id: QuickDateRange; label: string }[] = [
    { id: "any", label: "Any time" },
    { id: "today", label: "Today" },
    { id: "7d", label: "Last 7 days" },
    { id: "30d", label: "Last 30 days" },
    { id: "this_month", label: "This month" },
    { id: "last_month", label: "Last month" },
    { id: "this_year", label: "This year" },
];

function isoDay(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

/** `{from, to}` (YYYY-MM-DD, local calendar) for a quick range; both empty for "any". */
export function quickDateRange(range: QuickDateRange, today: Date = new Date()): { from: string; to: string } {
    const y = today.getFullYear();
    const m = today.getMonth();
    const d = today.getDate();
    switch (range) {
        case "today":
            return { from: isoDay(today), to: isoDay(today) };
        case "7d":
            return { from: isoDay(new Date(y, m, d - 6)), to: isoDay(today) };
        case "30d":
            return { from: isoDay(new Date(y, m, d - 29)), to: isoDay(today) };
        // Whole month / year, so future dates (project start or end) inside it count too.
        case "this_month":
            return { from: isoDay(new Date(y, m, 1)), to: isoDay(new Date(y, m + 1, 0)) };
        case "last_month":
            return { from: isoDay(new Date(y, m - 1, 1)), to: isoDay(new Date(y, m, 0)) };
        case "this_year":
            return { from: isoDay(new Date(y, 0, 1)), to: isoDay(new Date(y, 11, 31)) };
        default:
            return { from: "", to: "" };
    }
}

const sdgOrder = (sdgs: string[]) => [...sdgs].sort((a, b) => Number(a) - Number(b));

/** SDG targets to offer for the chosen SDGs (every target when no SDG is chosen). */
export function sdgTargetsFor(targets: readonly string[], sdgs: readonly string[]): string[] {
    return sdgs.length === 0 ? [...targets] : targets.filter((t) => sdgs.includes(t.split(".")[0]));
}

/** A new SDG choice; a target whose SDG is no longer chosen is dropped with it. */
export function withSdgs(f: ControlFilters, sdgs: string[]): Pick<ControlFilters, "sdgs" | "sdgTarget"> {
    const keepTarget = f.sdgTarget !== "" && sdgs.includes(f.sdgTarget.split(".")[0]);
    return { sdgs, sdgTarget: keepTarget ? f.sdgTarget : "" };
}

export type FilterChip = { key: keyof ControlFilters | "dates" | "hours" | "team"; label: string };

/** One removable chip per filter in use, in the order the filter bar shows them. */
export function activeFilterChips(f: ControlFilters, sdgName?: (id: string) => string): FilterChip[] {
    const chips: FilterChip[] = [];
    if (f.creators.length > 0) {
        const labels = CONTROL_CREATORS.filter((c) => f.creators.includes(c.id)).map((c) => c.label);
        chips.push({ key: "creators", label: `Creator: ${labels.join(", ")}` });
    }
    if (f.opportunityCategories.length > 0) {
        const labels = CONTROL_OPPORTUNITY_CATEGORIES.filter((c) => f.opportunityCategories.includes(c.id)).map((c) => c.label);
        chips.push({ key: "opportunityCategories", label: `Category: ${labels.join(", ")}` });
    }
    if (f.category) chips.push({ key: "category", label: `Work type: ${f.category}` });
    if (f.sdgs.length === 1) {
        const name = sdgName?.(f.sdgs[0]);
        chips.push({ key: "sdgs", label: `SDG ${f.sdgs[0]}${name ? ` · ${name}` : ""}` });
    } else if (f.sdgs.length > 1) {
        chips.push({ key: "sdgs", label: `SDGs: ${sdgOrder(f.sdgs).join(", ")}` });
    }
    if (f.sdgTarget) chips.push({ key: "sdgTarget", label: `Target ${f.sdgTarget}` });
    if (f.cities.length > 0) chips.push({ key: "cities", label: `City: ${f.cities.join(", ")}` });
    if (f.institutions.length > 0) chips.push({ key: "institutions", label: `Institution: ${f.institutions.join("; ")}` });
    if (f.departments.length > 0) chips.push({ key: "departments", label: `Department: ${f.departments.join("; ")}` });
    if (f.faculty.trim()) chips.push({ key: "faculty", label: `Faculty: ${f.faculty.trim()}` });
    if (f.partner !== "all") chips.push({ key: "partner", label: f.partner === "with" ? "With partner" : "Without partner" });
    if (f.mode) chips.push({ key: "mode", label: `Mode: ${f.mode}` });
    if (f.visibility) chips.push({ key: "visibility", label: `Visibility: ${f.visibility}` });
    const range = (min: string, max: string, unit: string) =>
        isNonNegativeNumber(min) && isNonNegativeNumber(max)
            ? `${min}–${max} ${unit}`
            : isNonNegativeNumber(min)
              ? `≥ ${min} ${unit}`
              : isNonNegativeNumber(max)
                ? `≤ ${max} ${unit}`
                : "";
    const hours = range(f.hoursMin, f.hoursMax, "hours");
    if (hours) chips.push({ key: "hours", label: `Hours: ${hours}` });
    const team = range(f.teamMin, f.teamMax, "students");
    if (team) chips.push({ key: "team", label: `Team size: ${team}` });
    if (f.dateFrom || f.dateTo) {
        const field = CONTROL_DATE_FIELDS.find((x) => x.id === f.dateField)?.label ?? "Date";
        const span = f.dateFrom && f.dateTo ? `${f.dateFrom} → ${f.dateTo}` : f.dateFrom ? `from ${f.dateFrom}` : `until ${f.dateTo}`;
        chips.push({ key: "dates", label: `${field}: ${span}` });
    }
    return chips;
}

/** The filters with one chip's filter cleared. */
export function clearFilterChip(f: ControlFilters, key: FilterChip["key"]): ControlFilters {
    if (key === "dates") return { ...f, dateFrom: "", dateTo: "" };
    if (key === "hours") return { ...f, hoursMin: "", hoursMax: "" };
    if (key === "team") return { ...f, teamMin: "", teamMax: "" };
    if (key === "sdgs") return { ...f, sdgs: [], sdgTarget: "" };
    return { ...f, [key]: EMPTY_CONTROL_FILTERS[key] };
}

/** The row's lifecycle bucket as the server worked it out. */
export function readLifecycleBucket(row: Record<string, unknown> | null | undefined): LifecycleBucket {
    const raw = String(row?.lifecycle_bucket ?? row?.lifecycleBucket ?? "")
        .trim()
        .toLowerCase();
    const known: LifecycleBucket[] = [
        "draft",
        "pending_faculty",
        "pending_partner",
        "pending_admin",
        "revision",
        "published",
        "closed",
        "rejected",
    ];
    return (known as string[]).includes(raw) ? (raw as LifecycleBucket) : "other";
}

/** How the approval card presents a row of this bucket. */
export function cardModeForBucket(bucket: LifecycleBucket): "pending" | "revision" | "decided" | "draft" | "closed" {
    if (bucket === "draft") return "draft";
    if (bucket === "closed") return "closed";
    if (bucket === "revision") return "revision";
    if (PENDING_BUCKETS.includes(bucket)) return "pending";
    return "decided";
}
