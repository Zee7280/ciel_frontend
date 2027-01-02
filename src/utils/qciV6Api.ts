/**
 * QCI Open Event flow v6: every backend call (ciel_backend src/quick-work/open-event/qci-v6.controller.ts).
 * Signed-in calls go through `authenticatedFetch`; the public pages (event page, faculty link,
 * organisation link, email-code sign-in) use plain same-origin calls.
 */
import { authenticatedFetch } from "@/utils/api";
import { QciApiError } from "@/utils/qciOpenEventApi";
import type {
    QciV6AdminCard,
    QciV6ApproveLinkDto,
    QciV6ApproveLinkView,
    QciV6Card,
    QciV6ChangeDetailsDto,
    QciV6CheckInDto,
    QciV6CheckInResult,
    QciV6CheckOutDto,
    QciV6CheckOutResult,
    QciV6CielView,
    QciV6DecisionDto,
    QciV6FacultyCard,
    QciV6FacultyView,
    QciV6JoinView,
    QciV6LeadView,
    QciV6MarshalDesk,
    QciV6OrgAnswerDto,
    QciV6OrgView,
    QciV6PublicEvent,
    QciV6QrView,
    QciV6ReminderKey,
    QciV6ScanDto,
    QciV6ScanTicket,
    SaveQciV6Dto,
    SaveQciV6ReportDto,
} from "@/utils/qciV6Types";

export { QciApiError };

/** Validation errors from the backend: `{ field, message }` (field ids match the form). */
export type QciV6FieldError = { field: string; message: string };

export class QciV6Error extends QciApiError {
    fieldErrors: QciV6FieldError[];
    constructor(messages: string[], code: string, fieldErrors: QciV6FieldError[]) {
        super(messages, code);
        this.fieldErrors = fieldErrors;
    }
}

type Json = { data?: unknown; message?: unknown; errors?: unknown; code?: unknown } | null;

function toError(status: number, json: Json): QciV6Error {
    const msg = json?.message;
    const nested = msg && typeof msg === "object" && !Array.isArray(msg) ? (msg as { message?: unknown; errors?: unknown; code?: unknown }) : null;
    const rawErrors = Array.isArray(json?.errors) ? json?.errors : Array.isArray(nested?.errors) ? nested?.errors : [];
    const fieldErrors: QciV6FieldError[] = (rawErrors as unknown[])
        .map((e) => (e && typeof e === "object" ? (e as { field?: unknown; message?: unknown }) : { field: "", message: e }))
        .map((e) => ({ field: String(e.field ?? ""), message: String(e.message ?? "") }))
        .filter((e) => e.message);
    const plain = Array.isArray(msg) ? (msg as unknown[]).map(String) : [String(nested?.message ?? msg ?? "")];
    const messages = fieldErrors.length ? fieldErrors.map((e) => e.message) : plain.filter(Boolean);
    const code = String(json?.code ?? nested?.code ?? "");
    return new QciV6Error(messages.length ? messages : [`Request failed (HTTP ${status}). Try again.`], code, fieldErrors);
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await authenticatedFetch(`/api/v1${path}`, {
        ...init,
        headers: { "Content-Type": "application/json", ...(init.headers || {}) },
    });
    if (!res) throw new QciV6Error(["Could not reach the server. Check your connection and try again."], "", []);
    const json = (await res.json().catch(() => null)) as Json;
    if (!res.ok) throw toError(res.status, json);
    return (json?.data ?? json) as T;
}

async function publicCall<T>(path: string, init: RequestInit = {}): Promise<T> {
    let res: Response;
    try {
        res = await fetch(`/api/v1${path}`, { ...init, headers: { "Content-Type": "application/json", ...(init.headers || {}) } });
    } catch {
        throw new QciV6Error(["Could not reach the server. Check your connection and try again."], "", []);
    }
    const json = (await res.json().catch(() => null)) as Json;
    if (!res.ok) throw toError(res.status, json);
    return (json?.data ?? json) as T;
}

const enc = encodeURIComponent;
const post = (b?: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(b ?? {}) });
const patch = (b?: unknown): RequestInit => ({ method: "PATCH", body: JSON.stringify(b ?? {}) });
const base = (id: string) => `/quick-work/qci/${enc(id)}`;

export type QciV6Presign = { uploadUrl: string; key: string; publicUrl?: string };

