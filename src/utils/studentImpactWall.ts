/**
 * Student · Community Service · My Impact Wall: one list of the student's verified records across
 * Structured Community Impact (published reports), Quick Community Impact (CIEL PK approved logs)
 * and Resource Contributions (contributions CIEL PK verified on someone else's report), with the
 * wall's tabs, filters, sort, analytics, CSV and "new since last visit" markers.
 *
 * Pure: the page computes anything that needs the app's helpers (CII score, badge name) and passes
 * it in, so this file runs under `node --test` too.
 */

import type { ResourceImpactCardData } from "@/utils/resourceImpactCard";

export type ImpactKind = "sci" | "qci" | "resources";
export type ImpactWallTab = "overview" | ImpactKind;
export type ImpactWallSort = "recent" | "old" | "title" | "rank";

export const IMPACT_WALL_TABS: { id: ImpactWallTab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "sci", label: "Structured Community Impact" },
    { id: "qci", label: "Quick Community Impact" },
    { id: "resources", label: "Resource Contributions" },
];

export const IMPACT_KIND_SHORT: Record<ImpactKind, string> = { sci: "SCI", qci: "QCI", resources: "Resources" };

export type ImpactResourceDetail = {
    kind: "Cash" | "In-kind";
    /** Contributor's share as recorded ("5000", "25"). */
    amount: string;
    unit: string;
    type: string;
    /** PKR the wall may add up: the cash amount in PKR, or a known in-kind estimate; else null. */
    valuePkr: number | null;
    /** The project the gift went to. */
    project: string;
    purpose: string;
    certificateCode: string;
    certificateUrl: string;
    /** "outside": named as an outside contributor on a verified report; "team": the student team's own resource. */
    by: "outside" | "team";
    /** Everyone the report credits a team resource to (the whole team, as the report shows). */
    creditedTo: string[];
    /** Team and an outside contributor gave this entry together and the team's share is not recorded. */
    joint: boolean;
    /** The linked SCI record's key when that project is on this wall (sci:<report id>). */
    linkedKey: string | null;
    /** Public verified-report page for a project that is not on this wall. */
    projectUrl: string;
    /** Who gave it, as the Resource Impact Card names them. */
    contributor: string;
    /** The contributor type(s) the report names ("Student Team", "Corporate / CSR"). */
    sourceType: string;
    university: string;
    /** Who the project served (report Section 2), when known. */
    community: string;
};

export type ImpactWallRecord = {
    /** Unique across kinds (`sci:<id>`); also the key for "seen" tracking. */
    key: string;
    kind: ImpactKind;
    /** Source id (report, quick-work log or acknowledgement). */
    id: string;
    /** Public record id shown on the card and searchable. */
    code: string;
    title: string;
    org: string;
    /** YYYY-MM-DD: when CIEL PK verified / published it. */
    date: string;
    role: string;
    sdgs: number[];
    hours: number | null;
    cii: number | null;
    recognition: string;
    /** University rank from the ranking snapshot (SCI only; QCI is never ranked). */
    rank: number | null;
    nationalRank: number | null;
    /** The tab's category: Ranked/Unranked (SCI), activity type (QCI), Cash/In-kind (Resources). */
    category: string;
    resource?: ImpactResourceDetail;
    /** Report flashcards: the student and the instructor, each with a department. */
    people?: {
        studentName: string;
        studentDepartment: string;
        instructorName: string;
        instructorDepartment: string;
    };
};

export type ImpactWallFilters = {
    q: string;
    year: string;
    category: string;
    from: string;
    to: string;
    org: string;
    sdg: string;
    role: string;
};

export const EMPTY_IMPACT_FILTERS: ImpactWallFilters = { q: "", year: "", category: "", from: "", to: "", org: "", sdg: "", role: "" };

/** Filters behind the "Filters" button (the row above shows the rest). */
export const ADVANCED_IMPACT_FILTER_KEYS = ["from", "to", "org", "sdg", "role"] as const;

type Loose = Record<string, unknown>;

const str = (v: unknown): string => (v == null ? "" : typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const rec = (v: unknown): Loose | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Loose) : null);

function num(v: unknown): number | null {
    const n = typeof v === "number" ? v : Number(str(v).replace(/,/g, ""));
    return Number.isFinite(n) ? n : null;
}

