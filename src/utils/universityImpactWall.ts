/**
 * University · Community Service · My Impact Wall (CIEL_PK_University_My_Impact_Wall design): the
 * institution's verified records in four tabs — University overview, Structured Community Impact
 * (CIEL PK-published reports, from award-cards), Quick Community Impact (approved QCI records, counts
 * only: student names never leave the server) and Resources deployed (Section 5 of each published
 * report: the institution's, the student teams' and outside contributors' resources).
 *
 * Pure (no runtime imports) so node:test can load it directly.
 */

import type { ResourceImpactCardData } from "@/utils/resourceImpactCard";

export type UniImpactKind = "sci" | "qci" | "resources";
export type UniImpactTab = "overview" | UniImpactKind;
export type UniImpactSort = "recent" | "old" | "cii" | "hours" | "value";
export type UniResourceSource = "institution" | "student" | "external";

export const UNI_IMPACT_TABS: { id: UniImpactTab; label: string }[] = [
    { id: "overview", label: "University overview" },
    { id: "sci", label: "Structured Community Impact" },
    { id: "qci", label: "Quick Community Impact" },
    { id: "resources", label: "Resources deployed" },
];

export const UNI_KIND_SHORT: Record<UniImpactKind, string> = { sci: "SCI", qci: "QCI", resources: "Resources" };

export const UNI_SOURCE_LABEL: Record<UniResourceSource, string> = {
    institution: "Institution",
    student: "Student team",
    external: "External contributor",
};

export const NO_DEPARTMENT = "Department not recorded";
export const NO_UNIVERSITY = "University not recorded";

/**
 * Whose wall it is: a university (its own students' records) or an NGO / partner organisation (the
 * records linked to it, from students of any university). The records and tabs are the same; the
 * grouping, the "own" resource source and the wording follow the viewer.
 */
export type UniWallViewer = "university" | "ngo";

export type UniWallCopy = {
    viewer: UniWallViewer;
    tabs: { id: UniImpactTab; label: string }[];
    sourceLabel: Record<UniResourceSource, string>;
    /** What `department` holds: the student's department (university) or the student's university (NGO). */
    group: string;
    groupPlural: string;
    noGroup: string;
    /** Who the notes speak about: "the university" / "your organization". */
    audience: string;
    /** The viewer's own resource source, in tile labels: "Institution" / "Organization". */
    ownLabel: string;
};

export const NGO_SOURCE_LABEL: Record<UniResourceSource, string> = {
    institution: "Your organization",
    student: "Student team",
    external: "External contributor",
};

export function uniWallCopy(viewer: UniWallViewer = "university"): UniWallCopy {
    if (viewer === "ngo") {
        return {
            viewer,
            tabs: UNI_IMPACT_TABS.map((t) => (t.id === "overview" ? { ...t, label: "Organization overview" } : t)),
            sourceLabel: NGO_SOURCE_LABEL,
            group: "University",
            groupPlural: "universities",
            noGroup: NO_UNIVERSITY,
            audience: "your organization",
            ownLabel: "Organization",
        };
    }
    return {
        viewer,
        tabs: UNI_IMPACT_TABS,
        sourceLabel: UNI_SOURCE_LABEL,
        group: "Department",
        groupPlural: "departments",
        noGroup: NO_DEPARTMENT,
        audience: "the university",
        ownLabel: "Institution",
    };
}

export type UniResourceDetail = {
    source: UniResourceSource;
    /** The contributor type the report names ("University / Institution", "Corporate / CSR", "Student Team"…). */
    sourceType: string;
    kind: "Cash" | "In-kind";
    type: string;
    amount: string;
    unit: string;
    /** PKR cash (null for in-kind and for other currencies). */
    cashPkr: number | null;
    /** Estimated PKR value of an in-kind item the contributor gave (null: not valued). */
    valuePkr: number | null;
    contributor: string;
    /** Given together with the student team, with no share stated. */
    joint: boolean;
    purpose: string;
    verification: string[];
    evidenceTrail: string;
    /** The SCI record this resource went to, when it is on this wall. */
    linkedKey: string | null;
    linkedCode: string;
    linkedTitle: string;
    /** Public verified-report page (contributions acknowledged to this account). */
    projectUrl: string;
    certificateUrl: string;
    /** Who the project served (the report's affected group), for the Resource Impact Card. */
    community: string;
    /** The report line names the signed-in account's email: the viewer's own contribution. */
    byAccount?: boolean;
};

export type UniQciDetail = {
    venue: string;
    host: string;
    partners: string[];
    peopleReached: number | null;
    evidenceCount: number;
    openEvent: boolean;
};

export type UniImpactRecord = {
    key: string;
    kind: UniImpactKind;
    id: string;
    /** The published report behind an SCI or resource record ("" for QCI). */
    reportId: string;
    code: string;
    title: string;
    department: string;
    /** The students' university, when the source names it. */
    university?: string;
    programme: string;
    faculty: string;
    /** Named students (SCI team, a student-team resource); QCI names are never shared. */
    students: string[];
    studentCount: number;
    partner: string;
    sdgs: number[];
    /** Verified / published day, YYYY-MM-DD ("" when unknown). */
    date: string;
    /** "Fall 2026" from the date. */
    semester: string;
    yearOfStudy: string;
    hours: number | null;
    cii: number | null;
    /** QCI activity type, SCI level, resource Cash / In-kind. */
    category: string;
    summary: string;
    qci?: UniQciDetail;
    resource?: UniResourceDetail;
    /** Report flashcards: the student and the instructor, each with a department. */
    people?: {
        studentName: string;
        studentDepartment: string;
        instructorName: string;
        instructorDepartment: string;
    };
};

