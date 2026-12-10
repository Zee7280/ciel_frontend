import { authenticatedFetch } from "@/utils/api";
import type { QciAudience, QciMode, QciStage } from "@/utils/qciOpenEvent";

/** Planned support on the create form (rough figures). */
export type QciPlannedFunds = { any: boolean; kinds: string[]; amount: string; sources: string };

/** Event facts. Contacts (faculty email, host contact) only reach the team lead, faculty and CIEL PK. */
export type QciEventPublic = {
    id: string;
    stage: QciStage;
    title: string;
    leadName: string;
    activityType: string;
    activityTypeOther: string;
    description: string;
    need: string;
    beneficiaryGroups: string[];
    peopleTarget: number | null;
    eventDate: string;
    startTime: string;
    endTime: string;
    breakMinutes: number;
    /** End − start − breaks: what each volunteer can earn. */
    scheduledMinutes: number | null;
    /** What everyone who checked in is credited automatically (the team lead may lower it). */
    standardMinutes: number;
    mode: QciMode;
    online: boolean;
    location: string;
    city: string;
    capacity: number;
    audience: QciAudience;
    audienceLabel: string;
    facultyName: string;
    host: string;
    hostType: string;
    hostRoles: string[];
    partnerRequired: boolean;
    sdgs: number[];
    plannedFunds: QciPlannedFunds;
    university: string;
    department: string;
    joinCode: string | null;
    sentAt: string | null;
    endorsedAt: string | null;
    endedAt: string | null;
    cancelledAt: string | null;
    checkInOpensAt: string | null;
    checkInClosesAt: string | null;
    summaryDueAt: string | null;
    facultyEmail?: string;
    hostContact?: string;
    hostReach?: string;
};

export type QciParticipantState = "registered" | "present" | "confirmed" | "withdrawn" | "removed";
export type QciChange = { at: string; by: "student" | "lead" | "faculty" | "system"; byUserId: string; decision: string; basis?: string };

/** One participant as the team lead, faculty and CIEL PK see them. */
export type QciParticipant = {
    id: string;
    name: string;
    studentId: string;
    department: string;
    isLead: boolean;
    walkIn: boolean;
    late: boolean;
    asked: boolean;
    registeredAt: string;
    checkInAt: string | null;
    state: QciParticipantState;
    via: "code" | "host" | "lead" | "faculty" | "";
    source: "auto" | "self" | "lead" | "faculty";
    minutes: number | null;
    verifiedMinutes: number | null;
    note: string;
    flags: string[];
    changes: QciChange[];
    creditedMinutes: number;
    creditNote: string;
};

/** Counts every stakeholder sees (no names). */
export type QciStats = { registered: number; checkedIn: number; waiting: number; asked: number; credited: number; minutes: number };
export type QciTrailLine = { who: string; what: string; at: string };

export type QciPhoto = { url: string; view: string; name: string; type: string; size: number };
export type QciReportFunds = { any: boolean; kinds: string[]; cash: string; inkind: string; sources: string; records: boolean };

/** The team lead's event summary (wrap-up). */
export type QciReport = {
    status: string;
    changeNote: string;
    summary: string;
    results: Array<{ n: string; what: string }>;
    peopleReached: number | null;
    difference: string;
    sdgs: number[];
    hostPart: string;
    hostNote: string;
    next: string;
    funds: QciReportFunds;
    photos: QciPhoto[];
    listChecked: boolean;
    submittedAt: string | null;
    returnNote: string;
    facultyApprovedAt: string | null;
    cielApprovedAt: string | null;
};

type Shared = { event: QciEventPublic; roster: QciParticipant[]; stats: QciStats; trail: QciTrailLine[]; report: QciReport | null };

export type QciLeadView = Shared & {
    role: "lead";
    /** The 4-digit event code (registration and event day only). */
    eventCode: string | null;
    facultyNote: string;
};
export type QciFacultyView = Shared & { role: "faculty"; facultyNote: string };
export type QciAdminView = Shared & {
    role: "ciel";
    facultyNote: string;
    history: Array<{ action: string; at: string; byUserId: string; note?: string }>;
    partner: { decision: string; basis: string; hostConfirmedAt: string | null };
    quickWorkLogId: string | null;
};

