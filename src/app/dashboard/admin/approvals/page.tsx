"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
    CheckCircle,
    XCircle,
    FileText,
    UserPlus,
    ArrowRight,
    Building2,
    TrendingUp,
    Users,
    Search,
    MessageSquare,
    Eye,
    Loader2,
    User,
    Mail,
    Phone,
    ChevronDown,
    ArrowUpDown,
    History,
} from "lucide-react";
import { PaginationControls } from "@/components/ui/PaginationControls";
import { authenticatedFetch } from "@/utils/api";
import { formatDisplayId } from "@/utils/displayIds";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
    buildOpportunityRecordFlashcard,
    StudentOpportunityFlashcard,
} from "@/app/dashboard/student/create-opportunity/StudentOpportunityFlashcard";
import { OpportunityWhatsAppLinks } from "@/components/opportunities/OpportunityWhatsAppLinks";
import OpportunityApprovalCard, { buildOpportunityApprovalModel, partnerApprovalRequestMessage } from "@/components/ciel/community-service/OpportunityApprovalCard";
import { ApprovalFollowUpActions } from "@/components/ciel/community-service/ApprovalFollowUpActions";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import ApprovalInstructionsField from "@/app/dashboard/admin/_shared/ApprovalInstructionsField";
import AgingChip from "@/components/admin/AgingChip";
import { useAbortableFetch, isAbortError, readErrorMessage } from "@/components/admin/useAbortableFetch";

const QUEUE_LIMIT = 500;

type BulkResult = { id: string; title: string; status: "ok" | "failed" | "skipped"; message?: string };

/** Bulk approve is offered only when the backend explicitly says admin_can_approve is true. */
function readAdminCanApproveExplicit(row: Record<string, unknown> | null | undefined): boolean {
    if (!row) return false;
    return (row.admin_can_approve ?? row.adminCanApprove) === true;
}

function readRowWaiterRole(row: Record<string, unknown>): string {
    return String(row.currently_with_role ?? row.currentlyWithRole ?? "")
        .trim()
        .toLowerCase();
}

function rowTitle(row: Record<string, unknown> | null | undefined): string {
    const t = row && typeof row.title === "string" ? row.title.trim() : "";
    return t || "this opportunity";
}

function registrationSubmittedMs(row: Record<string, unknown>): number {
    const raw = row.created_at ?? row.createdAt ?? row.submitted_at ?? row.submittedAt;
    const ms = typeof raw === "string" || typeof raw === "number" ? new Date(raw).getTime() : 0;
    return Number.isFinite(ms) ? ms : 0;
}

type AdminApprovalHistoryEntry = {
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

function readApprovalHistory(row: Record<string, unknown>): AdminApprovalHistoryEntry[] {
    const v = row.approvalHistory ?? row.approval_history;
    if (!Array.isArray(v)) return [];
    return v.filter(
        (x): x is AdminApprovalHistoryEntry => !!x && typeof x === "object" && typeof (x as AdminApprovalHistoryEntry).line === "string",
    );
}

function approvalHistoryLabel(entry: AdminApprovalHistoryEntry): string {
    const line = entry.line === "admin" ? "CIEL PK" : entry.line === "partner" ? "Partner / NGO" : "Faculty";
    if (entry.action === "recalled") return `Student recalled it from ${line} to edit`;
    if (entry.recordedBy === "admin" && entry.action === "approved") return `CIEL PK approved for ${line} (confirmed off-platform)`;
    const action =
        entry.action === "approved" ? "approved" : entry.action === "rejected" ? "rejected" : "requested revision on";
    return `${line} ${action}`;
}

function pickDetailStr(o: Record<string, unknown> | null | undefined, ...keys: string[]): string {
    if (!o) return "";
    for (const k of keys) {
        const v = o[k];
        if (typeof v === "string" && v.trim()) return v.trim();
    }
    return "";
}

function pickDetailDate(o: Record<string, unknown> | null | undefined, ...keys: string[]): string {
    if (!o) return "";
    for (const k of keys) {
        const v = o[k];
        if (typeof v === "string" && v.trim()) return v.trim();
    }
    return "";
}

function formatDateTime(value: string | null | undefined): string {
    if (!value) return "N/A";
    const parsed = Date.parse(value);
    if (Number.isNaN(parsed)) return value;
    return new Date(parsed).toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
    });
}

function normalizeApprovalState(value: unknown): string {
    return typeof value === "string" ? value.trim().toLowerCase() : "";
}

/** Pending list API: only block approve when the backend explicitly sets false. */
function readAdminCanApprove(row: Record<string, unknown> | null | undefined): boolean {
    if (!row) return true;
    const v = row.admin_can_approve ?? row.adminCanApprove;
    return v !== false;
}

function readFlowStatus(row: Record<string, unknown> | null | undefined): string {
    if (!row) return "";
    const raw = row.flow_status ?? row.flowStatus;
    if (typeof raw !== "string") return "";
    const t = raw.trim();
    if (!t) return "";
    return t.replace(/_/g, " ");
}

type OpportunityQueueFilter = "pending" | "approved" | "rejected" | "revision" | "draft" | "all";
type PendingWaiterFilter = "all" | "faculty" | "partner" | "admin";
type OpportunityControlTab =
    | "drafts"
    | "pending_faculty"
    | "pending_partner"
    | "pending_admin"
    | "pending"
    | "revision"
    | "approved"
    | "closed"
    | "all";
function deriveOpportunityControlTab(
    queue: OpportunityQueueFilter,
    waiter: PendingWaiterFilter,
): OpportunityControlTab {
    if (queue === "draft") return "drafts";
    if (queue === "revision") return "revision";
    if (queue === "approved") return "approved";
    if (queue === "rejected") return "closed";
    if (queue === "all") return "all";
    if (waiter === "faculty") return "pending_faculty";
    if (waiter === "partner") return "pending_partner";
    if (waiter === "admin") return "pending_admin";
    return "pending";
}

function controlTabToQueue(tab: OpportunityControlTab): {
    queue: OpportunityQueueFilter;
    waiter: PendingWaiterFilter;
} {
    if (tab === "drafts") return { queue: "draft", waiter: "all" };
    if (tab === "pending_faculty") return { queue: "pending", waiter: "faculty" };
    if (tab === "pending_partner") return { queue: "pending", waiter: "partner" };
    if (tab === "pending_admin") return { queue: "pending", waiter: "admin" };
    if (tab === "revision") return { queue: "revision", waiter: "all" };
    if (tab === "approved") return { queue: "approved", waiter: "all" };
    if (tab === "closed") return { queue: "rejected", waiter: "all" };
    if (tab === "all") return { queue: "all", waiter: "all" };
    return { queue: "pending", waiter: "all" };
}
type OpportunitySortOption = "submitted_newest" | "submitted_oldest" | "title_az";
type OpportunityCreatorFilter = "all" | "student" | "faculty";

function readAdminApproved(row: Record<string, unknown> | null | undefined): boolean {
    if (!row) return false;
    return row.admin_approved === true || row.adminApproved === true;
}

function readWorkflowStage(row: Record<string, unknown> | null | undefined): string {
    if (!row) return "";
    const raw = row.workflow_stage ?? row.workflowStage ?? row.status;
    return typeof raw === "string" ? raw.trim().toLowerCase() : "";
}

function opportunitySubmittedMs(row: Record<string, unknown>): number {
    const raw =
        row.submitted_at ??
        row.submittedAt ??
        row.created_at ??
        row.createdAt;
    const ms = typeof raw === "string" || typeof raw === "number" ? new Date(raw).getTime() : 0;
    return Number.isFinite(ms) ? ms : 0;
}

function readIsStudentCreated(row: Record<string, unknown> | null | undefined): boolean {
    if (!row) return false;
    return row.is_student_created === true || row.isStudentCreated === true;
}

/**
 * Mirrors `OpportunitiesService.revise()`, which now allows a revision request on any opportunity
 * (student, faculty, NGO/partner-created) at any stage — before or after CIEL PK's own decision.
 */
const REVISION_INELIGIBLE_HINT = "Revision is not available for this submission.";

function canRequestOpportunityRevision(_row: Record<string, unknown> | null | undefined): boolean {
    return true;
}

function approvalPillClass(status: string): string {
    if (status === "approved") return "border-emerald-200 bg-emerald-50 text-emerald-700";
    if (status === "rejected" || status === "returned") return "border-rose-200 bg-rose-50 text-rose-700";
    if (status === "pending" || status === "awaiting") return "border-amber-200 bg-amber-50 text-amber-700";
    if (status === "not_applicable") return "border-slate-200 bg-slate-50 text-slate-500";
    return "border-slate-200 bg-slate-50 text-slate-600";
}

function approvalLabel(status: string): string {
    if (status === "not_applicable") return "Not required";
    if (!status) return "Unknown";
    return status.replace(/_/g, " ");
}

/** GET /admin/users/pending: `team_members` may include lead (`is_team_lead`); list peers only for display. */
function pendingBrowseTeammatesForDisplay(req: Record<string, unknown>): { name: string; email: string }[] {
    const raw = req["team_members"] ?? req["teamMembers"];
    if (!Array.isArray(raw)) return [];
    const list: { name: string; email: string; is_team_lead?: boolean }[] = [];
    for (const item of raw) {
        if (!item || typeof item !== "object") continue;
        const o = item as Record<string, unknown>;
        const email = typeof o.email === "string" ? o.email.trim() : "";
        if (!email) continue;
        const name = typeof o.name === "string" && o.name.trim() ? o.name.trim() : "—";
        const is_team_lead = o.is_team_lead === true || o.isTeamLead === true;
        list.push({ name, email, is_team_lead });
    }
    if (list.some((m) => m.is_team_lead)) {
        return list.filter((m) => !m.is_team_lead).map(({ name, email }) => ({ name, email }));
    }
    const leadEmail = typeof req.email === "string" ? req.email.trim().toLowerCase() : "";
    return list.filter((m) => m.email.trim().toLowerCase() !== leadEmail).map(({ name, email }) => ({ name, email }));
}

