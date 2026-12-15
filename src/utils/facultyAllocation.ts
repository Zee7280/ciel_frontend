/**
 * University → Faculty Allocation & Monitoring Access: tabs, counts, filters and the CSV access
 * register. Pure, so the page and the tests share one rule set. Rows come from
 * GET /api/v1/partners/community-service/faculty-allocations.
 */

export type MonitoringRole = "head_of_department" | "university_monitor";
export type MonitoringStatus = "pending" | "active" | "revoked" | "expired";

export type FacultyAllocationRow = {
    id: string;
    faculty_user_id: string | null;
    faculty_name: string | null;
    faculty_email: string | null;
    faculty_department?: string | null;
    role: MonitoringRole;
    role_label: string;
    department: string | null;
    scope: string;
    status: MonitoringStatus;
    expires_on: string | null;
    reason: string | null;
    revoke_reason?: string | null;
    allocated_by?: string | null;
    created_at: string;
    accepted_at?: string | null;
    revoked_at?: string | null;
    history?: Array<{ at: string; action: string; by?: string | null; note?: string | null }>;
};

export type FacultyDirectoryEntry = { id: string; name: string; email: string; department: string | null };

export const MONITORING_ROLE_OPTIONS: { id: MonitoringRole; label: string }[] = [
    { id: "head_of_department", label: "Head of Department" },
    { id: "university_monitor", label: "University Monitor" },
];

export const STATUS_LABELS: Record<MonitoringStatus, string> = {
    pending: "Awaiting acceptance",
    active: "Active",
    revoked: "Revoked",
    expired: "Expired",
};

export const ALL_DEPARTMENTS = "All departments";

/** Monitoring tabs plus the existing "publish on behalf of the University" authority. */
export type AllocationTab = "all" | "awaiting" | "heads" | "monitors" | "revoked" | "publishing";
export const ALLOCATION_TABS: { id: AllocationTab; label: string }[] = [
    { id: "all", label: "All Allocations" },
    { id: "awaiting", label: "Awaiting Acceptance" },
    { id: "heads", label: "Department Heads" },
    { id: "monitors", label: "University Monitors" },
    { id: "revoked", label: "Revoked / Expired" },
    { id: "publishing", label: "Publishing authority" },
];

/** Older links (?tab=requested / authorized / history) open the publishing-authority tab. */
export const PUBLISHING_SUB_TABS = ["requested", "authorized", "history"];

export function parseAllocationTab(raw: string | null | undefined): AllocationTab {
    const tab = String(raw || "").trim().toLowerCase();
    if (PUBLISHING_SUB_TABS.includes(tab)) return "publishing";
    return ALLOCATION_TABS.some((t) => t.id === tab) ? (tab as AllocationTab) : "all";
}

export function inAllocationTab(row: FacultyAllocationRow, tab: AllocationTab): boolean {
    switch (tab) {
        case "all":
            return true;
        case "awaiting":
            return row.status === "pending";
        case "heads":
            return row.status === "active" && row.role === "head_of_department";
        case "monitors":
            return row.status === "active" && row.role === "university_monitor";
        case "revoked":
            return row.status === "revoked" || row.status === "expired";
        default:
            return false;
    }
}

export function allocationTabCounts(rows: ReadonlyArray<FacultyAllocationRow>): Record<Exclude<AllocationTab, "publishing">, number> {
    const count = (tab: AllocationTab) => rows.filter((r) => inAllocationTab(r, tab)).length;
    return { all: rows.length, awaiting: count("awaiting"), heads: count("heads"), monitors: count("monitors"), revoked: count("revoked") };
}

export type AllocationFilters = { search: string; department: string; role: "" | MonitoringRole };
export const EMPTY_ALLOCATION_FILTERS: AllocationFilters = { search: "", department: "", role: "" };

export function matchesAllocationFilters(row: FacultyAllocationRow, f: AllocationFilters): boolean {
    const q = f.search.trim().toLowerCase();
    if (q && !`${row.faculty_name || ""} ${row.faculty_email || ""}`.toLowerCase().includes(q)) return false;
    if (f.department && row.scope !== f.department) return false;
    if (f.role && row.role !== f.role) return false;
    return true;
}

/** Departments for the filter: every scope on the rows ("All departments" last). */
export function allocationScopeOptions(rows: ReadonlyArray<FacultyAllocationRow>): string[] {
    const scopes = [...new Set(rows.map((r) => r.scope).filter(Boolean))];
    return [...scopes.filter((s) => s !== ALL_DEPARTMENTS).sort((a, b) => a.localeCompare(b)), ...(scopes.includes(ALL_DEPARTMENTS) ? [ALL_DEPARTMENTS] : [])];
}

/** YYYY-MM-DD of an ISO timestamp (or date), "" when missing. */
export function dayOf(value: string | null | undefined): string {
    const raw = String(value || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const d = new Date(raw);
    if (!raw || Number.isNaN(d.getTime())) return "";
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Every allocation's history, newest first, for the activity log. */
export function allocationActivity(rows: ReadonlyArray<FacultyAllocationRow>): Array<{ at: string; title: string; detail: string }> {
    const out: Array<{ at: string; title: string; detail: string }> = [];
    for (const r of rows) {
        const who = r.faculty_name || r.faculty_email || "Faculty member";
        for (const h of r.history ?? []) {
            const title =
                h.action === "created"
                    ? "Invitation created"
                    : h.action === "cancelled"
                      ? "Invitation cancelled"
                      : h.action === "revoked"
                        ? "Monitoring access revoked"
                        : h.action === "accepted"
                          ? "Faculty accepted monitoring role"
                          : h.action;
            const parts = [`${who} · ${r.role_label} · ${r.scope}`];
            if (h.by) parts.push(`by ${h.by}`);
            if (h.note) parts.push(`“${h.note}”`);
            out.push({ at: h.at, title, detail: parts.join(" · ") });
        }
    }
    return out.sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
}

const csvCell = (value: unknown) => {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\n\r]/.test(text) || /^[=+\-@\t\r]/.test(text) ? `"${text.replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"` : text;
};

export const ALLOCATION_CSV_HEADER = ["Faculty", "Email", "Role", "Scope", "Status", "Allocated on", "Expiry", "Reason", "Revocation reason"] as const;

export function allocationRegisterCsv(rows: ReadonlyArray<FacultyAllocationRow>): string {
    const lines = rows.map((r) =>
        [
            r.faculty_name,
            r.faculty_email,
            r.role_label,
            r.scope,
            STATUS_LABELS[r.status] ?? r.status,
            dayOf(r.created_at),
            r.expires_on || "",
            r.reason,
            r.revoke_reason,
        ]
            .map(csvCell)
            .join(","),
    );
    return [ALLOCATION_CSV_HEADER.join(","), ...lines].join("\n");
}