/** The participant's own record (never anyone else's). */
export type QciMyRegistration = {
    id: string;
    state: QciParticipantState;
    isLead: boolean;
    walkIn: boolean;
    late: boolean;
    asked: boolean;
    via: QciParticipant["via"];
    checkInAt: string | null;
    registeredAt: string;
    source: QciParticipant["source"];
    minutes: number | null;
    note: string;
    creditedMinutes: number;
    creditNote: string;
};
export type QciJoinView = {
    role: "student";
    event: QciEventPublic;
    registered: number;
    spotsLeft: number;
    standardMinutes: number;
    registration: QciMyRegistration | null;
    summary: string;
    quickWorkLogId: string | null;
    blockReason: string | null;
    me: { name: string; email: string; studentId: string; department: string; university: string } | null;
};

/** The team lead's own draft (all editable fields). */
export type QciDraft = {
    id: string;
    stage: QciStage;
    facultyNote: string;
    joinCode: string;
    leadName: string;
    leadEmail: string;
    leadUniversity: string;
    title: string;
    activityType: string;
    description: string;
    need: string;
    beneficiaryGroups: string[];
    peopleTarget: number | null;
    eventDate: string;
    startTime: string;
    endTime: string;
    breakMinutes: number;
    mode: QciMode;
    location: string;
    city: string;
    capacity: number;
    audience: QciAudience;
    facultyName: string;
    facultyEmail: string;
    host: string;
    hostType: string;
    hostContact: string;
    hostEmail: string;
    hostRoles: string[];
    partnerRequired: boolean;
    sdgs: number[];
    plannedFunds: QciPlannedFunds;
};

/** What the create form saves. */
export type QciEventSave = Partial<Omit<QciDraft, "id" | "stage" | "facultyNote" | "joinCode" | "leadName" | "leadEmail" | "leadUniversity">>;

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
export type QciFacultyCard = QciEventCard & { department: string; leadName: string; sentAt: string | null };
export type QciAdminCard = QciEventCard & { leadName: string; facultyName: string; university: string; checkedIn: number; updatedAt: string };

export type QciRecordSave = Partial<{
    status: string;
    changeNote: string;
    summary: string;
    results: Array<{ n: string; what: string }>;
    peopleReached: number | null;
    difference: string;
    sdgs: number[];
    hostPart: string;
    hostNote: string;
    next: string;
    funds: QciReportFunds;
    photos: Array<{ url: string; name: string; type: string; size: number }>;
    listChecked: boolean;
}>;

export type QciParticipantAction = { action: "hours" | "remove" | "present" | "decline"; minutes?: number; reason: string };

export class QciApiError extends Error {
    constructor(
        public readonly messages: string[],
        public readonly code: string = "",
    ) {
        super(messages[0] || "Something went wrong.");
    }
}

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
const enc = encodeURIComponent;