/** "2026-12-11T17:05:44Z" → "2026-12-11"; "" when missing or not a date. */
export function isoDay(value: unknown): string {
    const s = str(value);
    if (!s) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

function roundHours(h: number): number {
    return Math.round(h * 10) / 10;
}

/** SDG goal numbers from any of the shapes the APIs use (7, "SDG 7", { goalNumber: 7 }, { goal_number: 7 }). */
export function sdgList(...sources: unknown[]): number[] {
    const out: number[] = [];
    const push = (v: unknown) => {
        const r = rec(v);
        const raw = r ? (r.goalNumber ?? r.goal_number ?? r.sdg_id ?? r.id) : v;
        const n = typeof raw === "number" ? raw : parseInt(str(raw).replace(/\D/g, ""), 10);
        if (Number.isInteger(n) && n >= 1 && n <= 17 && !out.includes(n)) out.push(n);
    };
    for (const source of sources) {
        if (Array.isArray(source)) source.forEach(push);
        else if (source != null) push(source);
    }
    return out;
}

function badgeRank(badges: unknown, kind: string): number | null {
    if (!Array.isArray(badges)) return null;
    const hit = badges.map(rec).find((b) => b && b.kind === kind);
    const n = num(hit?.rank);
    return n != null && n > 0 ? n : null;
}

/**
 * A published Community Service report. `viewerId` decides the role (the report's own student is the
 * team lead; a teammate sees the lead's report); `cii` / `recognition` come from the page's CII helpers.
 */
export function sciImpactRecord(row: Loose, opts: { viewerId?: string | null; cii?: number | null; recognition?: string }): ImpactWallRecord {
    const id = str(row.id);
    const section1 = rec(row.section1);
    const metrics = rec(section1?.metrics);
    const hours = num(row.hours) || num(metrics?.total_verified_hours) || 0;
    const section3 = rec(row.section3);
    const org = str(row.organization_name);
    const rank = badgeRank(row.awardBadges, "uni");
    return {
        key: `sci:${id}`,
        kind: "sci",
        id,
        code: str(row.public_id) || str(row.project_id) || id.slice(0, 8).toUpperCase(),
        title: str(row.project_title) || "Community Service project",
        org: org && org !== "N/A" ? org : str(row.university) || "Community Service",
        date: isoDay(row.admin_approved_at) || isoDay(row.created_at),
        role: opts.viewerId && str(row.student_id) === opts.viewerId ? "Team lead" : "Team member",
        sdgs: sdgList(row.sdg_goals, row.sdgs, section3?.sdgs),
        hours: hours > 0 ? roundHours(hours) : null,
        cii: opts.cii ?? null,
        recognition: opts.recognition || "Verified",
        rank,
        nationalRank: badgeRank(row.awardBadges, "ciel"),
        category: rank != null ? "Ranked" : "Unranked",
        people: {
            studentName: str(row.student_name),
            studentDepartment: str(row.student_department) || str(row.student_programme),
            instructorName: str(row.instructor_name) || str(row.faculty_name) || str(section1?.faculty_supervisor_name),
            instructorDepartment: str(row.instructor_department),
        },
    };
}

/** A Quick Community Impact log CIEL PK approved, from the viewing student's own attendance row. */
export function qciImpactRecord(log: Loose): ImpactWallRecord {
    const id = str(log.id);
    const participants = Array.isArray(log.participants) ? log.participants.map(rec) : [];
    const me = participants.find((p) => p && str(p.id) === str(log.viewerParticipantId));
    const minutes = num(me?.minutes) ?? 0;
    const partners = Array.isArray(log.partners) ? log.partners.map(str).filter(Boolean) : [];
    const activity = str(log.activityType) === "Other service activity" ? str(log.activityTypeOther) || "Other service activity" : str(log.activityType);
    const secondary = Array.isArray(log.secondarySdgs) ? log.secondarySdgs : [];
    return {
        key: `qci:${id}`,
        kind: "qci",
        id,
        code: str(log.publicId) || id.slice(0, 8).toUpperCase(),
        title: str(log.title) || "Quick Community Impact",
        org: str(log.host) || partners[0] || str(log.university) || "Community activity",
        date: isoDay(log.reviewedAt) || isoDay(log.activityDate) || isoDay(log.updatedAt),
        role: str(log.mode) === "solo" ? "Individual" : log.isLead ? "Team lead" : "Team member",
        sdgs: sdgList(log.sdg, secondary),
        hours: minutes > 0 ? roundHours(minutes / 60) : null,
        cii: null,
        recognition: "Verified activity",
        rank: null,
        nationalRank: null,
        category: activity || "Other service activity",
    };
}

const CASH_UNITS = ["PKR", "USD", "EUR", "GBP"];

/** Same rule as the report's Section 5: a currency unit, or a cash / funding type. */
export function isCashContribution(unit: unknown, type: unknown): boolean {
    return CASH_UNITS.includes(str(unit).toUpperCase()) || /cash|funding|financial/i.test(str(type));
}

/** A resource contribution CIEL PK verified (GET /contributions/me item). `sciKeyByOpportunity` links it to an SCI card on this wall. */
export function resourceImpactRecord(item: Loose, sciKeyByOpportunity?: Map<string, string>): ImpactWallRecord {
    const id = str(item.id);
    const unit = str(item.unit);
    const type = str(item.resource_type);
    const cash = isCashContribution(unit, type);
    const amount = str(item.amount);
    const amountNum = num(amount);
    const pkrCash = cash && unit.toUpperCase() === "PKR" && amountNum != null && amountNum > 0 ? amountNum : null;
    const estimate = num(item.value_pkr);
    const project = str(item.project_title) || "Community Service project";
    return {
        key: `resources:${id}`,
        kind: "resources",
        id,
        code: str(item.certificate_code) || id.slice(0, 8).toUpperCase(),
        title: str(item.purpose) || (type ? `${type} contribution` : "Resource contribution"),
        org: str(item.partner_name) || project,
        date: isoDay(item.verified_at) || isoDay(item.acknowledged_at),
        role: "Resource contributor",
        sdgs: sdgList(item.sdg),
        hours: null,
        cii: null,
        recognition: "Verified contribution",
        rank: null,
        nationalRank: null,
        category: cash ? "Cash" : "In-kind",
        resource: {
            kind: cash ? "Cash" : "In-kind",
            amount,
            unit,
            type,
            valuePkr: cash ? pkrCash : estimate != null && estimate > 0 ? estimate : null,
            project,
            purpose: str(item.purpose),
            certificateCode: str(item.certificate_code),
            certificateUrl: str(item.certificate_url),
            by: "outside",
            creditedTo: [],
            joint: false,
            linkedKey: sciKeyByOpportunity?.get(str(item.opportunity_id)) ?? null,
            projectUrl: str(item.report_verify_url),
            contributor: str(item.contributor_name),
            sourceType: (Array.isArray(item.sources) ? item.sources : []).map(str).filter(Boolean).join(", "),
            university: str(rec(item.card)?.university),
            community: "",
        },
    };
}

const TEAM_SOURCES = ["Student Team", "Self-funded"];

/**
 * Who gave a Section 5 resource: the stored "Who contributed it?" answer when it still fits the
 * sources, else derived from them (same rule as the report form's resourceContributedBy).
 */
export function resourceContributedBy(row: Loose): "team" | "outside" | "both" | "" {
    const sources = (Array.isArray(row.sources) ? row.sources : [row.sources, row.source]).map(str).filter(Boolean);
    const self = sources.some((s) => TEAM_SOURCES.includes(s));
    const ext = sources.some((s) => !TEAM_SOURCES.includes(s));
    const stored = str(row.contributed_by);
    const fits = stored === "team" ? self && !ext : stored === "outside" ? !self : stored === "both" ? self : false;
    if (fits) return stored as "team" | "outside" | "both";
    return ext && self ? "both" : ext ? "outside" : self ? "team" : "";
}

/** The published SCI project whose report lists the resources (from the wall's SCI record). */
export type TeamResourceProject = {
    sci: ImpactWallRecord;
    /** Report Section 5 entries (section6.resources). */
    resources: unknown;
    /** Team lead + members as the report names them. */
    teamNames: string[];
    university?: string;
    /** Who the project served (report Section 2). */
    community?: string;
};

/**
 * The student team's own resources on a published report (Section 5 "Our student team" or the
 * team's share of a joint entry), credited to the whole team as the report does. Outside-only
 * entries are left out: those reach the contributor through their acknowledgement.
 */
export function teamResourceRecords(project: TeamResourceProject): ImpactWallRecord[] {
    const rows = Array.isArray(project.resources) ? project.resources : [];
    const out: ImpactWallRecord[] = [];
    rows.forEach((raw, index) => {
        const row = rec(raw);
        if (!row) return;
        const who = resourceContributedBy(row);
        if (who !== "team" && who !== "both") return;
        const type = str(row.type_other) || str(row.type);
        const unit = str(row.unit_other) || str(row.unit);
        const total = str(row.amount);
        let amount = total;
        let joint = false;
        if (who === "both") {
            const share = num(row.student_team_share);
            const totalN = num(total);
            if (share != null && share > 0 && (totalN == null || share <= totalN)) amount = String(share);
            else joint = true;
        }
        if (!amount && !type) return;
        const cash = isCashContribution(unit, type);
        const amountN = num(amount);
        const sci = project.sci;
        const id = `${sci.id}:${index}`;
        out.push({
            key: `resources:team:${id}`,
            kind: "resources",
            id,
            code: `${sci.code}-R${index + 1}`,
            title: str(row.purpose) || (type ? `${type} for ${sci.title}` : `Resource for ${sci.title}`),
            org: sci.org,
            date: sci.date,
            role: "Student team",
            sdgs: sci.sdgs,
            hours: null,
            cii: null,
            recognition: "Credited to the team",
            rank: null,
            nationalRank: null,
            category: cash ? "Cash" : "In-kind",
            resource: {
                kind: cash ? "Cash" : "In-kind",
                amount,
                unit,
                type,
                valuePkr: cash && unit.toUpperCase() === "PKR" && amountN != null && amountN > 0 && !joint ? amountN : null,
                project: sci.title,
                purpose: str(row.purpose),
                certificateCode: "",
                certificateUrl: "",
                by: "team",
                creditedTo: project.teamNames,
                joint,
                linkedKey: sci.key,
                projectUrl: "",
                contributor: project.teamNames.join(", ") || "Student team",
                sourceType: "Student Team",
                university: project.university ?? "",
                community: project.community ?? "",
            },
        });
    });
    return out;
}

/** Team lead + members a report names (section1), lead first; "" names dropped. */
export function reportTeamNames(section1: unknown): string[] {
    const s1 = rec(section1);
    const lead = rec(s1?.team_lead);
    const members = str(s1?.participation_type) === "team" && Array.isArray(s1?.team_members) ? s1.team_members : [];
    const names = [str(lead?.fullName) || str(lead?.name), ...members.map((m) => str(rec(m)?.fullName) || str(rec(m)?.name))];
    return [...new Set(names.filter(Boolean))];
}

export function inImpactTab(r: ImpactWallRecord, tab: ImpactWallTab): boolean {
    return tab === "overview" || r.kind === tab;
}

/** Category drop-down for a tab: fixed for Overview / SCI / Resources, the activity types present for QCI. */
export function impactCategoryOptions(records: ImpactWallRecord[], tab: ImpactWallTab): string[] {
    if (tab === "overview") return ["SCI", "QCI", "Resources"];
    if (tab === "sci") return ["Ranked", "Unranked"];
    if (tab === "resources") return ["Cash", "In-kind"];
    return [...new Set(records.filter((r) => r.kind === "qci").map((r) => r.category))].sort((a, b) => a.localeCompare(b));
}

export function impactYears(records: ImpactWallRecord[]): string[] {
    return [...new Set(records.map((r) => r.date.slice(0, 4)).filter(Boolean))].sort((a, b) => b.localeCompare(a));
}

/** Options for the Filters dialog, from the records in this tab. */
export function impactAdvancedOptions(records: ImpactWallRecord[], tab: ImpactWallTab) {
    const inTab = records.filter((r) => inImpactTab(r, tab));
    const uniq = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
    return {
        orgs: uniq(inTab.map((r) => r.org)),
        roles: uniq(inTab.map((r) => r.role)),
        sdgs: [...new Set(inTab.flatMap((r) => r.sdgs))].sort((a, b) => a - b),
    };
}

export function activeAdvancedCount(f: ImpactWallFilters): number {
    return ADVANCED_IMPACT_FILTER_KEYS.filter((k) => f[k]).length;
}

export function filterImpactRecords(records: ImpactWallRecord[], tab: ImpactWallTab, f: ImpactWallFilters): ImpactWallRecord[] {
    const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
    return records.filter((r) => {
        if (!inImpactTab(r, tab)) return false;
        if (words.length) {
            const hay = [r.title, r.org, r.code, r.resource?.project ?? ""].join(" ").toLowerCase();
            if (!words.every((w) => hay.includes(w))) return false;
        }
        if (f.year && !r.date.startsWith(f.year)) return false;
        if (f.category) {
            const cat = tab === "overview" ? IMPACT_KIND_SHORT[r.kind] : r.category;
            if (cat !== f.category) return false;
        }
        if (f.from && (!r.date || r.date < f.from)) return false;
        if (f.to && (!r.date || r.date > f.to)) return false;
        if (f.org && r.org !== f.org) return false;
        if (f.sdg && !r.sdgs.includes(Number(f.sdg))) return false;
        if (f.role && r.role !== f.role) return false;
        return true;
    });
}

/** "University rank" only orders SCI (QCI and resources are never ranked); unranked last, newest first among ties. */
export function sortImpactRecords(records: ImpactWallRecord[], sort: ImpactWallSort): ImpactWallRecord[] {
    const recent = (a: ImpactWallRecord, b: ImpactWallRecord) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title);
    return records.slice().sort((a, b) => {
        if (sort === "old") return a.date.localeCompare(b.date) || a.title.localeCompare(b.title);
        if (sort === "title") return a.title.localeCompare(b.title);
        if (sort === "rank") return (a.rank ?? Infinity) - (b.rank ?? Infinity) || recent(a, b);
        return recent(a, b);
    });
}