function stakeholderRows(d: Record<string, unknown>): {
    student: { name: string; email: string; id: string; university: string; department: string; phone: string };
    facultyEmail: string;
    facultyName: string;
    partnerOrg: string;
    partnerPerson: string;
    partnerEmail: string;
} {
    const user = d.user && typeof d.user === "object" ? (d.user as Record<string, unknown>) : null;
    const student = d.student && typeof d.student === "object" ? (d.student as Record<string, unknown>) : null;
    const creator = d.creator && typeof d.creator === "object" ? (d.creator as Record<string, unknown>) : null;
    const profile =
        d.student_profile && typeof d.student_profile === "object"
            ? (d.student_profile as Record<string, unknown>)
            : d.creator_profile && typeof d.creator_profile === "object"
              ? (d.creator_profile as Record<string, unknown>)
              : null;

    const studentName =
        pickDetailStr(creator, "name", "full_name", "fullName") ||
        pickDetailStr(d, "creator_name", "student_name", "submitted_by_name", "owner_name") ||
        pickDetailStr(student, "name", "full_name", "fullName") ||
        pickDetailStr(user, "name", "fullName") ||
        pickDetailStr(profile, "name", "full_name");
    const studentEmail =
        pickDetailStr(creator, "email") ||
        pickDetailStr(d, "creator_email", "student_email", "submitted_by_email", "owner_email") ||
        pickDetailStr(student, "email") ||
        pickDetailStr(user, "email") ||
        pickDetailStr(profile, "email");
    const studentId =
        pickDetailStr(creator, "id", "user_id") ||
        pickDetailStr(d, "creator_id", "student_id", "student_user_id", "created_by", "owner_id") ||
        pickDetailStr(student, "id", "user_id") ||
        pickDetailStr(user, "id") ||
        pickDetailStr(profile, "id", "user_id");
    const university =
        pickDetailStr(creator, "university", "institution") ||
        pickDetailStr(d, "creator_university", "student_university") ||
        pickDetailStr(student, "university", "institution") ||
        pickDetailStr(profile, "university", "institution");
    const department =
        pickDetailStr(creator, "department") ||
        pickDetailStr(d, "creator_department", "student_department") ||
        pickDetailStr(student, "department") ||
        pickDetailStr(profile, "department");
    const phone =
        (typeof d.student_contact === "string" && d.student_contact.trim()) ||
        pickDetailStr(creator, "phone", "contact", "mobile") ||
        pickDetailStr(student, "phone", "contact", "mobile") ||
        pickDetailStr(user, "phone", "contact", "mobile") ||
        pickDetailStr(profile, "phone", "contact", "mobile");

    const sup = d.supervision && typeof d.supervision === "object" ? (d.supervision as Record<string, unknown>) : null;
    const ext =
        d.external_partner_collaboration && typeof d.external_partner_collaboration === "object"
            ? (d.external_partner_collaboration as Record<string, unknown>)
            : null;
    const ex =
        d.executing_context && typeof d.executing_context === "object"
            ? (d.executing_context as Record<string, unknown>)
            : d.executingContext && typeof d.executingContext === "object"
              ? (d.executingContext as Record<string, unknown>)
              : null;
    const exP = ex?.partner && typeof ex.partner === "object" ? (ex.partner as Record<string, unknown>) : null;
    const po =
        d.partner_organization && typeof d.partner_organization === "object"
            ? (d.partner_organization as Record<string, unknown>)
            : null;

    const facultyEmailSup = pickDetailStr(sup, "contact", "official_email", "faculty_email");
    const facultyNameSup = pickDetailStr(sup, "supervisor_name", "supervisorName");
    /** Align with backend: faculty dashboard may authorize via partner_organization.official_email. */
    const facultyEmail =
        facultyEmailSup || pickDetailStr(po, "official_email", "email");
    const facultyName =
        facultyNameSup ||
        (!facultyEmailSup ? pickDetailStr(po, "contact_person_name", "contact_person") : "");
    const partnerOrg =
        pickDetailStr(sup, "partner_org_name", "external_partner_org_name") ||
        pickDetailStr(ext, "organization_name") ||
        pickDetailStr(exP, "organization_name") ||
        pickDetailStr(po, "organization_name", "name");
    const partnerPerson =
        pickDetailStr(sup, "partner_contact_person", "external_partner_contact_person") ||
        pickDetailStr(ext, "contact_person") ||
        pickDetailStr(exP, "contact_person") ||
        pickDetailStr(po, "contact_person");
    const partnerEmail =
        pickDetailStr(sup, "partner_email", "external_partner_email") ||
        pickDetailStr(ext, "official_email") ||
        pickDetailStr(exP, "official_email") ||
        pickDetailStr(po, "official_email", "email");

    return {
        student: {
            name: studentName,
            email: studentEmail,
            id: studentId,
            university,
            department,
            phone,
        },
        facultyEmail,
        facultyName,
        partnerOrg,
        partnerPerson,
        partnerEmail,
    };
}

function isStudentCreatedOpportunity(v: Record<string, unknown>): boolean {
    const raw = v.is_student_created ?? v.isStudentCreated;
    return raw === true || String(raw).toLowerCase() === "true";
}

function facultyApprovalPipelineApplies(v: Record<string, unknown>): boolean {
    if (isStudentCreatedOpportunity(v)) return true;
    if (typeof v.faculty_verification_token === "string" && v.faculty_verification_token.trim()) return true;
    if (typeof v.liaisonToken === "string" && v.liaisonToken.trim()) return true;
    return false;
}

function normalizeWhatsAppPhone(value: unknown): string {
    if (typeof value !== "string") return "";
    const digits = value.trim().replace(/\D/g, "");
    if (!digits) return "";
    if (digits.startsWith("00")) return digits.slice(2);
    if (digits.startsWith("0") && digits.length === 11) return `92${digits.slice(1)}`;
    if (digits.startsWith("3") && digits.length === 10) return `92${digits}`;
    return digits;
}

function readOpportunityCreatorPhone(row: Record<string, unknown>): string {
    const creator = row.creator && typeof row.creator === "object" ? (row.creator as Record<string, unknown>) : null;
    return (
        pickDetailStr(creator, "phone", "contact", "mobile") ||
        pickDetailStr(row, "creator_phone", "student_phone", "student_contact", "contact_phone", "phone")
    );
}

function isApprovalStepComplete(status: string): boolean {
    return ["approved", "verified", "skipped", "not_required", "not_applicable"].includes(status);
}

function opportunityRequiresPartnerApproval(row: Record<string, unknown>): boolean {
    if (row.requiresPartnerApproval === true || row.requires_partner_approval === true) return true;
    const sh = stakeholderRows(row);
    return Boolean(sh.partnerEmail || sh.partnerOrg);
}

type OpportunityReminderKind = "faculty" | "partner" | "faculty_and_partner" | "admin_review";

function pickOpportunityReminderKind(row: Record<string, unknown>): OpportunityReminderKind {
    const facultyPipeline = facultyApprovalPipelineApplies(row);
    const facultyStatus = normalizeApprovalState(row.faculty_approval_status ?? row.facultyApprovalStatus);
    const partnerStatus = normalizeApprovalState(row.partner_approval_status ?? row.partnerApprovalStatus);
    const requiresPartner = opportunityRequiresPartnerApproval(row);

    const facultyPending = facultyPipeline && !isApprovalStepComplete(facultyStatus);
    const partnerPending =
        requiresPartner && partnerStatus !== "not_applicable" && !isApprovalStepComplete(partnerStatus);

    if (facultyPending && partnerPending) return "faculty_and_partner";
    if (facultyPending) return "faculty";
    if (partnerPending) return "partner";

    const workflow = normalizeApprovalState(row.workflow_stage ?? row.workflowStage);
    if (workflow === "pending_admin" || workflow === "pending_approval") return "admin_review";
    return "faculty";
}

function readOpportunityReminderStudentName(row: Record<string, unknown>): string {
    const creator = row.creator && typeof row.creator === "object" ? (row.creator as Record<string, unknown>) : null;
    return pickDetailStr(creator, "name", "full_name", "fullName") || "Student";
}

function readOpportunityReminderTitle(row: Record<string, unknown>): string {
    return pickDetailStr(row, "title") || "your opportunity";
}

function buildOpportunityReminderText(row: Record<string, unknown>): string {
    const studentName = readOpportunityReminderStudentName(row);
    const title = readOpportunityReminderTitle(row);
    const kind = pickOpportunityReminderKind(row);

    if (kind === "partner") {
        return [
            `Dear ${studentName},`,
            "",
            `Reminder from CIEL PK: your opportunity, "${title}," is currently awaiting partner approval.`,
            "",
            "Please request your partner organization representative to register or log in to the CIEL PK dashboard using the same email ID you mentioned in the system and approve your project.",
            "",
            "Once approved, you will be able to add team members, if you are working in a team, and start your report.",
            "",
            "Thank you,",
            "Team CIEL PK",
        ].join("\n");
    }

    if (kind === "faculty_and_partner") {
        return [
            `Dear ${studentName},`,
            "",
            `Reminder from CIEL PK: your opportunity, "${title}," is currently awaiting both faculty and partner approval.`,
            "",
            "Please request your faculty supervisor and partner organization representative to register or log in to the CIEL PK dashboard using the same email IDs you mentioned in the system and approve your project.",
            "",
            "Once both approvals are completed, you will be able to add team members, if you are working in a team, and start your report.",
            "",
            "Thank you,",
            "Team CIEL PK",
        ].join("\n");
    }

    if (kind === "admin_review") {
        return [
            `Dear ${studentName},`,
            "",
            `Reminder from CIEL PK: your opportunity, "${title}," is currently awaiting final CIEL PK admin review.`,
            "",
            "No further action is required from your faculty supervisor or partner at this stage. Your submission is in the CIEL PK review queue.",
            "",
            "Thank you,",
            "Team CIEL PK",
        ].join("\n");
    }

    return [
        `Dear ${studentName},`,
        "",
        `Reminder from CIEL PK: your opportunity, "${title}," is currently awaiting faculty approval.`,
        "",
        "Please request your faculty supervisor to register or log in to the CIEL PK dashboard using the same email ID you mentioned in the system and approve your project.",
        "",
        "Once approved, you will be able to add team members, if you are working in a team, and start your report.",
        "",
        "Thank you,",
        "Team CIEL PK",
    ].join("\n");
}

