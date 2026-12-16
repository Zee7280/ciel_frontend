/** Why this row appears for the logged-in faculty (see backend FacultyService.getApprovals). */
export type FacultyApprovalVisibility = "named_supervisor" | "university_scope" | "both";

/** Which approve/reject API the Faculty Hub must call (`partner_ack` uses `/partner/approvals`). */
export type FacultyApprovalAction = "faculty_review" | "partner_ack";

export type ApprovalHistoryEntry = {
    line: "faculty" | "partner" | "admin";
    /** `recalled`: the student took it back from `line` to edit it (not a reviewer decision). */
    action: "approved" | "rejected" | "revision_requested" | "recalled";
    actorId?: string | null;
    actorName?: string | null;
    at: string;
    version: number;
    reason?: string | null;
    /** `admin`: CIEL PK recorded this decision for `line` (the reviewer confirmed off-platform). */
    recordedBy?: "admin" | null;
};

export type FacultyApprovalRow = {
    id: string;
    projectTitle: string;
    studentName: string;
    studentId: string;
    studentEmail?: string | null;
    /** WhatsApp numbers of the opportunity's stakeholders, so they can contact each other. */
    studentPhone?: string | null;
    facultyPhone?: string | null;
    partnerPhone?: string | null;
    facultyName?: string | null;
    facultyEmail?: string | null;
    partnerName?: string | null;
    partnerEmail?: string | null;
    /** Short opportunity blurb for the approval card body. */
    summary?: string | null;
    timeline?: Record<string, unknown> | null;
    location?: Record<string, unknown> | null;
    objectives?: Record<string, unknown> | null;
    activityDetails?: Record<string, unknown> | null;
    supervision?: Record<string, unknown> | null;
    partnerOrganization?: Record<string, unknown> | null;
    externalPartnerCollaboration?: Record<string, unknown> | null;
    executingContext?: Record<string, unknown> | null;
    submittedDate: string;
    totalHours?: number;
    eisScore?: number;
    sdg?: string;
    /** Every registered goal (primary first, then supporting) when the API sends `sdg_ids`. */
    sdgIds?: string[];
    opportunityStatus?: string;
    workflowStage?: string | null;
    approvalVisibility?: FacultyApprovalVisibility;
    approvalAction?: FacultyApprovalAction;
    /** Approval-chain data — same fields the Create Opportunity tab's pipeline already uses. */
    requiresPartnerApproval?: boolean;
    facultyApprovalStatus?: string | null;
    partnerApprovalStatus?: string | null;
    adminApprovalStatus?: string | null;
    /** Creator role — lets NGO/Partner show "Acknowledge" instead of "Approve" when Faculty created it. */
    createdByRole?: string | null;
    version?: number;
    approvalHistory?: ApprovalHistoryEntry[];
    publicCode?: string | null;
    currentlyWith?: string | null;
    currentlyWithRole?: string | null;
    nextStep?: string | null;
    waitingSince?: string | null;
    linkedDraft?: boolean;
    /** Review Opportunities filters (newer API; absent on older rows). */
    projectStartDate?: string | null;
    projectEndDate?: string | null;
    /** Spring / Summer / Fall: the listing's own term, else the month the project starts. */
    semester?: string | null;
    /** The creating student's programme and its school / faculty. */
    studentProgramme?: string | null;
    studentFaculty?: string | null;
    /** When the record was created and last changed (ISO). */
    createdAt?: string | null;
    updatedAt?: string | null;
};

function pickStr(raw: Record<string, unknown>, ...keys: string[]): string {
    for (const k of keys) {
        const v = raw[k];
        if (typeof v === "string" && v.trim()) return v.trim();
    }
    return "";
}

function pickApprovalVisibility(raw: Record<string, unknown>): FacultyApprovalVisibility | undefined {
    const v = pickStr(raw, "approvalVisibility", "approval_visibility");
    if (v === "named_supervisor" || v === "university_scope" || v === "both") return v;
    return undefined;
}

function pickApprovalAction(raw: Record<string, unknown>): FacultyApprovalAction | undefined {
    const v = pickStr(raw, "approvalAction", "approval_action").toLowerCase();
    if (v === "partner_ack") return "partner_ack";
    if (v === "faculty_review") return "faculty_review";
    return undefined;
}

