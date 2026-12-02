import { authenticatedFetch } from "@/utils/api";
import type { QciAudience, QciStage } from "@/utils/qciOpenEvent";

export type QciEventPublic = {
    id: string;
    stage: QciStage;
    title: string;
    leadName: string;
    leadStudentId?: string;
    activityType: string;
    activityTypeOther: string;
    eventDate: string;
    startTime: string;
    endTime: string;
    online: boolean;
    location: string;
    locationPin: string;
    radiusMeters: number;
    host: string;
    /** The host is asked to confirm after the event (design: "(confirms after the event)"). */
    hostConfirms?: boolean;
    sdgs: number[];
    capacity: number;
    audience: QciAudience;
    audienceLabel: string;
    breakMinutes: number;
    checkInOpensBefore: number;
    checkInCloses: string;
    checkOutOpens: string;
    checkOutClosesAfter: number;
    university: string;
    department: string;
    facultyName: string;
    joinCode: string | null;
    sentAt: string | null;
    endorsedAt: string | null;
    /** Phase 2: when check-in started / the event ended, and when the lead may start check-in. */
    liveStartedAt?: string | null;
    endedAt?: string | null;
    checkInUnlockAt?: string | null;
};

/** Attendance on a roster row or the student's own registration (phase 2). */
export type QciAttendance = {
    marshal: boolean;
    checkInAt: string | null;
    checkOutAt: string | null;
    /** qr | manual | lead | "" */
    checkInMode: string;
    gpsOk: boolean | null;
    sharedDevice: boolean;
    minutes: number;
    flags: string[];
    /* phase 3 */
    adjustedOutAt?: string | null;
    status?: string;
    hasProof?: boolean;
    proofCaption?: string;
    proofAt?: string | null;
    leadDecision?: string;
    facultyRejected?: boolean;
    creditedMinutes?: number;
    creditNote?: string;
};

/** Summary counts every stakeholder sees (no names). */
export type QciStats = { checkedIn: number; proofs: number; credited: number; minutes: number };
/** One line of the record trail: who did what, when (ISO). */
export type QciTrailLine = { who: string; what: string; at: string };

export type QciEvidenceFile = { url: string; name: string; type: string; size: number; caption: string };
export type QciRecord = {
    summary: string;
    peopleTarget: number | null;
    peopleReached: number | null;
    visibility: string;
    evidence: QciEvidenceFile[];
    consent: boolean;
    honest: boolean;
    submittedAt: string | null;
    returnNote: string;
    hostConfirmedAt: string | null;
    facultyApprovedAt: string | null;
    cielApprovedAt: string | null;
    kpis: { attended: number; credited: number; minutes: number; by: Record<string, number> };
};
export type QciReviewRow = QciRosterRow & { proofUrl: string };
/** `proofUrl`: a short-lived link to the photo, sent to the lead only for flagged rows while closing the record. */
export type QciRosterRow = { id: string; name: string; studentId: string; department: string; isLead: boolean; walkIn: boolean; registeredAt: string; proofUrl?: string } & Partial<QciAttendance>;
export type QciDeskRow = { id: string; name: string; studentId: string; checkedIn: boolean };

export type QciLeadView = {
    role: "lead";
    event: QciEventPublic;
    facultyNote: string;
    registered: number;
    roster: QciRosterRow[];
    record?: QciRecord | null;
    /** Summary counts and the record trail (every stakeholder). */
    stats?: QciStats | null;
    trail?: QciTrailLine[] | null;
};
export type QciFacultyView = {
    role: "faculty";
    event: QciEventPublic;
    /** Faculty's own note when they asked for changes or rejected the event. */
    facultyNote?: string;
    registered: number;
    roster: QciRosterRow[];
    record?: QciRecord | null;
    review?: { exceptions: QciReviewRow[]; sample: QciReviewRow[]; autoVerified: number } | null;
    /** Summary counts and the record trail (every stakeholder). */
    stats?: QciStats | null;
    trail?: QciTrailLine[] | null;
};
export type QciJoinView = {
    role: "student";
    event: QciEventPublic;
    registered: number;
    spotsLeft: number;
    registration: ({ id: string; registeredAt: string; walkIn: boolean; isLead: boolean; proofName?: string; proofUrl?: string } & Partial<QciAttendance>) | null;
    /** After the event: the lead's description of what the group did. */
    summary?: string;
    /** Marshals only, while check-in is live: names and IDs to mark students without a phone. */
    desk?: QciDeskRow[] | null;
    blockReason: string | null;
    me: { name: string; email: string; studentId: string; department: string; university: string; phone: string } | null;
    /** Summary counts and the record trail (every stakeholder). */
    stats?: QciStats | null;
    trail?: QciTrailLine[] | null;
};
export type QciDraft = Record<string, unknown> & { id: string; stage: QciStage; facultyNote: string; joinCode: string };
export type QciEventCard = {
    id: string;
    title: string;
    stage: QciStage;
    eventDate: string;
    startTime: string;
    endTime: string;
    location: string;
    joinCode: string | null;
    capacity: number;
    registered: number;
};
export type QciFacultyCard = QciEventCard & { department: string; sentAt: string | null };

