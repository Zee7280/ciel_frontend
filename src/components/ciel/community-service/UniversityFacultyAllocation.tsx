"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { authenticatedFetch } from "@/utils/api";
import {
    ALLOCATION_TABS,
    ALL_DEPARTMENTS,
    EMPTY_ALLOCATION_FILTERS,
    MONITORING_ROLE_OPTIONS,
    STATUS_LABELS,
    allocationActivity,
    allocationRegisterCsv,
    allocationScopeOptions,
    allocationTabCounts,
    dayOf,
    inAllocationTab,
    matchesAllocationFilters,
    parseAllocationTab,
    type AllocationFilters,
    type AllocationTab,
    type FacultyAllocationRow,
    type FacultyDirectoryEntry,
    type MonitoringRole,
} from "@/utils/facultyAllocation";

export const UNI_FACULTY_ALLOCATIONS = "/api/v1/partners/community-service/faculty-allocations";

type Payload = { allocations: FacultyAllocationRow[]; faculty: FacultyDirectoryEntry[]; departments: string[]; today: string };

const BTN = "rounded-[9px] border border-[#dce5e8] bg-white px-3.5 py-2 text-[12.5px] font-semibold text-[#123440] hover:border-[#105c55] disabled:opacity-60";
const BTN_PRIMARY = "rounded-[9px] border border-[#105c55] bg-[#105c55] px-3.5 py-2 text-[12.5px] font-semibold text-white hover:bg-[#0d4f49] disabled:opacity-60";
const FIELD = "w-full rounded-lg border border-[#cfdde1] bg-white px-3 py-2.5 text-[13px] text-[#143441] outline-none focus:border-[#105c55]";
const LABEL = "mb-1.5 mt-3 block text-[12px] font-semibold text-[#143441]";
const PANEL = "mt-4 rounded-[13px] border border-[#dce5e8] bg-white p-4 sm:p-5";

function StatusTag({ status }: { status: FacultyAllocationRow["status"] }) {
    const tone =
        status === "pending"
            ? "bg-[#fff1dc] text-[#986010]"
            : status === "active"
              ? "bg-[#e3f3ed] text-[#17634d]"
              : "bg-[#fbe9e7] text-[#943b36]";
    return <span className={`inline-block rounded-full px-2.5 py-1 text-[12px] ${tone}`}>{STATUS_LABELS[status] ?? status}</span>;
}

function Modal({ open, onClose, children, label }: { open: boolean; onClose: () => void; children: ReactNode; label: string }) {
    if (!open) return null;
    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label={label}
            className="fixed inset-0 z-[120] overflow-auto bg-[#12344077] p-4"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
            onKeyDown={(e) => {
                if (e.key === "Escape") onClose();
            }}
        >
            <div className="mx-auto mt-12 w-full max-w-[600px] rounded-[15px] border border-[#dce5e8] bg-white p-6 text-[#123440] shadow-xl">{children}</div>
        </div>
    );
}

const PERMISSIONS: Array<[string, string, string, string, string]> = [
    ["Own projects and report review", "Manage", "Switch to Faculty", "Switch to Faculty", "Observe"],
    ["Other faculty projects and performance", "—", "Assigned department", "All departments", "All departments"],
    ["SCI, QCI, resources and verified analytics", "Own scope", "Department scope", "University scope", "University scope"],
    ["Change scores / approve others’ reports", "Only existing assigned review rights", "—", "—", "—"],
    ["Allocate / revoke monitoring access", "—", "—", "—", "Manage"],
];

/**
 * University → Community Service → Faculty Allocation & Monitoring Access. Allocates read-only
 * Head of Department / University Monitor roles to the university's registered faculty, and keeps
 * the existing "publish on behalf of the University" authority as its own tab (`publishing`).
 */
