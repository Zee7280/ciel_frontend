/**
 * Student impact package v9 — one report, three views (Impact flashcard, Detailed report, Evidence).
 *
 * Pure mapping from the saved report (ReportData + the opportunity) to the shape the v9 package
 * renders. Nothing here is typed twice: every view reads this one object, and a blank answer stays
 * blank ("") so the views can print "Not applicable" for it.
 *
 * Wizard section → stored key: 1 section1 · 2 section2 · 3 section3 · 4 section4 (+ results in
 * section5) · 5 section6 · 6 section7 · 7 section8 · 8 section9 · 9 section10 · sign-off section11.
 */
import type { ReportData } from "../../context/ReportContext";
import { findSdgById } from "@/utils/sdgData";
import { getReportProjectContextDisplay } from "@/utils/reportProjectContext";
import { formatInternationalPhoneDisplay } from "@/utils/countryCallingCodes";
import { formatPakistaniCnicDisplay } from "@/utils/section1ParticipantDossierFields";
import { formatSection7PakistanDialForDisplay } from "@/utils/reportSection7PakistanDial";
import { mergeReportSdgSnapshotRows, reportSdgContributionText } from "../../utils/reportSdgMerge";
import { distinctBeneficiaryTotal } from "../../utils/activityReach";
import { effectiveHoursFromLog, isLogCountedBeforeFacultyReview } from "../../utils/engagementMetrics";
import { MEDIA_VISIBILITY_LABELS, resolveMediaVisibility, type MediaVisibility } from "../../utils/mediaVisibility";
import { consentLabel, realRiskIds, riskFactorLabel } from "../../utils/riskSafeguarding";
import { contributorTypeOf, resourceContributedBy } from "../../utils/resourceContributors";
import { buildImpactPackageModel } from "../buildImpactPackageModel";
import { declarationItems } from "../buildImpactPackageDetailedReport";

/* ---------- shape ---------- */

export type V9EvidenceKind = "image" | "pdf" | "word" | "sheet" | "slides" | "video" | "audio" | "text" | "other";
export type V9EvidenceGroup = "s1" | "s5" | "s6" | "s7";

export type V9Evidence = {
    /** E01, E02 … in the order the report collects them. */
    id: string;
    name: string;
    /** Stored URL; "" when the file has not been uploaded yet (a local File is in `file`). */
    url: string;
    file?: File;
    type: string;
    size: number;
    kind: V9EvidenceKind;
    group: V9EvidenceGroup;
    caption: string;
    lines: string[];
    personKey?: string;
    logIndex?: number;
    resourceIndex?: number;
};

export type V9Person = { key: string; name: string; lead: boolean; hours: number; entries: number };

export type V9Entry = {
    index: number;
    personKey: string;
    date: string;
    from: string;
    to: string;
    hours: number;
    location: string;
    type: string;
    done: string;
    evidenceId: string;
};

export type V9Sdg = {
    goal: number;
    name: string;
    color: string;
    alignment: string;
    target: string;
    targetText: string;
    indicator: string;
    indicatorText: string;
    contributionNo: string;
    contributionLabel: string;
    contribution: string;
};

export type V9Resource = {
    what: string;
    amount: string;
    unit: string;
    label: string;
    madePossible: string;
    by: "team" | "outside" | "both" | "";
    byLabel: string;
    contributor: null | {
        kind: string;
        contact: string;
        organization: string;
        whatsapp: string;
        email: string;
        estValue: number | null;
        valuedBy: string;
        namedPublicly: boolean;
    };
    proof: { kind: string; files: string[]; note: string; shows: string };
};

export type V9Partner = {
    name: string;
    origin: string;
    contact: string;
    whatsapp: string;
    email: string;
    type: string;
    designation: string;
    website: string;
    roles: string[];
    contribution: string;
};