export class QciApiError extends Error {
    constructor(
        public readonly messages: string[],
        /** Machine-readable reason from the server, e.g. NOT_REGISTERED for a walk-in. */
        public readonly code: string = "",
    ) {
        super(messages[0] || "Something went wrong.");
    }
}

export type QciLiveCode = { code: string; secondsLeft: number; periodSeconds: number; eventId: string };
export type QciCheckResult = { kind: "in" | "out"; at: string | null; walkIn: boolean; checks: Array<{ ok: boolean; label: string }>; view: QciJoinView };
export type QciAdminCard = {
    id: string;
    title: string;
    stage: QciStage;
    eventDate: string;
    startTime: string;
    endTime: string;
    location: string;
    leadName: string;
    facultyName: string;
    university: string;
    capacity: number;
    registered: number;
    checkedIn: number;
    updatedAt: string;
};
export type QciAdminView = {
    role: "ciel";
    event: QciEventPublic;
    facultyEmail: string;
    hostEmail: string;
    registered: number;
    roster: QciRosterRow[];
    history: Array<{ action: string; at: string; byUserId: string; note?: string }>;
    record?: QciRecord | null;
    host?: { asked: boolean; confirmedAt: string | null; expiresAt: string | null; locked: boolean };
    review?: {
        attended: number;
        signals: Array<{ label: string; count: number }>;
        reasons: Array<{ reason: string; count: number; cleared: number }>;
        facultyRejected: number;
        doubleClaims: string[];
    } | null;
    quickWorkLogId?: string | null;
    /** Summary counts and the record trail (every stakeholder). */
    stats?: QciStats | null;
    trail?: QciTrailLine[] | null;
};
export type QciHostView = {
    stage: QciStage;
    title: string;
    eventDate: string;
    startTime: string;
    endTime: string;
    location: string;
    host: string;
    leadName: string;
    facultyName: string;
    university: string;
    summary: string;
    attended: number;
    confirmed: boolean;
    expired: boolean;
    locked: boolean;
};

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await authenticatedFetch(`/api/v1${path}`, {
        ...init,
        headers: { "Content-Type": "application/json", ...(init.headers || {}) },
    });
    if (!res) throw new QciApiError(["Could not reach the server. Check your connection and try again."]);
    const json = (await res.json().catch(() => null)) as { data?: T; message?: unknown; errors?: unknown } | null;
    if (!res.ok) {
        const msg = json?.message as unknown;
        const nested = msg && typeof msg === "object" && !Array.isArray(msg) ? (msg as { message?: unknown; errors?: unknown }) : null;
        const list = Array.isArray(json?.errors)
            ? (json?.errors as unknown[])
            : Array.isArray(nested?.errors)
              ? (nested?.errors as unknown[])
              : Array.isArray(msg)
                ? (msg as unknown[])
                : [nested?.message ?? msg];
        const messages = list.map((m) => String(m ?? "")).filter(Boolean);
        const code = String((json as { code?: unknown } | null)?.code ?? (nested as { code?: unknown } | null)?.code ?? "");
        throw new QciApiError(messages.length ? messages : [`Request failed (HTTP ${res.status}). Try again.`], code);
    }
    return (json?.data ?? json) as T;
}

const body = (b: unknown) => JSON.stringify(b ?? {});