export const qciApi = {
    /* team lead */
    mine: () => call<{ leading: QciEventCard[]; registered: QciEventCard[] }>("/quick-work/open-events/mine"),
    create: (b: QciEventSave) => call<QciLeadView>("/quick-work/open-events", { method: "POST", body: body(b) }),
    draft: (id: string) => call<QciDraft>(`/quick-work/open-events/${enc(id)}/draft`),
    get: (id: string) => call<QciLeadView | QciJoinView>(`/quick-work/open-events/${enc(id)}`),
    save: (id: string, b: QciEventSave) => call<QciLeadView>(`/quick-work/open-events/${enc(id)}`, { method: "PATCH", body: body(b) }),
    remove: (id: string) => call<{ deleted: boolean }>(`/quick-work/open-events/${enc(id)}`, { method: "DELETE" }),
    send: (id: string) => call<QciLeadView>(`/quick-work/open-events/${enc(id)}/send`, { method: "POST" }),
    withdraw: (id: string) => call<QciLeadView>(`/quick-work/open-events/${enc(id)}/withdraw`, { method: "POST" }),
    cancelEvent: (id: string) => call<QciLeadView>(`/quick-work/open-events/${enc(id)}/cancel`, { method: "POST" }),
    end: (id: string) => call<QciLeadView>(`/quick-work/open-events/${enc(id)}/end`, { method: "POST" }),
    standardHours: (id: string, minutes: number) => call<QciLeadView>(`/quick-work/open-events/${enc(id)}/standard-hours`, { method: "PUT", body: body({ minutes }) }),
    participant: (id: string, regId: string, b: QciParticipantAction) =>
        call<QciLeadView>(`/quick-work/open-events/${enc(id)}/participants/${enc(regId)}`, { method: "POST", body: body(b) }),
    bulk: (id: string, b: { action: "present" | "hours" | "remove"; regIds: string[]; minutes?: number; reason: string }) =>
        call<QciLeadView>(`/quick-work/open-events/${enc(id)}/participants/bulk`, { method: "POST", body: body(b) }),
    saveRecord: (id: string, b: QciRecordSave) => call<QciLeadView>(`/quick-work/open-events/${enc(id)}/record`, { method: "PATCH", body: body(b) }),
    submitRecord: (id: string) => call<QciLeadView>(`/quick-work/open-events/${enc(id)}/record/submit`, { method: "POST" }),
    /* participants */
    join: (code: string) => call<QciJoinView | QciLeadView>(`/quick-work/open-events/join/${enc(code)}`),
    register: (code: string) => call<QciJoinView>(`/quick-work/open-events/join/${enc(code)}/register`, { method: "POST", body: body({ consent: true }) }),
    leave: (id: string) => call<QciJoinView>(`/quick-work/open-events/${enc(id)}/registration/cancel`, { method: "POST" }),
    checkIn: (id: string, code: string) => call<QciJoinView>(`/quick-work/open-events/${enc(id)}/check-in`, { method: "POST", body: body({ code }) }),
    askToBeAdded: (id: string) => call<QciJoinView>(`/quick-work/open-events/${enc(id)}/attendance-request`, { method: "POST" }),
    myHours: (id: string, minutes: number) => call<QciJoinView>(`/quick-work/open-events/${enc(id)}/participants/me`, { method: "PATCH", body: body({ minutes }) }),
    /* faculty */
    facultyList: () => call<QciFacultyCard[]>("/faculty/quick-work/open-events"),
    facultyGet: (id: string) => call<QciFacultyView>(`/faculty/quick-work/open-events/${enc(id)}`),
    endorse: (id: string, b: { action: QciEndorseAction; note?: string }) => call<QciFacultyView>(`/faculty/quick-work/open-events/${enc(id)}/endorse`, { method: "POST", body: body(b) }),
    facultyParticipant: (id: string, regId: string, b: QciParticipantAction) =>
        call<QciFacultyView>(`/faculty/quick-work/open-events/${enc(id)}/participants/${enc(regId)}`, { method: "POST", body: body(b) }),
    facultyReview: (id: string, b: { action: "approve" | "return"; note?: string; confirm?: boolean }) =>
        call<QciFacultyView>(`/faculty/quick-work/open-events/${enc(id)}/review`, { method: "POST", body: body(b) }),
    /* CIEL PK */
    adminList: () => call<QciAdminCard[]>("/admin/quick-work/open-events"),
    adminGet: (id: string) => call<QciAdminView>(`/admin/quick-work/open-events/${enc(id)}`),
    adminDecide: (id: string, b: { action: "approve" | "return"; note?: string; confirm?: boolean; partnerDecision?: string; partnerBasis?: string }) =>
        call<QciAdminView>(`/admin/quick-work/open-events/${enc(id)}/decision`, { method: "POST", body: body(b) }),
};

/** Presign path for event photos (shared upload helper `uploadFileViaPresign`). */
export const qciRecordPresignPath = (id: string) => `/api/v1/quick-work/open-events/${enc(id)}/record/evidence/presign`;

/** Public pages (no account): plain same-origin calls. */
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

/** Faculty endorsement: endorse (registration opens), return (the team lead revises), reject (final). */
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
    view: (token: string) => publicCall<QciEndorseLinkView>(`/public/qci/endorse/${enc(token)}`),
    decide: (token: string, b: { action: QciEndorseAction; note?: string }) =>
        publicCall<QciEndorseLinkView>(`/public/qci/endorse/${enc(token)}/decide`, { method: "POST", body: JSON.stringify(b) }),
};
export const qciHostApi = {
    view: (token: string) => publicCall<QciHostView>(`/public/qci/host/${enc(token)}`),
    confirm: (token: string, code: string) => publicCall<QciHostView>(`/public/qci/host/${enc(token)}/confirm`, { method: "POST", body: JSON.stringify({ code }) }),
};