export type V9Package = {
    status: "draft" | "submitted" | "revision" | "approved";
    statusLabel: string;
    stillNeeded: string;
    downloadRule: string;
    adminApproved: boolean;
    submitted: boolean;
    review: { acceptance: string; cii: string; badge: string; qr: string };
    project: {
        title: string;
        hostOrg: string;
        site: string;
        dates: string;
        university: string;
        discipline: string;
        /** Faculty supervisor (instructor) named on the report, and their department when known. */
        supervisor: string;
        supervisorDepartment: string;
        minHoursPerMember: number;
        teamGoalHours: number;
        endDate: string;
    };
    people: V9Person[];
    entries: V9Entry[];
    totalHours: number;
    metMin: number;
    workTypes: string[];
    teamLine: string;
    s1: {
        lead: { name: string; verified: boolean | null; university: string; discipline: string; cnic: string; mobile: string };
        members: Array<{ name: string; role: string; university: string; email: string; verified: boolean | null }>;
        isTeam: boolean;
        siteName: string;
        sessionCount: number;
        firstDate: string;
        lastDate: string;
        declaration: Array<{ text: string; checked: boolean }>;
    };
    s2: {
        problem: string;
        affectedGroup: string;
        affectedCount: string;
        missing: string[];
        knownFrom: string[];
        field: string;
        fieldHelped: string;
        risks: string[];
        riskActions: string;
        consent: string;
        safeguardingLead: string;
        unresolved: string;
    };
    s3: { registered: V9Sdg[]; student: V9Sdg[]; localMetric: string };
    s4: {
        activities: Array<{
            name: string;
            status: string;
            category: string;
            subcategory: string;
            did: string;
            outputs: Array<{ output: string; quantity: string; unit: string }>;
            noCountableOutput: boolean;
            noOutputReason: string;
            linkedEvidence: string;
        }>;
        reach: { answer: string; unique: number; method: string; engagements: number };
        results: {
            changed: string;
            howKnown: string[];
            howKnownNote: string;
            measure: null | { what: string; unit: string; before: number; after: number; source: string; caveat: string };
        };
        challenges: { selected: string[]; text: string };
    };
    s5: { ranOn: string; resources: V9Resource[]; cashTotal: number; inKind: V9Resource[]; outside: V9Resource[]; thankYouStatus: string };
    s6: { involvement: string; partners: V9Partner[]; otherPartners: V9Partner[]; formalization: string[] };
    s7: {
        more: string;
        classes: string[];
        caption: string;
        confirmed: boolean;
        privacy: string;
        visibility: MediaVisibility;
        privacyText: string;
    };
    s8: {
        integration: string;
        skills: string[];
        biggest: string;
        moment: string;
        applied: string;
        personal: string;
        academic: string;
        ratings: Array<{ group: string; items: Array<[string, number | null]>; avg: number | null }>;
        ratingAll: number | null;
        ratedCount: number;
    };
    s9: {
        continues: string;
        continuesNote: string;
        plan: string;
        mechanisms: string[];
        scaling: string;
        influence: string;
        followUp: {
            planned: string;
            on: boolean;
            role: string;
            name: string;
            email: string;
            when: string;
            due: string;
            check: string;
            instruction: string;
        };
        consistency: { state: string; note: string };
    };
    signoff: { declarations: Array<{ text: string; checked: boolean }>; signature: string; signedAt: string };
    evidence: V9Evidence[];
};

/* ---------- small helpers ---------- */