export function impactTabCounts(records: ImpactWallRecord[]): Record<ImpactWallTab, number> {
    return {
        overview: records.length,
        sci: records.filter((r) => r.kind === "sci").length,
        qci: records.filter((r) => r.kind === "qci").length,
        resources: records.filter((r) => r.kind === "resources").length,
    };
}

export function formatPkr(n: number): string {
    return `PKR ${Math.round(n).toLocaleString("en-US")}`;
}

function hoursLabel(h: number): string {
    return `${Number.isInteger(h) ? h : h.toFixed(1)}h`;
}

export type ImpactMetric = { label: string; value: string; note: string };

/** The four analytics tiles for a tab, from the records the filters left. */
export function impactWallMetrics(list: ImpactWallRecord[], tab: ImpactWallTab): ImpactMetric[] {
    const sci = list.filter((r) => r.kind === "sci");
    const qci = list.filter((r) => r.kind === "qci");
    const res = list.filter((r) => r.kind === "resources");
    const hours = (rows: ImpactWallRecord[]) => roundHours(rows.reduce((s, r) => s + (r.hours ?? 0), 0));
    const cash = res.filter((r) => r.resource?.kind === "Cash").reduce((s, r) => s + (r.resource?.valuePkr ?? 0), 0);
    const inKind = res.filter((r) => r.resource?.kind === "In-kind");
    const inKindValue = inKind.reduce((s, r) => s + (r.resource?.valuePkr ?? 0), 0);
    if (tab === "sci") {
        const scores = sci.map((r) => r.cii).filter((n): n is number => n != null && Number.isFinite(n));
        const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
        return [
            { label: "Published projects", value: String(sci.length), note: "Verified SCI packages" },
            { label: "Verified hours", value: hoursLabel(hours(sci)), note: "Individual attendance" },
            { label: "Average CII", value: avg == null ? "—" : avg.toFixed(1), note: "SCI scores only" },
            { label: "Ranked packages", value: String(sci.filter((r) => r.rank != null).length), note: "University ranking available" },
        ];
    }
    if (tab === "qci") {
        return [
            { label: "Verified activities", value: String(qci.length), note: "Published QCI packages" },
            { label: "Verified hours", value: hoursLabel(hours(qci)), note: "Individual attendance" },
            { label: "SDGs addressed", value: String(new Set(qci.flatMap((r) => r.sdgs)).size), note: "Distinct goals" },
            { label: "Activity types", value: String(new Set(qci.map((r) => r.category)).size), note: "QCI is not ranked" },
        ];
    }
    if (tab === "resources") {
        return [
            { label: "Verified contributions", value: String(res.length), note: "Yours and your teams'" },
            { label: "Cash contributed", value: formatPkr(cash), note: "Verified PKR" },
            { label: "In-kind value", value: formatPkr(inKindValue), note: "Known estimates only" },
            { label: "In-kind records", value: String(inKind.length), note: "Includes unvalued items" },
        ];
    }
    return [
        { label: "SCI projects", value: String(sci.length), note: "Published structured packages" },
        { label: "QCI activities", value: String(qci.length), note: "Verified quick activities" },
        { label: "Verified hours", value: hoursLabel(hours(list)), note: "SCI + QCI participation" },
        { label: "Resource contributions", value: String(res.length), note: `Cash ${formatPkr(cash)} · In-kind ${formatPkr(inKindValue)}` },
    ];
}

