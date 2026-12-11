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
    ArrowUpDown,
    ChevronDown,
    History,
    SlidersHorizontal,
    X,
} from "lucide-react";
import { PaginationControls } from "@/components/ui/PaginationControls";
import { authenticatedFetch } from "@/utils/api";
import { formatDisplayId, formatOpportunityCode } from "@/utils/displayIds";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
    buildOpportunityRecordFlashcard,
    StudentOpportunityFlashcard,
} from "@/app/dashboard/student/create-opportunity/StudentOpportunityFlashcard";
import { OpportunityWhatsAppLinks } from "@/components/opportunities/OpportunityWhatsAppLinks";
import OpportunityApprovalCard, {
    buildOpportunityApprovalModel,
    facultyApprovalRequestMessage,
    partnerApprovalRequestMessage,
    studentReviewerNudgeMessage,
} from "@/components/ciel/community-service/OpportunityApprovalCard";
import { ApprovalFollowUpActions } from "@/components/ciel/community-service/ApprovalFollowUpActions";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import ApprovalInstructionsField from "@/app/dashboard/admin/_shared/ApprovalInstructionsField";
import AgingChip from "@/components/admin/AgingChip";
import { useAbortableFetch, isAbortError, readErrorMessage } from "@/components/admin/useAbortableFetch";
import { SDG_NAMES } from "@/utils/quickWorkRules";
import {
    draftOpportunityReminderWhatsappText,
    revisionOpportunityReminderWhatsappText,
} from "@/utils/cielWhatsappTemplates";
import {
    CONTROL_CATEGORY_OPTIONS,
    CONTROL_CREATORS,
    CONTROL_DATE_FIELDS,
    CONTROL_KPIS,
    CONTROL_MODE_OPTIONS,
    CONTROL_OPPORTUNITY_CATEGORIES,
    CONTROL_SORTS,
    CONTROL_TABS,
    CONTROL_VISIBILITY_OPTIONS,
    EMPTY_CONTROL_FACETS,
    EMPTY_CONTROL_FILTERS,
    PENDING_BUCKETS,
    QUICK_DATE_RANGES,
    activeFilterChips,
    buildControlCentreQuery,
    cardModeForBucket,
    categoriesOutsideList,
    clearFilterChip,
    mergeFilterOptions,
    modeKey,
    parseControlTabParam,
    quickDateRange,
    readLifecycleBucket,
    sdgTargetsFor,
    withSdgs,
    type ControlCounts,
    type ControlCreator,
    type ControlFacets,
    type ControlFilters,
    type ControlKpis,
    type OpportunityCategory,
    type ControlSort,
    type ControlTab,
    type QuickDateRange,
} from "@/utils/adminControlCentre";

const CONTROL_PAGE_SIZE = 10;

/** "4" → "No Poverty"-style SDG name, for the SDG filter and its chip. */
const SDG_OPTIONS = SDG_NAMES.map((name, i) => ({ id: String(i + 1), label: `SDG ${i + 1} · ${name}` }));

function sdgLabel(id: string): string {
    const n = Number(id);
    return Number.isInteger(n) && n >= 1 && n <= SDG_NAMES.length ? SDG_NAMES[n - 1] : "";
}

type BulkResult = { id: string; title: string; status: "ok" | "failed" | "skipped"; message?: string };