export const qciApi = {
    mine: () => call<{ leading: QciEventCard[]; registered: QciEventCard[] }>("/quick-work/open-events/mine"),
    create: (b: unknown) => call<QciLeadView>("/quick-work/open-events", { method: "POST", body: body(b) }),
    draft: (id: string) => call<QciDraft>(`/quick-work/open-events/${encodeURIComponent(id)}/draft`),
    get: (id: string) => call<QciLeadView | QciJoinView>(`/quick-work/open-events/${encodeURIComponent(id)}`),
    save: (id: string, b: unknown) => call<QciLeadView>(`/quick-work/open-events/${encodeURIComponent(id)}`, { method: "PATCH", body: body(b) }),
    remove: (id: string) => call<{ deleted: boolean }>(`/quick-work/open-events/${encodeURIComponent(id)}`, { method: "DELETE" }),
    send: (id: string) => call<QciLeadView>(`/quick-work/open-events/${encodeURIComponent(id)}/send`, { method: "POST" }),
    withdraw: (id: string) => call<QciLeadView>(`/quick-work/open-events/${encodeURIComponent(id)}/withdraw`, { method: "POST" }),
    join: (code: string) => call<QciJoinView>(`/quick-work/open-events/join/${encodeURIComponent(code)}`),
    register: (code: string, b: { consent: boolean; whatsappReminders?: boolean }) =>
        call<QciJoinView>(`/quick-work/open-events/join/${encodeURIComponent(code)}/register`, { method: "POST", body: body(b) }),
    cancel: (id: string) => call<QciJoinView>(`/quick-work/open-events/${encodeURIComponent(id)}/registration/cancel`, { method: "POST" }),
    facultyList: () => call<QciFacultyCard[]>("/faculty/quick-work/open-events"),
    facultyGet: (id: string) => call<QciFacultyView>(`/faculty/quick-work/open-events/${encodeURIComponent(id)}`),
    endorse: (id: string, b: { action: QciEndorseAction; note?: string }) =>
        call<QciFacultyView>(`/faculty/quick-work/open-events/${encodeURIComponent(id)}/endorse`, { method: "POST", body: body(b) }),
    /* phase 2: live check-in */
    startCheckin: (id: string) => call<QciLeadView>(`/quick-work/open-events/${encodeURIComponent(id)}/checkin/start`, { method: "POST" }),
    live: (id: string) => call<QciLiveCode>(`/quick-work/open-events/${encodeURIComponent(id)}/live`),
    check: (
        id: string,
        b: { kind: "in" | "out"; code: string; lat?: number; lng?: number; deviceId?: string; consent?: boolean; whatsappReminders?: boolean },
    ) => call<QciCheckResult>(`/quick-work/open-events/${encodeURIComponent(id)}/check`, { method: "POST", body: body(b) }),
    present: (id: string, regId: string) =>
        call<QciLeadView | QciJoinView>(`/quick-work/open-events/${encodeURIComponent(id)}/roster/${encodeURIComponent(regId)}/present`, { method: "POST" }),
    marshal: (id: string, regId: string, on: boolean) =>
        call<QciLeadView>(`/quick-work/open-events/${encodeURIComponent(id)}/roster/${encodeURIComponent(regId)}/marshal`, { method: "POST", body: body({ on }) }),
    removeFromRoster: (id: string, regId: string) =>
        call<QciLeadView>(`/quick-work/open-events/${encodeURIComponent(id)}/roster/${encodeURIComponent(regId)}/remove`, { method: "POST" }),
    end: (id: string) => call<QciLeadView>(`/quick-work/open-events/${encodeURIComponent(id)}/end`, { method: "POST" }),
    /** Lead, during the event: check-out stays open 15 minutes longer. */
    extendCheckout: (id: string) => call<QciLeadView>(`/quick-work/open-events/${encodeURIComponent(id)}/checkout/extend`, { method: "POST" }),
    /* phase 3: record (lead), proof (students), review (faculty), final approval (CIEL PK) */
    saveRecord: (
        id: string,
        b: Partial<{ summary: string; peopleTarget: number | null; peopleReached: number | null; visibility: string; evidence: QciEvidenceFile[]; consent: boolean; honest: boolean }>,
    ) => call<QciLeadView>(`/quick-work/open-events/${encodeURIComponent(id)}/record`, { method: "PATCH", body: body(b) }),
    decide: (id: string, items: Array<{ regId: string; decision: "approved" | "rejected" | ""; leftAt?: string }>) =>
        call<QciLeadView>(`/quick-work/open-events/${encodeURIComponent(id)}/record/decisions`, { method: "POST", body: body({ items }) }),
    submitRecord: (id: string) => call<QciLeadView>(`/quick-work/open-events/${encodeURIComponent(id)}/record/submit`, { method: "POST" }),
    saveProof: (id: string, b: { url: string; name: string; type: string; size: number; caption: string; honest: boolean; sha256?: string }) =>
        call<QciJoinView>(`/quick-work/open-events/${encodeURIComponent(id)}/proof`, { method: "POST", body: body(b) }),
    facultyReject: (id: string, regId: string, on: boolean) =>
        call<QciFacultyView>(`/faculty/quick-work/open-events/${encodeURIComponent(id)}/roster/${encodeURIComponent(regId)}/reject`, { method: "POST", body: body({ on }) }),
    facultyReview: (id: string, b: { action: "approve" | "return"; note?: string; confirm?: boolean }) =>
        call<QciFacultyView>(`/faculty/quick-work/open-events/${encodeURIComponent(id)}/review`, { method: "POST", body: body(b) }),
    /* CIEL PK Super Admin */
    adminList: () => call<QciAdminCard[]>("/admin/quick-work/open-events"),
    adminGet: (id: string) => call<QciAdminView>(`/admin/quick-work/open-events/${encodeURIComponent(id)}`),
    adminDecide: (id: string, b: { action: "approve" | "return"; note?: string; confirm?: boolean }) =>
        call<QciAdminView>(`/admin/quick-work/open-events/${encodeURIComponent(id)}/decision`, { method: "POST", body: body(b) }),
    adminResendHost: (id: string) => call<QciAdminView>(`/admin/quick-work/open-events/${encodeURIComponent(id)}/host/resend`, { method: "POST" }),
};