function pickNum(raw: Record<string, unknown>, ...keys: string[]): number | undefined {
    for (const k of keys) {
        const v = raw[k];
        if (typeof v === "number" && !Number.isNaN(v)) return v;
        if (typeof v === "string" && v.trim() !== "") {
            const n = Number(v);
            if (!Number.isNaN(n)) return n;
        }
    }
    return undefined;
}

function pickBool(raw: Record<string, unknown>, ...keys: string[]): boolean | undefined {
    for (const k of keys) {
        const v = raw[k];
        if (typeof v === "boolean") return v;
    }
    return undefined;
}

function pickObj(raw: Record<string, unknown>, ...keys: string[]): Record<string, unknown> | null {
    for (const k of keys) {
        const v = raw[k];
        if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>;
    }
    return null;
}

function pickApprovalHistory(raw: Record<string, unknown>): ApprovalHistoryEntry[] | undefined {
    const v = raw.approvalHistory ?? raw.approval_history;
    if (!Array.isArray(v)) return undefined;
    const entries = v.filter(
        (x): x is ApprovalHistoryEntry =>
            !!x && typeof x === "object" && typeof (x as ApprovalHistoryEntry).line === "string",
    );
    return entries.length ? entries : undefined;
}

function formatSubmitted(raw: Record<string, unknown>): string {
    const s = pickStr(raw, "submittedDate", "submitted_at", "created_at", "submittedAt", "createdAt");
    if (!s) return "—";
    const t = Date.parse(s);
    if (!Number.isNaN(t)) return new Date(t).toLocaleDateString();
    return s;
}

export function extractFacultyApprovalsArray(payload: unknown): unknown[] {
    if (Array.isArray(payload)) return payload;
    if (payload && typeof payload === "object") {
        const o = payload as Record<string, unknown>;
        for (const k of ["data", "items", "opportunities", "results", "rows"] as const) {
            const v = o[k];
            if (Array.isArray(v)) return v;
        }
    }
    return [];
}

export function mapFacultyApprovalBackendRow(raw: unknown): FacultyApprovalRow | null {
    if (!raw || typeof raw !== "object") return null;
    const r = raw as Record<string, unknown>;
    const id = pickStr(r, "id", "opportunity_id", "project_id", "opportunityId");
    if (!id) return null;
    return {
        id,
        projectTitle: pickStr(r, "projectTitle", "project_title", "title") || "Student opportunity",
        studentName: pickStr(r, "studentName", "student_name", "creator_name", "student", "submitted_by_name") || "—",
        studentId: pickStr(r, "studentId", "student_id", "creator_id", "creatorId", "student_user_id") || "—",
        studentEmail:
            pickStr(r, "studentEmail", "student_email", "student_contact_email", "creator_email", "email") || null,
        studentPhone: pickStr(r, "studentPhone", "student_contact_phone") || null,
        facultyPhone: pickStr(r, "facultyPhone", "faculty_contact_phone") || null,
        partnerPhone: pickStr(r, "partnerPhone", "partner_contact_phone") || null,
        facultyName: pickStr(r, "facultyName", "faculty_contact_name", "faculty_name") || null,
        facultyEmail: pickStr(r, "facultyEmail", "faculty_contact_email", "faculty_email") || null,
        partnerName: pickStr(r, "partnerName", "partner_contact_name", "partner_org_name") || null,
        partnerEmail: pickStr(r, "partnerEmail", "partner_contact_email", "partner_email") || null,
        summary: pickStr(r, "summary", "description", "short_description") || null,
        timeline: pickObj(r, "timeline"),
        location: pickObj(r, "location"),
        objectives: pickObj(r, "objectives"),
        activityDetails: pickObj(r, "activityDetails", "activity_details"),
        supervision: pickObj(r, "supervision"),
        partnerOrganization: pickObj(r, "partnerOrganization", "partner_organization"),
        externalPartnerCollaboration: pickObj(r, "externalPartnerCollaboration", "external_partner_collaboration"),
        executingContext: pickObj(r, "executingContext", "executing_context"),
        submittedDate: formatSubmitted(r),
        totalHours: pickNum(r, "totalHours", "total_hours", "verified_hours"),
        eisScore: pickNum(r, "eisScore", "eis_score"),
        sdg: pickStr(r, "sdg", "primary_sdg", "sdg_label") || undefined,
        sdgIds: Array.isArray((r as { sdg_ids?: unknown }).sdg_ids)
            ? ((r as { sdg_ids: unknown[] }).sdg_ids.map((id) => String(id ?? "").trim()).filter(Boolean) as string[])
            : undefined,
        opportunityStatus: pickStr(r, "opportunityStatus", "status", "opportunity_status") || undefined,
        workflowStage: pickStr(r, "workflowStage", "workflow_stage", "approval_stage") || null,
        approvalVisibility: pickApprovalVisibility(r),
        approvalAction: pickApprovalAction(r),
        requiresPartnerApproval: pickBool(r, "requiresPartnerApproval", "requires_partner_approval"),
        facultyApprovalStatus: pickStr(r, "facultyApprovalStatus", "faculty_approval_status") || null,
        partnerApprovalStatus: pickStr(r, "partnerApprovalStatus", "partner_approval_status") || null,
        adminApprovalStatus: pickStr(r, "adminApprovalStatus", "admin_approval_status") || null,
        createdByRole: pickStr(r, "createdByRole", "created_by_role", "creator_role", "creatorRole") || null,
        version: pickNum(r, "version"),
        approvalHistory: pickApprovalHistory(r),
        publicCode: pickStr(r, "publicCode", "public_code") || null,
        currentlyWith: pickStr(r, "currentlyWith", "currently_with") || null,
        currentlyWithRole: pickStr(r, "currentlyWithRole", "currently_with_role") || null,
        nextStep: pickStr(r, "nextStep", "next_step") || null,
        waitingSince: pickStr(r, "waitingSince", "waiting_since") || null,
        linkedDraft: pickBool(r, "linkedDraft", "linked_draft"),
        projectStartDate: pickStr(r, "project_start_date", "projectStartDate") || null,
        projectEndDate: pickStr(r, "project_end_date", "projectEndDate") || null,
        semester: pickStr(r, "semester") || null,
        studentProgramme: pickStr(r, "student_programme", "studentProgramme") || null,
        studentFaculty: pickStr(r, "student_faculty", "studentFaculty") || null,
        createdAt: pickStr(r, "created_at", "createdAt") || null,
        updatedAt: pickStr(r, "updated_at", "updatedAt") || null,
    };
}