export type UniImpactFilters = {
    q: string;
    department: string;
    year: string;
    programme: string;
    faculty: string;
    student: string;
    semester: string;
    yearOfStudy: string;
    partner: string;
    sdg: string;
    source: string;
    resourceKind: string;
    from: string;
    to: string;
    minCii: string;
};

export const EMPTY_UNI_FILTERS: UniImpactFilters = {
    q: "",
    department: "",
    year: "",
    programme: "",
    faculty: "",
    student: "",
    semester: "",
    yearOfStudy: "",
    partner: "",
    sdg: "",
    source: "",
    resourceKind: "",
    from: "",
    to: "",
    minCii: "",
};

export type UniAdvancedKey = Exclude<keyof UniImpactFilters, "q" | "department" | "year">;

/** The "Advanced filters" dialog, in the design's order. */
export const UNI_ADVANCED_FILTERS: { key: UniAdvancedKey; label: string }[] = [
    { key: "programme", label: "Programme" },
    { key: "faculty", label: "Faculty / supervisor" },
    { key: "student", label: "Student / contributor" },
    { key: "semester", label: "Semester" },
    { key: "yearOfStudy", label: "Year of study" },
    { key: "partner", label: "Partner organisation" },
    { key: "sdg", label: "SDG" },
    { key: "source", label: "Funding source" },
    { key: "resourceKind", label: "Resource type" },
    { key: "from", label: "Published / verified from" },
    { key: "to", label: "Published / verified to" },
    { key: "minCii", label: "Minimum CII (SCI only)" },
];

/** Funding source / resource type only where resources are listed; minimum CII only where SCI is. */
export function uniAdvancedFiltersFor(tab: UniImpactTab): { key: UniAdvancedKey; label: string }[] {
    return UNI_ADVANCED_FILTERS.filter(({ key }) => {
        if ((key === "source" || key === "resourceKind") && (tab === "sci" || tab === "qci")) return false;
        if (key === "minCii" && (tab === "qci" || tab === "resources")) return false;
        return true;
    });
}

type Loose = Record<string, unknown>;

const str = (v: unknown): string => (v == null ? "" : typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const rec = (v: unknown): Loose | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Loose) : null);
/** "—" / "-" placeholders the APIs use for "not recorded" → "". */
const clean = (v: unknown): string => {
    const s = str(v);
    return /^[-—–]+$/.test(s) ? "" : s;
};

function num(v: unknown): number | null {
    if (v == null || v === "") return null;
    const n = typeof v === "number" ? v : Number(str(v).replace(/,/g, ""));
    return Number.isFinite(n) ? n : null;
}