export default function UniversityFacultyAllocation({
    activeTab,
    onTabChange,
    publishing,
    publishingCount,
}: {
    /** Raw `tab` search param; older publishing links (requested / authorized / history) still work. */
    activeTab: string;
    onTabChange: (id: string) => void;
    /** The existing publishing-authority section (awaiting / authorised representatives). */
    publishing: ReactNode;
    publishingCount: number;
}) {
    const tab: AllocationTab = parseAllocationTab(activeTab);
    const [data, setData] = useState<Payload | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [filters, setFilters] = useState<AllocationFilters>(EMPTY_ALLOCATION_FILTERS);
    const [formOpen, setFormOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [detail, setDetail] = useState<FacultyAllocationRow | null>(null);
    const [revoking, setRevoking] = useState<FacultyAllocationRow | null>(null);
    const [revokeReason, setRevokeReason] = useState("");
    const [form, setForm] = useState({ faculty: "", role: "head_of_department" as MonitoringRole, department: "", expiry: "", reason: "" });
    const [formError, setFormError] = useState<string | null>(null);
    const [previewPerson, setPreviewPerson] = useState("");
    const [previewWorkspace, setPreviewWorkspace] = useState("faculty");
    const previewRef = useRef<HTMLDivElement>(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await authenticatedFetch(UNI_FACULTY_ALLOCATIONS, {}, { redirectToLogin: false });
            const json = await res?.json().catch(() => null);
            if (!res?.ok || !json?.data) {
                setLoadError(json?.message || "Could not load faculty allocations.");
                return;
            }
            setLoadError(null);
            setData(json.data as Payload);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    const rows = useMemo(() => data?.allocations ?? [], [data]);
    const faculty = useMemo(() => data?.faculty ?? [], [data]);
    const counts = allocationTabCounts(rows);
    const shown = tab === "publishing" ? [] : rows.filter((r) => inAllocationTab(r, tab) && matchesAllocationFilters(r, filters));
    const scopeOptions = allocationScopeOptions(rows);
    const activity = useMemo(() => allocationActivity(rows), [rows]);
    const departmentChoices = useMemo(() => data?.departments ?? [], [data]);

    const personId = previewPerson || faculty[0]?.id || "";
    const activeForPerson = rows.filter((r) => r.faculty_user_id === personId && r.status === "active");
    const workspace = activeForPerson.find((r) => r.id === previewWorkspace) ?? null;

    const openForm = () => {
        setForm({ faculty: faculty[0]?.id || "", role: "head_of_department", department: "", expiry: "", reason: "" });
        setFormError(null);
        setFormOpen(true);
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!form.faculty) return setFormError("Choose a registered faculty member.");
        if (form.role === "head_of_department" && !form.department.trim()) return setFormError("Choose the department to monitor.");
        if (form.expiry && data?.today && form.expiry < data.today) return setFormError("Choose an expiry date that is not in the past.");
        setBusy(true);
        try {
            const res = await authenticatedFetch(UNI_FACULTY_ALLOCATIONS, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    faculty_user_id: form.faculty,
                    role: form.role,
                    department: form.role === "head_of_department" ? form.department.trim() : undefined,
                    expires_on: form.expiry || undefined,
                    reason: form.reason.trim() || undefined,
                }),
            });
            const json = await res?.json().catch(() => null);
            if (!res?.ok) {
                setFormError(json?.message || "Could not save this allocation.");
                return;
            }
            setFormOpen(false);
            toast.success("Invitation saved — awaiting the faculty member’s acceptance.");
            onTabChange("awaiting");
            await load();
        } finally {
            setBusy(false);
        }
    };

    const confirmRevoke = async () => {
        if (!revoking) return;
        if (!revokeReason.trim()) return toast.error("Give a reason for revoking this access.");
        setBusy(true);
        try {
            const res = await authenticatedFetch(`${UNI_FACULTY_ALLOCATIONS}/${encodeURIComponent(revoking.id)}/revoke`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ reason: revokeReason.trim() }),
            });
            const json = await res?.json().catch(() => null);
            if (!res?.ok) {
                toast.error(json?.message || "Could not revoke this access.");
                return;
            }
            toast.success(
                revoking.status === "pending"
                    ? "Invitation cancelled."
                    : `Monitoring access revoked. ${revoking.faculty_name || "The faculty member"} keeps their personal Faculty access.`,
            );
            setRevoking(null);
            setRevokeReason("");
            await load();
        } finally {
            setBusy(false);
        }
    };

    const exportCsv = () => {
        const blob = new Blob([`﻿${allocationRegisterCsv(rows)}`], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "faculty-allocation-register.csv";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const metrics: Array<[string, number]> = [
        ["Total allocations", counts.all],
        ["Awaiting acceptance", counts.awaiting],
        ["Active department heads", counts.heads],
        ["Active university monitors", counts.monitors],
    ];

    return (
        <div className="mt-4 text-[#143441]" data-faculty-allocation>
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-[26px] font-bold leading-tight sm:text-[30px]">Faculty Allocation &amp; Monitoring Access</h2>
                    <p className="mt-1 text-[14px] leading-relaxed text-[#647781]">Assign additional oversight roles to registered faculty. Manage access centrally.</p>
                </div>
                <button type="button" onClick={openForm} disabled={loading || !!loadError} className={BTN_PRIMARY}>
                    ＋ Allocate faculty
                </button>
            </div>

            <div className="my-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[linear-gradient(105deg,#105c55,#187e72)] p-5 text-white sm:p-6">
                <div>
                    <strong>University-controlled access</strong>
                    <p className="mt-1.5 text-[#dcf4ef]">One faculty account. Multiple authorised workspaces. No separate registration.</p>
                </div>
                <button type="button" onClick={() => previewRef.current?.scrollIntoView({ behavior: "smooth" })} className="rounded-[9px] border border-white bg-white px-3.5 py-2 text-[12.5px] font-semibold text-[#105c55]">
                    Preview faculty role switcher ↓
                </button>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {metrics.map(([label, n]) => (
                    <div key={label} className="rounded-[13px] border border-[#dce5e8] bg-white p-4 sm:p-5">
                        <small className="font-semibold text-[#647781]">{label}</small>
                        <strong className="my-2 block text-[30px] text-[#105c55]">{loading ? "…" : n}</strong>
                    </div>
                ))}
            </div>

            <div className={PANEL}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-[18px] font-bold">Manage allocations</h3>
                    {tab !== "publishing" ? (
                        <button type="button" onClick={exportCsv} disabled={!rows.length} className={BTN}>
                            Export access register
                        </button>
                    ) : null}
                </div>
                <div className="my-4 flex flex-wrap gap-2" role="tablist">
                    {ALLOCATION_TABS.map((t) => {
                        const n = t.id === "publishing" ? publishingCount : counts[t.id];
                        const selected = tab === t.id;
                        return (
                            <button
                                key={t.id}
                                type="button"
                                role="tab"
                                aria-selected={selected}
                                onClick={() => onTabChange(t.id)}
                                className={`rounded-[9px] border px-3.5 py-2 text-[12.5px] font-semibold ${selected ? "border-[#b7ded3] bg-[#e1f3ee] text-[#105c55]" : "border-[#dce5e8] bg-white text-[#123440] hover:border-[#105c55]"}`}
                            >
                                {t.label}
                                <span className="ml-1.5 text-[12px]">{n}</span>
                            </button>
                        );
                    })}
                </div>

                {tab === "publishing" ? (
                    <div>
                        <p className="mb-2 text-[12.5px] text-[#647781]">
                            Faculty authorised here create Community Service opportunities on the University’s behalf. This is separate from the monitoring roles above.
                        </p>
                        {publishing}
                    </div>
                ) : loadError ? (
                    <div className="rounded-xl border border-[#eddfba] bg-[#fff8e9] p-3 text-[13px] text-[#765720]">
                        {loadError}{" "}
                        <button type="button" onClick={() => void load()} className="font-semibold underline">
                            Try again
                        </button>
                    </div>
                ) : (
                    <>
                        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-[2fr_1fr_1fr]">
                            <input
                                type="search"
                                value={filters.search}
                                onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                                placeholder="Search faculty name or institutional email"
                                aria-label="Search faculty name or institutional email"
                                className={FIELD}
                            />
                            <select value={filters.department} onChange={(e) => setFilters((f) => ({ ...f, department: e.target.value }))} aria-label="Department" className={FIELD}>
                                <option value="">All departments</option>
                                {scopeOptions.map((d) => (
                                    <option key={d} value={d}>
                                        {d === ALL_DEPARTMENTS ? "All departments (University Monitors)" : d}
                                    </option>
                                ))}
                            </select>
                            <select value={filters.role} onChange={(e) => setFilters((f) => ({ ...f, role: e.target.value as AllocationFilters["role"] }))} aria-label="Monitoring role" className={FIELD}>
                                <option value="">All monitoring roles</option>
                                {MONITORING_ROLE_OPTIONS.map((o) => (
                                    <option key={o.id} value={o.id}>
                                        {o.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[12px] text-[#647781]">
                            <span>{loading ? "Loading…" : `Showing ${shown.length} allocation${shown.length === 1 ? "" : "s"}`}</span>
                            <button type="button" onClick={() => setFilters(EMPTY_ALLOCATION_FILTERS)} className={BTN}>
                                Clear filters
                            </button>
                        </div>
                        <div className="overflow-auto">
                            <table className="w-full min-w-[800px] border-collapse text-left text-[13px]">
                                <thead>
                                    <tr className="bg-[#f3f7f7] text-[11px] uppercase text-[#647781]">
                                        {["Faculty member", "Additional role", "Access scope", "Status", "Allocated on", "Actions"].map((h) => (
                                            <th key={h} className="border-b border-[#e4ebed] px-3 py-3.5 font-semibold">
                                                {h}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {shown.map((r) => (
                                        <tr key={r.id}>
                                            <td className="border-b border-[#e4ebed] px-3 py-3.5">
                                                <b>{r.faculty_name || "Faculty member"}</b>
                                                <small className="mt-1 block text-[#647781]">{r.faculty_email}</small>
                                            </td>
                                            <td className="border-b border-[#e4ebed] px-3 py-3.5">{r.role_label}</td>
                                            <td className="border-b border-[#e4ebed] px-3 py-3.5">{r.scope}</td>
                                            <td className="border-b border-[#e4ebed] px-3 py-3.5">
                                                <StatusTag status={r.status} />
                                            </td>
                                            <td className="border-b border-[#e4ebed] px-3 py-3.5">
                                                {dayOf(r.created_at)}
                                                <small className="mt-1 block text-[#647781]">{r.expires_on ? `Expires ${r.expires_on}` : "No expiry"}</small>
                                            </td>
                                            <td className="border-b border-[#e4ebed] px-3 py-3.5">
                                                <div className="flex flex-wrap gap-2">
                                                    <button type="button" onClick={() => setDetail(r)} className={BTN}>
                                                        Details
                                                    </button>
                                                    {r.status === "pending" || r.status === "active" ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setRevokeReason("");
                                                                setRevoking(r);
                                                            }}
                                                            className={`${BTN} text-[#a33c38]`}
                                                        >
                                                            {r.status === "pending" ? "Cancel invite" : "Revoke"}
                                                        </button>
                                                    ) : null}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                    {!loading && shown.length === 0 ? (
                                        <tr>
                                            <td colSpan={6} className="px-3 py-8 text-center text-[#647781]">
                                                {rows.length === 0 ? "No allocations yet. Use “Allocate faculty” to give a registered faculty member a monitoring role." : "No allocations match your filters."}
                                            </td>
                                        </tr>
                                    ) : null}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </div>

            <div className={PANEL} ref={previewRef}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-[18px] font-bold">Faculty login · role switcher preview</h3>
                    <span className="rounded-full bg-[#e3f3ed] px-2.5 py-1 text-[12px] text-[#17634d]">Preview</span>
                </div>
                <div className="mt-2 grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                        <label className={LABEL} htmlFor="alloc-preview-person">
                            Preview as
                        </label>
                        <select
                            id="alloc-preview-person"
                            value={personId}
                            onChange={(e) => {
                                setPreviewPerson(e.target.value);
                                setPreviewWorkspace("faculty");
                            }}
                            className={FIELD}
                            disabled={!faculty.length}
                        >
                            {faculty.length === 0 ? <option value="">No registered faculty yet</option> : null}
                            {faculty.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.name} · {p.email}
                                </option>
                            ))}
                        </select>
                        <label className={LABEL} htmlFor="alloc-preview-workspace">
                            Switch workspace
                        </label>
                        <select id="alloc-preview-workspace" value={workspace ? workspace.id : "faculty"} onChange={(e) => setPreviewWorkspace(e.target.value)} className={FIELD}>
                            <option value="faculty">Faculty · Personal workspace</option>
                            {activeForPerson.map((r) => (
                                <option key={r.id} value={r.id}>
                                    {r.role_label} · {r.scope}
                                </option>
                            ))}
                        </select>
                        <p className="mt-3 text-[13px] leading-relaxed text-[#647781]">
                            Faculty always retains their personal role. Additional roles appear only after acceptance and while active.
                        </p>
                    </div>
                    <div className="rounded-[10px] bg-[#f0f7f5] p-4 text-[13px] leading-relaxed">
                        {workspace ? (
                            <>
                                <h4 className="text-[16px] font-bold">{workspace.role_label} workspace</h4>
                                <p className="mt-1.5 text-[#647781]">
                                    <b className="text-[#143441]">Scope:</b> {workspace.scope}
                                </p>
                                <p className="mt-1.5 text-[#647781]">Ongoing projects · Faculty performance · SCI / QCI packages · Verified hours · Resources deployed · Department and university analytics</p>
                                <p className="mt-1.5 text-[#647781]">
                                    <b className="text-[#143441]">Monitoring only.</b> Switch to Faculty to manage your own assigned projects.
                                </p>
                            </>
                        ) : (
                            <>
                                <h4 className="text-[16px] font-bold">Faculty workspace</h4>
                                <p className="mt-1.5 text-[#647781]">My opportunities · Community workspace · Reports for review · My Impact Wall · My Rankings</p>
                                <p className="mt-1.5 text-[#647781]">Manage only your own assigned projects and review responsibilities.</p>
                            </>
                        )}
                    </div>
                </div>
            </div>

            <div className={PANEL}>
                <h3 className="mb-3 text-[18px] font-bold">Permission boundaries</h3>
                <div className="overflow-auto">
                    <table className="w-full min-w-[800px] border-collapse text-left text-[13px]">
                        <thead>
                            <tr className="bg-[#f3f7f7] text-[11px] uppercase text-[#647781]">
                                {["Capability", "Faculty", "Department head", "University monitor", "University administrator"].map((h) => (
                                    <th key={h} className="border-b border-[#e4ebed] px-3 py-3.5 font-semibold">
                                        {h}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {PERMISSIONS.map((row) => (
                                <tr key={row[0]}>
                                    {row.map((cell, i) => (
                                        <td key={i} className="border-b border-[#e4ebed] px-3 py-3.5">
                                            {cell}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className={PANEL}>
                <h3 className="mb-2 text-[18px] font-bold">Allocation activity log</h3>
                {activity.length === 0 ? (
                    <p className="text-[13px] text-[#647781]">No changes yet.</p>
                ) : (
                    <div className="max-h-[360px] overflow-auto">
                        {activity.map((a, i) => (
                            <p key={`${a.at}-${i}`} className="border-b border-[#eef3f4] py-2 text-[13px] leading-relaxed text-[#647781]">
                                <b className="text-[#143441]">{a.title}</b> · {a.detail} <small>{new Date(a.at).toLocaleString()}</small>
                            </p>
                        ))}
                    </div>
                )}
            </div>

            <Modal open={formOpen} onClose={() => setFormOpen(false)} label="Allocate faculty">
                <form onSubmit={submit} noValidate>
                    <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[18px] font-bold">Allocate faculty</h3>
                        <button type="button" onClick={() => setFormOpen(false)} className={BTN} aria-label="Close">
                            ✕
                        </button>
                    </div>
                    <label className={LABEL} htmlFor="alloc-faculty">
                        Registered faculty
                    </label>
                    <select id="alloc-faculty" value={form.faculty} onChange={(e) => setForm((f) => ({ ...f, faculty: e.target.value }))} className={FIELD} required>
                        {faculty.length === 0 ? <option value="">No faculty registered at your university yet</option> : null}
                        {faculty.map((p) => (
                            <option key={p.id} value={p.id}>
                                {p.name} · {p.email}
                                {p.department ? ` · ${p.department}` : ""}
                            </option>
                        ))}
                    </select>
                    <label className={LABEL} htmlFor="alloc-role">
                        Additional monitoring role
                    </label>
                    <select id="alloc-role" value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as MonitoringRole }))} className={FIELD}>
                        {MONITORING_ROLE_OPTIONS.map((o) => (
                            <option key={o.id} value={o.id}>
                                {o.label}
                            </option>
                        ))}
                    </select>
                    {form.role === "head_of_department" ? (
                        <>
                            <label className={LABEL} htmlFor="alloc-department">
                                Department to monitor
                            </label>
                            <input
                                id="alloc-department"
                                list="alloc-department-options"
                                value={form.department}
                                onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                                placeholder="Choose or type the department"
                                className={FIELD}
                                maxLength={200}
                            />
                            <datalist id="alloc-department-options">
                                {departmentChoices.map((d) => (
                                    <option key={d} value={d} />
                                ))}
                            </datalist>
                        </>
                    ) : null}
                    <label className={LABEL} htmlFor="alloc-expiry">
                        Access expiry (optional)
                    </label>
                    <input id="alloc-expiry" type="date" min={data?.today} value={form.expiry} onChange={(e) => setForm((f) => ({ ...f, expiry: e.target.value }))} className={FIELD} />
                    <label className={LABEL} htmlFor="alloc-reason">
                        Allocation reason / internal note
                    </label>
                    <textarea
                        id="alloc-reason"
                        rows={3}
                        maxLength={1000}
                        value={form.reason}
                        onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
                        placeholder="Purpose of this allocation"
                        className={FIELD}
                    />
                    <div className="my-4 rounded-[10px] border border-[#eddfba] bg-[#fff8e9] p-3 text-[13px] text-[#765720]">
                        {form.role === "university_monitor"
                            ? "Read-only monitoring across all university departments. No allocation or report approval authority."
                            : "Read-only monitoring across the selected department, including own and other faculty projects."}{" "}
                        The faculty member accepts the invitation from their own dashboard before the role becomes active.
                    </div>
                    {formError ? (
                        <p role="alert" className="mb-3 text-[12.5px] font-semibold text-[#a33c38]">
                            {formError}
                        </p>
                    ) : null}
                    <div className="flex items-center justify-between gap-2">
                        <button type="button" onClick={() => setFormOpen(false)} className={BTN}>
                            Cancel
                        </button>
                        <button type="submit" disabled={busy || faculty.length === 0} className={BTN_PRIMARY}>
                            {busy ? "Saving…" : "Save invitation"}
                        </button>
                    </div>
                </form>
            </Modal>

            <Modal open={!!detail} onClose={() => setDetail(null)} label="Allocation details">
                {detail ? (
                    <div className="text-[13.5px] leading-relaxed">
                        <h3 className="text-[18px] font-bold">Allocation details</h3>
                        <p className="mt-2">
                            <b>{detail.faculty_name || "Faculty member"}</b> · {detail.faculty_email}
                        </p>
                        <p className="mt-2 text-[#647781]">
                            Role: {detail.role_label}
                            <br />
                            Scope: {detail.scope}
                            <br />
                            Status: {STATUS_LABELS[detail.status]}
                            <br />
                            Allocated: {dayOf(detail.created_at)}
                            {detail.allocated_by ? ` by ${detail.allocated_by}` : ""}
                            <br />
                            Expiry: {detail.expires_on || "None"}
                        </p>
                        <p className="mt-2 text-[#647781]">Reason: {detail.reason || "Not specified"}</p>
                        {detail.revoke_reason ? <p className="mt-1 text-[#647781]">Revocation reason: {detail.revoke_reason}</p> : null}
                        <div className="my-4 rounded-[10px] border border-[#eddfba] bg-[#fff8e9] p-3 text-[#765720]">
                            Additional monitoring access is read-only and does not replace the faculty member&apos;s personal role.
                        </div>
                        <button type="button" onClick={() => setDetail(null)} className={BTN}>
                            Close
                        </button>
                    </div>
                ) : null}
            </Modal>

            <Modal open={!!revoking} onClose={() => setRevoking(null)} label="Revoke monitoring access">
                {revoking ? (
                    <div className="text-[13.5px]">
                        <h3 className="text-[18px] font-bold">{revoking.status === "pending" ? "Cancel invitation" : "Revoke monitoring access"}</h3>
                        <p className="mt-2 text-[#647781]">
                            {revoking.faculty_name || "This faculty member"} · {revoking.role_label} · {revoking.scope}. They keep their personal Faculty access.
                        </p>
                        <label className={LABEL} htmlFor="alloc-revoke-reason">
                            Reason for revoking or cancelling monitoring access
                        </label>
                        <textarea id="alloc-revoke-reason" rows={3} maxLength={1000} value={revokeReason} onChange={(e) => setRevokeReason(e.target.value)} className={FIELD} />
                        <div className="mt-4 flex items-center justify-between gap-2">
                            <button type="button" onClick={() => setRevoking(null)} className={BTN}>
                                Keep access
                            </button>
                            <button type="button" disabled={busy || !revokeReason.trim()} onClick={() => void confirmRevoke()} className={`${BTN} border-[#a33c38] text-[#a33c38]`}>
                                {busy ? "Saving…" : revoking.status === "pending" ? "Cancel invite" : "Revoke"}
                            </button>
                        </div>
                    </div>
                ) : null}
            </Modal>
        </div>
    );
}