/** Bulk approve is offered only when the backend explicitly says admin_can_approve is true. */
function readAdminCanApproveExplicit(row: Record<string, unknown> | null | undefined): boolean {
    if (!row) return false;
    return (row.admin_can_approve ?? row.adminCanApprove) === true;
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

function readAdminApproved(row: Record<string, unknown> | null | undefined): boolean {
    if (!row) return false;
    return row.admin_approved === true || row.adminApproved === true;
}

function readWorkflowStage(row: Record<string, unknown> | null | undefined): string {
    if (!row) return "";
    const raw = row.workflow_stage ?? row.workflowStage ?? row.status;
    return typeof raw === "string" ? raw.trim().toLowerCase() : "";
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
    if (status === "not_started") return "Not started";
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

/** Latest "returned for revision" decision on the row, for the revision reminder. */
function lastRevisionRequest(row: Record<string, unknown>): { by: string; reason: string } | null {
    const entry = [...readApprovalHistory(row)].reverse().find((e) => e.action === "revision_requested");
    if (!entry) return null;
    const by = entry.line === "admin" ? "CIEL PK" : entry.line === "faculty" ? "your faculty member" : "the partner organization";
    return { by, reason: typeof entry.reason === "string" ? entry.reason : "" };
}

/** The creator's WhatsApp reminder for this row's stage; empty when there is nothing to remind them of. */
function buildOpportunityReminderText(row: Record<string, unknown>): string {
    const studentName = readOpportunityReminderStudentName(row);
    const title = readOpportunityReminderTitle(row);
    const bucket = readLifecycleBucket(row);
    if (bucket === "published" || bucket === "closed" || bucket === "rejected") return "";
    if (bucket === "draft") {
        return draftOpportunityReminderWhatsappText({ studentName, projectTitle: title });
    }
    if (bucket === "revision") {
        const returned = lastRevisionRequest(row);
        return revisionOpportunityReminderWhatsappText({
            studentName,
            projectTitle: title,
            code: formatOpportunityCode(row) || undefined,
            returnedBy: returned?.by,
            reason: returned?.reason,
        });
    }
    const kind = pickOpportunityReminderKind(row);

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

    // Waiting on faculty and/or the partner: the same message as the approval chain's Student box.
    return studentReviewerNudgeMessage({ studentName, waitingOn: kind, title, code: formatOpportunityCode(row) || undefined });
}

function buildOpportunityReminderWhatsAppUrl(row: Record<string, unknown>): string {
    const phone = normalizeWhatsAppPhone(readOpportunityCreatorPhone(row));
    if (!phone) return "";
    const message = buildOpportunityReminderText(row);
    if (!message) return "";
    return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

/** Checkbox dropdown like the spec's "Opportunity category" filter; `allLabel` when nothing is ticked. */
function MultiSelectFilter<T extends string>({
    label,
    options,
    value,
    onChange,
    allLabel = "All",
    emptyText = "No options yet",
}: {
    label: string;
    options: { id: T; label: string }[];
    value: T[];
    onChange: (next: T[]) => void;
    allLabel?: string;
    emptyText?: string;
}) {
    const [open, setOpen] = useState(false);
    const [find, setFind] = useState("");
    const boxRef = useRef<HTMLDivElement | null>(null);
    // Long lists (institutions, departments, SDGs) get a search box.
    const searchable = options.length > 8;
    const needle = find.trim().toLowerCase();
    const shown = needle ? options.filter((o) => o.label.toLowerCase().includes(needle)) : options;
    useEffect(() => {
        if (!open) return;
        const close = (e: MouseEvent) => {
            if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") setOpen(false);
        };
        document.addEventListener("mousedown", close);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", close);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);
    const chosen = options.filter((o) => value.includes(o.id));
    const summary =
        value.length === 0 ? allLabel : chosen.length > 0 && value.length <= 2 ? chosen.map((o) => o.label).join(", ") : `${value.length} selected`;
    return (
        <div ref={boxRef} className="relative text-xs font-semibold text-slate-500" data-control-multiselect={label}>
            <span className="block">{label}</span>
            <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={open}
                onClick={() => {
                    setFind("");
                    setOpen((v) => !v);
                }}
                className="mt-1 flex h-10 w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3 text-left text-sm font-medium text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
            >
                <span className="truncate">{summary}</span>
                <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
            </button>
            {open ? (
                <div
                    role="listbox"
                    aria-multiselectable
                    className="absolute z-30 mt-1 max-h-72 w-full min-w-[14rem] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
                >
                    {value.length > 0 ? (
                        <button
                            type="button"
                            onClick={() => onChange([])}
                            className="w-full rounded-lg px-3 py-2 text-left text-xs font-semibold text-blue-600 hover:bg-blue-50"
                        >
                            Clear selection ({allLabel})
                        </button>
                    ) : null}
                    {searchable ? (
                        <input
                            type="search"
                            autoFocus
                            aria-label={`Search ${label}`}
                            placeholder="Type to search…"
                            value={find}
                            onChange={(e) => setFind(e.target.value)}
                            className="mb-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-blue-400"
                        />
                    ) : null}
                    {options.length === 0 ? <p className="px-3 py-2 text-sm font-medium text-slate-400">{emptyText}</p> : null}
                    {options.length > 0 && shown.length === 0 ? (
                        <p className="px-3 py-2 text-sm font-medium text-slate-400">No match</p>
                    ) : null}
                    {shown.map((o) => {
                        const checked = value.includes(o.id);
                        return (
                            <label
                                key={o.id}
                                className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-blue-50"
                            >
                                <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => onChange(checked ? value.filter((v) => v !== o.id) : [...value, o.id])}
                                    className="h-4 w-4"
                                />
                                {o.label}
                            </label>
                        );
                    })}
                </div>
            ) : null}
        </div>
    );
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
    // Opportunity Control Centre: the server filters, counts, sorts and pages (see utils/adminControlCentre).
    const [controlTab, setControlTab] = useState<ControlTab>("pending");
    const [controlFilters, setControlFilters] = useState<ControlFilters>(EMPTY_CONTROL_FILTERS);
    const [controlSort, setControlSort] = useState<ControlSort>("newest");
    const [controlQuickRange, setControlQuickRange] = useState<QuickDateRange | "custom">("any");
    const [showMoreFilters, setShowMoreFilters] = useState(false);
    const [projectSearch, setProjectSearch] = useState("");
    const [controlPage, setControlPage] = useState(1);
    const [controlTotal, setControlTotal] = useState(0);
    const [controlTotalPages, setControlTotalPages] = useState(1);
    const [controlCounts, setControlCounts] = useState<ControlCounts | null>(null);
    const [controlTotals, setControlTotals] = useState<ControlCounts | null>(null);
    const [controlFacets, setControlFacets] = useState<ControlFacets>(EMPTY_CONTROL_FACETS);
    const [controlKpis, setControlKpis] = useState<ControlKpis | null>(null);
    const [controlLoading, setControlLoading] = useState(true);
    /** `?opportunity=` deep link: the server returns that row whatever the tab, and its modal opens once. */
    const [focusId, setFocusId] = useState("");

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
        if (options?.withLoading !== false) setControlLoading(true);
        try {
            const qs = buildControlCentreQuery({
                tab: controlTab,
                filters: controlFilters,
                sort: controlSort,
                search: projectSearch,
                page: controlPage,
                pageSize: CONTROL_PAGE_SIZE,
                focus: focusId && autoOpenedIdRef.current !== focusId ? focusId : "",
            });
            const res = await authenticatedFetch(`/api/v1/admin/opportunities/control-centre?${qs}`, {
                signal: run.signal,
            });
            if (!run.isCurrent()) return;
            if (!res || !res.ok) {
                if (res) toast.error(await readErrorMessage(res, "Failed to load opportunity requests"));
                return;
            }
            const data = await res.json();
            if (!run.isCurrent()) return;
            setOpportunities(Array.isArray(data?.data) ? data.data : []);
            setControlTotal(Number(data?.total) || 0);
            setControlTotalPages(Math.max(1, Number(data?.total_pages) || 1));
            if (data?.counts) setControlCounts(data.counts as ControlCounts);
            if (data?.totals) setControlTotals(data.totals as ControlCounts);
            if (data?.facets) setControlFacets({ ...EMPTY_CONTROL_FACETS, ...(data.facets as Partial<ControlFacets>) });
            if (data?.kpis) setControlKpis(data.kpis as ControlKpis);
            const focus = data?.focus && typeof data.focus === "object" ? (data.focus as Record<string, unknown>) : null;
            if (focus && focusId && autoOpenedIdRef.current !== focusId) {
                autoOpenedIdRef.current = focusId;
                setActiveTab("projects");
                setSelectedOpportunity(focus);
                setIsDetailModalOpen(true);
            }
        } catch (error) {
            if (isAbortError(error)) return;
            console.error("Failed to fetch opportunities", error);
            if (run.isCurrent()) toast.error("Failed to load opportunity requests");
        } finally {
            if (options?.withLoading !== false && run.isCurrent()) setControlLoading(false);
        }
    }, [begin, controlTab, controlFilters, controlSort, projectSearch, controlPage, focusId]);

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

    // Registration requests load on mount (their tab is the default) and whenever that tab opens.
    useEffect(() => {
        if (activeTab !== "registrations" && didBootstrapCounts) return;
        void fetchPendingUsers().finally(() => setDidBootstrapCounts(true));
        // eslint-disable-next-line react-hooks/exhaustive-deps -- fetchPendingUsers is recreated each render
    }, [activeTab]);

    // Opportunities load on mount too: the server's counts drive the main tab badge.
    useEffect(() => {
        void fetchPendingOpportunities();
    }, [fetchPendingOpportunities]);

    // The header search box is shared with registrations; only searching on this tab re-queries the server.
    useEffect(() => {
        if (activeTab !== "projects") return;
        const t = setTimeout(() => setProjectSearch(searchQuery.trim()), 300);
        return () => clearTimeout(t);
    }, [searchQuery, activeTab]);

    // Any filter, sort, tab or search change starts again from page 1.
    useEffect(() => {
        setControlPage(1);
        setSelectedIds(new Set());
    }, [controlTab, controlFilters, controlSort, projectSearch]);

    useEffect(() => {
        if (typeof window === "undefined") return;
        const currentSearch = new URLSearchParams(window.location.search);
        const opportunityId = (currentSearch.get("opportunity") || currentSearch.get("id") || "").trim();
        const requestedTab = parseControlTabParam(currentSearch.get("tab") || currentSearch.get("queue"));
        if (requestedTab) setControlTab(requestedTab);
        if (requestedTab || opportunityId) setActiveTab("projects");
        if (opportunityId) setFocusId(opportunityId);
    }, []);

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

    // Registrations filter here; opportunities come back from the server already filtered and paged.
    const filteredItems = useMemo(() => {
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
        if (!searchQuery) return sortRegs(pendingUsers);
        const lowerQuery = searchQuery.toLowerCase();
        return sortRegs(pendingUsers).filter((item) => {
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
    }, [pendingUsers, searchQuery, registrationSort]);
    const totalPages = Math.ceil(filteredItems.length / itemsPerPage);
    const paginatedItems =
        activeTab === "projects"
            ? opportunities
            : filteredItems.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

    // Only rows the server says CIEL PK can finally approve (Pending CIEL PK, every gate cleared), on this page.
    const bulkEligibleRows = useMemo(() => {
        if (activeTab !== "projects") return [];
        return opportunities.filter((item) => readAdminCanApproveExplicit(item as Record<string, unknown>));
    }, [opportunities, activeTab]);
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
    }, [activeTab, searchQuery, registrationSort]);

    const updateControlFilters = (patch: Partial<ControlFilters>) => setControlFilters((prev) => ({ ...prev, ...patch }));
    const applyQuickRange = (range: QuickDateRange | "custom") => {
        setControlQuickRange(range);
        if (range === "custom") return;
        const { from, to } = quickDateRange(range);
        updateControlFilters({ dateFrom: from, dateTo: to });
    };
    const resetOpportunityFilters = () => {
        setSearchQuery("");
        setProjectSearch("");
        setControlFilters(EMPTY_CONTROL_FILTERS);
        setControlSort("newest");
        setControlQuickRange("any");
    };
    const writeUrlTab = (tab: string) => {
        if (typeof window === "undefined") return;
        const params = new URLSearchParams(window.location.search);
        params.set("tab", tab);
        window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
    };
    const applyControlTab = (tab: ControlTab) => {
        setControlTab(tab);
        writeUrlTab(tab);
    };
    const switchMainTab = (tab: "registrations" | "projects") => {
        setActiveTab(tab);
        writeUrlTab(tab === "projects" ? controlTab : "registrations");
    };
    const filterChips = activeFilterChips(controlFilters, sdgLabel);
    const outsideCategories = categoriesOutsideList(controlFilters.opportunityCategories);
    const dateFieldLabel = CONTROL_DATE_FIELDS.find((d) => d.id === controlFilters.dateField)?.label ?? "Created date";
    const dateFilterHint =
        controlFilters.dateFrom || controlFilters.dateTo
            ? `Showing opportunities whose ${dateFieldLabel.toLowerCase()} is ${
                  controlFilters.dateFrom && controlFilters.dateTo
                      ? `from ${controlFilters.dateFrom} to ${controlFilters.dateTo}`
                      : controlFilters.dateFrom
                        ? `on or after ${controlFilters.dateFrom}`
                        : `on or before ${controlFilters.dateTo}`
              }.`
            : "Pick which date to filter on, then a period or From / To dates. With no period, dates do not filter.";
    const sdgTargetOptions = sdgTargetsFor(controlFacets.sdg_targets, controlFilters.sdgs);
    // Values on opportunities, plus any ticked one the current data no longer has.
    const asOptions = (fromData: string[], ticked: string[]) =>
        mergeFilterOptions(fromData, ticked).map((c) => ({ id: c, label: c }));
    const cityOptions = asOptions(controlFacets.cities, controlFilters.cities);
    const institutionOptions = asOptions(controlFacets.institutions, controlFilters.institutions);
    const departmentOptions = asOptions(controlFacets.departments, controlFilters.departments);
    const activeTabHint = CONTROL_TABS.find((t) => t.id === controlTab)?.hint ?? "";
    const categoryOptions = mergeFilterOptions(CONTROL_CATEGORY_OPTIONS, controlFacets.categories);
    const modeOptions = mergeFilterOptions(CONTROL_MODE_OPTIONS, controlFacets.modes, modeKey);
    const visibilityOptions = mergeFilterOptions(CONTROL_VISIBILITY_OPTIONS, controlFacets.visibilities);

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

                {/* Search Bar (registrations; opportunities have their own inside the Control Centre) */}
                {activeTab === "registrations" ? (
                <div className="relative w-full md:w-72">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                        type="text"
                        placeholder="Search users..."
                        className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                </div>
                ) : null}
            </div>

            {/* Tabs */}
            <div className="mb-8 flex gap-6 overflow-x-auto border-b border-slate-200">
                <button
                    onClick={() => switchMainTab("registrations")}
                    className={`pb-4 px-2 text-sm font-bold transition-colors relative ${activeTab === "registrations" ? "text-blue-600" : "text-slate-500 hover:text-slate-700"}`}
                >
                    <div className="flex items-center gap-2">
                        <UserPlus className="w-4 h-4" /> User & Participation Requests
                        <span className="bg-red-100 text-red-600 text-xs px-2 py-0.5 rounded-full">{pendingUsers.length}</span>
                    </div>
                    {activeTab === "registrations" && <div className="absolute bottom-0 left-0 w-full h-0.5 bg-blue-600 rounded-t-full"></div>}
                </button>
                <button
                    onClick={() => switchMainTab("projects")}
                    className={`pb-4 px-2 text-sm font-bold transition-colors relative ${activeTab === "projects" ? "text-blue-600" : "text-slate-500 hover:text-slate-700"}`}
                >
                    <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4" /> Opportunity Requests
                        <span className="bg-slate-100 text-slate-600 text-xs px-2 py-0.5 rounded-full" title="Opportunities pending faculty, partner or CIEL PK">{controlTotals?.pending ?? 0}</span>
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
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5" data-control-kpis>
                        {CONTROL_KPIS.map((kpi) => {
                            const value = controlKpis?.[kpi.id];
                            const body = (
                                <>
                                    <small className="block text-xs font-medium text-slate-500">{kpi.label}</small>
                                    <b className="mt-1 block text-2xl font-bold text-slate-900">{value ?? "–"}</b>
                                    <small className="block text-xs text-slate-500">Within global filters</small>
                                </>
                            );
                            const cls = "rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm";
                            return kpi.tab ? (
                                <button
                                    key={kpi.id}
                                    type="button"
                                    data-control-kpi={kpi.id}
                                    title={`${kpi.hint} Click to open the ${CONTROL_TABS.find((t) => t.id === kpi.tab)?.label} tab.`}
                                    onClick={() => applyControlTab(kpi.tab as ControlTab)}
                                    className={`${cls} transition hover:border-blue-300 hover:bg-blue-50/40`}
                                >
                                    {body}
                                </button>
                            ) : (
                                <div key={kpi.id} data-control-kpi={kpi.id} title={kpi.hint} className={cls}>
                                    {body}
                                </div>
                            );
                        })}
                    </div>
                    <div className="rounded-[20px] border border-slate-200 bg-white p-4 shadow-sm space-y-4">
                        <div>
                            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">CIEL PK Opportunity Control Centre</p>
                            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Opportunity status">
                                {CONTROL_TABS.map((tab) => {
                                    const count = controlCounts?.[tab.id];
                                    const total = controlTotals?.[tab.id];
                                    return (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            role="tab"
                                            aria-selected={controlTab === tab.id}
                                            data-control-tab={tab.id}
                                            title={`${tab.hint}${
                                                total !== undefined && count !== undefined && total !== count
                                                    ? ` (${count} match the filters, ${total} in all)`
                                                    : ""
                                            }`}
                                            onClick={() => applyControlTab(tab.id)}
                                            className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                                                controlTab === tab.id
                                                    ? "bg-blue-600 text-white"
                                                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                                            }`}
                                        >
                                            {tab.label}
                                            <span
                                                className={`ml-1.5 rounded-full px-1.5 py-px text-[10px] ${
                                                    controlTab === tab.id ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                                                }`}
                                            >
                                                {count ?? "–"}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                            {activeTabHint ? <p className="mt-2 text-xs text-slate-500" data-control-tab-hint>{activeTabHint}</p> : null}
                        </div>

                        <div className="relative">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
                            <input
                                type="search"
                                aria-label="Search opportunities"
                                data-control-search
                                placeholder="Search opportunity ID, title, creator, faculty, institution or partner…"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
                            />
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            <MultiSelectFilter<ControlCreator>
                                label="Creator"
                                allLabel="All creators"
                                options={CONTROL_CREATORS}
                                value={controlFilters.creators}
                                onChange={(next) => updateControlFilters({ creators: next })}
                            />
                            <MultiSelectFilter<OpportunityCategory>
                                label="Opportunity category"
                                options={CONTROL_OPPORTUNITY_CATEGORIES}
                                value={controlFilters.opportunityCategories}
                                onChange={(next) => updateControlFilters({ opportunityCategories: next })}
                            />
                            <label className="block text-xs font-semibold text-slate-500">
                                Community work type
                                <select
                                    value={controlFilters.category}
                                    onChange={(e) => updateControlFilters({ category: e.target.value })}
                                    className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-white px-3 pr-8 text-sm font-medium text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50 mt-1"
                                >
                                    <option value="">All work types</option>
                                    {categoryOptions.map((c) => (
                                        <option key={c} value={c}>
                                            {c}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <MultiSelectFilter<string>
                                label="SDG"
                                allLabel="All SDGs"
                                options={SDG_OPTIONS}
                                value={controlFilters.sdgs}
                                onChange={(next) => updateControlFilters(withSdgs(controlFilters, next))}
                            />
                            <MultiSelectFilter<string>
                                label="Institution"
                                allLabel="All institutions"
                                emptyText="No institution on any opportunity yet"
                                options={institutionOptions}
                                value={controlFilters.institutions}
                                onChange={(next) => updateControlFilters({ institutions: next })}
                            />
                            <MultiSelectFilter<string>
                                label="Department"
                                allLabel="All departments"
                                emptyText="No department on any opportunity yet"
                                options={departmentOptions}
                                value={controlFilters.departments}
                                onChange={(next) => updateControlFilters({ departments: next })}
                            />
                            <MultiSelectFilter<string>
                                label="City"
                                allLabel="All cities"
                                emptyText="No city on any opportunity yet"
                                options={cityOptions}
                                value={controlFilters.cities}
                                onChange={(next) => updateControlFilters({ cities: next })}
                            />
                            <label className="block text-xs font-semibold text-slate-500">
                                <span className="inline-flex items-center gap-1">
                                    <ArrowUpDown className="h-3.5 w-3.5" aria-hidden /> Sort
                                </span>
                                <select
                                    value={controlSort}
                                    onChange={(e) => setControlSort(e.target.value as ControlSort)}
                                    className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-white px-3 pr-8 text-sm font-medium text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50 mt-1"
                                >
                                    {CONTROL_SORTS.map((o) => (
                                        <option key={o.id} value={o.id}>
                                            {o.label}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        </div>

                        {/* One date filter: which date (created, project start, faculty approval…) and the period it must fall in. */}
                        <fieldset className="rounded-xl border border-slate-200 bg-slate-50/60 p-3" data-control-date-filter>
                            <legend className="px-1 text-xs font-bold uppercase tracking-wide text-slate-500">Date filter</legend>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                <label className="block text-xs font-semibold text-slate-500">
                                    Which date
                                    <select
                                        value={controlFilters.dateField}
                                        onChange={(e) => updateControlFilters({ dateField: e.target.value as ControlFilters["dateField"] })}
                                        className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-white px-3 pr-8 text-sm font-medium text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50 mt-1"
                                    >
                                        {CONTROL_DATE_FIELDS.map((d) => (
                                            <option key={d.id} value={d.id}>
                                                {d.label}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <label className="block text-xs font-semibold text-slate-500">
                                    Period
                                    <select
                                        value={controlQuickRange}
                                        onChange={(e) => applyQuickRange(e.target.value as QuickDateRange | "custom")}
                                        className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-white px-3 pr-8 text-sm font-medium text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50 mt-1"
                                    >
                                        {QUICK_DATE_RANGES.map((r) => (
                                            <option key={r.id} value={r.id}>
                                                {r.label}
                                            </option>
                                        ))}
                                        <option value="custom">Custom dates</option>
                                    </select>
                                </label>
                                <label className="block text-xs font-semibold text-slate-500">
                                    From
                                    <input
                                        type="date"
                                        value={controlFilters.dateFrom}
                                        onChange={(e) => {
                                            setControlQuickRange("custom");
                                            updateControlFilters({ dateFrom: e.target.value });
                                        }}
                                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50 mt-1"
                                    />
                                </label>
                                <label className="block text-xs font-semibold text-slate-500">
                                    To
                                    <input
                                        type="date"
                                        value={controlFilters.dateTo}
                                        onChange={(e) => {
                                            setControlQuickRange("custom");
                                            updateControlFilters({ dateTo: e.target.value });
                                        }}
                                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50 mt-1"
                                    />
                                </label>
                            </div>
                            <p className="mt-2 text-xs text-slate-500" data-control-date-hint>
                                {dateFilterHint}
                            </p>
                        </fieldset>

                        {showMoreFilters ? (
                            <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-4" data-control-more-filters>
                                <label className="block text-xs font-semibold text-slate-500">
                                    SDG target
                                    <select
                                        value={controlFilters.sdgTarget}
                                        onChange={(e) => updateControlFilters({ sdgTarget: e.target.value })}
                                        className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-white px-3 pr-8 text-sm font-medium text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50 mt-1"
                                    >
                                        <option value="">All targets</option>
                                        {sdgTargetOptions.map((t) => (
                                            <option key={t} value={t}>
                                                Target {t}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <label className="block text-xs font-semibold text-slate-500">
                                    Faculty member
                                    <input
                                        type="text"
                                        list="control-faculty-options"
                                        placeholder="Name or email"
                                        value={controlFilters.faculty}
                                        onChange={(e) => updateControlFilters({ faculty: e.target.value })}
                                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50 mt-1"
                                    />
                                    <datalist id="control-faculty-options">
                                        {controlFacets.faculty.map((f) => (
                                            <option key={f} value={f} />
                                        ))}
                                    </datalist>
                                </label>
                                <label className="block text-xs font-semibold text-slate-500">
                                    Partner
                                    <select
                                        value={controlFilters.partner}
                                        onChange={(e) => updateControlFilters({ partner: e.target.value as ControlFilters["partner"] })}
                                        className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-white px-3 pr-8 text-sm font-medium text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50 mt-1"
                                    >
                                        <option value="all">With or without partner</option>
                                        <option value="with">With partner</option>
                                        <option value="without">Without partner</option>
                                    </select>
                                </label>
                                <label className="block text-xs font-semibold text-slate-500">
                                    Mode
                                    <select
                                        value={controlFilters.mode}
                                        onChange={(e) => updateControlFilters({ mode: e.target.value })}
                                        className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-white px-3 pr-8 text-sm font-medium text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50 mt-1"
                                    >
                                        <option value="">All modes</option>
                                        {modeOptions.map((m) => (
                                            <option key={m} value={m}>
                                                {m}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <label className="block text-xs font-semibold text-slate-500">
                                    Visibility
                                    <select
                                        value={controlFilters.visibility}
                                        onChange={(e) => updateControlFilters({ visibility: e.target.value })}
                                        className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-white px-3 pr-8 text-sm font-medium text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50 mt-1 capitalize"
                                    >
                                        <option value="">All visibility</option>
                                        {visibilityOptions.map((v) => (
                                            <option key={v} value={v}>
                                                {v}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <div className="grid grid-cols-2 gap-2">
                                    <label className="block text-xs font-semibold text-slate-500">
                                        Hours from
                                        <input
                                            type="number"
                                            min={0}
                                            inputMode="numeric"
                                            value={controlFilters.hoursMin}
                                            onChange={(e) => updateControlFilters({ hoursMin: e.target.value })}
                                            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50 mt-1"
                                        />
                                    </label>
                                    <label className="block text-xs font-semibold text-slate-500">
                                        Hours to
                                        <input
                                            type="number"
                                            min={0}
                                            inputMode="numeric"
                                            value={controlFilters.hoursMax}
                                            onChange={(e) => updateControlFilters({ hoursMax: e.target.value })}
                                            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50 mt-1"
                                        />
                                    </label>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <label className="block text-xs font-semibold text-slate-500">
                                        Team size from
                                        <input
                                            type="number"
                                            min={0}
                                            inputMode="numeric"
                                            value={controlFilters.teamMin}
                                            onChange={(e) => updateControlFilters({ teamMin: e.target.value })}
                                            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50 mt-1"
                                        />
                                    </label>
                                    <label className="block text-xs font-semibold text-slate-500">
                                        Team size to
                                        <input
                                            type="number"
                                            min={0}
                                            inputMode="numeric"
                                            value={controlFilters.teamMax}
                                            onChange={(e) => updateControlFilters({ teamMax: e.target.value })}
                                            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50 mt-1"
                                        />
                                    </label>
                                </div>
                            </div>
                        ) : null}

                        {outsideCategories.length > 0 ? (
                            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status" data-control-category-note>
                                {outsideCategories.map((c) => c.label).join(", ")}{" "}
                                {outsideCategories.length === 1 ? "is a separate module" : "are separate modules"} and{" "}
                                {outsideCategories.length === 1 ? "is" : "are"} not in this list, which holds Structured CE
                                (community service) opportunities only. Open:{" "}
                                {outsideCategories.map((c, i) => (
                                    <span key={c.id}>
                                        {i > 0 ? " · " : ""}
                                        <a href={c.href} className="font-bold underline underline-offset-2">
                                            {c.label}
                                        </a>
                                    </span>
                                ))}
                            </div>
                        ) : null}
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setShowMoreFilters((v) => !v)}
                                aria-expanded={showMoreFilters}
                                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
                            >
                                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
                                {showMoreFilters ? "Fewer filters" : "More filters"}
                            </button>
                            <button
                                type="button"
                                onClick={resetOpportunityFilters}
                                className="h-9 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
                            >
                                Reset filters
                            </button>
                            {filterChips.map((chip) => (
                                <button
                                    key={chip.key}
                                    type="button"
                                    data-control-chip={chip.key}
                                    onClick={() => {
                                        setControlFilters((prev) => clearFilterChip(prev, chip.key));
                                        if (chip.key === "dates") setControlQuickRange("any");
                                    }}
                                    className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                                    aria-label={`Remove filter ${chip.label}`}
                                >
                                    {chip.label}
                                    <X className="h-3 w-3" aria-hidden />
                                </button>
                            ))}
                            <span className="ml-auto text-sm text-slate-500" data-control-showing>
                                {controlTotal === 0
                                    ? "No matching opportunities"
                                    : `Showing ${(controlPage - 1) * CONTROL_PAGE_SIZE + 1}–${Math.min(controlPage * CONTROL_PAGE_SIZE, controlTotal)} of ${controlTotal}`}
                            </span>
                        </div>
                    </div>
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
                                Select all ready to approve on this page ({bulkEligibleRows.length})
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
                        // The server's lifecycle bucket decides what this card shows, whatever tab it is on.
                        const bucket = readLifecycleBucket(projRow);
                        const isPendingRow = PENDING_BUCKETS.includes(bucket);
                        const showApproveButton = isPendingRow;
                        const isDraftRow =
                            bucket === "draft" || projRow.linked_draft === true || projRow.linkedDraft === true;
                        const showPostApprovalActions = bucket === "published";
                        const showReviseButton = !isDraftRow && bucket !== "revision" && bucket !== "closed";
                        const showRejectButton = !isDraftRow && bucket !== "rejected" && bucket !== "closed";
                        // Nothing to remind the creator of once the listing is published, closed or rejected.
                        const showCreatorReminder = bucket !== "published" && bucket !== "closed" && bucket !== "rejected";
                        const reminderWhatsAppUrl = buildOpportunityReminderWhatsAppUrl(projRow);
                        const canRequestRevision = canRequestOpportunityRevision(projRow);
                        const waiterRole = String(projRow.currently_with_role ?? projRow.currentlyWithRole ?? "")
                            .trim()
                            .toLowerCase();
                        const approvalModel = buildOpportunityApprovalModel(projRow, "admin", {
                            mode: cardModeForBucket(bucket),
                        });
                        const partnerInvite = approvalModel.chainContact.partnerInvite;
                        const facultyInvite = approvalModel.chainContact.facultyInvite;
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
                                {isPendingRow ? (
                                    <AgingChip
                                        since={
                                            (projRow.waiting_since ??
                                                projRow.waitingSince ??
                                                projRow.submitted_at ??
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
                                {!showCreatorReminder ? null : reminderWhatsAppUrl ? (
                                    <a
                                        href={reminderWhatsAppUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="px-4 py-2 bg-emerald-50 text-emerald-700 rounded-lg text-sm font-bold hover:bg-emerald-100 hover:text-emerald-800 flex items-center gap-2 transition-colors border border-emerald-100"
                                        title={
                                            isDraftRow
                                                ? "Remind the creator to finish and submit this draft"
                                                : bucket === "revision"
                                                  ? "Remind the creator to make the changes and resubmit"
                                                  : "Send WhatsApp reminder to opportunity creator"
                                        }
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
                                {isPendingRow && (waiterRole === "faculty" || waiterRole === "partner") ? (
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
                                                : waiterRole === "faculty" && facultyInvite
                                                  ? facultyApprovalRequestMessage({ ...facultyInvite, title: approvalModel.chainContact.title })
                                                  : undefined
                                        }
                                        className="flex flex-wrap items-center gap-2"
                                    />
                                ) : null}
                                {showReviseButton ? (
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
                                ) : null}
                                {showRejectButton ? (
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

                {activeTab === "projects" && controlLoading && opportunities.length === 0 ? (
                    <div className="flex items-center justify-center gap-2 py-10 text-slate-500">
                        <Loader2 className="h-5 w-5 animate-spin" /> Loading opportunities…
                    </div>
                ) : null}
                {activeTab === "projects" && !controlLoading && opportunities.length === 0 ? (
                    <div className="text-center py-10 text-slate-500">
                        {projectSearch || filterChips.length > 0
                            ? "No opportunities match these filters."
                            : `No opportunities in ${CONTROL_TABS.find((t) => t.id === controlTab)?.label ?? "this tab"}.`}
                    </div>
                ) : null}
                {activeTab === "registrations" && filteredItems.length === 0 && !isLoading && (
                    <div className="text-center py-10 text-slate-500">
                        {searchQuery ? "No results found matching your filters." : "No pending items found."}
                    </div>
                )}
            </div>

            {/* Pagination Controls */}
            {activeTab === "projects" && controlTotal > 0 ? (
                <PaginationControls
                    currentPage={controlPage}
                    totalPages={controlTotalPages}
                    onPageChange={setControlPage}
                    totalItems={controlTotal}
                    itemsPerPage={CONTROL_PAGE_SIZE}
                />
            ) : null}
            {activeTab === "registrations" && !isLoading && filteredItems.length > 0 && (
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
                                                Created: {formatDateTime(submittedAt)}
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
                                                (readLifecycleBucket(selectedOpportunity as Record<string, unknown>) === "draft"
                                                    ? "Draft opportunity"
                                                    : "Opportunity"),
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

                                    // A draft was never submitted: no reviewer has started, whatever the line defaults say.
                                    const isDraftView =
                                        readLifecycleBucket(selectedOpportunity as Record<string, unknown>) === "draft" ||
                                        normalizeApprovalState(v.status) === "draft";
                                    const approvalStages = [
                                        {
                                            label: "Student",
                                            helper: isDraftView
                                                ? "Saved as a draft — not submitted yet"
                                                : submittedAt
                                                  ? `Created ${formatDateTime(submittedAt)}`
                                                  : "Submission received",
                                            status: isDraftView ? "draft" : "approved",
                                        },
                                        {
                                            label: "Faculty",
                                            helper: facultyGateHelper,
                                            status: isDraftView && facultyPipeline ? "not_started" : facultyGateStatus,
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
                                                    ? isDraftView
                                                        ? "not_started"
                                                        : partnerStatus || "pending"
                                                    : "not_applicable",
                                        },
                                        {
                                            label: "Admin",
                                            helper: "CIEL final approval",
                                            status: isDraftView ? "not_started" : adminStatus || "pending",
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
                                {(() => {
                                    const b = readLifecycleBucket(selectedOpportunity as Record<string, unknown>);
                                    return b === "draft" || b === "closed" || b === "revision";
                                })() ? null : (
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
                                )}
                                {(() => {
                                    const b = readLifecycleBucket(selectedOpportunity as Record<string, unknown>);
                                    return b === "draft" || b === "closed" || b === "rejected";
                                })() ? null : (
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
                                )}
                                {!PENDING_BUCKETS.includes(readLifecycleBucket(selectedOpportunity as Record<string, unknown>)) ? null : (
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
                                )}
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