function buildOpportunityReminderWhatsAppUrl(row: Record<string, unknown>): string {
    const phone = normalizeWhatsAppPhone(readOpportunityCreatorPhone(row));
    if (!phone) return "";
    const message = buildOpportunityReminderText(row);
    return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export default function AdminApprovalsPage() {
    const router = useRouter();
    const [activeTab, setActiveTab] = useState<"registrations" | "projects">("registrations");

    const [isLoading, setIsLoading] = useState(true);
    const [didBootstrapCounts, setDidBootstrapCounts] = useState(false);
    const [opportunities, setOpportunities] = useState<any[]>([]);
    const [pendingUsers, setPendingUsers] = useState<any[]>([]);

    const [searchQuery, setSearchQuery] = useState("");
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage] = useState(10);
    const [opportunityQueue, setOpportunityQueue] = useState<OpportunityQueueFilter>("pending");
    const [pendingWaiter, setPendingWaiter] = useState<PendingWaiterFilter>("all");
    const [opportunitySort, setOpportunitySort] = useState<OpportunitySortOption>("submitted_newest");
    const [opportunityCreatorFilter, setOpportunityCreatorFilter] = useState<OpportunityCreatorFilter>("all");
    const [opportunityDateFrom, setOpportunityDateFrom] = useState("");
    const [opportunityDateTo, setOpportunityDateTo] = useState("");

    // Modal States
    const [selectedOpportunity, setSelectedOpportunity] = useState<any | null>(null);
    const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
    const [historyRow, setHistoryRow] = useState<Record<string, unknown> | null>(null);
    const [opportunityDetail, setOpportunityDetail] = useState<Record<string, unknown> | null>(null);
    const [opportunityDetailLoading, setOpportunityDetailLoading] = useState(false);

    const [rejectId, setRejectId] = useState<string | null>(null);
    const [rejectType, setRejectType] = useState<'opportunity' | 'user'>('opportunity');
    const [rejectReason, setRejectReason] = useState("");
    const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
    const [opportunityReviewMode, setOpportunityReviewMode] = useState<"revise" | "reject_permanent">("revise");
    const [approveSubmittingKey, setApproveSubmittingKey] = useState<string | null>(null);
    const [approveTarget, setApproveTarget] = useState<{ id: string; title: string } | null>(null);
    const [approveInstructions, setApproveInstructions] = useState("");
    const autoOpenedIdRef = useRef<string | null>(null);
    const { begin } = useAbortableFetch();
    const [pendingRows, setPendingRows] = useState<any[]>([]);
    const [rejectSubmitting, setRejectSubmitting] = useState(false);
    const [liveConfirm, setLiveConfirm] = useState<{
        id: string;
        mode: "revise" | "reject_permanent";
        title: string;
    } | null>(null);
    const [registrationSort, setRegistrationSort] = useState<"default" | "oldest" | "newest">("default");
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
    const [bulkRunning, setBulkRunning] = useState(false);
    const [bulkResults, setBulkResults] = useState<BulkResult[] | null>(null);

    const fetchPendingOpportunities = useCallback(async (options?: { withLoading?: boolean }) => {
        const run = begin();
        if (options?.withLoading !== false) setIsLoading(true);
        const loadQueue = async (queue: OpportunityQueueFilter): Promise<any[] | null> => {
            const params = new URLSearchParams();
            params.set("queue", queue);
            params.set("limit", String(QUEUE_LIMIT));
            const res = await authenticatedFetch(`/api/v1/admin/opportunities/approval-queue?${params.toString()}`, {
                signal: run.signal,
            });
            if (res && res.ok) {
                const data = await res.json();
                const raw =
                    (Array.isArray(data?.data) && data.data) ||
                    (Array.isArray(data?.opportunities) && data.opportunities) ||
                    (Array.isArray(data?.items) && data.items) ||
                    (Array.isArray(data) ? data : []);
                if (data?.success !== false && Array.isArray(raw)) return raw;
                return [];
            }
            if (res && !res.ok) {
                const msg = await readErrorMessage(res, "Failed to load opportunity requests");
                if (run.isCurrent()) toast.error(msg);
            }
            return null;
        };
        try {
            // Tab badges always describe the pending queue, regardless of which queue is shown.
            const [selected, pending] = await Promise.all([
                loadQueue(opportunityQueue),
                opportunityQueue === "pending"
                    ? Promise.resolve<any[] | null>(null)
                    : loadQueue("pending").catch((e) => {
                          if (isAbortError(e)) throw e;
                          return null;
                      }),
            ]);
            if (!run.isCurrent()) return;
            if (selected) {
                setOpportunities(selected);
                if (opportunityQueue === "pending") setPendingRows(selected);
            }
            if (pending) setPendingRows(pending);
        } catch (error) {
            if (isAbortError(error)) return;
            console.error("Failed to fetch opportunities", error);
            if (run.isCurrent()) toast.error("Failed to load opportunity requests");
        } finally {
            if (options?.withLoading !== false && run.isCurrent()) setIsLoading(false);
        }
    }, [opportunityQueue, begin]);

    const fetchPendingUsers = async (options?: { withLoading?: boolean }) => {
        if (options?.withLoading !== false) setIsLoading(true);
        try {
            const res = await authenticatedFetch(`/api/v1/admin/users/pending`);
            if (res && res.ok) {
                const data = await res.json();
                if (data.success) {
                    setPendingUsers(data.data || []);
                }
            } else {
                toast.error("Could not load pending user approvals. Refresh to retry.");
            }
        } catch (error) {
            console.error("Failed to fetch users", error);
            toast.error("Could not load pending user approvals. Refresh to retry.");
        } finally {
            if (options?.withLoading !== false) setIsLoading(false);
        }
    };

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true);
            await Promise.all([
                fetchPendingUsers({ withLoading: false }),
                fetchPendingOpportunities({ withLoading: false }),
            ]);
            if (!cancelled) {
                setDidBootstrapCounts(true);
                setIsLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- bootstrap once on mount
    }, []);

    useEffect(() => {
        if (!didBootstrapCounts) return;
        if (activeTab === 'projects') {
            void fetchPendingOpportunities();
        } else if (activeTab === 'registrations') {
            void fetchPendingUsers();
        }
    }, [activeTab, didBootstrapCounts, opportunityQueue, fetchPendingOpportunities]);

    useEffect(() => {
        if (typeof window === "undefined") return;
        const currentSearch = new URLSearchParams(window.location.search);
        if (currentSearch.get("opportunity") || currentSearch.get("id") || currentSearch.get("tab") === "pending") {
            setActiveTab("projects");
        }
        const requestedTab = currentSearch.get("tab") || currentSearch.get("queue");
        const mapped: Record<string, OpportunityControlTab> = {
            drafts: "drafts",
            draft: "drafts",
            pending_faculty: "pending_faculty",
            faculty: "pending_faculty",
            pending_partner: "pending_partner",
            partner: "pending_partner",
            pending_admin: "pending_admin",
            ciel: "pending_admin",
            pending: "pending",
            revision: "revision",
            approved: "approved",
            closed: "closed",
            rejected: "closed",
            all: "all",
        };
        const next = requestedTab ? mapped[requestedTab] : undefined;
        if (next) {
            const mappedQueue = controlTabToQueue(next);
            setOpportunityQueue(mappedQueue.queue);
            setPendingWaiter(mappedQueue.waiter);
        }
    }, []);

    useEffect(() => {
        if (typeof window === "undefined" || isLoading) return;
        const currentSearch = new URLSearchParams(window.location.search);
        const opportunityId = currentSearch.get("opportunity") || currentSearch.get("id");
        if (!opportunityId || autoOpenedIdRef.current === opportunityId) return;
        const match = opportunities.find((row) => String(row?.id) === opportunityId);
        if (!match) return;
        autoOpenedIdRef.current = opportunityId;
        setActiveTab("projects");
        setSelectedOpportunity(match);
        setIsDetailModalOpen(true);
    }, [isLoading, opportunities]);

    const handleApprove = async (
        id: string,
        type: 'opportunity' | 'user' = 'opportunity',
        instructions = "",
    ): Promise<boolean> => {
        const submittingKey = `${type}:${id}`;
        if (approveSubmittingKey === submittingKey || bulkRunning) return false;
        if (type === "opportunity") {
            const row = opportunities.find((o) => String(o?.id) === String(id)) as Record<string, unknown> | undefined;
            if (row && !readAdminCanApprove(row)) return false;
        }
        const endpoint = type === 'opportunity'
            ? `/api/v1/admin/opportunities/${id}/approve`
            : `/api/v1/admin/users/${id}/approve`;

        setApproveSubmittingKey(submittingKey);
        try {
            const note = type === "opportunity" ? instructions.trim() : "";
            const res = await authenticatedFetch(endpoint, {
                method: 'POST',
                ...(note ? { body: JSON.stringify({ instructions: note }) } : {}),
            });
            if (res && res.ok) {
                toast.success(
                    type === "opportunity"
                        ? note
                            ? "Project approved. Instructions sent to the creator."
                            : "Project approved."
                        : "User approved.",
                );
                if (type === 'opportunity') {
                    await fetchPendingOpportunities({ withLoading: false });
                } else {
                    setPendingUsers(prev => prev.filter(c => c.id !== id));
                }
                return true;
            } else if (res?.status === 403) {
                toast.error("Not authorized to perform this approval.");
            } else if (res) {
                toast.error(await readErrorMessage(res, "Approval request failed."));
            }
        } catch (error) {
            console.error("Failed to approve", error);
            toast.error("Approval request failed.");
        } finally {
            setApproveSubmittingKey((prev) => (prev === submittingKey ? null : prev));
        }
        return false;
    };

    /** Opportunity approve goes through a short modal so CIEL PK can add instructions for the creator. */
    const openApproveModal = (row: Record<string, unknown> | null | undefined, id: string) => {
        if (bulkRunning) return;
        setApproveInstructions("");
        setApproveTarget({ id: String(id), title: rowTitle(row) });
    };

    const closeApproveModal = () => {
        if (approveTarget && approveSubmittingKey === `opportunity:${approveTarget.id}`) return;
        setApproveTarget(null);
    };

    const confirmApproveWithInstructions = async () => {
        if (!approveTarget) return;
        const ok = await handleApprove(approveTarget.id, "opportunity", approveInstructions);
        if (ok) {
            setApproveTarget(null);
            setApproveInstructions("");
        }
    };

    const handleRejectClick = (
        id: string,
        type: "opportunity" | "user" = "opportunity",
        mode: "revise" | "reject_permanent" = "revise",
        skipLiveConfirm = false,
    ) => {
        if (type === "opportunity" && !skipLiveConfirm) {
            const row = (opportunities.find((o) => String(o?.id) === String(id)) ??
                (selectedOpportunity && String(selectedOpportunity.id) === String(id) ? selectedOpportunity : null)) as
                | Record<string, unknown>
                | null;
            if (row && (readAdminApproved(row) || readWorkflowStage(row) === "live")) {
                setLiveConfirm({ id, mode, title: rowTitle(row) });
                return;
            }
        }
        setRejectId(id);
        setRejectType(type);
        setOpportunityReviewMode(mode);
        setRejectReason("");
        setIsRejectModalOpen(true);
    };

    const handleChatWithPartner = async (item: any) => {
        // Find the user ID for the partner. 
        // For registrations, it's the user's ID. 
        // For opportunities, it should be the partner's user ID.
        const partnerUserId = item.partner_id || item.userId || item.creatorId || (activeTab === 'registrations' ? item.id : null);

        if (!partnerUserId) {
            console.error("Partner user ID not found");
            // Fallback: try to find by organization or name if needed, but we need an ID for a direct chat
            return;
        }

        try {
            const res = await authenticatedFetch("/api/v1/chat/conversations", {
                method: "POST",
                body: JSON.stringify({
                    participantIds: [partnerUserId],
                    type: "DIRECT"
                })
            });

            if (res && res.ok) {
                const data = await res.json();
                if (data.success) {
                    router.push(`/dashboard/admin/messages?conversationId=${data.data.id}`);
                }
            }
        } catch (error) {
            console.error("Failed to start chat", error);
        }
    };

    const confirmReject = async () => {
        if (!rejectId || rejectSubmitting) return;
        const reason = rejectReason.trim();
        if (!reason) {
            toast.error("A reason is required.");
            return;
        }

        setRejectSubmitting(true);
        try {
            const endpoint =
                rejectType === "opportunity"
                    ? opportunityReviewMode === "revise"
                        ? `/api/v1/admin/opportunities/${rejectId}/revise`
                        : `/api/v1/admin/opportunities/${rejectId}/reject`
                    : `/api/v1/admin/users/${rejectId}/reject`;

            const res = await authenticatedFetch(endpoint, {
                method: "POST",
                body: JSON.stringify({ reason }),
            });

            if (res && res.ok) {
                toast.success(
                    rejectType === "opportunity" && opportunityReviewMode === "revise"
                        ? "Revision request sent."
                        : "Request rejected.",
                );
                const doneId = rejectId;
                setIsRejectModalOpen(false);
                setRejectId(null);
                if (rejectType === "opportunity") {
                    await fetchPendingOpportunities({ withLoading: false });
                } else {
                    setPendingUsers((prev) => prev.filter((c) => c.id !== doneId));
                }
            } else if (res) {
                toast.error(await readErrorMessage(res, "Review action failed"));
            } else {
                toast.error("Review action failed. Check your connection and try again.");
            }
        } catch (error) {
            console.error("Failed to submit review action", error);
            toast.error("Could not reach the server. Please try again.");
        } finally {
            setRejectSubmitting(false);
        }
    };

    const closeRejectModal = () => {
        if (rejectSubmitting) return;
        setIsRejectModalOpen(false);
    };

    // Filter & Pagination Logic
    const waiterCounts = useMemo(() => {
        const counts = { faculty: 0, partner: 0, admin: 0, all: pendingRows.length };
        for (const item of pendingRows) {
            const role = readRowWaiterRole(item as Record<string, unknown>);
            if (role === "faculty" || role === "partner" || role === "admin") counts[role] += 1;
        }
        return counts;
    }, [pendingRows]);

    const truncated = opportunities.length >= QUEUE_LIMIT || pendingRows.length >= QUEUE_LIMIT;

    const filteredItems = useMemo(() => {
        const items = activeTab === "projects" ? opportunities : pendingUsers;
        if (activeTab !== "projects") {
            const sortRegs = (list: any[]) => {
                if (registrationSort === "default") return list;
                const dir = registrationSort === "oldest" ? 1 : -1;
                return [...list].sort(
                    (a, b) =>
                        dir *
                        (registrationSubmittedMs(a as Record<string, unknown>) -
                            registrationSubmittedMs(b as Record<string, unknown>)),
                );
            };
            if (!searchQuery) return sortRegs(items);
            const lowerQuery = searchQuery.toLowerCase();
            return sortRegs(items).filter((item) => {
                const row = item as Record<string, unknown>;
                const teammates = pendingBrowseTeammatesForDisplay(row);
                const teamHay = teammates.map((m) => `${m.name} ${m.email}`).join(" ");
                return (
                    item.name?.toLowerCase().includes(lowerQuery) ||
                    item.email?.toLowerCase().includes(lowerQuery) ||
                    (typeof item.opportunity === "string" && item.opportunity.toLowerCase().includes(lowerQuery)) ||
                    teamHay.toLowerCase().includes(lowerQuery)
                );
            });
        }

        const q = searchQuery.trim().toLowerCase();
        const fromMs = opportunityDateFrom ? new Date(`${opportunityDateFrom}T00:00:00`).getTime() : null;
        const toMs = opportunityDateTo ? new Date(`${opportunityDateTo}T23:59:59.999`).getTime() : null;

        let list = items.filter((item) => {
            const row = item as Record<string, unknown>;
            const creator =
                row.creator && typeof row.creator === "object" ? (row.creator as Record<string, unknown>) : null;
            const creatorHay = creator
                ? `${creator.name ?? ""} ${creator.email ?? ""} ${creator.university ?? ""}`
                : "";
            const haystack = [
                item.title,
                item.partner_name,
                readFlowStatus(row),
                readWorkflowStage(row),
                creatorHay,
            ]
                .filter((v) => typeof v === "string" && v.trim())
                .join(" ")
                .toLowerCase();

            const matchesSearch = !q || haystack.includes(q);
            const submittedMs = opportunitySubmittedMs(row);
            const matchesFrom = fromMs == null || submittedMs >= fromMs;
            const matchesTo = toMs == null || submittedMs <= toMs;

            let matchesCreator = true;
            if (opportunityCreatorFilter === "student") {
                matchesCreator = readIsStudentCreated(row);
            } else if (opportunityCreatorFilter === "faculty") {
                matchesCreator = !readIsStudentCreated(row);
            }

            return matchesSearch && matchesFrom && matchesTo && matchesCreator;
        });

        if (opportunityQueue === "pending" && pendingWaiter !== "all") {
            list = list.filter((item) => {
                const row = item as Record<string, unknown>;
                const role = String(row.currently_with_role ?? row.currentlyWithRole ?? "")
                    .trim()
                    .toLowerCase();
                return role === pendingWaiter;
            });
        }

        list = [...list].sort((a, b) => {
            const rowA = a as Record<string, unknown>;
            const rowB = b as Record<string, unknown>;
            if (opportunitySort === "submitted_newest") {
                return opportunitySubmittedMs(rowB) - opportunitySubmittedMs(rowA);
            }
            if (opportunitySort === "submitted_oldest") {
                return opportunitySubmittedMs(rowA) - opportunitySubmittedMs(rowB);
            }
            if (opportunitySort === "title_az") {
                return String(a.title ?? "").localeCompare(String(b.title ?? ""));
            }
            return 0;
        });

        return list;
    }, [
        activeTab,
        opportunities,
        pendingUsers,
        searchQuery,
        opportunityDateFrom,
        opportunityDateTo,
        opportunityCreatorFilter,
        opportunitySort,
        opportunityQueue,
        pendingWaiter,
        registrationSort,
    ]);
    const totalPages = Math.ceil(filteredItems.length / itemsPerPage);
    const paginatedItems = filteredItems.slice(
        (currentPage - 1) * itemsPerPage,
        currentPage * itemsPerPage
    );

    const bulkEligibleRows = useMemo(() => {
        if (activeTab !== "projects" || opportunityQueue !== "pending") return [];
        return filteredItems.filter((item) => {
            const row = item as Record<string, unknown>;
            return (
                readAdminCanApproveExplicit(row) &&
                !(readAdminApproved(row) || readWorkflowStage(row) === "live")
            );
        });
    }, [filteredItems, activeTab, opportunityQueue]);
    const bulkSelectedRows = useMemo(
        () => bulkEligibleRows.filter((r) => selectedIds.has(String(r.id))),
        [bulkEligibleRows, selectedIds],
    );
    const allEligibleSelected =
        bulkEligibleRows.length > 0 && bulkSelectedRows.length === bulkEligibleRows.length;

    const toggleSelected = (id: string) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };
    const toggleSelectAll = () => {
        setSelectedIds(allEligibleSelected ? new Set() : new Set(bulkEligibleRows.map((r) => String(r.id))));
    };

    const runBulkApprove = async () => {
        if (bulkRunning || bulkSelectedRows.length === 0) return;
        const targets = bulkSelectedRows.map((r) => ({ id: String(r.id), title: rowTitle(r as Record<string, unknown>) }));
        setBulkRunning(true);
        setBulkConfirmOpen(false);
        const results: BulkResult[] = [];
        let stopped = false;
        for (const t of targets) {
            if (stopped) {
                results.push({ ...t, status: "skipped", message: "Not attempted (stopped after a network failure)" });
                continue;
            }
            try {
                const res = await authenticatedFetch(`/api/v1/admin/opportunities/${t.id}/approve`, { method: "POST" });
                if (res && res.ok) {
                    results.push({ ...t, status: "ok" });
                } else if (res) {
                    results.push({ ...t, status: "failed", message: await readErrorMessage(res, "Approval failed") });
                } else {
                    results.push({ ...t, status: "failed", message: "No response from server" });
                    stopped = true;
                }
            } catch (error) {
                console.error("Bulk approve network failure", error);
                results.push({ ...t, status: "failed", message: "Network error" });
                stopped = true;
            }
        }
        setBulkResults(results);
        setSelectedIds(new Set());
        const okCount = results.filter((r) => r.status === "ok").length;
        if (okCount === results.length) toast.success(`${okCount} opportunit${okCount === 1 ? "y" : "ies"} approved.`);
        else toast.error(`${okCount} of ${results.length} approved. See the summary below.`);
        try {
            await fetchPendingOpportunities({ withLoading: false });
        } finally {
            setBulkRunning(false);
        }
    };

    // Reset page when tab or search changes
    useEffect(() => {
        setCurrentPage(1);
    }, [activeTab, searchQuery, opportunityQueue, pendingWaiter, opportunitySort, opportunityCreatorFilter, opportunityDateFrom, opportunityDateTo, registrationSort]);

    const resetOpportunityFilters = () => {
        setSearchQuery("");
        setOpportunityQueue("pending");
        setPendingWaiter("all");
        setOpportunitySort("submitted_newest");
        setOpportunityCreatorFilter("all");
        setOpportunityDateFrom("");
        setOpportunityDateTo("");
    };
    const controlTab = deriveOpportunityControlTab(opportunityQueue, pendingWaiter);
    const applyControlTab = (tab: OpportunityControlTab) => {
        const mapped = controlTabToQueue(tab);
        setOpportunityQueue(mapped.queue);
        setPendingWaiter(mapped.waiter);
        if (typeof window !== "undefined") {
            const params = new URLSearchParams(window.location.search);
            params.set("tab", tab);
            window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
        }
    };

    useEffect(() => {
        if (!isDetailModalOpen || !selectedOpportunity?.id) {
            setOpportunityDetail(null);
            return;
        }
        let cancelled = false;
        (async () => {
            setOpportunityDetailLoading(true);
            setOpportunityDetail(null);
            try {
                const res = await authenticatedFetch(`/api/v1/opportunities/detail`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ id: selectedOpportunity.id }),
                });
                if (!res?.ok || cancelled) return;
                const json = await res.json();
                const d = json?.data as Record<string, unknown> | undefined;
                if (!cancelled && d && typeof d === "object") {
                    setOpportunityDetail(d);
                }
            } catch {
                if (!cancelled) setOpportunityDetail(null);
            } finally {
                if (!cancelled) setOpportunityDetailLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [isDetailModalOpen, selectedOpportunity?.id]);

    const adminDetailView = useMemo(() => {
        if (!selectedOpportunity) return null;
        const d = opportunityDetail;
        if (d && typeof d === "object") {
            return { ...selectedOpportunity, ...d } as Record<string, unknown>;
        }
        return selectedOpportunity as Record<string, unknown>;
    }, [selectedOpportunity, opportunityDetail]);

    return (
        <div className="p-0 lg:p-8">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
                <div>
                    <h1 className="mb-2 text-2xl font-bold text-slate-900 sm:text-3xl">Pending Approvals</h1>
                    <p className="text-slate-500">Review and approve registration requests and project proposals.</p>
                </div>

                {/* Search Bar */}
                <div className="relative w-full md:w-72">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                        type="text"
                        placeholder={
                            activeTab === "projects"
                                  ? "Search projects..."
                                  : "Search users..."
                        }
                        className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                </div>
            </div>

            {/* Tabs */}
            <div className="mb-8 flex gap-6 overflow-x-auto border-b border-slate-200">
                <button
                    onClick={() => setActiveTab("registrations")}
                    className={`pb-4 px-2 text-sm font-bold transition-colors relative ${activeTab === "registrations" ? "text-blue-600" : "text-slate-500 hover:text-slate-700"}`}
                >
                    <div className="flex items-center gap-2">
                        <UserPlus className="w-4 h-4" /> User & Participation Requests
                        <span className="bg-red-100 text-red-600 text-xs px-2 py-0.5 rounded-full">{pendingUsers.length}</span>
                    </div>
                    {activeTab === "registrations" && <div className="absolute bottom-0 left-0 w-full h-0.5 bg-blue-600 rounded-t-full"></div>}
                </button>
                <button
                    onClick={() => setActiveTab("projects")}
                    className={`pb-4 px-2 text-sm font-bold transition-colors relative ${activeTab === "projects" ? "text-blue-600" : "text-slate-500 hover:text-slate-700"}`}
                >
                    <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4" /> Opportunity Requests
                        <span className="bg-slate-100 text-slate-600 text-xs px-2 py-0.5 rounded-full" title="Pending opportunities">{pendingRows.length}</span>
                    </div>
                    {activeTab === "projects" && <div className="absolute bottom-0 left-0 w-full h-0.5 bg-blue-600 rounded-t-full"></div>}
                </button>
            </div>

            {activeTab === "registrations" && (
                <div className="mb-4 flex items-center gap-2">
                    <ArrowUpDown className="h-4 w-4 text-slate-400" aria-hidden />
                    <select
                        aria-label="Sort registrations"
                        value={registrationSort}
                        onChange={(e) => setRegistrationSort(e.target.value as "default" | "oldest" | "newest")}
                        className="h-10 w-full max-w-xs rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-blue-400"
                    >
                        <option value="default">Default order</option>
                        <option value="oldest">Oldest waiting first</option>
                        <option value="newest">Newest first</option>
                    </select>
                </div>
            )}

            {activeTab === "projects" && (
                <div className="mb-4 space-y-3">
                    <div className="rounded-lg border border-blue-100 bg-blue-50/90 px-4 py-3 text-sm text-slate-700">
                        <span className="font-semibold text-slate-900">CIEL Opportunity Control.</span> Drafts are
                        oversight-only. Faculty / Partner tabs are waiters still upstream.{" "}
                        <strong>Pending CIEL</strong> is the final-approve queue. Approve/Reject APIs are unchanged.
                    </div>
                    <div className="rounded-[20px] border border-slate-200 bg-white p-4 shadow-sm space-y-3">
                        <div className="flex flex-wrap gap-2">
                            {(
                                [
                                    ["drafts", "Drafts"],
                                    ["pending_faculty", `Pending Faculty (${waiterCounts.faculty})`],
                                    ["pending_partner", `Pending Partner (${waiterCounts.partner})`],
                                    ["pending_admin", `Pending CIEL (${waiterCounts.admin})`],
                                    ["pending", `All pending (${waiterCounts.all})`],
                                    ["revision", "Action required"],
                                    ["approved", "Published"],
                                    ["closed", "Closed"],
                                    ["all", "All in workflow"],
                                ] as const
                            ).map(([id, label]) => (
                                <button
                                    key={id}
                                    type="button"
                                    onClick={() => applyControlTab(id)}
                                    className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                                        controlTab === id
                                            ? "bg-blue-600 text-white"
                                            : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                                    }`}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
                            <div className="relative w-full xl:w-44 shrink-0">
                                <select
                                    value={opportunityCreatorFilter}
                                    onChange={(e) =>
                                        setOpportunityCreatorFilter(e.target.value as OpportunityCreatorFilter)
                                    }
                                    className="h-12 w-full appearance-none rounded-xl border border-slate-200 bg-white px-4 pr-10 text-sm font-medium text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
                                >
                                    <option value="all">Creator: All</option>
                                    <option value="student">Student-created</option>
                                    <option value="faculty">Faculty / partner</option>
                                </select>
                                <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                            </div>
                            <div className="relative w-full xl:w-52 shrink-0">
                                <ArrowUpDown className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                <select
                                    value={opportunitySort}
                                    onChange={(e) => setOpportunitySort(e.target.value as OpportunitySortOption)}
                                    className="h-12 w-full appearance-none rounded-xl border border-slate-200 bg-white pl-9 pr-8 text-sm font-medium text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
                                >
                                    <option value="submitted_newest">Newest submitted first</option>
                                    <option value="submitted_oldest">Oldest submitted first</option>
                                    <option value="title_az">Project title A → Z</option>
                                </select>
                            </div>
                            <button
                                type="button"
                                onClick={resetOpportunityFilters}
                                className="h-12 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
                            >
                                Reset filters
                            </button>
                        </div>
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:flex-wrap">
                            <label className="flex items-center gap-2 text-sm text-slate-600">
                                <span className="font-medium whitespace-nowrap">Submitted from</span>
                                <input
                                    type="date"
                                    value={opportunityDateFrom}
                                    onChange={(e) => setOpportunityDateFrom(e.target.value)}
                                    className="h-11 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-400"
                                />
                            </label>
                            <label className="flex items-center gap-2 text-sm text-slate-600">
                                <span className="font-medium whitespace-nowrap">Submitted to</span>
                                <input
                                    type="date"
                                    value={opportunityDateTo}
                                    onChange={(e) => setOpportunityDateTo(e.target.value)}
                                    className="h-11 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-400"
                                />
                            </label>
                            <span className="text-sm text-slate-500">
                                Showing {filteredItems.length} of {opportunities.length} loaded
                            </span>
                        </div>
                    </div>
                    {truncated ? (
                        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">
                            Only the first {QUEUE_LIMIT} rows are loaded. Search, date, creator and sort filters apply to the
                            loaded rows only, so older items may not appear. Narrow the queue tab to see the rest.
                        </div>
                    ) : null}
                    {bulkEligibleRows.length > 0 ? (
                        <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                                <input
                                    type="checkbox"
                                    checked={allEligibleSelected}
                                    onChange={toggleSelectAll}
                                    disabled={bulkRunning}
                                    className="h-4 w-4"
                                />
                                Select all ready to approve ({bulkEligibleRows.length})
                            </label>
                            <button
                                type="button"
                                onClick={() => setBulkConfirmOpen(true)}
                                disabled={bulkSelectedRows.length === 0 || bulkRunning}
                                className="inline-flex items-center justify-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-sm font-bold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {bulkRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                                Approve selected ({bulkSelectedRows.length})
                            </button>
                        </div>
                    ) : null}
                    {bulkResults ? (
                        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm">
                            <div className="mb-2 flex items-start justify-between gap-3">
                                <p className="font-semibold text-slate-900">
                                    Bulk approval: {bulkResults.filter((r) => r.status === "ok").length} approved,{" "}
                                    {bulkResults.filter((r) => r.status === "failed").length} failed,{" "}
                                    {bulkResults.filter((r) => r.status === "skipped").length} not attempted
                                </p>
                                <button
                                    type="button"
                                    onClick={() => setBulkResults(null)}
                                    className="shrink-0 text-xs font-bold text-slate-500 hover:text-slate-700"
                                >
                                    Dismiss
                                </button>
                            </div>
                            <ul className="max-h-48 space-y-1 overflow-y-auto">
                                {bulkResults.map((r) => (
                                    <li key={r.id} className="break-words text-slate-700">
                                        <span
                                            className={`mr-2 font-bold ${
                                                r.status === "ok"
                                                    ? "text-emerald-700"
                                                    : r.status === "failed"
                                                      ? "text-red-600"
                                                      : "text-slate-500"
                                            }`}
                                        >
                                            {r.status === "ok" ? "Approved" : r.status === "failed" ? "Failed" : "Skipped"}
                                        </span>
                                        {r.title}
                                        {r.message ? <span className="text-slate-500"> — {r.message}</span> : null}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ) : null}
                </div>
            )}

            <>
            <div className="grid grid-cols-1 gap-4">
                {activeTab === "registrations" ? (
                    paginatedItems.map((req) => {
                        const reqRow = req as Record<string, unknown>;
                        const teammates = pendingBrowseTeammatesForDisplay(reqRow);
                        const orgLower = String(req.organization_type ?? "").toLowerCase();
                        const isTeamCard = orgLower === "team" || teammates.length > 0;
                        return (
                        <div key={req.id} className="flex flex-col items-stretch justify-between gap-4 rounded-xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6 lg:flex-row lg:items-center">
                            <div className="min-w-0">
                                <h3 className="text-lg font-bold text-slate-900">{req.name}</h3>
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500 mt-1">
                                    <span className="bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded font-bold text-[10px] uppercase tracking-wider">{req.organization_type || "User"}</span>
                                    {/* Naya Status Badge */}
                                    {req.status === 'pending_ciel_approval' && (
                                        <span className="bg-amber-50 text-amber-700 px-2 py-0.5 rounded font-bold text-[10px] uppercase tracking-wider ml-2">
                                            Identity Verified (CIEL Review)
                                        </span>
                                    )}
                                    {req.opportunity && (
                                        <span className="font-bold text-slate-700 flex items-center gap-1">
                                            <FileText className="w-3.5 h-3.5 text-blue-500" />
                                            {req.opportunity}
                                        </span>
                                    )}
                                    <span className="break-all">{req.email}</span>
                                    {isTeamCard ? (
                                        <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-violet-800">
                                            Team apply
                                        </span>
                                    ) : null}
                                    <span>
                                        • Applied: {formatDateTime(req.created_at || req.createdAt || req.submitted_at || req.submittedAt)}
                                    </span>
                                    <AgingChip since={req.created_at || req.createdAt || req.submitted_at || req.submittedAt} />
                                </div>
                                {teammates.length > 0 ? (
                                    <div className="mt-3 max-w-xl rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                                        <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                                            <Users className="h-3.5 w-3.5 shrink-0" aria-hidden />
                                            Teammates ({teammates.length})
                                        </p>
                                        <ul className="space-y-1 text-sm text-slate-700">
                                            {teammates.map((m, idx) => (
                                                <li key={`${m.email}-${idx}`} className="break-words">
                                                    <strong className="text-slate-800">{m.name}</strong>
                                                    <span className="break-all text-slate-600"> · {m.email}</span>
                                                </li>
                                            ))}
                                        </ul>
                                        <p className="mt-2 text-xs text-slate-500">
                                            Applicant above is the team lead; listed peers are from the student&apos;s application.
                                        </p>
                                    </div>
                                ) : null}
                            </div>
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                                <button
                                    onClick={() => handleRejectClick(req.id, 'user')}
                                    disabled={rejectSubmitting}
                                    className="disabled:opacity-60 flex items-center justify-center gap-2 rounded-lg bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-600 transition-colors hover:bg-red-50 hover:text-red-600">
                                    <XCircle className="w-4 h-4" /> Reject
                                </button>
                                <button
                                    onClick={() => handleApprove(req.id, 'user')}
                                    disabled={approveSubmittingKey === `user:${req.id}`}
                                    className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-200 transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">
                                    {approveSubmittingKey === `user:${req.id}` ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin" /> Approving...
                                        </>
                                    ) : (
                                        <>
                                            <CheckCircle className="w-4 h-4" /> {req.opportunity ? 'Approve Participation' : 'Approve User'}
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                        );
                    })
                ) : (
                    paginatedItems.map((proj) => {
                        const projRow = proj as Record<string, unknown>;
                        const flowLabel = readFlowStatus(projRow);
                        const canAdminApprove = readAdminCanApprove(projRow);
                        const isLiveApproved =
                            readAdminApproved(projRow) || readWorkflowStage(projRow) === "live";
                        const showApproveButton =
                            opportunityQueue === "pending" && !isLiveApproved;
                        const isDraftRow =
                            opportunityQueue === "draft" ||
                            String(projRow.status ?? "").toLowerCase() === "draft" ||
                            projRow.linked_draft === true ||
                            projRow.linkedDraft === true;
                        const showPostApprovalActions =
                            isLiveApproved ||
                            opportunityQueue === "approved" ||
                            opportunityQueue === "all";
                        const reminderWhatsAppUrl = buildOpportunityReminderWhatsAppUrl(projRow);
                        const canRequestRevision = canRequestOpportunityRevision(projRow);
                        const waiterRole = String(projRow.currently_with_role ?? projRow.currentlyWithRole ?? "")
                            .trim()
                            .toLowerCase();
                        const approvalModel = buildOpportunityApprovalModel(projRow, "admin", {
                            mode: showApproveButton ? "pending" : "decided",
                        });
                        const partnerInvite = approvalModel.chainContact.partnerInvite;
                        return (
                        <OpportunityApprovalCard
                            key={proj.id}
                            {...approvalModel}
                            statusPill={flowLabel || undefined}
                            actions={
                            <div className="flex w-full flex-wrap items-center justify-start gap-2">
                                {bulkEligibleRows.some((r) => String(r.id) === String(proj.id)) ? (
                                    <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                                        <input
                                            type="checkbox"
                                            checked={selectedIds.has(String(proj.id))}
                                            onChange={() => toggleSelected(String(proj.id))}
                                            disabled={bulkRunning}
                                            className="h-4 w-4"
                                            aria-label={`Select ${rowTitle(projRow)} for bulk approval`}
                                        />
                                        Select
                                    </label>
                                ) : null}
                                {opportunityQueue === "pending" ? (
                                    <AgingChip
                                        since={
                                            (projRow.submitted_at ??
                                                projRow.submittedAt ??
                                                projRow.created_at ??
                                                projRow.createdAt) as string | undefined
                                        }
                                    />
                                ) : null}
                                <button
                                    type="button"
                                    title="View full opportunity details"
                                    aria-label="View opportunity details"
                                    onClick={() => {
                                        setSelectedOpportunity(proj);
                                        setIsDetailModalOpen(true);
                                    }}
                                    className="p-2.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 transition-colors shadow-sm"
                                >
                                    <Eye className="w-5 h-5" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSelectedOpportunity(proj);
                                        setIsDetailModalOpen(true);
                                    }}
                                    className="text-slate-500 hover:text-blue-600 text-sm font-bold hidden sm:flex items-center gap-1"
                                >
                                    Details <ArrowRight className="w-4 h-4" />
                                </button>
                                {readApprovalHistory(projRow).length > 0 ? (
                                    <button
                                        type="button"
                                        title="Version & approval history"
                                        aria-label="Version & approval history"
                                        onClick={() => setHistoryRow(projRow)}
                                        className="p-2.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 transition-colors shadow-sm"
                                    >
                                        <History className="w-5 h-5" />
                                    </button>
                                ) : null}
                                {reminderWhatsAppUrl ? (
                                    <a
                                        href={reminderWhatsAppUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="px-4 py-2 bg-emerald-50 text-emerald-700 rounded-lg text-sm font-bold hover:bg-emerald-100 hover:text-emerald-800 flex items-center gap-2 transition-colors border border-emerald-100"
                                        title="Send WhatsApp reminder to opportunity creator"
                                    >
                                        <MessageSquare className="w-4 h-4" /> WhatsApp
                                    </a>
                                ) : (
                                    <button
                                        type="button"
                                        disabled
                                        className="px-4 py-2 bg-slate-100 text-slate-400 rounded-lg text-sm font-bold flex items-center gap-2 border border-slate-100 cursor-not-allowed"
                                        title="Creator phone number is not available"
                                    >
                                        <MessageSquare className="w-4 h-4" /> WhatsApp
                                    </button>
                                )}
                                {showApproveButton && (waiterRole === "faculty" || waiterRole === "partner") ? (
                                    <ApprovalFollowUpActions
                                        opportunityId={String(proj.id)}
                                        currentlyWithRole={
                                            typeof projRow.currently_with_role === "string"
                                                ? projRow.currently_with_role
                                                : typeof projRow.currentlyWithRole === "string"
                                                  ? projRow.currentlyWithRole
                                                  : ""
                                        }
                                        currentlyWith={
                                            typeof projRow.currently_with === "string"
                                                ? projRow.currently_with
                                                : typeof projRow.currentlyWith === "string"
                                                  ? projRow.currentlyWith
                                                  : ""
                                        }
                                        title={typeof projRow.title === "string" ? projRow.title : "Opportunity"}
                                        publicCode={
                                            typeof projRow.public_code === "string"
                                                ? projRow.public_code
                                                : typeof projRow.publicCode === "string"
                                                  ? projRow.publicCode
                                                  : ""
                                        }
                                        nextStep={
                                            typeof projRow.next_step === "string"
                                                ? projRow.next_step
                                                : typeof projRow.nextStep === "string"
                                                  ? projRow.nextStep
                                                  : ""
                                        }
                                        phone={(() => {
                                            const v = projRow[waiterRole === "faculty" ? "faculty_contact_phone" : "partner_contact_phone"];
                                            return typeof v === "string" ? v : "";
                                        })()}
                                        whatsappMessage={
                                            waiterRole === "partner" && partnerInvite
                                                ? partnerApprovalRequestMessage({ ...partnerInvite, title: approvalModel.chainContact.title })
                                                : undefined
                                        }
                                        className="flex flex-wrap items-center gap-2"
                                    />
                                ) : null}
                                {!isDraftRow ? (
                                <>
                                <button
                                    onClick={() => handleRejectClick(proj.id, "opportunity", "revise")}
                                    disabled={!canRequestRevision || rejectSubmitting}
                                    className={`px-4 py-2.5 rounded-lg text-sm font-bold flex items-center gap-2 transition-colors border disabled:opacity-60 ${
                                        canRequestRevision
                                            ? "bg-amber-50 text-amber-800 hover:bg-amber-100 border-amber-200"
                                            : "bg-slate-100 text-slate-400 border-slate-100 cursor-not-allowed"
                                    }`}
                                    title={
                                        !canRequestRevision
                                            ? REVISION_INELIGIBLE_HINT
                                            : showPostApprovalActions
                                              ? "Send back for revision after mistaken approval"
                                              : "Ask student to revise before final approval"
                                    }
                                >
                                    <XCircle className="w-4 h-4" /> Request revision
                                </button>
                                <button
                                    onClick={() => handleRejectClick(proj.id, "opportunity", "reject_permanent")}
                                    disabled={rejectSubmitting}
                                    className="px-4 py-2.5 disabled:opacity-60 bg-slate-100 text-slate-600 rounded-lg text-sm font-bold hover:bg-red-50 hover:text-red-600 flex items-center gap-2 transition-colors"
                                    title={
                                        showPostApprovalActions
                                            ? "Permanently reject even after approval"
                                            : "Permanently reject this opportunity"
                                    }
                                >
                                    <XCircle className="w-4 h-4" /> Reject permanently
                                </button>
                                </>
                                ) : null}
                                {showApproveButton ? (
                                <button
                                    onClick={() => openApproveModal(proj as Record<string, unknown>, proj.id)}
                                    disabled={
                                        !canAdminApprove || bulkRunning || approveSubmittingKey === `opportunity:${proj.id}`
                                    }
                                    title={
                                        !canAdminApprove
                                            ? "Awaiting faculty or partner steps before CIEL final approval"
                                            : undefined
                                    }
                                    className={`px-4 py-2.5 rounded-lg text-sm font-bold flex items-center gap-2 transition-colors shadow-lg disabled:cursor-not-allowed ${
                                        canAdminApprove
                                            ? "bg-green-600 text-white hover:bg-green-700 shadow-green-200 disabled:opacity-60"
                                            : "bg-slate-200 text-slate-500 shadow-none cursor-not-allowed opacity-70"
                                    }`}
                                >
                                    {approveSubmittingKey === `opportunity:${proj.id}` ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin" /> Approving...
                                        </>
                                    ) : (
                                        <>
                                            <CheckCircle className="w-4 h-4" /> Approve Project
                                        </>
                                    )}
                                </button>
                                ) : null}
                            </div>
                            }
                        />
                        );
                    })
                )}

                {filteredItems.length === 0 && !isLoading && (
                    <div className="text-center py-10 text-slate-500">
                        {searchQuery ||
                        opportunityDateFrom ||
                        opportunityDateTo ||
                        opportunityCreatorFilter !== "all" ||
                        (activeTab === "projects" && opportunityQueue !== "pending")
                            ? "No results found matching your filters."
                            : "No pending items found."}
                    </div>
                )}
            </div>

            {/* Pagination Controls */}
            {!isLoading && filteredItems.length > 0 && (
                <PaginationControls
                    currentPage={currentPage}
                    totalPages={totalPages}
                    onPageChange={setCurrentPage}
                    totalItems={filteredItems.length}
                    itemsPerPage={itemsPerPage}
                />
            )}
            </>
            {/* View Details Modal */}
            {isDetailModalOpen && selectedOpportunity && adminDetailView && (
                    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                        <div className="bg-white rounded-2xl w-full max-w-5xl max-h-[90vh] overflow-y-auto p-6 shadow-2xl animate-in zoom-in-95 duration-200">
                            <div className="flex justify-between items-start mb-6 border-b border-slate-100 pb-4">
                                <div>
                                    {(() => {
                                        const submittedAt = pickDetailDate(
                                            adminDetailView,
                                            "submitted_at",
                                            "submittedAt",
                                            "created_at",
                                            "createdAt",
                                            "date_submitted",
                                        );
                                        return submittedAt ? (
                                            <p className="text-xs text-slate-400 mb-1">
                                                Submitted: {formatDateTime(submittedAt)}
                                            </p>
                                        ) : null;
                                    })()}
                                    <h2 className="text-2xl font-bold text-slate-900">
                                        {String(adminDetailView.title ?? selectedOpportunity.title ?? "Opportunity")}
                                    </h2>
                                    <p className="text-slate-500">
                                        {String(
                                            adminDetailView.partner_name ??
                                                selectedOpportunity.partner_name ??
                                                "Pending opportunity",
                                        )}
                                    </p>
                                    {(() => {
                                        const flow = readFlowStatus(adminDetailView as Record<string, unknown>);
                                        return flow ? (
                                            <p className="mt-2">
                                                <span
                                                    className="inline-flex items-center bg-violet-50 text-violet-800 px-2 py-0.5 rounded font-bold text-[10px] uppercase tracking-wider border border-violet-100"
                                                    title="Workflow position in the approval chain"
                                                >
                                                    {flow}
                                                </span>
                                            </p>
                                        ) : null;
                                    })()}
                                </div>
                                <button
                                    onClick={() => {
                                        setIsDetailModalOpen(false);
                                        setOpportunityDetail(null);
                                    }}
                                    className="text-slate-400 hover:text-slate-600 p-2"
                                >
                                    <XCircle className="w-6 h-6" />
                                </button>
                            </div>

                            {opportunityDetailLoading ? (
                                <div className="flex flex-col items-center justify-center py-16 text-slate-500 gap-2">
                                    <Loader2 className="w-10 h-10 animate-spin text-blue-500" />
                                    <p className="text-sm font-medium">Loading full record (student, faculty, partner)…</p>
                                </div>
                            ) : null}

                            <div className={`space-y-8 pr-2 ${opportunityDetailLoading ? "opacity-50 pointer-events-none" : ""}`}>
                                {(() => {
                                    const v = adminDetailView as Record<string, unknown>;
                                    const raw = v.creator;
                                    if (!raw || typeof raw !== "object") return null;
                                    const cr = raw as Record<string, unknown>;
                                    const creatorName = pickDetailStr(cr, "name");
                                    const creatorEmail = pickDetailStr(cr, "email");
                                    const creatorPhone = pickDetailStr(cr, "phone");
                                    if (!creatorName && !creatorEmail && !creatorPhone) return null;
                                    return (
                                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-sm">
                                            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 mb-3">
                                                Created by
                                            </p>
                                            <ul className="space-y-2 text-sm text-slate-800">
                                                {creatorName ? (
                                                    <li className="flex items-start gap-2">
                                                        <User className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                                                        <span>
                                                            <span className="text-slate-500">Name:</span>{" "}
                                                            {creatorName}
                                                        </span>
                                                    </li>
                                                ) : null}
                                                {creatorEmail ? (
                                                    <li className="flex items-start gap-2">
                                                        <Mail className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                                                        <span>
                                                            <span className="text-slate-500">Email:</span>{" "}
                                                            <a
                                                                href={`mailto:${creatorEmail}`}
                                                                className="font-medium text-blue-600 hover:underline break-all"
                                                            >
                                                                {creatorEmail}
                                                            </a>
                                                        </span>
                                                    </li>
                                                ) : null}
                                                {creatorPhone ? (
                                                    <li className="flex items-start gap-2">
                                                        <Phone className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                                                        <span>
                                                            <span className="text-slate-500">Phone:</span>{" "}
                                                            <a
                                                                href={`tel:${String(creatorPhone).replace(/\s/g, "")}`}
                                                                className="font-medium text-blue-600 hover:underline"
                                                            >
                                                                {creatorPhone}
                                                            </a>
                                                        </span>
                                                    </li>
                                                ) : null}
                                                {creatorPhone ? (
                                                    <li>
                                                        <OpportunityWhatsAppLinks
                                                            title={pickDetailStr(v, "title")}
                                                            creatorName={creatorName}
                                                            creatorPhone={creatorPhone}
                                                            showAdmin={false}
                                                        />
                                                    </li>
                                                ) : null}
                                            </ul>
                                        </div>
                                    );
                                })()}
                                {(() => {
                                    const v = adminDetailView as Record<string, unknown>;
                                    const sh = stakeholderRows(v);
                                    const hasStudent =
                                        sh.student.name ||
                                        sh.student.email ||
                                        sh.student.id ||
                                        sh.student.university ||
                                        sh.student.department ||
                                        sh.student.phone;
                                    const facultyPipeline = facultyApprovalPipelineApplies(v);
                                    const hasFaculty = facultyPipeline && !!(sh.facultyName || sh.facultyEmail);
                                    const hasPartner = sh.partnerOrg || sh.partnerPerson || sh.partnerEmail;
                                    const facultyStatus = normalizeApprovalState(v.faculty_approval_status);
                                    const partnerStatus = normalizeApprovalState(v.partner_approval_status);
                                    const adminStatus =
                                        normalizeApprovalState(v.admin_approval_status) ||
                                        (normalizeApprovalState(v.workflow_stage) === "pending_admin" ||
                                        normalizeApprovalState(v.workflow_stage) === "pending_approval"
                                            ? "pending"
                                            : "");
                                    const submittedAt = pickDetailDate(
                                        v,
                                        "submitted_at",
                                        "submittedAt",
                                        "created_at",
                                        "createdAt",
                                        "date_submitted",
                                    );
                                    const execToken =
                                        typeof v.execution_verification_token === "string"
                                            ? v.execution_verification_token.trim()
                                            : typeof v.executionVerificationToken === "string"
                                              ? v.executionVerificationToken.trim()
                                              : "";
                                    const execVerified = v.execution_verified === true || v.executionVerified === true;
                                    const needsExecutingOrgVerify = !!execToken && !execVerified;

                                    const facultyGateStatus = facultyPipeline
                                        ? facultyStatus || "pending"
                                        : "not_applicable";
                                    const facultyGateHelper = facultyPipeline
                                        ? sh.facultyName || sh.facultyEmail || "Waiting for faculty review"
                                        : sh.facultyName || sh.facultyEmail
                                          ? "Supervision / executing contact on file (not a separate faculty approval gate for this posting type)"
                                          : "No separate faculty approval gate for this posting type";

                                    const approvalStages = [
                                        {
                                            label: "Student",
                                            helper: submittedAt ? `Submitted ${formatDateTime(submittedAt)}` : "Submission received",
                                            status: "approved",
                                        },
                                        {
                                            label: "Faculty",
                                            helper: facultyGateHelper,
                                            status: facultyGateStatus,
                                        },
                                        {
                                            label: "Partner",
                                            helper: needsExecutingOrgVerify
                                                ? "Executing organization email verification pending"
                                                : sh.partnerOrg || sh.partnerPerson || sh.partnerEmail
                                                    ? sh.partnerOrg || sh.partnerPerson || sh.partnerEmail
                                                    : "No partner step on this record",
                                            status: needsExecutingOrgVerify
                                                ? "pending"
                                                : hasPartner || partnerStatus
                                                    ? partnerStatus || "pending"
                                                    : "not_applicable",
                                        },
                                        {
                                            label: "Admin",
                                            helper: "CIEL final approval",
                                            status: adminStatus || "pending",
                                        },
                                    ];
                                    const wfBits = [
                                        v.workflow_stage ? `Workflow: ${String(v.workflow_stage)}` : "",
                                        v.faculty_approval_status ? `Faculty: ${String(v.faculty_approval_status)}` : "",
                                        v.partner_approval_status ? `Partner: ${String(v.partner_approval_status)}` : "",
                                        v.admin_approval_status ? `Admin: ${String(v.admin_approval_status)}` : "",
                                    ].filter(Boolean);
                                    return (
                                        <>
                                        <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
                                            <div className="flex items-center justify-between gap-3 mb-4">
                                                <div>
                                                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                                        Approval Workflow
                                                    </p>
                                                    <p className="text-sm text-slate-600 mt-1">
                                                        Track who has approved this opportunity so far.
                                                    </p>
                                                </div>
                                                {v.workflow_stage ? (
                                                    <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-600">
                                                        {String(v.workflow_stage).replace(/_/g, " ")}
                                                    </span>
                                                ) : null}
                                            </div>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                                {approvalStages.map((stage) => (
                                                    <div key={stage.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                                                        <div className="flex items-start justify-between gap-3">
                                                            <div>
                                                                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                                                    {stage.label}
                                                                </p>
                                                                <p className="mt-2 text-sm font-semibold text-slate-900 capitalize">
                                                                    {approvalLabel(stage.status)}
                                                                </p>
                                                            </div>
                                                            <span
                                                                className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${approvalPillClass(stage.status)}`}
                                                            >
                                                                {approvalLabel(stage.status)}
                                                            </span>
                                                        </div>
                                                        <p className="mt-2 text-xs text-slate-500">{stage.helper}</p>
                                                    </div>
                                                ))}
                                            </div>
                                            {wfBits.length > 0 ? (
                                                <div className="mt-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-700">
                                                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                                                        Approval pipeline (backend fields)
                                                    </p>
                                                    <p className="text-xs font-mono leading-relaxed">{wfBits.join(" · ")}</p>
                                                    {v.is_student_created === true ? (
                                                        <p className="text-[10px] text-slate-500 mt-2">Student-created opportunity</p>
                                                    ) : null}
                                                </div>
                                            ) : null}
                                        </div>
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                            {hasStudent ? (
                                                <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-4 md:col-span-1">
                                                    <h3 className="text-xs font-bold text-blue-800 uppercase tracking-wider mb-2">
                                                        Student
                                                    </h3>
                                                    <ul className="text-sm text-slate-800 space-y-1">
                                                        {sh.student.name ? (
                                                            <li>
                                                                <span className="text-slate-500">Name:</span> {sh.student.name}
                                                            </li>
                                                        ) : null}
                                                        {sh.student.email ? (
                                                            <li>
                                                                <span className="text-slate-500">Email:</span> <span className="break-all">{sh.student.email}</span>
                                                            </li>
                                                        ) : null}
                                                        {sh.student.id ? (
                                                            <li>
                                                                <span className="text-slate-500">Id:</span> {formatDisplayId(sh.student.id, "STU")}
                                                            </li>
                                                        ) : null}
                                                        {sh.student.university ? (
                                                            <li>
                                                                <span className="text-slate-500">University:</span> {sh.student.university}
                                                            </li>
                                                        ) : null}
                                                        {sh.student.department ? (
                                                            <li>
                                                                <span className="text-slate-500">Department:</span> {sh.student.department}
                                                            </li>
                                                        ) : null}
                                                        {sh.student.phone ? (
                                                            <li>
                                                                <span className="text-slate-500">Contact:</span> {sh.student.phone}
                                                            </li>
                                                        ) : null}
                                                    </ul>
                                                </div>
                                            ) : null}
                                            {hasFaculty ? (
                                                <div className="rounded-xl border border-orange-100 bg-orange-50/50 p-4 md:col-span-1">
                                                    <h3 className="text-xs font-bold text-orange-900 uppercase tracking-wider mb-2">
                                                        Faculty
                                                    </h3>
                                                    <ul className="text-sm text-slate-800 space-y-1">
                                                        {sh.facultyName ? (
                                                            <li>
                                                                <span className="text-slate-500">Supervisor:</span> {sh.facultyName}
                                                            </li>
                                                        ) : null}
                                                        {sh.facultyEmail ? (
                                                            <li>
                                                                <span className="text-slate-500">Official email:</span> <span className="break-all">{sh.facultyEmail}</span>
                                                            </li>
                                                        ) : null}
                                                    </ul>
                                                </div>
                                            ) : null}
                                            {hasPartner ? (
                                                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 md:col-span-1">
                                                    <h3 className="text-xs font-bold text-amber-900 uppercase tracking-wider mb-2">
                                                        Partner
                                                    </h3>
                                                    <ul className="text-sm text-slate-800 space-y-1">
                                                        {sh.partnerOrg ? (
                                                            <li>
                                                                <span className="text-slate-500">Organization:</span> {sh.partnerOrg}
                                                            </li>
                                                        ) : null}
                                                        {sh.partnerPerson ? (
                                                            <li>
                                                                <span className="text-slate-500">Contact:</span> {sh.partnerPerson}
                                                            </li>
                                                        ) : null}
                                                        {sh.partnerEmail ? (
                                                            <li>
                                                                <span className="text-slate-500">Email:</span> <span className="break-all">{sh.partnerEmail}</span>
                                                            </li>
                                                        ) : null}
                                                    </ul>
                                                </div>
                                            ) : (
                                                <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 md:col-span-1 flex items-center">
                                                    <p className="text-xs text-slate-500">
                                                        No external partner on this record (student-led or independent context).
                                                    </p>
                                                </div>
                                            )}
                                        </div>
                                        </>
                                    );
                                })()}

                                {(() => {
                                    try {
                                        return (
                                            <StudentOpportunityFlashcard
                                                model={buildOpportunityRecordFlashcard(
                                                    adminDetailView as Record<string, unknown>,
                                                    {
                                                        partnerOrg: String(
                                                            adminDetailView.partner_name ||
                                                                selectedOpportunity.partner_name ||
                                                                "",
                                                        ),
                                                    },
                                                )}
                                                showFacultyPhone
                                            />
                                        );
                                    } catch (err) {
                                        console.error("Admin opportunity detail flashcard failed", err);
                                        return (
                                            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                                                Could not render this opportunity flashcard. Try again or contact CIEL PK support.
                                            </div>
                                        );
                                    }
                                })()}
                            </div>

                            <div className="mt-8 pt-6 border-t border-slate-100 flex flex-wrap justify-end gap-3">
                                <button
                                    onClick={() => {
                                        setIsDetailModalOpen(false);
                                        setOpportunityDetail(null);
                                    }}
                                    className="px-4 py-2 text-slate-500 font-bold hover:text-slate-700"
                                >
                                    Close
                                </button>
                                <button
                                    onClick={() => {
                                        setIsDetailModalOpen(false);
                                        setOpportunityDetail(null);
                                        handleRejectClick(selectedOpportunity.id, "opportunity", "revise");
                                    }}
                                    disabled={!canRequestOpportunityRevision(adminDetailView) || rejectSubmitting}
                                    title={
                                        canRequestOpportunityRevision(adminDetailView)
                                            ? undefined
                                            : REVISION_INELIGIBLE_HINT
                                    }
                                    className={`px-4 py-2.5 rounded-lg font-bold border ${
                                        canRequestOpportunityRevision(adminDetailView)
                                            ? "bg-amber-50 text-amber-800 hover:bg-amber-100 border-amber-200"
                                            : "bg-slate-100 text-slate-400 border-slate-100 cursor-not-allowed"
                                    }`}
                                >
                                    Request revision
                                </button>
                                <button
                                    onClick={() => {
                                        setIsDetailModalOpen(false);
                                        setOpportunityDetail(null);
                                        handleRejectClick(selectedOpportunity.id, "opportunity", "reject_permanent");
                                    }}
                                    className="px-4 py-2.5 bg-red-50 text-red-600 rounded-lg font-bold hover:bg-red-100"
                                >
                                    Reject permanently
                                </button>
                                <button
                                    onClick={() => {
                                        openApproveModal(selectedOpportunity as Record<string, unknown>, selectedOpportunity.id);
                                        setIsDetailModalOpen(false);
                                        setOpportunityDetail(null);
                                    }}
                                    disabled={
                                        !readAdminCanApprove(adminDetailView as Record<string, unknown>) ||
                                        opportunityDetailLoading ||
                                        bulkRunning ||
                                        approveSubmittingKey === `opportunity:${selectedOpportunity.id}`
                                    }
                                    title={
                                        !readAdminCanApprove(adminDetailView as Record<string, unknown>)
                                            ? "Executing organization verification pending"
                                            : undefined
                                    }
                                    className={`px-4 py-2.5 rounded-lg font-bold disabled:cursor-not-allowed ${
                                        readAdminCanApprove(adminDetailView as Record<string, unknown>)
                                            ? "bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                                            : "bg-slate-200 text-slate-500 cursor-not-allowed opacity-70"
                                    }`}
                                >
                                    {approveSubmittingKey === `opportunity:${selectedOpportunity.id}` ? (
                                        <span className="inline-flex items-center gap-2">
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                            Approving...
                                        </span>
                                    ) : (
                                        "Approve"
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

            {/* Approve + optional instructions for the creator */}
            {approveTarget ? (
                <div
                    className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Approve opportunity"
                >
                    <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 shadow-2xl animate-in zoom-in-95 duration-200">
                        <div className="flex justify-between items-start gap-3 mb-4">
                            <div className="min-w-0">
                                <h2 className="text-xl font-bold text-slate-900">Approve opportunity</h2>
                                <p className="mt-1 break-words text-sm text-slate-500">
                                    &ldquo;{approveTarget.title}&rdquo; goes live and the creator is emailed.
                                </p>
                            </div>
                            <button
                                onClick={closeApproveModal}
                                disabled={approveSubmittingKey === `opportunity:${approveTarget.id}`}
                                aria-label="Close"
                                className="text-slate-400 hover:text-slate-600 p-2 disabled:opacity-50"
                            >
                                <XCircle className="w-6 h-6" />
                            </button>
                        </div>

                        <ApprovalInstructionsField
                            value={approveInstructions}
                            onChange={setApproveInstructions}
                            disabled={approveSubmittingKey === `opportunity:${approveTarget.id}`}
                        />

                        <div className="mt-5 flex justify-end gap-3">
                            <button
                                onClick={closeApproveModal}
                                disabled={approveSubmittingKey === `opportunity:${approveTarget.id}`}
                                className="px-4 py-2 text-slate-500 font-bold hover:text-slate-700 disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={() => void confirmApproveWithInstructions()}
                                disabled={bulkRunning || approveSubmittingKey === `opportunity:${approveTarget.id}`}
                                className="px-4 py-2.5 bg-green-600 text-white rounded-lg font-bold hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2"
                            >
                                {approveSubmittingKey === `opportunity:${approveTarget.id}` ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <CheckCircle className="w-4 h-4" />
                                )}
                                {approveInstructions.trim() ? "Approve & send instructions" : "Approve"}
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}

            {/* Reject Reason Modal */}
            {
                isRejectModalOpen && (
                    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                        <div className="bg-white rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto p-6 shadow-2xl animate-in zoom-in-95 duration-200">
                            <div className="flex justify-between items-center mb-6">
                                <h2 className="text-xl font-bold text-slate-900">
                                    {rejectType === "opportunity" && opportunityReviewMode === "reject_permanent"
                                        ? "Reject opportunity permanently"
                                        : rejectType === "opportunity"
                                          ? "Request revision"
                                          : "Reject registration"}
                                </h2>
                                <button onClick={closeRejectModal} disabled={rejectSubmitting} aria-label="Close" className="text-slate-400 hover:text-slate-600 p-2 disabled:opacity-50">
                                    <XCircle className="w-6 h-6" />
                                </button>
                            </div>

                            <div className="mb-6">
                                <label className="block text-sm font-bold text-slate-700 mb-2">
                                    {rejectType === "opportunity" && opportunityReviewMode === "reject_permanent"
                                        ? "Reason for permanent rejection"
                                        : "Feedback for the student"}
                                </label>
                                <textarea spellCheck={true} disabled={rejectSubmitting}
                                    className="w-full h-32 p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                                    placeholder={
                                        rejectType === "opportunity" && opportunityReviewMode === "reject_permanent"
                                            ? "Explain why this opportunity cannot proceed…"
                                            : "e.g. Add partner organization email and resubmit…"
                                    }
                                    value={rejectReason}
                                    maxLength={2000}
                                    onChange={(e) => setRejectReason(e.target.value)}
                                ></textarea>
                            </div>

                            <div className="flex justify-end gap-3">
                                <button
                                    onClick={closeRejectModal}
                                    disabled={rejectSubmitting}
                                    className="px-4 py-2 text-slate-500 font-bold hover:text-slate-700 disabled:opacity-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={confirmReject}
                                    disabled={!rejectReason.trim() || rejectSubmitting}
                                    className="px-4 py-2.5 bg-red-600 text-white rounded-lg font-bold hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2"
                                >
                                    {rejectSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                                    {rejectType === "opportunity" && opportunityReviewMode === "reject_permanent"
                                        ? "Confirm permanent reject"
                                        : rejectType === "opportunity"
                                          ? "Send revision request"
                                          : "Confirm reject"}
                                </button>
                            </div>
                        </div>
                    </div>
                )
            }

            <ConfirmDialog
                open={!!liveConfirm}
                title={
                    liveConfirm?.mode === "reject_permanent"
                        ? `Reject "${liveConfirm?.title}" permanently?`
                        : `Request revision on "${liveConfirm?.title}"?`
                }
                description={
                    <>
                        <strong className="break-words">{liveConfirm?.title}</strong> is already approved and live. This will pull it
                        back from students and notify the creator
                        {liveConfirm?.mode === "reject_permanent" ? "; permanent rejection closes it." : "."}
                    </>
                }
                variant={liveConfirm?.mode === "reject_permanent" ? "danger" : "warning"}
                confirmLabel="Continue"
                onCancel={() => setLiveConfirm(null)}
                onConfirm={() => {
                    const c = liveConfirm;
                    setLiveConfirm(null);
                    if (c) handleRejectClick(c.id, "opportunity", c.mode, true);
                }}
            />
            <ConfirmDialog
                open={bulkConfirmOpen}
                title={`Approve ${bulkSelectedRows.length} selected opportunit${bulkSelectedRows.length === 1 ? "y" : "ies"}?`}
                description="Approvals run one at a time. If a network failure occurs, the remaining ones are not attempted."
                confirmLabel="Approve selected"
                loading={bulkRunning}
                onCancel={() => setBulkConfirmOpen(false)}
                onConfirm={runBulkApprove}
            />

            {historyRow ? (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[85vh] overflow-y-auto p-6">
                        <div className="flex items-start justify-between gap-3 mb-1">
                            <h3 className="text-lg font-bold text-slate-900">Version & approval history</h3>
                            <button
                                type="button"
                                onClick={() => setHistoryRow(null)}
                                className="shrink-0 rounded-full border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-500 hover:bg-slate-50"
                            >
                                ✕
                            </button>
                        </div>
                        <p className="text-sm text-slate-500 mb-4">
                            {String(historyRow.title || "")} — actor, action, timestamp and version. Nothing is overwritten silently.
                        </p>
                        <div className="space-y-2">
                            {readApprovalHistory(historyRow)
                                .slice()
                                .reverse()
                                .map((entry, i) => (
                                    <div key={i} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
                                        <p className="font-semibold text-slate-800">
                                            {approvalHistoryLabel(entry)}
                                            <span className="ml-2 text-xs font-normal text-slate-400">Opp v{entry.version}</span>
                                        </p>
                                        <p className="text-xs text-slate-500">
                                            {entry.actorName || "—"} · {new Date(entry.at).toLocaleString()}
                                        </p>
                                        {entry.reason ? <p className="mt-1 text-xs text-slate-600">&ldquo;{entry.reason}&rdquo;</p> : null}
                                    </div>
                                ))}
                        </div>
                    </div>
                </div>
            ) : null}
        </div >
    );
}
