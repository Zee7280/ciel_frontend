"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { authenticatedFetch } from "@/utils/api";
import { readStoredCurrentUser } from "@/utils/currentUser";
import { fetchStudentOpportunityMine } from "@/utils/student-community-cache";
import { isStudentOpportunityLiveForReporting } from "@/utils/opportunityWorkflow";
import { buildStudentReportsCheckMap, pickReportStatusFromCheckRow } from "@/utils/studentBrowseReportCta";

const SEEN_KEY_PREFIX = "ciel:opportunity-approved-popup:";

/** Opportunity ids this student already saw the popup for, or null when storage is unavailable. */
function readSeen(userId: string): Set<string> | null {
    try {
        const raw = window.localStorage.getItem(SEEN_KEY_PREFIX + userId);
        const list: unknown = raw ? JSON.parse(raw) : [];
        return new Set(Array.isArray(list) ? list.map(String) : []);
    } catch {
        return null;
    }
}

function markSeen(userId: string, opportunityId: string) {
    try {
        const seen = readSeen(userId) ?? new Set<string>();
        seen.add(opportunityId);
        window.localStorage.setItem(SEEN_KEY_PREFIX + userId, JSON.stringify([...seen].slice(-200)));
    } catch {
        // Storage blocked: the popup simply will not be remembered.
    }
}

/**
 * One-time "Your Opportunity Is Approved!" popup on the student dashboard. Shown for a
 * student-created opportunity that is live for reporting and has no report yet, once per
 * opportunity. Read-only: it only links to the existing report page.
 */