/** Shape expected by `buildOpportunityApprovalModel` from a normalized faculty approvals row. */
export function facultyApprovalRowToCardInput(row: FacultyApprovalRow): Record<string, unknown> {
    return {
        id: row.id,
        title: row.projectTitle,
        project_title: row.projectTitle,
        student_name: row.studentName,
        student_contact_email: row.studentEmail,
        student_contact_phone: row.studentPhone,
        faculty_contact_name: row.facultyName,
        faculty_contact_email: row.facultyEmail,
        faculty_contact_phone: row.facultyPhone,
        partner_contact_name: row.partnerName,
        partner_contact_email: row.partnerEmail,
        partner_contact_phone: row.partnerPhone,
        summary: row.summary,
        description: row.summary,
        timeline: row.timeline,
        location: row.location,
        objectives: row.objectives,
        activity_details: row.activityDetails,
        supervision: row.supervision,
        partner_organization: row.partnerOrganization,
        external_partner_collaboration: row.externalPartnerCollaboration,
        executing_context: row.executingContext,
        version: row.version,
        faculty_approval_status: row.facultyApprovalStatus,
        partner_approval_status: row.partnerApprovalStatus,
        admin_approval_status: row.adminApprovalStatus,
        requires_partner_approval: row.requiresPartnerApproval,
        created_by_role: row.createdByRole,
        status: row.opportunityStatus,
        workflow_stage: row.workflowStage,
        total_hours: row.totalHours,
        submitted_at: row.submittedDate,
        sdg: row.sdg,
        public_code: row.publicCode,
        currently_with: row.currentlyWith,
        currently_with_role: row.currentlyWithRole,
        next_step: row.nextStep,
        waiting_since: row.waitingSince,
        linked_draft: row.linkedDraft,
        isStudentCreated: true,
        is_student_created: true,
    };
}

export function normalizeFacultyApprovalsResponse(payload: unknown): FacultyApprovalRow[] {
    if (payload && typeof payload === "object" && (payload as Record<string, unknown>).success === false) {
        return [];
    }
    return extractFacultyApprovalsArray(payload)
        .map(mapFacultyApprovalBackendRow)
        .filter(Boolean) as FacultyApprovalRow[];
}