/** What the big line on a resource card says: "PKR 5,000" for cash, "25 Books / Materials" for in-kind. */
export function resourceAmountText(r: ImpactResourceDetail): string {
    if (r.kind === "Cash" && r.unit.toUpperCase() === "PKR" && r.valuePkr != null) return formatPkr(r.valuePkr);
    return [r.amount, r.unit].filter(Boolean).join(" ") || r.type || "Contribution";
}

/** The Resource Impact Card for a resource record (null for SCI / QCI). */
export function studentResourceCardData(r: ImpactWallRecord): ResourceImpactCardData | null {
    const res = r.resource;
    if (!res) return null;
    const description = res.purpose || res.type || "Resource";
    const typeLine = [
        res.type && res.type !== description ? res.type : res.kind,
        res.sourceType,
        res.joint ? "with an outside contributor" : "",
        res.kind === "In-kind" && res.valuePkr != null ? `est. ${formatPkr(res.valuePkr)}` : "",
    ]
        .filter(Boolean)
        .join(" · ");
    return {
        contributor: res.contributor || "Resource contributor",
        amount: resourceAmountText(res),
        description,
        typeLine,
        project: res.project,
        university: res.university,
        community: res.community,
        date: r.date,
        reference: r.code,
    };
}

function csvCell(value: unknown): string {
    let s = value == null ? "" : String(value);
    // Spreadsheet formula injection: a cell starting with = + - @ is read as a formula.
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
}