function rec(value: unknown): Record<string, unknown> {
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function text(...values: unknown[]): string {
    for (const value of values) {
        if (typeof value === "string" && value.trim()) return value.trim();
        if (typeof value === "number" && Number.isFinite(value)) return String(value);
    }
    return "";
}

function list(value: unknown): string[] {
    return Array.isArray(value) ? value.map((item) => text(item)).filter(Boolean) : [];
}

/** Chip values sometimes carry the wizard's "✏️ " prefix; underscores become spaces. */
function clean(value: string): string {
    return value.replace(/^✏️\s*/, "").replace(/_/g, " ").replace(/\s+/g, " ").trim();
}

function sentenceCase(value: string): string {
    const v = clean(value);
    return v ? v.charAt(0).toUpperCase() + v.slice(1) : "";
}

function toNumber(value: unknown): number | null {
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    const raw = String(value ?? "").replace(/,/g, "").replace(/%/g, "").trim();
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
}

function round1(n: number): number {
    return Math.round(n * 10) / 10;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "2026-09-03" (or an ISO timestamp) → "Thu, 3 Sept 2026". Unparseable input is returned as typed. */
export function v9FormatDate(value: string, withYear = true): string {
    const raw = text(value);
    if (!raw) return "";
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
    const d = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : new Date(raw);
    if (Number.isNaN(d.getTime())) return raw;
    const base = `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
    return withYear ? `${base} ${d.getUTCFullYear()}` : base;
}

/** "14:00" → "2:00 PM". Anything else is returned as typed. */
export function v9FormatTime(value: string): string {
    const m = /^(\d{1,2}):(\d{2})/.exec(text(value));
    if (!m) return text(value);
    const h = +m[1];
    return `${h % 12 || 12}:${m[2]} ${h >= 12 ? "PM" : "AM"}`;
}

export function v9KindOf(name: string, type = ""): V9EvidenceKind {
    const ext = (String(name).split("?")[0].split("#")[0].split(".").pop() || "").toLowerCase();
    const t = type.toLowerCase();
    if (t.startsWith("image/") || /^(jpe?g|png|webp|gif|svg|heic|heif|avif|bmp|tiff?)$/.test(ext)) return "image";
    if (t === "application/pdf" || ext === "pdf") return "pdf";
    if (/^(docx?|rtf|odt)$/.test(ext) || t.includes("wordprocessing") || t === "application/msword") return "word";
    if (/^(xlsx?|ods)$/.test(ext) || t.includes("spreadsheet") || t.includes("ms-excel")) return "sheet";
    if (/^(pptx?|odp)$/.test(ext) || t.includes("presentation") || t.includes("powerpoint")) return "slides";
    if (t.startsWith("video/") || /^(mp4|mov|webm|m4v|mkv|avi)$/.test(ext)) return "video";
    if (t.startsWith("audio/") || /^(mp3|wav|m4a|aac|flac|ogg|opus)$/.test(ext)) return "audio";
    if (t.startsWith("text/") || /^(txt|csv|tsv|md|json|log)$/.test(ext)) return "text";
    return "other";
}

function nameFromUrl(url: string): string {
    const path = url.split("?")[0].split("#")[0];
    let last = path.split("/").filter(Boolean).pop() || "Evidence file";
    try {
        last = decodeURIComponent(last);
    } catch {
        /* keep the raw segment */
    }
    // Uploaded names carry a timestamp / uuid prefix ("1730000000000-photo.jpg").
    return last.replace(/^(\d{10,}|[0-9a-f]{8}-[0-9a-f-]{27,})[-_]/i, "") || last;
}

type FileRef = { url: string; name: string; type: string; size: number; file?: File; note: string; resourceIndex?: number };

function isNativeFile(value: unknown): value is File {
    return typeof File !== "undefined" && value instanceof File;
}

/** One stored evidence value (URL string, wrapper record, or a native File before upload) → a file ref. */
function fileRef(value: unknown): FileRef | null {
    if (isNativeFile(value)) return { url: "", name: value.name || "Evidence file", type: value.type || "", size: value.size || 0, file: value, note: "" };
    if (typeof value === "string") {
        const url = value.trim();
        if (!/^https?:\/\//i.test(url) && !url.startsWith("/") && !url.startsWith("blob:") && !url.startsWith("data:")) return null;
        return { url, name: nameFromUrl(url), type: "", size: 0, note: "" };
    }
    const r = rec(value);
    if (!Object.keys(r).length) return null;
    const inner = isNativeFile(r.file) ? r.file : undefined;
    const url = text(r.url, r.evidence_url, r.file_url, r.location, r.path, r.href, r.src);
    if (!url && !inner) return null;
    const idx = typeof r.resource_index === "number" ? r.resource_index : toNumber(r.resource_index);
    return {
        url,
        name: text(r.name, r.fileName, r.filename, r.originalName, inner?.name) || (url ? nameFromUrl(url) : "Evidence file"),
        type: text(r.type, r.mimeType, r.mimetype, inner?.type),
        size: toNumber(r.size) ?? inner?.size ?? 0,
        file: url ? undefined : inner,
        note: text(r.note),
        resourceIndex: idx == null ? undefined : idx,
    };
}

function fileRefs(value: unknown): FileRef[] {
    if (Array.isArray(value)) return value.map(fileRef).filter((item): item is FileRef => Boolean(item));
    const one = fileRef(value);
    return one ? [one] : [];
}

/** Session owner ids: "lead:<id>" / "member:<n>:<id>" or the bare participant id. */
function participantKey(id: string): string {
    if (id.startsWith("lead:")) return id.slice("lead:".length);
    const member = /^member:[^:]+:(.+)$/.exec(id);
    return member?.[1] || id;
}

function sameParticipant(a: unknown, b: unknown): boolean {
    const x = typeof a === "string" ? a : "";
    const y = typeof b === "string" ? b : "";
    if (!x || !y) return false;
    return x === y || participantKey(x) === participantKey(y);
}

const SDG_COLORS: Record<number, string> = {
    1: "#e5243b", 2: "#b8860b", 3: "#3f8a2e", 4: "#c5192d", 5: "#e0341f", 6: "#1291b3", 7: "#b98a00", 8: "#a21942", 9: "#d9541a",
    10: "#dd1367", 11: "#c77a12", 12: "#a4762a", 13: "#3f7e44", 14: "#0a7fb8", 15: "#3d9a1f", 16: "#00689d", 17: "#19486a",
};

const COMPETENCY_GROUPS: Array<{ group: string; items: Array<[string, string]> }> = [
    { group: "Cognitive", items: [["cognitive_systemic", "Understanding interconnected issues"], ["cognitive_critical", "Critical and ethical reasoning"], ["cognitive_evaluate", "Ability to evaluate impact"]] },
    { group: "Practical", items: [["practical_design", "Project design & implementation"], ["practical_evidence", "Evidence-based reporting"], ["practical_engagement", "Community engagement"]] },
    { group: "Social & civic", items: [["social_empathy", "Responsibility & empathy"], ["social_diversity", "Awareness of diversity & inclusion"], ["social_collaboration", "Collaborative problem solving"]] },
    { group: "Transformative", items: [["transformative_longterm", "Long-term thinking"], ["transformative_benefits", "Understanding benefits & downsides"], ["transformative_sustainability", "Sustainability-oriented decisions"]] },
];

export const V9_SECTION1_DECLARATION = [
    "I verify that all session entries are authentic.",
    "I understand that no further edits are possible after submission.",
    "I understand CIEL PK Admin reviews this report next, including attendance hours, and I consent to institutional report sharing.",
];

const PRIVACY_TEXT: Record<MediaVisibility, string> = {
    public: "Everyone, including associated Partners/NGOs and the public, can view this evidence once the report is approved. Only CIEL PK Super Admin can download the originals.",
    restricted: "Student, assigned Faculty, authorized University and CIEL PK Super Admin can view this evidence. Associated Partners/NGOs and the public cannot. Only CIEL PK Super Admin can download the originals.",
    private: "Only the student and CIEL PK Super Admin can open this evidence, for verification. Faculty and University see the privacy status and the written answers, not the files. It is never published. Only CIEL PK Super Admin can download the originals.",
};

const REACH_ANSWER: Record<string, string> = {
    counted: "Yes — I can give one deduplicated count of unique people",
    unconfirmed: "Yes — but I cannot confirm a unique count",
    none: "No — the project did not directly reach people",
};

const CONTINUES: Record<string, [string, string]> = {
    yes: ["Yes", "The work continues without the team."],
    partially: ["Partial", "Some elements continue with support."],
    no: ["No", "The work stops when the team leaves."],
};

const FOLLOWUP_PLAN: Record<string, string> = { yes: "Yes", no: "No", later: "Decide later" };

function followUpWhen(interval: string, custom: string): string {
    if (interval === "custom") return custom ? `On ${v9FormatDate(custom)}` : "Custom date";
    const n = toNumber(interval);
    if (n == null) return clean(interval);
    return `${n} month${n === 1 ? "" : "s"} after project end`;
}

/* ---------- builder ---------- */

export function buildStudentPackageV9(
    data: ReportData,
    projectData?: unknown,
    opts: { missingLabels?: string[] } = {},
): V9Package {
    const model = buildImpactPackageModel(data, projectData);
    const project = rec(projectData);
    const opportunity = rec(project.opportunity).id ? rec(project.opportunity) : project;
    const context = getReportProjectContextDisplay({ ...opportunity, opportunity: projectData, ...data });
    const S1 = rec(data.section1);
    const lead = rec(data.section1?.team_lead);
    const isTeam = data.section1?.participation_type === "team";
    const members = isTeam && Array.isArray(data.section1?.team_members) ? data.section1.team_members : [];
    const min = Number(data.required_hours) > 0 ? Number(data.required_hours) : 16;

    /* ---- people and hours (same roster rules as the detailed report) ---- */
    const roster = [
        { key: "lead", id: text(lead.id) || "lead", name: text(lead.fullName, lead.name) || "Team lead", lead: true },
        ...members.map((member, index) => {
            const m = rec(member);
            return { key: `m${index}`, id: text(m.id, m.participantId) || `member-${index}`, name: text(m.fullName, m.name) || `Member ${index + 1}`, lead: false };
        }),
    ];
    const ownerOf = (log: Record<string, unknown>) => {
        const owner = log.participantId;
        return (typeof owner === "string" && owner && roster.find((person) => sameParticipant(owner, person.id))) || roster[0];
    };
    const logs = Array.isArray(data.section1?.attendance_logs) ? data.section1.attendance_logs : [];
    const counted = logs.map((log, index) => ({ log, index })).filter(({ log }) => isLogCountedBeforeFacultyReview(log));

    /* ---- evidence list (one caption per file) ---- */
    const evidence: V9Evidence[] = [];
    const seen = new Set<string>();
    const pushEvidence = (ref: FileRef, item: Omit<V9Evidence, "id" | "name" | "url" | "file" | "type" | "size" | "kind">): string => {
        const dedupe = ref.url || (ref.file ? `file:${ref.file.name}:${ref.file.size}:${ref.file.lastModified}` : "");
        if (dedupe && seen.has(dedupe)) return evidence.find((e) => (e.url || "") === ref.url)?.id || "";
        if (dedupe) seen.add(dedupe);
        const id = `E${String(evidence.length + 1).padStart(2, "0")}`;
        evidence.push({ id, name: ref.name, url: ref.url, file: ref.file, type: ref.type, size: ref.size, kind: v9KindOf(ref.name || ref.url, ref.type), ...item });
        return id;
    };

    const entries: V9Entry[] = counted.map(({ log, index }) => {
        const r = rec(log);
        const owner = ownerOf(r);
        const date = text(r.date, r.dateOfEngagement, r.date_of_engagement);
        const from = text(r.start_time, r.startTime);
        const to = text(r.end_time, r.endTime);
        const done = text(r.description);
        const type = text(r.activity_type, r.activityType);
        const refs = [...fileRefs(r.evidence_url), ...fileRefs(r.evidence_urls), ...fileRefs(r.evidence_file)];
        let evidenceId = "";
        refs.forEach((ref) => {
            const id = pushEvidence(ref, {
                group: "s1",
                caption: done || type || "Attendance session",
                lines: [v9FormatDate(date), from || to ? `${v9FormatTime(from)} to ${v9FormatTime(to)}` : "", `Logged by ${owner.name}`].filter(Boolean),
                personKey: owner.key,
                logIndex: index,
            });
            evidenceId = evidenceId || id;
        });
        return {
            index,
            personKey: owner.key,
            date,
            from,
            to,
            hours: round1(effectiveHoursFromLog(log)),
            location: text(r.location, r.organizationName, r.organization_name),
            type,
            done,
            evidenceId,
        };
    });
    const people: V9Person[] = roster.map((person) => {
        const own = entries.filter((entry) => entry.personKey === person.key);
        return { key: person.key, name: person.name, lead: person.lead, entries: own.length, hours: round1(own.reduce((sum, e) => sum + e.hours, 0)) };
    });
    const totalHours = round1(people.reduce((sum, p) => sum + p.hours, 0));
    const sortedDates = entries.map((e) => e.date).filter(Boolean).sort();

    /* ---- Section 5 (stored as section6): resources and their proofs ---- */
    const proofFiles = fileRefs(data.section6?.evidence_files);
    const rawResources = Array.isArray(data.section6?.resources) ? data.section6.resources : [];
    const resources: V9Resource[] = rawResources.map((raw, index) => {
        const r = rec(raw);
        const who = resourceContributedBy(r);
        const unit = text(r.unit_other, r.unit);
        const amount = text(r.amount);
        const amountN = toNumber(amount);
        const label = unit.toUpperCase() === "PKR" ? `PKR ${amountN != null ? amountN.toLocaleString("en-US") : amount}` : [amount, unit].filter(Boolean).join(" ");
        const outside = who === "outside" || who === "both";
        const code = text(r.contributor_phone_code).replace(/\D/g, "");
        const phone = text(r.contributor_phone);
        const mine = proofFiles.filter((f) => f.resourceIndex === index);
        return {
            what: sentenceCase(text(r.type_other, r.type)),
            amount,
            unit,
            label,
            madePossible: text(r.purpose),
            by: who,
            byLabel: who === "team" ? "Our student team" : who === "outside" ? "Someone outside the team" : who === "both" ? "Our team and someone outside it" : "",
            contributor: outside
                ? {
                      kind: clean(contributorTypeOf(r) || text(r.source_other)),
                      contact: text(r.contributor_name),
                      organization: text(r.contributor_org),
                      whatsapp: phone ? (code ? `+${code} ${phone.replace(/^0+/, "")}` : phone) : "",
                      email: text(r.contributor_email),
                      estValue: toNumber(r.contributor_value_pkr),
                      valuedBy: text(r.contributor_value_basis),
                      namedPublicly: r.contributor_public_recognition === true,
                  }
                : null,
            proof: {
                kind: [...list(r.verification).map(clean), text(r.verification_other)].filter(Boolean).join(", "),
                files: mine.map((f) => f.name),
                note: mine.map((f) => f.note).filter(Boolean).join(" "),
                shows: text(r.evidence_trail),
            },
        };
    });
    const contributorName = (r: V9Resource) => (r.contributor ? r.contributor.organization || r.contributor.contact || "Outside contributor" : "Student team");
    proofFiles.forEach((ref) => {
        const i = ref.resourceIndex;
        const r = i != null ? resources[i] : undefined;
        pushEvidence(ref, {
            group: "s5",
            caption: ref.note || r?.proof.shows || r?.madePossible || "Resource proof",
            lines: r ? [`${r.proof.kind || "Proof"} for ${r.label || r.what}`, `From ${contributorName(r)}`] : ["Resource proof"],
            resourceIndex: i,
        });
    });
    const cashTotal = resources.reduce((sum, r) => (r.unit.toUpperCase() === "PKR" ? sum + (toNumber(r.amount) || 0) : sum), 0);
    const inKind = resources.filter((r) => r.unit.toUpperCase() !== "PKR" && (toNumber(r.amount) || 0) > 0);
    const outsideResources = resources.filter((r) => r.contributor);

    /* ---- Section 6 (stored as section7): partners ---- */
    const partnerRows: V9Partner[] = (Array.isArray(data.section7?.partners) ? data.section7.partners : []).map((raw) => {
        const p = rec(raw);
        return {
            name: text(p.name) || "Partner",
            origin: p._seeded === true ? "From project setup, added automatically" : "Added by the student",
            contact: text(p.pakistan_contact_name),
            whatsapp: formatSection7PakistanDialForDisplay(p.pakistan_contact_number),
            email: text(p.pakistan_contact_email),
            type: clean(text(p.type_other, p.type)),
            designation: text(p.designation),
            website: text(p.website),
            roles: [...list(p.role).map(clean), text(p.role_other)].filter(Boolean),
            contribution: text(p.contribution_line, list(p.contribution).join("; ")),
        };
    });
    const seededFlags = (Array.isArray(data.section7?.partners) ? data.section7.partners : []).map((p) => rec(p)._seeded === true);
    const anySeeded = seededFlags.some(Boolean);
    // Without a seeded program partner, the first partner the student named is the main one.
    const partners = partnerRows.filter((_, i) => (anySeeded ? seededFlags[i] : i === 0));
    const otherPartners = partnerRows.filter((_, i) => (anySeeded ? !seededFlags[i] : i !== 0));
    fileRefs(data.section7?.formalization_files).forEach((ref) =>
        pushEvidence(ref, { group: "s6", caption: "Partnership document", lines: [list(data.section7?.formalization_status).map(clean).join(", "), "Added in Section 6"].filter(Boolean) }),
    );

    /* ---- Section 7 (stored as section8): evidence ---- */
    const S8 = data.section8;
    const vis = resolveMediaVisibility(S8?.media_visible ?? rec(S8).media_usage);
    const classes = [...list(S8?.evidence_types).map(clean).filter((c) => c.toLowerCase() !== "other"), text(S8?.evidence_type_other)].filter(Boolean);
    const caption = text(S8?.description);
    [...fileRefs(S8?.evidence_files), ...fileRefs(S8?.partner_verification_files), ...fileRefs(data.evidence_urls)].forEach((ref) =>
        pushEvidence(ref, { group: "s7", caption: caption || ref.note || "Added evidence", lines: [classes.join(", "), "Added in Section 7"].filter(Boolean) }),
    );
    const ethics = rec(S8?.ethical_compliance);
    const ethicsKeys = ["authentic", "informed_consent", "no_harm", "privacy_respected"];

    /* ---- Section 2 ---- */
    const S2 = data.section2;
    const gapOthers = [...list(S2?.system_gaps_other_entries), text(S2?.system_gaps_other)];
    const missing = [...list(S2?.system_gaps).filter((g) => g !== "Other").map(clean), ...gapOthers].filter((v, i, a) => v && a.indexOf(v) === i);
    const otherSources = list(S2?.baseline_other_entries);
    const knownFrom = list(S2?.baseline_evidence)
        .map((s) => {
            const slot = /^__o_(\d+)$/.exec(s);
            if (slot) return text(otherSources[+slot[1]]);
            if (s === "Other") return text(S2?.baseline_evidence_other);
            return clean(s);
        })
        .filter((v, i, a) => v && a.indexOf(v) === i);

    /* ---- Section 3 ---- */
    const sdgRows = mergeReportSdgSnapshotRows({ ...opportunity, ...data }, data.section3);
    const toSdg = (row: (typeof sdgRows)[number], no: string): V9Sdg => {
        const goal = findSdgById(row.goalNumber);
        const target = goal?.targets.find((t) => t.id === row.targetId);
        const indicator = target?.indicators.find((i) => i.id === row.indicatorId) || goal?.targets.flatMap((t) => t.indicators).find((i) => i.id === row.indicatorId);
        const registered = row.source === "opportunity";
        return {
            goal: row.goalNumber,
            name: row.title || goal?.title || `SDG ${row.goalNumber}`,
            color: SDG_COLORS[row.goalNumber] || "#286b60",
            alignment: row.role === "primary" ? "Primary alignment" : "Secondary alignment",
            target: row.targetId,
            targetText: target?.description || "",
            indicator: row.indicatorId,
            indicatorText: indicator?.description || "",
            contributionNo: no,
            contributionLabel: registered && row.role === "primary" ? "Actual contribution to the registered SDG" : `Actual contribution to SDG ${row.goalNumber}`,
            contribution: reportSdgContributionText(row, data.section3),
        };
    };
    const registeredRows = sdgRows.filter((r) => r.source === "opportunity").sort((a, b) => (a.role === b.role ? 0 : a.role === "primary" ? -1 : 1));
    const studentRows = sdgRows.filter((r) => r.source === "student").sort((a, b) => (a.role === b.role ? 0 : a.role === "primary" ? -1 : 1));

    /* ---- Section 4 (+ results in section5) ---- */
    const blocks = (Array.isArray(data.section4?.activity_blocks) ? data.section4.activity_blocks : []).filter((b) => text(b.title, b.primary_category, b.description));
    const activities = blocks.map((b) => ({
        name: text(b.title) || "Activity",
        status: clean(text(b.status)),
        category: clean(text(b.other_category_text, b.primary_category)),
        subcategory: clean(text(b.other_sub_category_text, b.sub_category)),
        did: text(b.description),
        outputs: (Array.isArray(b.outputs) ? b.outputs : [])
            .filter((o) => text(o.quantity, o.title, o.type))
            .map((o) => ({ output: clean(text(o.title, o.type_other, o.type)), quantity: text(o.quantity), unit: clean(text(o.unit_other, o.unit)) })),
        noCountableOutput: b.no_output === true,
        noOutputReason: text(b.no_output_reason),
        linkedEvidence: text(b.evidence_ref),
    }));
    const summary = rec(data.section4?.project_summary);
    const engagements = blocks.reduce((sum, b) => sum + (toNumber(b.beneficiaries_reached) || toNumber(b.unique_beneficiaries) || 0), 0);
    const S5 = data.section5;
    const outcomes = Array.isArray(S5?.measurable_outcomes) ? S5.measurable_outcomes : [];
    const measured = outcomes
        .map((o) => ({ o, before: toNumber(o.baseline), after: toNumber(o.endline) }))
        .find((x) => x.before != null && x.after != null && text(x.o.metric_other, x.o.metric, x.o.outcome_area));
    const measure = measured
        ? {
              what: clean(text(measured.o.metric_other, measured.o.metric, measured.o.outcome_area)),
              unit: clean(text(measured.o.unit_other, measured.o.unit)),
              before: measured.before as number,
              after: measured.after as number,
              source: text(measured.o.measurement_explanation),
              caveat: "Student-reported, not independently verified. Attribution not established.",
          }
        : null;

    /* ---- Section 8 (stored as section9) ---- */
    const scores = rec(data.section9?.competency_scores);
    const ratings = COMPETENCY_GROUPS.map((g) => {
        const items = g.items.map(([key, label]) => {
            const n = toNumber(scores[key]);
            return [label, n != null && n > 0 ? n : null] as [string, number | null];
        });
        const rated = items.map((i) => i[1]).filter((n): n is number => n != null);
        return { group: g.group, items, avg: rated.length ? rated.reduce((s, n) => s + n, 0) / rated.length : null };
    });
    const allRated = ratings.flatMap((g) => g.items.map((i) => i[1])).filter((n): n is number => n != null);

    /* ---- Section 9 (stored as section10) ---- */
    const S10 = data.section10;
    const cont = CONTINUES[text(S10?.continuation_status)] || ["", ""];
    const plan = text(S10?.followup_plan);
    const followOn = plan === "yes";

    /* ---- status ---- */
    const returned = model.returnedForRevision;
    const status: V9Package["status"] = model.adminApproved ? "approved" : returned ? "revision" : model.submitted ? "submitted" : "draft";
    const flags = Array.isArray(data.section11?.final_declaration) ? data.section11.final_declaration : [];
    const declarations = declarationItems(data).map((t, i) => ({ text: t, checked: flags[i] === true }));
    const signature = text(data.section11?.signature_name);
    const signedOff = declarations.every((d) => d.checked) && Boolean(signature);
    const missingLabels = (opts.missingLabels || []).filter(Boolean);
    const statusLabel =
        status === "approved" ? "Approved by CIEL PK" : status === "revision" ? "Sent back for changes" : status === "submitted" ? "Submitted, awaiting CIEL PK review" : "Draft, not yet submitted";
    const stillNeeded =
        status === "approved"
            ? "Nothing. The package is published"
            : status === "revision"
              ? "Update the report and submit it again"
              : status === "submitted"
                ? "CIEL PK Super Admin review"
                : !signedOff
                  ? "Final declaration and electronic sign-off"
                  : missingLabels.length
                    ? `Complete ${missingLabels.join(", ")}`
                    : "Submit the report";
    const verifyUrl = text(data.impact_verify_url, data.impactVerifyUrl);

    const discipline = text(S2?.discipline_other, S2?.discipline, lead.degree);
    // Opportunity dates in the package's own format ("Tue, 1 Sept 2026"); else the shared label.
    const timelines = [rec(opportunity.timeline), rec(project.timeline), opportunity, project, rec(data)];
    const pickDate = (keys: string[]) => {
        for (const r of timelines) for (const k of keys) if (text(r[k])) return text(r[k]);
        return "";
    };
    const startDate = pickDate(["start_date", "startDate", "from_date", "fromDate"]);
    const endDate = pickDate(["end_date", "endDate", "to_date", "toDate"]);
    const dates =
        startDate || endDate
            ? `${v9FormatDate(startDate) || "—"} to ${v9FormatDate(endDate) || "—"}`
            : context.timelineLabel !== "—"
              ? context.timelineLabel
              : "";
    const teamLine = people.map((p, i) => (i === 0 && people.length > 1 ? `${p.name} (lead)` : p.name)).join(", ");

    return {
        status,
        statusLabel,
        stillNeeded,
        downloadRule: "Downloads unlock after CIEL PK Super Admin approval",
        adminApproved: model.adminApproved,
        submitted: model.submitted,
        review: {
            acceptance: status === "approved" ? "Accepted" : status === "revision" ? "Changes requested" : "Pending",
            cii: model.ciiPending ? "Not issued" : model.ciiLabel.replace(/^CII\s*/, ""),
            badge: status === "approved" && !model.ciiPending ? "Issued with the CII" : "Pending",
            qr: status === "approved" && verifyUrl ? "Issued" : "Not issued",
        },
        project: {
            title: model.title,
            hostOrg: context.partnerOrganization !== "N/A" ? context.partnerOrganization : "",
            site: context.projectLocation !== "N/A" ? context.projectLocation : "",
            dates,
            university: text(lead.university, lead.universityName),
            discipline,
            supervisor: text(rec(data).instructor_name, S1.faculty_supervisor_name),
            supervisorDepartment: text(rec(data).instructor_department),
            minHoursPerMember: min,
            teamGoalHours: min * people.length,
            endDate,
        },
        people,
        entries,
        totalHours,
        metMin: people.filter((p) => p.hours >= min).length,
        workTypes: [...new Set(entries.map((e) => clean(e.type)).filter(Boolean))],
        teamLine,
        s1: {
            lead: {
                name: roster[0].name,
                verified: lead.verified === true ? true : lead.verified === false ? false : null,
                university: text(lead.university, lead.universityName),
                discipline,
                cnic: formatPakistaniCnicDisplay(lead.cnic),
                mobile: formatInternationalPhoneDisplay(text(lead.mobile)),
            },
            members: members.map((member, index) => {
                const m = rec(member);
                return {
                    name: roster[index + 1].name,
                    role: text(m.role) || "Member",
                    university: text(m.universityName, m.university),
                    email: text(m.email),
                    verified: m.verified === true ? true : m.verified === false ? false : null,
                };
            }),
            isTeam,
            siteName: text(entries.find((e) => e.location)?.location, context.projectLocation !== "N/A" ? context.projectLocation : ""),
            sessionCount: new Set(entries.map((e) => [e.date, e.from, e.to].join("|"))).size,
            firstDate: sortedDates[0] || "",
            lastDate: sortedDates[sortedDates.length - 1] || "",
            declaration: V9_SECTION1_DECLARATION.map((t, i) => ({ text: t, checked: Array.isArray(S1.review_checked) && (S1.review_checked as unknown[])[i] === true })),
        },
        s2: {
            problem: text(S2?.problem_statement, S2?.summary_text),
            affectedGroup: text(S2?.affected_group, S2?.primary_beneficiary),
            affectedCount: text(S2?.affected_count),
            missing,
            knownFrom,
            field: discipline,
            fieldHelped: text(S2?.discipline_contribution),
            risks: realRiskIds(S2?.risk_factors).map(riskFactorLabel),
            riskActions: text(S2?.risk_mitigation),
            consent: text(S2?.risk_consent) ? consentLabel(S2?.risk_consent) : "",
            safeguardingLead: text(S2?.risk_safeguarding_lead),
            unresolved: text(S2?.risk_unresolved),
        },
        s3: {
            registered: registeredRows.map((row, i) => toSdg(row, `3.1.${i + 1}`)),
            student: studentRows.map((row, i) => toSdg(row, `3.2.${i + 1}`)),
            localMetric: text(data.section3?.primary_sdg?.sub_indicator),
        },
        s4: {
            activities,
            reach: {
                answer: REACH_ANSWER[text(summary.reach_mode)] || "",
                unique: distinctBeneficiaryTotal(data.section4) || toNumber(summary.distinct_total_beneficiaries) || 0,
                method: clean(text(summary.counting_method)),
                engagements,
            },
            results: {
                changed: text(S5?.observed_change, S5?.story_now),
                howKnown: list(S5?.evidence_basis_tags).map(clean),
                howKnownNote: text(S5?.story_because),
                measure,
            },
            challenges: { selected: list(S5?.challenge_tags).map(clean), text: text(S5?.challenges) },
        },
        s5: {
            ranOn: data.section6?.use_resources === "yes" ? "We used resources" : data.section6?.use_resources === "no" ? "We did not use any resources" : "",
            resources,
            cashTotal,
            inKind,
            outside: outsideResources,
            thankYouStatus: outsideResources.length ? (status === "approved" ? "Sent after Admin approval" : "Ready, sends after Admin approval") : "",
        },
        s6: {
            involvement: data.section7?.has_partners === "yes" ? "Others were involved" : data.section7?.has_partners === "no" ? "No other organization was involved" : "",
            partners,
            otherPartners,
            formalization: list(data.section7?.formalization_status).map(clean),
        },
        s7: {
            more: S8?.has_evidence === "yes" ? "Yes — I have more" : S8?.has_evidence === "no" ? "No — nothing more to add" : "",
            classes,
            caption,
            confirmed: ethicsKeys.every((k) => ethics[k] === true),
            privacy: MEDIA_VISIBILITY_LABELS[vis],
            visibility: vis,
            privacyText: PRIVACY_TEXT[vis],
        },
        s8: {
            integration: sentenceCase(text(data.section9?.academic_integration)),
            skills: [...list(data.section9?.skills_grown).map(clean).filter((s) => s.toLowerCase() !== "other"), text(data.section9?.skills_grown_other)].filter(Boolean),
            biggest: text(data.section9?.reflection_biggest_learning),
            moment: text(data.section9?.reflection_moment),
            applied: text(data.section9?.reflection_discipline_help),
            personal: text(data.section9?.personal_learning),
            academic: text(data.section9?.academic_application),
            ratings,
            ratingAll: allRated.length ? allRated.reduce((s, n) => s + n, 0) / allRated.length : null,
            ratedCount: allRated.length,
        },
        s9: {
            continues: cont[0],
            continuesNote: cont[1],
            plan: text(S10?.continuation_details),
            mechanisms: [...list(S10?.mechanisms).map(clean).filter((m) => m.toLowerCase() !== "other"), text(S10?.mechanism_other)].filter(Boolean),
            scaling: sentenceCase(text(S10?.scaling_potential)),
            influence: sentenceCase(text(S10?.policy_influence)),
            followUp: {
                planned: FOLLOWUP_PLAN[plan] || "",
                on: followOn,
                role: clean(text(S10?.followup_owner_role)),
                name: text(S10?.followup_owner_name),
                email: text(S10?.followup_owner_email),
                when: followUpWhen(text(S10?.followup_interval), text(S10?.followup_custom_date)),
                due: text(S10?.followup_due_date),
                check: clean(text(S10?.followup_check)),
                instruction: text(S10?.followup_check_notes),
            },
            consistency:
                status !== "draft"
                    ? { state: "Submitted", note: "The report is locked for CIEL PK review." }
                    : missingLabels.length
                      ? { state: "Not ready yet", note: `Still to complete: ${missingLabels.join(", ")}.` }
                      : { state: "Ready to submit", note: "No missing required section. CIEL PK still checks evidence quality." },
        },
        signoff: { declarations, signature, signedAt: text(data.section11?.signed_at) },
        evidence,
    };
}

/* ---------- shareable (partner / NGO / public) copy ---------- */

export const V9_PRIVATE_NOTE = "Private, not included in this copy";

/**
 * The partner / NGO / public copy of the package: the same answers with personal contact details
 * removed (CNIC, mobiles, WhatsApp numbers, emails), as the earlier detailed report did. Evidence
 * that is not Public also loses its links and file names.
 */
export function redactV9ForShareable(p: V9Package): V9Package {
    const hide = (v: string) => (v ? V9_PRIVATE_NOTE : v);
    const partner = (x: V9Partner): V9Partner => ({ ...x, contact: hide(x.contact), whatsapp: hide(x.whatsapp), email: hide(x.email) });
    const filesLocked = p.s7.visibility !== "public";
    const resource = (r: V9Resource): V9Resource => ({
        ...r,
        contributor: r.contributor ? { ...r.contributor, whatsapp: hide(r.contributor.whatsapp), email: hide(r.contributor.email) } : null,
        proof: filesLocked ? { ...r.proof, files: r.proof.files.map(() => "Private file") } : r.proof,
    });
    return {
        ...p,
        s1: {
            ...p.s1,
            lead: { ...p.s1.lead, cnic: hide(p.s1.lead.cnic), mobile: hide(p.s1.lead.mobile) },
            members: p.s1.members.map((m) => ({ ...m, email: hide(m.email) })),
        },
        s5: { ...p.s5, resources: p.s5.resources.map(resource), inKind: p.s5.inKind.map(resource), outside: p.s5.outside.map(resource) },
        s6: { ...p.s6, partners: p.s6.partners.map(partner), otherPartners: p.s6.otherPartners.map(partner) },
        s9: { ...p.s9, followUp: { ...p.s9.followUp, email: hide(p.s9.followUp.email) } },
        evidence: filesLocked ? p.evidence.map((e) => ({ ...e, url: "", file: undefined, name: `${e.id} (private file)` })) : p.evidence,
    };
}