/** Team lead and marshal. */
export const qciV6LeadApi = {
    mine: () => call<{ led: QciV6Card[]; joined: QciV6Card[] }>(`/quick-work/qci/mine`),
    create: (b: SaveQciV6Dto) => call<QciV6LeadView>(`/quick-work/qci`, post(b)),
    get: (id: string) => call<QciV6LeadView>(base(id)),
    save: (id: string, b: SaveQciV6Dto) => call<QciV6LeadView>(base(id), patch(b)),
    remove: (id: string) => call<{ deleted: true }>(base(id), { method: "DELETE" }),
    send: (id: string) => call<QciV6LeadView>(`${base(id)}/send`, post()),
    withdraw: (id: string) => call<QciV6LeadView>(`${base(id)}/withdraw`, post()),
    changeDetails: (id: string, b: QciV6ChangeDetailsDto) => call<QciV6LeadView>(`${base(id)}/change-details`, post(b)),
    correctContact: (id: string, orgId: string, b: { contact: string; email: string }) =>
        call<QciV6LeadView>(`${base(id)}/orgs/${enc(orgId)}/contact`, post(b)),
    remindOrg: (id: string, orgId: string) => call<QciV6LeadView>(`${base(id)}/orgs/${enc(orgId)}/remind`, post()),
    removeOrg: (id: string, orgId: string) => call<QciV6LeadView>(`${base(id)}/orgs/${enc(orgId)}/remove`, post()),
    qr: (id: string) => call<QciV6QrView>(`${base(id)}/qr`),
    desk: (id: string) => call<QciV6MarshalDesk>(`${base(id)}/desk`),
    end: (id: string) => call<QciV6LeadView>(`${base(id)}/end`, post()),
    /** Lead gets QciV6LeadView back; a marshal gets QciV6MarshalDesk. */
    markPresent: <T = QciV6LeadView>(id: string, regId: string, b: { photoKey: string; gps?: { lat: number; lng: number; accuracy?: number } }) =>
        call<T>(`${base(id)}/roster/${enc(regId)}/mark-present`, post(b)),
    left: <T = QciV6LeadView>(id: string, regId: string, undo = false) => call<T>(`${base(id)}/roster/${enc(regId)}/left`, post({ undo })),
    setMarshal: (id: string, regId: string, on: boolean) => call<QciV6LeadView>(`${base(id)}/roster/${enc(regId)}/marshal`, post({ on })),
    presenceCheck: (id: string) => call<QciV6LeadView>(`${base(id)}/presence-checks`, post()),
    announce: (id: string, b: { text: string; to?: "all" | "notin" | "onsite" }) => call<QciV6LeadView>(`${base(id)}/announce`, post(b)),
    reminders: (id: string, b: Partial<Record<QciV6ReminderKey, boolean>>) => call<QciV6LeadView>(`${base(id)}/reminders`, patch(b)),
    sendReminder: (id: string, key: QciV6ReminderKey) => call<QciV6LeadView>(`${base(id)}/reminders/${enc(key)}/send`, post()),
    saveReport: (id: string, b: SaveQciV6ReportDto) => call<QciV6LeadView>(`${base(id)}/report`, patch(b)),
    presignEvidence: (id: string, b: { fileName: string; contentType: string; size: number }) =>
        call<QciV6Presign>(`${base(id)}/report/evidence/presign`, post({ filename: b.fileName, contentType: b.contentType, size: b.size })),
    submitReport: (id: string) => call<QciV6LeadView>(`${base(id)}/report/submit`, post()),
    flag: (id: string, regId: string, b: { decision: "approved" | "rejected" | ""; reason?: string }) => call<QciV6LeadView>(`${base(id)}/flags/${enc(regId)}`, post(b)),
};

/** A student's own registration and check-in (also used by the lead and marshals for themselves). */
export const qciV6StudentApi = {
    join: (code: string) => call<QciV6JoinView>(`/quick-work/qci/join/${enc(code)}`),
    register: (code: string, b: { consent: true; whatsapp?: boolean; publicPhoto?: boolean }) =>
        call<QciV6JoinView>(`/quick-work/qci/join/${enc(code)}/register`, post(b)),
    cancel: (id: string) => call<QciV6JoinView>(`${base(id)}/registration/cancel`, post()),
    presignPhoto: (id: string, b: { kind: "selfie" | "mark"; contentType: string; size: number }) => call<QciV6Presign>(`${base(id)}/photo/presign`, post(b)),
    /** Check the QR the moment the camera reads it; the ticket then goes with the check-in / check-out. */
    scan: (id: string, b: QciV6ScanDto) => call<QciV6ScanTicket>(`${base(id)}/scan`, post(b)),
    checkIn: (id: string, b: QciV6CheckInDto) => call<QciV6CheckInResult>(`${base(id)}/check-in`, post(b)),
    checkOut: (id: string, b: QciV6CheckOutDto) => call<QciV6CheckOutResult>(`${base(id)}/check-out`, post(b)),
    leaveTime: (id: string, time: string) => call<QciV6JoinView>(`${base(id)}/leave-time`, post({ time })),
    presence: (id: string, checkId: string) => call<QciV6JoinView>(`${base(id)}/presence/${enc(checkId)}`, post()),
};