export function impactWallCsv(list: ImpactWallRecord[]): string {
    const header = ["Record ID", "Type", "Title", "Organisation", "Verified date", "Role", "SDGs", "Verified hours", "CII", "University rank", "Category", "Amount", "Unit", "Value (PKR)", "Linked project", "Credited to"];
    const rows = list.map((r) => [
        r.code,
        IMPACT_KIND_SHORT[r.kind],
        r.title,
        r.org,
        r.date,
        r.role,
        r.sdgs.map((n) => `SDG ${n}`).join(" + "),
        r.hours ?? "",
        r.cii ?? "",
        r.rank ?? "",
        r.category,
        r.resource?.amount ?? "",
        r.resource?.unit ?? "",
        r.resource?.valuePkr ?? "",
        r.resource?.project ?? "",
        r.resource?.creditedTo.join("; ") ?? "",
    ]);
    return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}

/**
 * "New since your last visit": records whose key is not in the stored seen list. The first visit
 * (nothing stored) starts the list, so nothing is flagged new until a record actually arrives.
 */
export function unseenImpactKeys(records: ImpactWallRecord[], seen: string[] | null): string[] {
    if (!seen) return [];
    const known = new Set(seen);
    // A team resource arrives with its project: it is new only when that project is (so resources of
    // projects published before they were shown here are not announced as new).
    const isKnown = (r: ImpactWallRecord) =>
        known.has(r.key) || (r.resource?.by === "team" && r.resource.linkedKey != null && known.has(r.resource.linkedKey));
    return records.filter((r) => !isKnown(r)).map((r) => r.key);
}
