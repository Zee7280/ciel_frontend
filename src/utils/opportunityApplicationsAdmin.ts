import { authenticatedFetch } from "@/utils/api";

/**
 * Normalize GET /admin/applications and GET /faculty/applications list rows.
 */

export type OpportunityApplicationListRow = {
    id: string;
    opportunityId: string;
    opportunityTitle: string;
    studentName: string;
    studentEmail: string;
    status: string;
    /** DB pipeline status (`pending_faculty`, `pending_admin`, …). */
    internalStatus?: string;
    createdAt?: string;
    /** Join pipeline stage from API (e.g. faculty → admin). */
    applicationStage?: string;
    /** When faculty step is done (any supported key from backend). */
    facultyApprovedAt?: string;
    facultyReviewerName?: string;
    facultyApprovalStatus?: string;
    primaryFacultyEmail?: string;
    /** From apply payload — applicant/lead is shown separately as studentName/studentEmail. */
    participationType?: string;
    teamMembers?: ApplicationTeamMember[];
    /** Faculty list only: false when the viewer is the secondary (visibility-only) supervisor. */
    canDecide?: boolean;
    viewerSupervisorRole?: "primary" | "secondary" | "delegate" | null;
};

function pickStr(raw: Record<string, unknown>, ...keys: string[]): string {
    for (const k of keys) {
        const v = raw[k];
        if (typeof v === "string" && v.trim()) return v.trim();
    }
    return "";
}

export function extractOpportunityApplicationsArray(payload: unknown): unknown[] {
    if (Array.isArray(payload)) return payload;
    if (payload && typeof payload === "object") {
        const o = payload as Record<string, unknown>;
        for (const k of ["data", "items", "applications", "results", "rows"] as const) {
            const v = o[k];
            if (Array.isArray(v)) return v;
        }
    }
    return [];
}

/** Teammate on a join application, with their CIEL profile when the API sends it. */
export type ApplicationTeamMember = {
    name: string;
    email: string;
    /** false: no CIEL account uses this email yet. Absent on older API replies. */
    hasAccount?: boolean;
    university?: string;
    department?: string;
    program?: string;
    /** Why this teammate is outside who the listing is open to (null / absent = fine). */
    scopeProblem?: string;
};

function pickTeamMembers(raw: Record<string, unknown>): ApplicationTeamMember[] | undefined {
    const v = raw["team_members"] ?? raw["teamMembers"];
    if (!Array.isArray(v)) return undefined;
    const out: ApplicationTeamMember[] = [];
    const str = (x: unknown) => (typeof x === "string" && x.trim() ? x.trim() : undefined);
    for (const item of v) {
        if (!item || typeof item !== "object") continue;
        const o = item as Record<string, unknown>;
        const email = typeof o.email === "string" ? o.email.trim() : "";
        if (!email) continue;
        const name = typeof o.name === "string" && o.name.trim() ? o.name.trim() : "—";
        const row: ApplicationTeamMember = { name, email };
        if (typeof o.has_account === "boolean") row.hasAccount = o.has_account;
        const university = str(o.university);
        const department = str(o.department);
        const program = str(o.program);
        const scopeProblem = str(o.scope_problem);
        if (university) row.university = university;
        if (department) row.department = department;
        if (program) row.program = program;
        if (scopeProblem) row.scopeProblem = scopeProblem;
        out.push(row);
    }
    return out.length ? out : undefined;
}

export function mapOpportunityApplicationListRow(raw: unknown): OpportunityApplicationListRow | null {
    if (!raw || typeof raw !== "object") return null;
    const r = raw as Record<string, unknown>;
    const id = pickStr(r, "id", "application_id", "applicationId");
    if (!id) return null;
    const opportunityId = pickStr(r, "opportunity_id", "opportunityId", "project_id", "projectId");
    const applicationStage = pickStr(r, "application_stage", "applicationStage", "stage") || undefined;
    const internalStatus = pickStr(r, "internal_status", "internalStatus") || undefined;
    const facultyApprovalStatus = pickStr(
        r,
        "faculty_approval_status",
        "facultyApprovalStatus",
        "faculty_review_status",
        "facultyReviewStatus",
        "faculty_status",
    ) || undefined;

    return {
        id,
        opportunityId: opportunityId || "—",
        opportunityTitle: pickStr(r, "opportunity_title", "opportunityTitle", "title", "project_title", "projectTitle") || "Opportunity",
        studentName: pickStr(r, "student_name", "studentName", "applicant_name", "name") || "—",
        studentEmail: pickStr(r, "student_email", "studentEmail", "applicant_email", "email") || "",
        status: pickStr(r, "status", "application_status", "applicationStatus") || internalStatus || "pending_approval",
        internalStatus,
        createdAt: pickStr(r, "created_at", "createdAt", "submitted_at", "submittedAt") || undefined,
        applicationStage,
        facultyApprovedAt:
            pickStr(
                r,
                "faculty_approved_at",
                "facultyApprovedAt",
                "faculty_reviewed_at",
                "facultyReviewedAt",
                "reviewed_by_faculty_at",
            ) || undefined,
        facultyReviewerName: pickStr(r, "faculty_reviewer_name", "facultyReviewerName", "reviewed_by_faculty_name") || undefined,
        facultyApprovalStatus,
        primaryFacultyEmail: pickStr(r, "primary_faculty_email", "primaryFacultyEmail", "faculty_email") || undefined,
        participationType:
            pickStr(r, "participation_type", "participationType") || undefined,
        teamMembers: pickTeamMembers(r),
        canDecide: typeof r["can_decide"] === "boolean" ? (r["can_decide"] as boolean) : undefined,
        viewerSupervisorRole: (() => {
            const v = pickStr(r, "viewer_supervisor_role", "viewerSupervisorRole");
            return v === "primary" || v === "secondary" || v === "delegate" ? v : null;
        })(),
    };
}

export function normalizeOpportunityApplicationsListResponse(payload: unknown): OpportunityApplicationListRow[] {
    if (payload && typeof payload === "object" && (payload as Record<string, unknown>).success === false) {
        return [];
    }
    return extractOpportunityApplicationsArray(payload)
        .map(mapOpportunityApplicationListRow)
        .filter(Boolean) as OpportunityApplicationListRow[];
}

/**
 * Backends vary: some accept `status=history`, others use `completed`, `past`, etc.
 * Try in order until one returns HTTP 2xx from the proxy.
 */
export const ADMIN_APPLICATIONS_HISTORY_STATUS_TRY_ORDER = [
    "history",
    "completed",
    "past",
    "resolved",
    "archived",
    "processed",
] as const;

type JoinApplicationsListPath = "/api/v1/admin/applications" | "/api/v1/faculty/applications";

/** Try several `status` query values — many backends reject `history` (400) but accept `completed`, etc. */
export async function fetchJoinApplicationsHistoryRows(
    listPath: JoinApplicationsListPath,
): Promise<{ rows: OpportunityApplicationListRow[]; matchedStatus: string | null }> {
    for (const status of ADMIN_APPLICATIONS_HISTORY_STATUS_TRY_ORDER) {
        const res = await authenticatedFetch(`${listPath}?status=${encodeURIComponent(status)}`);
        if (res?.ok) {
            const j = await res.json();
            return {
                rows: normalizeOpportunityApplicationsListResponse(j),
                matchedStatus: status,
            };
        }
    }
    return { rows: [], matchedStatus: null };
}