/** Presign paths for the shared upload helper (`uploadFileViaPresign`). */
export const qciRecordPresignPath = (id: string) => `/api/v1/quick-work/open-events/${encodeURIComponent(id)}/record/evidence/presign`;
export const qciProofPresignPath = (id: string) => `/api/v1/quick-work/open-events/${encodeURIComponent(id)}/proof/presign`;

/** Host confirmation (public, no account): plain same-origin calls. */
async function publicCall<T>(path: string, init: RequestInit = {}): Promise<T> {
    let res: Response;
    try {
        res = await fetch(`/api/v1${path}`, { ...init, headers: { "Content-Type": "application/json", ...(init.headers || {}) } });
    } catch {
        throw new QciApiError(["Could not reach the server. Check your connection and try again."]);
    }
    const json = (await res.json().catch(() => null)) as { data?: T; message?: unknown } | null;
    if (!res.ok) {
        const m = json?.message;
        throw new QciApiError([Array.isArray(m) ? m.map(String).join(" ") : String(m || `Request failed (HTTP ${res.status}).`)]);
    }
    return (json?.data ?? json) as T;
}
/** Faculty endorsement: endorse (registration opens), return (the lead revises), reject (final). */
export type QciEndorseAction = "endorse" | "return" | "reject";
/** The no-sign-in endorsement page: the event while it waits; afterwards only what happened. */
export type QciEndorseLinkView = {
    stage: QciStage;
    outcome: "endorsed" | "returned" | "rejected" | "withdrawn" | null;
    title: string;
    eventDate: string;
    facultyName: string;
    note: string;
    event: QciEventPublic | null;
};
export const qciEndorseLinkApi = {
    view: (token: string) => publicCall<QciEndorseLinkView>(`/public/qci/endorse/${encodeURIComponent(token)}`),
    decide: (token: string, b: { action: QciEndorseAction; note?: string }) =>
        publicCall<QciEndorseLinkView>(`/public/qci/endorse/${encodeURIComponent(token)}/decide`, { method: "POST", body: JSON.stringify(b) }),
};
export const qciHostApi = {
    view: (token: string) => publicCall<QciHostView>(`/public/qci/host/${encodeURIComponent(token)}`),
    confirm: (token: string, code: string) => publicCall<QciHostView>(`/public/qci/host/${encodeURIComponent(token)}/confirm`, { method: "POST", body: JSON.stringify({ code }) }),
};