export default function OpportunityApprovedModal() {
    const router = useRouter();
    const [userId, setUserId] = useState("");
    const [opportunity, setOpportunity] = useState<{ id: string; title: string; soloSeat: boolean } | null>(null);

    useEffect(() => {
        let cancelled = false;
        const id = String(readStoredCurrentUser()?.id || "").trim();
        if (!id) return;
        const seen = readSeen(id);
        if (!seen) return;
        void (async () => {
            try {
                const rows = await fetchStudentOpportunityMine();
                const candidates = rows.filter(
                    (row) => row?.id && !seen.has(String(row.id)) && isStudentOpportunityLiveForReporting(row),
                );
                if (cancelled || !candidates.length) return;
                const res = await authenticatedFetch(
                    `/api/v1/students/reports/check?studentId=${encodeURIComponent(id)}`,
                    {},
                    { redirectToLogin: false },
                );
                if (cancelled || !res?.ok) return;
                const json = (await res.json().catch(() => null)) as { success?: boolean; data?: unknown } | null;
                if (cancelled || !json?.success || !Array.isArray(json.data)) return;
                const reports = buildStudentReportsCheckMap(json.data);
                const next = candidates.find((row) => pickReportStatusFromCheckRow(reports.get(String(row.id))) === "none");
                if (!next) return;
                setUserId(id);
                // A listing with a single seat is just the student: no teammates to set up.
                const seats = Number((next as { volunteers_required?: unknown }).volunteers_required);
                setOpportunity({ id: String(next.id), title: String(next.title || ""), soloSeat: seats === 1 });
            } catch {
                // Never block the dashboard on this popup.
            }
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    const close = useCallback(() => {
        if (opportunity) markSeen(userId, opportunity.id);
        setOpportunity(null);
    }, [opportunity, userId]);

    const startReport = useCallback(() => {
        if (!opportunity) return;
        markSeen(userId, opportunity.id);
        // Team setup lands straight on Section 1 (no "Start my report" guide in between).
        router.push(
            `/dashboard/student/report?projectId=${encodeURIComponent(opportunity.id)}${opportunity.soloSeat ? "" : "&start=team"}`,
        );
        setOpportunity(null);
    }, [opportunity, router, userId]);

    useEffect(() => {
        if (!opportunity) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") close();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [opportunity, close]);

    if (!opportunity) return null;

    // "Team setup" card: congratulations, how the lead adds members in Section 1, then straight to the report.
    const steps: { title: string; body: ReactNode }[] = [
        {
            title: "Open team setup.",
            body: (
                <>
                    Once approved, select <b>Start Report</b> → <b>Add team member</b>.
                </>
            ),
        },
        {
            title: "Enter personal information.",
            body: (
                <>
                    Type your teammate&apos;s name and academic email, then select <b>Send OTP</b>.
                </>
            ),
        },
        {
            title: "Verify the email.",
            body: (
                <>
                    A six-digit code goes to your teammate&apos;s academic inbox. Enter it and select <b>Verify</b> to link the
                    opportunity to their dashboard.
                </>
            ),
        },
        {
            title: "Complete academic information.",
            body: (
                <>
                    Enter their university, roll number, degree programme and semester. Select{" "}
                    <b>Verify identity &amp; link record</b>. Repeat for each teammate.
                </>
            ),
        },
    ];

    return (
        <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-[#102637]/40 px-3 py-4"
            onClick={(event) => {
                if (event.target === event.currentTarget) close();
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="opportunity-approved-title"
                data-testid="opportunity-approved-team-setup"
                className="relative max-h-[92dvh] w-full max-w-[520px] overflow-y-auto rounded-[20px] bg-white text-[#082851] shadow-[0_20px_80px_rgba(8,40,81,0.21)]"
            >
                <article className="border-t-[5px] border-[#e66b16] p-5 sm:p-9">
                    <header className="flex items-center justify-between gap-3">
                        <span className="text-[13px] font-bold tracking-[0.1em]">CIEL PK · TEAM SETUP</span>
                        <button
                            type="button"
                            onClick={close}
                            aria-label="Close instructions"
                            className="rounded-lg bg-[#f4f6f8] p-2.5 text-[#082851] hover:bg-[#e8edf2]"
                        >
                            <X className="h-5 w-5" />
                        </button>
                    </header>
                    <h2
                        id="opportunity-approved-title"
                        className="mb-2 mt-4 text-[36px] font-normal leading-[1.12]"
                        style={{ fontFamily: '"EB Garamond", Georgia, serif' }}
                    >
                        Congratulations!
                    </h2>
                    {opportunity.title ? (
                        <p className="mb-2 text-sm font-semibold text-[#925019]">{opportunity.title}</p>
                    ) : null}
                    {opportunity.soloSeat ? (
                        <p className="mb-4 mt-2 text-base leading-relaxed" data-testid="opportunity-approved-solo">
                            Your opportunity is approved. It has one seat, so it is just you: log your hours and submit your
                            report when you are done.
                        </p>
                    ) : (
                        <>
                            <p className="mb-4 mt-2 text-base leading-relaxed">
                                You&apos;ve created your opportunity. You&apos;re now the <strong>Team Leader</strong>, and only you can add
                                members.
                            </p>
                            <aside className="border-l-[3px] border-[#e66b16] bg-[#fff4ea] px-4 py-3 text-base leading-relaxed">
                                Ask teammates to wait for you to add them. Applying separately places them under a separate opportunity.
                            </aside>
                            <ol className="mt-4 list-decimal space-y-3 pl-6 text-base leading-relaxed marker:font-bold marker:text-[#925019]">
                                {steps.map((step) => (
                                    <li key={step.title} className="pl-1">
                                        <strong>{step.title}</strong> {step.body}
                                    </li>
                                ))}
                            </ol>
                        </>
                    )}
                    <footer className="mt-5 border-t border-[#dae1e8] pt-4">
                        {opportunity.soloSeat ? null : (
                            <p className="mb-4 text-base leading-relaxed">
                                Each member logs their own hours. You submit one report for the whole team.
                            </p>
                        )}
                        <button
                            type="button"
                            onClick={startReport}
                            data-testid="opportunity-approved-setup-team"
                            className="w-full rounded-lg bg-[#082851] px-4 py-3 text-base font-semibold text-white hover:bg-[#0c3a73]"
                        >
                            {opportunity.soloSeat ? "Start My Report" : "Set Up My Team"}
                        </button>
                    </footer>
                </article>
            </div>
        </div>
    );
}