/** Faculty (signed in, matched by email). */
export const qciV6FacultyApi = {
    list: () => call<QciV6FacultyCard[]>(`/faculty/quick-work/qci`),
    get: (id: string) => call<QciV6FacultyView>(`/faculty/quick-work/qci/${enc(id)}`),
    approve: (id: string, b: QciV6DecisionDto) => call<QciV6FacultyView>(`/faculty/quick-work/qci/${enc(id)}/approve`, post(b)),
    leadAttendance: (id: string, decision: "accepted" | "rejected" | "") => call<QciV6FacultyView>(`/faculty/quick-work/qci/${enc(id)}/lead-attendance`, post({ decision })),
    reject: (id: string, regId: string, reject: boolean) => call<QciV6FacultyView>(`/faculty/quick-work/qci/${enc(id)}/participants/${enc(regId)}/reject`, post({ reject })),
    review: (id: string, b: QciV6DecisionDto) => call<QciV6FacultyView>(`/faculty/quick-work/qci/${enc(id)}/review`, post(b)),
};

/** CIEL PK (super admin). */
export const qciV6AdminApi = {
    list: () => call<QciV6AdminCard[]>(`/admin/quick-work/qci`),
    get: (id: string) => call<QciV6CielView>(`/admin/quick-work/qci/${enc(id)}`),
    approveEvent: (id: string, b: QciV6DecisionDto) => call<QciV6CielView>(`/admin/quick-work/qci/${enc(id)}/approve-event`, post(b)),
    phoneConfirm: (id: string, orgId: string, b: { how: string; note?: string }) => call<QciV6CielView>(`/admin/quick-work/qci/${enc(id)}/orgs/${enc(orgId)}/phone-confirm`, post(b)),
    final: (id: string, b: QciV6DecisionDto) => call<QciV6CielView>(`/admin/quick-work/qci/${enc(id)}/final`, post(b)),
};

/** Public pages (no sign-in). */
export const qciV6PublicApi = {
    event: (code: string) => publicCall<QciV6PublicEvent>(`/public/qci/event/${enc(code)}`),
    approveView: (token: string) => publicCall<QciV6ApproveLinkView>(`/public/qci/approve/${enc(token)}`),
    approveDecide: (token: string, b: QciV6ApproveLinkDto) => publicCall<QciV6ApproveLinkView>(`/public/qci/approve/${enc(token)}`, post(b)),
    org: (token: string) => publicCall<QciV6OrgView>(`/public/qci/org/${enc(token)}`),
    orgAnswer: (token: string, b: QciV6OrgAnswerDto) => publicCall<QciV6OrgView>(`/public/qci/org/${enc(token)}/answer`, post(b)),
    orgHeadcount: (token: string, headcount: number) => publicCall<QciV6OrgView>(`/public/qci/org/${enc(token)}/headcount`, post({ headcount })),
    /** University-email sign-in (a 6-digit code, once). `verify` answers like the normal login. */
    sendEmailCode: (email: string) => publicCall<{ sent: boolean }>(`/auth/qci-email/send`, post({ email })),
    verifyEmailCode: (email: string, code: string) => publicCall<Record<string, unknown>>(`/auth/qci-email/verify`, post({ email, code })),
};

/** Where each role opens a v6 event (the backend's notice links point here). */
export const qciV6Links = {
    lead: (id: string) => `/dashboard/student/paths/community-service/quick-work?qci=${enc(id)}`,
    join: (code: string) => `/qci/join/${enc(code)}`,
    faculty: (id: string) => `/dashboard/faculty/quick-work?qci=${enc(id)}`,
    admin: (id: string) => `/dashboard/admin/quick-work?qci=${enc(id)}`,
    approve: (token: string) => `/qci/approve/${enc(token)}`,
    org: (token: string) => `/qci/org/${enc(token)}`,
};
