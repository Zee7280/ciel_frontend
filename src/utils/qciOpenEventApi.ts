import { authenticatedFetch } from "@/utils/api";
import type { QciAudience, QciStage } from "@/utils/qciOpenEvent";

export type QciEventPublic = {
    id: string;
    stage: QciStage;
    title: string;
    leadName: string;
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
};

export type QciRosterRow = { id: string; name: string; studentId: string; department: string; isLead: boolean; walkIn: boolean; registeredAt: string };

export type QciLeadView = { role: "lead"; event: QciEventPublic; facultyNote: string; registered: number; roster: QciRosterRow[] };
export type QciFacultyView = { role: "faculty"; event: QciEventPublic; registered: number; roster: QciRosterRow[] };
export type QciJoinView = {
    role: "student";
    event: QciEventPublic;
    registered: number;
    spotsLeft: number;
    registration: { id: string; registeredAt: string; walkIn: boolean; isLead: boolean } | null;
    blockReason: string | null;
    me: { name: string; email: string; studentId: string; department: string; university: string; phone: string } | null;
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
    constructor(public readonly messages: string[]) {
        super(messages[0] || "Something went wrong.");
    }
}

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
        throw new QciApiError(messages.length ? messages : [`Request failed (HTTP ${res.status}). Try again.`]);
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
    endorse: (id: string, b: { action: "endorse" | "return"; note?: string }) =>
        call<QciFacultyView>(`/faculty/quick-work/open-events/${encodeURIComponent(id)}/endorse`, { method: "POST", body: body(b) }),
};