/** "2026-12-11T17:05:44Z" → "2026-12-11"; "" when missing or not a date. */
export function uniIsoDay(value: unknown): string {
    const s = str(value);
    if (!s) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

/** Term of a day (Jan–May Spring, Jun–Jul Summer, Aug–Dec Fall, as on the Projects filters): "Fall 2026". */
export function uniSemester(day: string): string {
    if (!/^\d{4}-\d{2}/.test(day)) return "";
    const month = Number(day.slice(5, 7));
    return `${month <= 5 ? "Spring" : month <= 7 ? "Summer" : "Fall"} ${day.slice(0, 4)}`;
}

function roundHours(h: number): number {
    return Math.round(h * 10) / 10;
}

/** SDG goal numbers from any shape the APIs use (7, "SDG 7", { n: 7 }, { goal_number: 7 }…), first wins. */
export function uniSdgList(...sources: unknown[]): number[] {
    const out: number[] = [];
    const push = (v: unknown) => {
        const r = rec(v);
        const raw = r ? (r.n ?? r.goalNumber ?? r.goal_number ?? r.sdg_id ?? r.id) : v;
        const n = typeof raw === "number" ? raw : parseInt(str(raw).replace(/\D/g, ""), 10);
        if (Number.isInteger(n) && n >= 1 && n <= 17 && !out.includes(n)) out.push(n);
    };
    for (const source of sources) {
        if (Array.isArray(source)) source.forEach(push);
        else if (source != null) push(source);
    }
    return out;
}

/* ─────────────────────────────── Structured Community Impact ─────────────────────────────── */

/** What the wall reads from one published report's detail (GET /partner/reports/:id). */
export type UniReportDetail = {
    approvedAt: string;
    teamNames: string[];
    programme: string;
    yearOfStudy: string;
    /** Who the project served: Section 2's affected group, else its primary beneficiary (and city). */
    community: string;
    /** Section 5 entries (section6.resources). */
    resources: unknown;
};

/** Team lead + members a report names, lead first (the partner view lists members from attendance). */
export function uniReportTeamNames(section1: unknown): string[] {
    const s1 = rec(section1);
    const lead = rec(s1?.team_lead);
    const solo = /^(individual|solo)$/i.test(str(s1?.participation_type));
    const members = !solo && Array.isArray(s1?.team_members) ? s1.team_members : [];
    const names = [str(lead?.fullName) || str(lead?.name), ...members.map((m) => str(rec(m)?.fullName) || str(rec(m)?.name))];
    return [...new Set(names.filter(Boolean))];
}

/** The detail body (`{ data }` or the report itself) → what the wall needs; null when unusable. */
export function uniReportDetail(body: unknown): UniReportDetail | null {
    const outer = rec(body);
    const data = rec(outer?.data) ?? outer;
    if (!data) return null;
    const s1 = rec(data.section1);
    const lead = rec(s1?.team_lead);
    const section6 = rec(data.section6);
    const s2 = rec(data.section2);
    const city = str(rec(data.opportunity)?.city);
    const beneficiary = str(s2?.primary_beneficiary);
    return {
        approvedAt: uniIsoDay(data.admin_approved_at),
        teamNames: uniReportTeamNames(s1),
        programme: str(lead?.academicProgram) || str(lead?.degree),
        yearOfStudy: str(lead?.yearOfStudy) || str(lead?.year),
        community: str(s2?.affected_group) || [beneficiary, city].filter(Boolean).join(", "),
        resources: section6?.resources ?? [],
    };
}

/** A CIEL PK-published report (award card), with its detail once loaded. */
export function uniSciRecord(card: Loose, detail?: UniReportDetail | null, viewer: UniWallViewer = "university"): UniImpactRecord {
    const id = str(card.id);
    const month = str(card.month);
    const date = detail?.approvedAt || uniIsoDay(card.submitted_at) || (/^\d{4}-\d{2}$/.test(month) ? `${month}-01` : "");
    const lead = str(card.student_name);
    const names = detail?.teamNames.length ? detail.teamNames : lead && lead !== "Student" ? [lead] : [];
    const hours = num(card.hours) ?? 0;
    const cii = num(card.cii);
    const partner = clean(card.organization_name);
    return {
        key: `sci:${id}`,
        kind: "sci",
        id,
        reportId: id,
        code: str(card.public_id) || str(card.publicId) || id.slice(0, 8).toUpperCase(),
        title: str(card.project_title) || "Community Service project",
        department:
            viewer === "ngo"
                ? clean(card.university) || NO_UNIVERSITY
                : clean(card.student_programme) || clean(card.department) || NO_DEPARTMENT,
        university: clean(card.university),
        programme: detail?.programme || clean(card.department),
        faculty: clean(card.faculty_name),
        students: names,
        studentCount: Math.max(names.length, num(card.teamSize) ?? 0),
        partner: partner === "Partner" ? "" : partner,
        sdgs: uniSdgList(card.sdg_goals, card.sdg),
        date,
        semester: uniSemester(date),
        yearOfStudy: detail?.yearOfStudy || clean(card.semester),
        hours: hours > 0 ? roundHours(hours) : null,
        cii: cii != null && cii > 0 ? Math.round(cii * 10) / 10 : null,
        category: str(card.level) || "Verified",
        summary: str(card.story),
        people: {
            studentName: lead,
            studentDepartment: clean(card.student_department) || clean(card.department),
            instructorName: clean(card.faculty_name),
            instructorDepartment: clean(card.faculty_department),
        },
    };
}

/* ─────────────────────────────── Quick Community Impact ─────────────────────────────── */

/**
 * An approved QCI record, counts only: GET /partner/quick-impact/university (university) or
 * GET /partner/quick-impact (an NGO named as host or partner; it carries no department or university).
 */
export function uniQciRecord(r: Loose, viewer: UniWallViewer = "university"): UniImpactRecord {
    const id = str(r.id);
    const partners = Array.isArray(r.partners) ? r.partners.map(str).filter(Boolean) : [];
    const host = str(r.host);
    const hours = num(r.hours) ?? 0;
    const date = uniIsoDay(r.activityDate);
    const venue = str(r.venue);
    return {
        key: `qci:${id}`,
        kind: "qci",
        id,
        reportId: "",
        code: str(r.publicId) || id.slice(0, 8).toUpperCase(),
        title: str(r.title) || "Quick Community Impact",
        department: viewer === "ngo" ? str(r.university) || NO_UNIVERSITY : str(r.department) || NO_DEPARTMENT,
        university: str(r.university),
        programme: "",
        faculty: "",
        students: [],
        studentCount: Math.max(0, num(r.students) ?? 0),
        partner: host || partners[0] || "",
        sdgs: uniSdgList(r.sdgs, r.sdg),
        date,
        semester: uniSemester(date),
        yearOfStudy: "",
        hours: hours > 0 ? roundHours(hours) : null,
        cii: null,
        category: str(r.activityType) || "Community activity",
        summary: str(r.summary),
        qci: {
            venue: venue === "Venue not recorded" ? "" : venue,
            host,
            partners,
            peopleReached: num(r.peopleReached),
            evidenceCount: Math.max(0, num(r.evidenceCount) ?? 0),
            openEvent: str(r.kind) === "open_event",
        },
    };
}

/* ─────────────────────────────── Resources deployed ─────────────────────────────── */

const CASH_UNITS = ["PKR", "USD", "EUR", "GBP"];
const TEAM_SOURCES = ["Student Team", "Self-funded"];
const INSTITUTION_SOURCES = ["University / Institution", "Faculty / Department / School"];

/** Same rule as the report's Section 5: a currency unit, or a cash / funding type. */
export function uniIsCash(unit: unknown, type: unknown): boolean {
    return CASH_UNITS.includes(str(unit).toUpperCase()) || /cash|funding|financial/i.test(str(type));
}

/** Who gave a Section 5 resource (same rule as the report form's resourceContributedBy). */
export function uniContributedBy(row: Loose): "team" | "outside" | "both" | "" {
    const sources = (Array.isArray(row.sources) ? row.sources : [row.sources, row.source]).map(str).filter(Boolean);
    const self = sources.some((s) => TEAM_SOURCES.includes(s));
    const ext = sources.some((s) => !TEAM_SOURCES.includes(s));
    const stored = str(row.contributed_by);
    const fits = stored === "team" ? self && !ext : stored === "outside" ? !self : stored === "both" ? self : false;
    if (fits) return stored as "team" | "outside" | "both";
    return ext && self ? "both" : ext ? "outside" : self ? "team" : "";
}

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** "COMSATS" ↔ "COMSATS University Islamabad": one name inside the other, letters and digits only. */
export function sameInstitution(a: string, b: string): boolean {
    const x = squash(a);
    const y = squash(b);
    return !!x && !!y && (x.includes(y) || y.includes(x));
}

/**
 * An NGO's own name on a line: the same organisation once letters and digits are compared, or one name
 * inside the other when the shorter is most of the longer ("Green Pakistan Foundation (GPF)"). A short
 * word such as "Foundation" never matches.
 */
export function sameOrganization(a: string, b: string): boolean {
    const x = squash(a);
    const y = squash(b);
    if (!x || !y) return false;
    if (x === y) return true;
    const [short, long] = x.length <= y.length ? [x, y] : [y, x];
    return long.includes(short) && short.length >= 0.6 * long.length;
}

export type UniResourceContext = {
    /** The signed-in organisation's name (the university, or the NGO / partner). */
    university: string;
    /** The account's email: a line naming it is the viewer's own contribution. */
    accountEmail?: string;
    teamNames: string[];
    viewer?: UniWallViewer;
    /** Who the project served (UniReportDetail.community). */
    community?: string;
};

/**
 * The outside side of a line: the viewer itself or someone else. A university is its own source when the
 * line is of an institution type in its name (or unnamed); an NGO when the line names it, whatever the type.
 * The account's email on the line counts for both.
 */
function outsideParty(row: Loose, ctx: UniResourceContext): { source: UniResourceSource; sourceType: string; contributor: string; byAccount: boolean } {
    const sources = (Array.isArray(row.sources) ? row.sources : [row.sources, row.source]).map(str).filter(Boolean);
    const sourceType = sources.find((s) => !TEAM_SOURCES.includes(s)) || "";
    const org = str(row.contributor_org);
    const person = str(row.contributor_name);
    const email = str(row.contributor_email).toLowerCase();
    const ngo = ctx.viewer === "ngo";
    const ownEmail = !!ctx.accountEmail && !!email && email === ctx.accountEmail.trim().toLowerCase();
    const ownType = ngo
        ? !!org && !!ctx.university && sameOrganization(org, ctx.university)
        : INSTITUTION_SOURCES.includes(sourceType) && (!org || !ctx.university || sameInstitution(org, ctx.university));
    if (ownEmail || ownType) return { source: "institution", sourceType, contributor: org || ctx.university || (ngo ? "Your organization" : "University"), byAccount: ownEmail };
    return { source: "external", sourceType, contributor: org || person || sourceType || "Outside contributor", byAccount: false };
}

/**
 * Every resource a published report's Section 5 lists, by who gave it: the student team (or its stated
 * share of a joint entry), this institution, or an outside contributor. A joint entry with no share
 * stated stays one record under its outside party, marked joint. Rows with no source are skipped.
 */
export function uniResourceRecords(sci: UniImpactRecord, resources: unknown, ctx: UniResourceContext): UniImpactRecord[] {
    const rows = Array.isArray(resources) ? resources : [];
    const out: UniImpactRecord[] = [];
    rows.forEach((raw, index) => {
        const row = rec(raw);
        if (!row) return;
        const who = uniContributedBy(row);
        if (!who) return;
        const type = str(row.type_other) || str(row.type);
        const unit = str(row.unit_other) || str(row.unit);
        const total = str(row.amount);
        if (!total && !type) return;
        const totalN = num(total);
        const cash = uniIsCash(unit, type);
        const outside = who === "team" ? null : outsideParty(row, ctx);
        const parts: { part: "s" | "c" | "j"; amount: string }[] = [];
        if (who === "team") parts.push({ part: "s", amount: total });
        else if (who === "outside") parts.push({ part: "c", amount: total });
        else {
            const share = num(row.student_team_share);
            if (share != null && share > 0 && totalN != null && share <= totalN) {
                parts.push({ part: "s", amount: String(share) });
                const rest = Number((totalN - share).toFixed(6));
                if (rest > 0) parts.push({ part: "c", amount: String(rest) });
            } else parts.push({ part: "j", amount: total });
        }
        const split = parts.length > 1;
        const teamLine = ctx.teamNames.length ? ctx.teamNames.join(", ") : "Student team";
        for (const { part, amount } of parts) {
            const amountN = num(amount);
            const student = part === "s";
            const value = num(row.contributor_value_pkr);
            const contributor = student ? teamLine : part === "j" ? `${outside!.contributor} with the student team` : outside!.contributor;
            out.push({
                key: `resources:${sci.id}:${index}:${part}`,
                kind: "resources",
                id: `${sci.id}:${index}:${part}`,
                reportId: sci.reportId,
                code: `${sci.code}-R${index + 1}${split ? (student ? "S" : "C") : ""}`,
                title: str(row.purpose) || (type ? `${type} for ${sci.title}` : `Resource for ${sci.title}`),
                department: sci.department,
                university: sci.university,
                programme: sci.programme,
                faculty: sci.faculty,
                students: student ? ctx.teamNames : [],
                studentCount: student ? ctx.teamNames.length : 0,
                partner: sci.partner,
                sdgs: sci.sdgs,
                date: sci.date,
                semester: sci.semester,
                yearOfStudy: sci.yearOfStudy,
                hours: null,
                cii: null,
                category: cash ? "Cash" : "In-kind",
                summary: str(row.purpose),
                resource: {
                    source: student ? "student" : outside!.source,
                    sourceType: student ? TEAM_SOURCES.find((s) => (Array.isArray(row.sources) ? row.sources : []).includes(s)) || "Student Team" : outside!.sourceType,
                    kind: cash ? "Cash" : "In-kind",
                    type,
                    amount,
                    unit,
                    cashPkr: cash && unit.toUpperCase() === "PKR" && amountN != null && amountN > 0 ? amountN : null,
                    valuePkr: !cash && !student && value != null && value > 0 ? value : null,
                    contributor,
                    joint: part === "j",
                    purpose: str(row.purpose),
                    verification: (Array.isArray(row.verification) ? row.verification : []).map(str).filter(Boolean),
                    evidenceTrail: str(row.evidence_trail),
                    linkedKey: sci.key,
                    linkedCode: sci.code,
                    linkedTitle: sci.title,
                    projectUrl: "",
                    certificateUrl: "",
                    community: ctx.community ?? "",
                    byAccount: !student && !!outside?.byAccount,
                },
            });
        }
    });
    return out;
}

/**
 * A contribution acknowledged to the viewer's own account (GET /contributions/me) on a project outside
 * its award-cards (another institution's students, a project the NGO is not partner on). Projects on this
 * wall already carry the line through their Section 5, so the page leaves those out.
 */
export function uniContributionRecord(item: Loose, university: string, viewer: UniWallViewer = "university"): UniImpactRecord {
    const id = str(item.id);
    const card = rec(item.card);
    const unit = str(item.unit);
    const type = str(item.resource_type);
    const cash = uniIsCash(unit, type);
    const amount = str(item.amount);
    const amountN = num(amount);
    const value = num(item.value_pkr);
    const date = uniIsoDay(item.verified_at) || uniIsoDay(item.acknowledged_at);
    const project = str(item.project_title) || "Community Service project";
    const sources = Array.isArray(item.sources) ? item.sources.map(str).filter(Boolean) : [];
    return {
        key: `resources:ack:${id}`,
        kind: "resources",
        id,
        reportId: str(card?.id),
        code: str(item.certificate_code) || id.slice(0, 8).toUpperCase(),
        title: str(item.purpose) || (type ? `${type} for ${project}` : `Contribution to ${project}`),
        department:
            viewer === "ngo"
                ? clean(card?.university) || NO_UNIVERSITY
                : clean(card?.student_programme) || clean(card?.department) || NO_DEPARTMENT,
        university: clean(card?.university),
        programme: clean(card?.department),
        faculty: clean(card?.faculty_name),
        students: [],
        studentCount: 0,
        partner: str(item.partner_name) || clean(card?.organization_name),
        sdgs: uniSdgList(item.sdg, card?.sdg_goals),
        date,
        semester: uniSemester(date),
        yearOfStudy: "",
        hours: null,
        cii: null,
        category: cash ? "Cash" : "In-kind",
        summary: str(item.purpose),
        resource: {
            source: "institution",
            sourceType: sources.find((s) => !TEAM_SOURCES.includes(s)) || (viewer === "ngo" ? "" : "University / Institution"),
            kind: cash ? "Cash" : "In-kind",
            type,
            amount,
            unit,
            cashPkr: cash && unit.toUpperCase() === "PKR" && amountN != null && amountN > 0 ? amountN : null,
            valuePkr: !cash && value != null && value > 0 ? value : null,
            contributor: str(item.contributor_name) || university || (viewer === "ngo" ? "Your organization" : "University"),
            joint: false,
            purpose: str(item.purpose),
            verification: Array.isArray(item.verification) ? item.verification.map(str).filter(Boolean) : [],
            evidenceTrail: "",
            linkedKey: null,
            linkedCode: str(item.project_code),
            linkedTitle: project,
            projectUrl: str(item.report_verify_url),
            certificateUrl: str(item.certificate_url),
            community: "",
        },
    };
}

/* ─────────────────────────────── Tabs, filters, sort ─────────────────────────────── */

export function inUniTab(r: UniImpactRecord, tab: UniImpactTab): boolean {
    return tab === "overview" || r.kind === tab;
}

export function uniTabCounts(records: UniImpactRecord[]): Record<UniImpactTab, number> {
    return {
        overview: records.length,
        sci: records.filter((r) => r.kind === "sci").length,
        qci: records.filter((r) => r.kind === "qci").length,
        resources: records.filter((r) => r.kind === "resources").length,
    };
}

const sorted = (values: Iterable<string>) => [...new Set(values)].filter(Boolean).sort((a, b) => a.localeCompare(b));

export function uniDepartments(records: UniImpactRecord[], tab: UniImpactTab): string[] {
    return sorted(records.filter((r) => inUniTab(r, tab)).map((r) => r.department));
}

export function uniYears(records: UniImpactRecord[], tab: UniImpactTab): string[] {
    return [...new Set(records.filter((r) => inUniTab(r, tab)).map((r) => r.date.slice(0, 4)))].filter(Boolean).sort().reverse();
}

/** Choices for each select of the Advanced filters dialog, from the open tab's records. */
export function uniFilterOptions(
    records: UniImpactRecord[],
    tab: UniImpactTab,
    viewer: UniWallViewer = "university",
): Record<UniAdvancedKey, { value: string; label: string }[]> {
    const sourceLabel = uniWallCopy(viewer).sourceLabel;
    const list = records.filter((r) => inUniTab(r, tab));
    const plain = (values: Iterable<string>) => sorted(values).map((v) => ({ value: v, label: v }));
    const semesters = [...new Set(list.map((r) => r.semester).filter(Boolean))].sort((a, b) => {
        const [ta, ya] = a.split(" ");
        const [tb, yb] = b.split(" ");
        const order: Record<string, number> = { Spring: 1, Summer: 2, Fall: 3 };
        return Number(yb) - Number(ya) || (order[tb] ?? 0) - (order[ta] ?? 0);
    });
    const sources = (["institution", "student", "external"] as UniResourceSource[]).filter((s) => list.some((r) => r.resource?.source === s));
    return {
        programme: plain(list.map((r) => r.programme)),
        faculty: plain(list.map((r) => r.faculty)),
        student: plain(list.flatMap((r) => [...r.students, ...(r.resource && r.resource.source !== "student" ? [r.resource.contributor] : [])])),
        semester: semesters.map((v) => ({ value: v, label: v })),
        yearOfStudy: plain(list.map((r) => r.yearOfStudy)),
        partner: plain(list.flatMap((r) => [r.partner, ...(r.qci?.partners ?? [])])),
        sdg: Array.from({ length: 17 }, (_, i) => ({ value: String(i + 1), label: `SDG ${i + 1}` })),
        source: sources.map((s) => ({ value: s, label: sourceLabel[s] })),
        resourceKind: (["Cash", "In-kind"] as const).filter((k) => list.some((r) => r.resource?.kind === k)).map((k) => ({ value: k, label: k })),
        from: [],
        to: [],
        minCii: [],
    };
}

/** Active advanced filters, for the chips under the search bar (only those the open tab offers). */
export function uniActiveAdvanced(
    f: UniImpactFilters,
    tab: UniImpactTab,
    viewer: UniWallViewer = "university",
): { key: UniAdvancedKey; label: string; value: string }[] {
    const sourceLabel = uniWallCopy(viewer).sourceLabel;
    return uniAdvancedFiltersFor(tab)
        .filter(({ key }) => f[key])
        .map(({ key, label }) => ({
            key,
            label,
            value: key === "source" ? sourceLabel[f.source as UniResourceSource] || f.source : key === "sdg" ? `SDG ${f.sdg}` : f[key],
        }));
}

function haystack(r: UniImpactRecord): string {
    return [
        r.title,
        r.code,
        r.department,
        r.programme,
        r.faculty,
        r.partner,
        ...r.students,
        ...(r.qci?.partners ?? []),
        r.resource?.contributor ?? "",
        r.resource?.linkedTitle ?? "",
        r.resource?.linkedCode ?? "",
    ]
        .join(" ")
        .toLowerCase();
}

export function filterUniRecords(records: UniImpactRecord[], tab: UniImpactTab, f: UniImpactFilters): UniImpactRecord[] {
    const q = f.q.trim().toLowerCase();
    const offered = new Set(uniAdvancedFiltersFor(tab).map((d) => d.key));
    const on = (k: UniAdvancedKey) => offered.has(k) && !!f[k];
    const min = num(f.minCii);
    return records.filter((r) => {
        if (!inUniTab(r, tab)) return false;
        if (f.department && r.department !== f.department) return false;
        if (f.year && !r.date.startsWith(f.year)) return false;
        if (q && !haystack(r).includes(q)) return false;
        if (on("programme") && r.programme !== f.programme) return false;
        if (on("faculty") && r.faculty !== f.faculty) return false;
        if (on("student") && !r.students.includes(f.student) && r.resource?.contributor !== f.student) return false;
        if (on("semester") && r.semester !== f.semester) return false;
        if (on("yearOfStudy") && r.yearOfStudy !== f.yearOfStudy) return false;
        if (on("partner") && r.partner !== f.partner && !(r.qci?.partners ?? []).includes(f.partner)) return false;
        if (on("sdg") && !r.sdgs.includes(Number(f.sdg))) return false;
        if (on("source") && r.resource?.source !== f.source) return false;
        if (on("resourceKind") && r.resource?.kind !== f.resourceKind) return false;
        if (on("from") && (!r.date || r.date < f.from)) return false;
        if (on("to") && (!r.date || r.date > f.to)) return false;
        if (on("minCii") && min != null && (r.kind !== "sci" || r.cii == null || r.cii < min)) return false;
        return true;
    });
}

const resourceWorth = (r: UniImpactRecord) => (r.resource?.cashPkr ?? 0) + (r.resource?.valuePkr ?? 0);

export function sortUniRecords(records: UniImpactRecord[], sort: UniImpactSort): UniImpactRecord[] {
    const byDate = (a: UniImpactRecord, b: UniImpactRecord) => (b.date || "").localeCompare(a.date || "");
    const tie = (a: UniImpactRecord, b: UniImpactRecord) => byDate(a, b) || a.title.localeCompare(b.title);
    return [...records].sort((a, b) => {
        if (sort === "old") return (a.date || "9999").localeCompare(b.date || "9999") || a.title.localeCompare(b.title);
        if (sort === "cii") return (b.cii ?? -1) - (a.cii ?? -1) || tie(a, b);
        if (sort === "hours") return (b.hours ?? 0) - (a.hours ?? 0) || tie(a, b);
        if (sort === "value") return resourceWorth(b) - resourceWorth(a) || tie(a, b);
        return tie(a, b);
    });
}

/* ─────────────────────────────── Analytics ─────────────────────────────── */

export function uniFormatPkr(n: number): string {
    return `PKR ${Math.round(n).toLocaleString("en-US")}`;
}

function hoursText(h: number): string {
    return `${Number.isInteger(h) ? h : h.toFixed(1)}h`;
}

export type UniMetric = { label: string; value: string; note: string };

/** QCI student totals: the server's distinct count, usable only while every QCI record is in view. */
export type UniQciStudentTotals = { records: number; distinctStudents: number | null };

function qciStudents(qci: UniImpactRecord[], totals: UniQciStudentTotals): { value: number; distinct: boolean } {
    if (totals.distinctStudents != null && qci.length === totals.records) return { value: totals.distinctStudents, distinct: true };
    return { value: qci.reduce((s, r) => s + r.studentCount, 0), distinct: false };
}

/** The tiles for a tab, from the records the filters left (Resources and Overview show eight). */
export function uniImpactMetrics(
    list: UniImpactRecord[],
    tab: UniImpactTab,
    totals: UniQciStudentTotals,
    viewer: UniWallViewer = "university",
): UniMetric[] {
    const own = uniWallCopy(viewer).ownLabel;
    const sci = list.filter((r) => r.kind === "sci");
    const qci = list.filter((r) => r.kind === "qci");
    const res = list.filter((r) => r.kind === "resources");
    const hours = (rows: UniImpactRecord[]) => roundHours(rows.reduce((s, r) => s + (r.hours ?? 0), 0));
    const sciStudents = new Set(sci.flatMap((r) => r.students)).size;
    const sdgs = (rows: UniImpactRecord[]) => new Set(rows.flatMap((r) => r.sdgs)).size;
    const cash = (rows: UniImpactRecord[]) => rows.reduce((s, r) => s + (r.resource?.cashPkr ?? 0), 0);
    const inKind = (rows: UniImpactRecord[]) => rows.reduce((s, r) => s + (r.resource?.valuePkr ?? 0), 0);
    const by = (source: UniResourceSource) => res.filter((r) => r.resource?.source === source);
    if (tab === "sci") {
        const scores = sci.map((r) => r.cii).filter((n): n is number => n != null);
        const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
        return [
            { label: "Verified projects", value: String(sci.length), note: "CIEL PK-published packages" },
            { label: "Verified hours", value: hoursText(hours(sci)), note: "Verified attendance" },
            { label: "Unique students", value: String(sciStudents), note: "Team leads and members" },
            { label: "Average CII", value: avg == null ? "—" : `${avg.toFixed(1)}/100`, note: scores.length ? `${scores.length} scored ${scores.length === 1 ? "project" : "projects"}` : "No published CII yet" },
        ];
    }
    if (tab === "qci") {
        const st = qciStudents(qci, totals);
        return [
            { label: "Verified activities", value: String(qci.length), note: "CIEL PK-approved QCI" },
            { label: "Verified hours", value: hoursText(hours(qci)), note: "Credited participants" },
            st.distinct
                ? { label: "Unique students", value: String(st.value), note: "Distinct, counted by CIEL PK" }
                : { label: "Student credits", value: String(st.value), note: "Per activity; a student can repeat" },
            { label: "SDGs addressed", value: String(sdgs(qci)), note: "Distinct goals" },
        ];
    }
    if (tab === "resources") {
        const valued = res.filter((r) => r.resource?.kind === "In-kind");
        return [
            { label: `${own} cash`, value: uniFormatPkr(cash(by("institution"))), note: "Verified PKR" },
            { label: "Student cash", value: uniFormatPkr(cash(by("student"))), note: "Student teams' own funds" },
            { label: "External cash", value: uniFormatPkr(cash(by("external"))), note: "Partners, donors and sponsors" },
            { label: "Verified contributions", value: String(res.length), note: "Published Section 5 lines" },
            { label: `${own} in-kind (est.)`, value: uniFormatPkr(inKind(by("institution"))), note: "Valued items only" },
            { label: "Student in-kind (est.)", value: uniFormatPkr(inKind(by("student"))), note: "Valued items only" },
            { label: "External in-kind (est.)", value: uniFormatPkr(inKind(by("external"))), note: "Valued items only" },
            { label: "Unvalued in-kind records", value: String(valued.filter((r) => r.resource?.valuePkr == null).length), note: "No PKR estimate given" },
        ];
    }
    const st = qciStudents(qci, totals);
    const partners = new Set(list.filter((r) => r.kind !== "resources").flatMap((r) => [r.partner, ...(r.qci?.partners ?? [])]).filter(Boolean));
    // An NGO is the partner on its own records: count the students' universities instead.
    const universities = new Set(list.filter((r) => r.kind !== "resources" && r.department !== NO_UNIVERSITY).map((r) => r.department));
    return [
        { label: "SCI projects", value: String(sci.length), note: "Published structured packages" },
        { label: "QCI activities", value: String(qci.length), note: "Verified quick activities" },
        { label: "Verified hours", value: hoursText(hours(list)), note: "SCI + QCI participation" },
        { label: "Student participants", value: String(sciStudents + st.value), note: "SCI named + QCI credited (may overlap)" },
        viewer === "ngo"
            ? { label: "Universities", value: String(universities.size), note: "Students' institutions (SCI)" }
            : { label: "Partner organisations", value: String(partners.size), note: "Hosts and partners" },
        { label: "SDGs addressed", value: String(sdgs(list)), note: "Distinct goals" },
        { label: "Cash deployed", value: uniFormatPkr(cash(res)), note: "Verified PKR, every source" },
        { label: "In-kind value (est.)", value: uniFormatPkr(inKind(res)), note: "Valued items only" },
    ];
}

/** The big line of a resource card: "PKR 5,000" for PKR cash, "60 Meals / Packages" for in-kind. */
export function uniResourceAmountText(r: UniResourceDetail): string {
    if (r.cashPkr != null) return uniFormatPkr(r.cashPkr);
    return [r.amount, r.unit].filter(Boolean).join(" ") || r.type || "Contribution";
}

/** The Resource Impact Card for a resource record (null for SCI / QCI). */
export function uniResourceCardData(r: UniImpactRecord, viewer: UniWallViewer = "university"): ResourceImpactCardData | null {
    const res = r.resource;
    if (!res) return null;
    const description = res.purpose || res.type || "Resource";
    const typeLine = [
        res.type && res.type !== description ? res.type : res.kind,
        res.sourceType || uniWallCopy(viewer).sourceLabel[res.source],
        res.joint ? "with the student team" : "",
        res.kind === "In-kind" && res.valuePkr != null ? `est. ${uniFormatPkr(res.valuePkr)}` : "",
    ]
        .filter(Boolean)
        .join(" · ");
    return {
        contributor: res.contributor,
        amount: uniResourceAmountText(res),
        description,
        typeLine,
        project: res.linkedTitle,
        university: r.university || "",
        community: res.community,
        date: r.date,
        reference: r.code,
    };
}

/* ─────────────────────────────── Export, NEW markers ─────────────────────────────── */

function csvCell(value: unknown): string {
    let s = value == null ? "" : String(value);
    // Spreadsheet formula injection: a cell starting with = + - @ is read as a formula.
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
}

export const UNI_CSV_HEADER = [
    "Record ID",
    "Type",
    "Title",
    "Department",
    "Programme",
    "Faculty / supervisor",
    "Students",
    "Student count",
    "Partner",
    "SDGs",
    "Verified date",
    "Semester",
    "Verified hours",
    "CII",
    "Funding source",
    "Contributor",
    "Resource type",
    "Amount",
    "Unit",
    "Cash (PKR)",
    "Estimated value (PKR)",
    "Linked package",
];

export function uniImpactCsv(list: UniImpactRecord[], viewer: UniWallViewer = "university"): string {
    const copy = uniWallCopy(viewer);
    const header = UNI_CSV_HEADER.map((h) => (h === "Department" ? copy.group : h));
    const rows = list.map((r) => [
        r.code,
        UNI_KIND_SHORT[r.kind],
        r.title,
        r.department,
        r.programme,
        r.faculty,
        r.students.join("; "),
        r.studentCount || "",
        r.partner,
        r.sdgs.map((n) => `SDG ${n}`).join(" + "),
        r.date,
        r.semester,
        r.hours ?? "",
        r.cii ?? "",
        r.resource ? copy.sourceLabel[r.resource.source] : "",
        r.resource?.contributor ?? "",
        r.resource ? [r.resource.kind, r.resource.type].filter(Boolean).join(" · ") : "",
        r.resource?.amount ?? "",
        r.resource?.unit ?? "",
        r.resource?.cashPkr ?? "",
        r.resource?.valuePkr ?? "",
        r.resource ? r.resource.linkedCode || r.resource.linkedTitle : "",
    ]);
    return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}

/**
 * "New since your last visit": keys not in the stored list. The first visit (nothing stored) starts the
 * list, so nothing is flagged until a record actually arrives. A report's resources arrive with it: they
 * are new only when that report is.
 */
export function unseenUniKeys(records: UniImpactRecord[], seen: string[] | null): string[] {
    if (!seen) return [];
    const known = new Set(seen);
    const isKnown = (r: UniImpactRecord) => known.has(r.key) || (r.resource?.linkedKey != null && known.has(r.resource.linkedKey));
    return records.filter((r) => !isKnown(r)).map((r) => r.key);
}
