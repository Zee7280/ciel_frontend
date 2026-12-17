/**
 * Review history of a community-service report (backend `review_history`, see
 * ciel_backend/src/reports/report-review-history.util.ts): every CIEL PK send-back, reopen,
 * close and approval with the full note, and every resubmit. Lets the student and the admin see
 * which revision a report is on and everything that was asked, not just the latest note.
 */
// No imports: the node test runner loads this file directly. `isReportSentBackToStudent` (which
// also needs the revision state) lives in reportRevisionState.ts.

export type ReportReviewEventKind = "revision" | "unlocked" | "closed" | "approved" | "resubmitted";

export type ReportReviewEvent = {
    kind: ReportReviewEventKind;
    at: string | null;
    by_role: "admin" | "student";
    by_name?: string | null;
    note?: string | null;
    round: number;
    legacy?: boolean;
};

const KINDS = new Set<string>(["revision", "unlocked", "closed", "approved", "resubmitted"]);

export function readReviewHistory(raw: unknown): ReportReviewEvent[] {
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((e): e is ReportReviewEvent => !!e && typeof e === "object" && KINDS.has(String((e as { kind?: unknown }).kind)))
        .map((e) => ({ ...e, round: Number(e.round) > 0 ? Number(e.round) : 1 }));
}

export function isSendBack(kind: ReportReviewEventKind): boolean {
    return kind === "revision" || kind === "unlocked";
}

/** The latest send-back if the student has not resubmitted since; otherwise null. */
export function openSendBack(history: ReportReviewEvent[]): ReportReviewEvent | null {
    for (let i = history.length - 1; i >= 0; i--) {
        const e = history[i];
        if (isSendBack(e.kind)) return e;
        if (e.kind === "resubmitted" || e.kind === "approved" || e.kind === "closed") return null;
    }
    return null;
}

/** The latest send-back the student already answered, when that resubmit is the newest event. */
export function answeredSendBack(history: ReportReviewEvent[]): { sendBack: ReportReviewEvent; resubmit: ReportReviewEvent } | null {
    const last = history[history.length - 1];
    if (!last || last.kind !== "resubmitted") return null;
    for (let i = history.length - 2; i >= 0; i--) {
        if (isSendBack(history[i].kind)) return { sendBack: history[i], resubmit: last };
    }
    return null;
}

/** How many times the report has been sent back (= current revision number). */
export function revisionCount(history: ReportReviewEvent[]): number {
    return history.filter((e) => isSendBack(e.kind)).length;
}

type ReopenFields = { status?: string | null; report_status?: string | null; review_history?: unknown };

/**
 * Reopened by CIEL PK with "Make editable": the report is a draft again, so the revision state
 * (status `revision`) does not cover it, but the student still has changes to make.
 */
export function isReportReopenedByAdmin(report: ReopenFields | null | undefined): boolean {
    if (!report) return false;
    const st = String(report.status ?? report.report_status ?? "")
        .trim()
        .toLowerCase();
    if (st !== "draft" && st !== "continue" && st !== "") return false;
    return openSendBack(readReviewHistory(report.review_history))?.kind === "unlocked";
}

export function reviewEventTitle(e: ReportReviewEvent): string {
    switch (e.kind) {
        case "revision":
            return `Revision ${e.round}: sent back for changes`;
        case "unlocked":
            return `Revision ${e.round}: reopened for editing`;
        case "resubmitted":
            return `Revision ${e.round}: student resubmitted`;
        case "approved":
            return "Approved and published";
        case "closed":
            return "Closed (publication retracted)";
    }
}

export function reviewEventWho(e: ReportReviewEvent): string {
    if (e.by_role === "student") return "Student";
    return e.by_name ? `CIEL PK (${e.by_name})` : "CIEL PK";
}

export function formatReviewEventTime(at: string | null | undefined): string {
    if (!at) return "date not recorded";
    const d = new Date(at);
    if (Number.isNaN(d.getTime())) return "date not recorded";
    return d.toLocaleString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Asia/Karachi",
    });
}
