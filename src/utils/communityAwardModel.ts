import { displayOrganizationName } from "@/utils/displayOrganizationName";

/** PKR value of one verified volunteer hour in the Community Dividend formula — must match
 * ciel_backend's DIVIDEND_HOURLY_RATE_PKR (platform-stats.ledger.util.ts) exactly. A prior drift
 * (this file hardcoded 500/hr while the backend used 192/hr) showed a different dividend figure
 * for the same hours depending on which dashboard you were on — every dividend display in this
 * app must import this constant rather than hardcoding its own rate. */
export const DIVIDEND_HOURLY_RATE_PKR = 192.31;

export const COMMUNITY_AWARD_CRITERIA = [
    { key: "cii", max: 40, title: "Composite Impact Index (CII v8.2)", note: "the full 10-section AI evaluation — depth, honesty, verification compounded" },
    { key: "quality", max: 20, title: "Quality & depth of execution", note: "was the work done well, repeatedly, with skill — judged on its own pathway" },
    { key: "evidence", max: 15, title: "Evidence integrity", note: "every attached JPEG re-verified against the claims at ranking time" },
    { key: "outcome", max: 15, title: "Measured community outcome", note: "baseline → endline change in the community, honestly counted" },
    { key: "sustain", max: 10, title: "Sustainability & partnership", note: "does the work outlive the semester; is the partner still engaged" },
] as const;

export const AWARD_PHRASE: Record<number, [string, string, string]> = {
    0: ["the Composite Impact Index is elite — section depth, verification and honesty all compound", "a strong CII with minor section gaps", "the CII reveals thin sections"],
    1: ["execution depth a professional NGO would sign off on", "solid execution with room to deepen", "execution stayed at surface level"],
    2: ["every JPEG re-verified — the work is watchable, not just claimed", "most evidence verified; minor gaps", "evidence coverage is patchy"],
    3: ["the community change is measured, baseline to endline, and survives questioning", "real outcomes, partly qualitative", "outcomes asserted more than measured"],
    4: ["handover secured — the work outlives the semester", "continuity likely but not yet locked", "no plan beyond the last visit"],
};

export type CommunityAwardKind = "fac" | "par" | "uni" | "ciel";

/** Automatic score-band standing grade shown on every approved record regardless of ranking —
 * distinct from awardBadges below, which only appear when a record is explicitly picked as a
 * top-N award winner. Mirrors ciel_backend's communityServiceLevel() exactly — trust the backend
 * value, never recompute here. */
export type CommunityServiceLevel = "Transformative" | "Distinguished" | "Strong" | "Developing";

export const COMMUNITY_LEVEL_CLASS: Record<CommunityServiceLevel, string> = {
    Transformative: "bg-[linear-gradient(135deg,#4c1d95,#8b5cf6)] text-white",
    Distinguished: "bg-ciel-green-soft text-ciel-green-deep",
    Strong: "bg-ciel-purple-soft text-ciel-purple",
    Developing: "bg-ciel-page text-ciel-text-soft",
};

export const COMMUNITY_LEVEL_LABEL: Record<CommunityServiceLevel, string> = {
    Transformative: "🌟 Transformative",
    Distinguished: "🏅 Distinguished",
    Strong: "✅ Strong",
    Developing: "🌱 Developing & below",
};

export type CommunityAwardBadge = {
    kind: CommunityAwardKind;
    label: string;
    rank: number;
    of: number;
    score: number;
    scope: string;
    at: string;
    by?: string;
};

export type CommunityAwardCard = {
    id: string;
    studentId?: string;
    student_name: string;
    project_title: string;
    organization_name: string;
    university: string;
    department: string;
    faculty_name: string;
    /** The instructor's department (from their CIEL PK account); null when unknown. */
    faculty_department?: string | null;
    /** The student's department (team lead's degree, else the account's department). */
    student_department?: string | null;
    hours: number;
    sdg: string;
    /** Every SDG on the report (its own mapping + the opportunity's), primary first. */
    sdg_goals?: number[];
    evidenceCount: number;
    story: string;
    change: string;
    semester: string;
    year: string;
    month: string;
    teamSize: number;
    faculty_status: string;
    status: string;
    cii: number | null;
    pts: number[];
    total: number;
    level?: CommunityServiceLevel;
    awardBadges?: CommunityAwardBadge[];
    awardBadgeHistory?: CommunityAwardBadge[];
    impact_verify_url?: string | null;
    /** Rankings published from the Ranking Studio that include this project (each with its own label,
     * filters, position and date). Additive: absent when nothing has been published. */
    studioRankings?: Array<{
        publicationId: string;
        name: string;
        lensTitle: string;
        groupBy: string;
        label: string;
        rank: number;
        of: number;
        revision: number;
        publishedAt: string;
        movement: "up" | "down" | "same" | "new" | "cohort";
        previousRank: number | null;
    }>;
    /** Published NPE ranking standing. Does not replace CII or RUBERIX total. */
    npeStanding?: {
        snapshotId: string;
        scope: string;
        excellenceScore: number;
        nationalRank: number | null;
        universityRank: number | null;
        publishedAt: string;
    };
};

export function awardPartnerLabel(name?: string | null): string {
    return displayOrganizationName(name) || "Partner";
}

export function awardTier(ratio: number) {
    return ratio >= 0.85 ? 0 : ratio >= 0.62 ? 1 : 2;
}

export function awardTopN(kind: CommunityAwardKind) {
    return kind === "par" || kind === "fac" ? 1 : 3;
}

export function whyThisCommunityRank(card: CommunityAwardCard, i: number, arr: CommunityAwardCard[], avg: number) {
    const pts = Array.isArray(card.pts) ? card.pts : [];
    if (pts.length < COMMUNITY_AWARD_CRITERIA.length) {
        return `Why #${i + 1} of ${arr.length}: scored ${card.total}/100 against a cohort average of ${avg}.`;
    }
    const ratios = pts.map((p, j) => p / COMMUNITY_AWARD_CRITERIA[j].max);
    const order = ratios.map((r, j) => [r, j] as const).sort((a, b) => b[0] - a[0]);
    const t1 = order[0][1];
    const t2 = order[1][1];
    const wk = order[order.length - 1][1];
    const parts = [
        `Why #${i + 1} of ${arr.length}: ${AWARD_PHRASE[t1][awardTier(ratios[t1])]} (${card.pts[t1]}/${COMMUNITY_AWARD_CRITERIA[t1].max}), reinforced by ${COMMUNITY_AWARD_CRITERIA[t2].title.toLowerCase()}: ${AWARD_PHRASE[t2][awardTier(ratios[t2])]}.`,
        card.change ? `The community record: ${card.change} — over ${card.hours} verified hours with ${awardPartnerLabel(card.organization_name)}.` : `${card.hours} verified hours with ${awardPartnerLabel(card.organization_name)}.`,
        `Against the cohort: ${card.total - avg >= 0 ? "+" : ""}${card.total - avg} vs the scoped average of ${avg}.`,
        `What holds it at #${i + 1}: ${AWARD_PHRASE[wk][awardTier(ratios[wk])]}.`,
    ];
    return parts.join(" ");
}

export const BADGE_CLASS: Record<CommunityAwardKind, string> = {
    uni: "bg-[linear-gradient(135deg,#0e5f63,#0891b2)]",
    par: "bg-[linear-gradient(135deg,#b45309,#f59e0b)]",
    ciel: "bg-[linear-gradient(135deg,#4c1d95,#8b5cf6)]",
    fac: "bg-[linear-gradient(135deg,#065f46,#10b981)]",
};

export const BADGE_ICON: Record<CommunityAwardKind, string> = { uni: "🏛️", par: "🤝", ciel: "🌍", fac: "🧑‍🏫" };

export function awardBadgeKey(badge: Pick<CommunityAwardBadge, "kind" | "scope">): string {
    return `${badge.kind}|${badge.scope}`;
}

export type RankingTrendInsight = {
    currentRank: number;
    of: number;
    bestRank: number;
    trend: number | null;
    last6: number[];
};

/** Current / best / trend / last-6 ranks for one cohort (kind+scope) from award history. */
export function rankingTrendInsight(
    history: CommunityAwardBadge[] | undefined,
    badge: CommunityAwardBadge,
): RankingTrendInsight {
    const hist = (history || [])
        .filter((h) => awardBadgeKey(h) === awardBadgeKey(badge))
        .slice()
        .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
    const series = hist.length ? hist : [badge];
    const last6 = series.slice(-6).map((h) => h.rank);
    const idx = hist.findIndex((h) => h.at === badge.at && h.rank === badge.rank);
    const prev = idx > 0 ? hist[idx - 1] : hist.length >= 2 ? hist[hist.length - 2] : null;
    const trend = prev ? prev.rank - badge.rank : hist.length >= 2 ? hist[hist.length - 2].rank - badge.rank : null;
    const bestRank = Math.min(...series.map((h) => h.rank));
    return {
        currentRank: badge.rank,
        of: badge.of,
        bestRank,
        trend,
        last6,
    };
}

export function reportRowToAwardCard(row: {
    id: string;
    student_name: string;
    project_title: string;
    organization_name?: string;
    faculty_status?: string;
    status?: string;
    hours?: number;
}): CommunityAwardCard {
    return {
        id: row.id,
        student_name: row.student_name || "Student",
        project_title: row.project_title || "Community service",
        organization_name: awardPartnerLabel(row.organization_name),
        university: "—",
        department: "—",
        faculty_name: "Faculty",
        hours: row.hours || 0,
        sdg: "—",
        evidenceCount: 0,
        story: "",
        change: "",
        semester: "—",
        year: "",
        month: "",
        teamSize: 1,
        faculty_status: row.faculty_status || "pending",
        status: row.status || "submitted",
        cii: null,
        pts: [],
        total: 0,
    };
}

export type CommunityPipelineRow = {
    id: string;
    student_name: string;
    project_title: string;
    organization_name?: string;
    faculty_status?: string;
    status?: string;
    partner_status?: string;
    admin_status?: string;
    hours?: number;
    /** Draft progress (backend report-progress util). is_submitted === false → still being written. */
    is_submitted?: boolean;
    progress_pct?: number;
    sections_complete?: number;
    sections_total?: number;
    /** Projects filters + WhatsApp reminder (newer backends). */
    student_programme?: string | null;
    student_faculty?: string | null;
    started_at?: string | null;
    last_activity_at?: string;
    /** CIEL PK admin rows only: wa.me digits for the student. */
    student_whatsapp?: string | null;
    report_submitted_at?: string;
    required_hours?: number;
};

function pickStr(item: Record<string, unknown>, ...keys: string[]): string | undefined {
    for (const key of keys) {
        const value = item[key];
        if (typeof value === "string" && value.trim()) return value;
    }
    return undefined;
}

export function mapCommunityPipelineRow(item: Record<string, unknown>): CommunityPipelineRow | null {
    const id = String(item.id || item.report_id || "");
    if (!id) return null;
    const metrics =
        item.metrics && typeof item.metrics === "object"
            ? (item.metrics as Record<string, unknown>)
            : item.section1 && typeof item.section1 === "object"
              ? ((item.section1 as { metrics?: Record<string, unknown> }).metrics ?? {})
              : {};
    const student = item.student && typeof item.student === "object" ? (item.student as Record<string, unknown>) : {};
    const opportunity =
        item.opportunity && typeof item.opportunity === "object" ? (item.opportunity as Record<string, unknown>) : {};
    // The server's `hours` already follows the shown-hours rule; a stored metric never lowers it.
    const hoursRaw = metrics.total_verified_hours ?? metrics.total_hours ?? item.hours;
    const hours = Math.max(Number(item.hours) || 0, typeof hoursRaw === "number" ? hoursRaw : Number(hoursRaw || 0));
    return {
        id,
        student_name: pickStr(item, "student_name", "studentName") || pickStr(student, "name") || "Student",
        project_title:
            pickStr(item, "project_title", "projectTitle") || pickStr(opportunity, "title") || "Report",
        organization_name: pickStr(item, "organization_name", "organizationName"),
        faculty_status: pickStr(item, "faculty_status", "facultyStatus"),
        status: pickStr(item, "status"),
        partner_status: pickStr(item, "partner_status", "partnerStatus"),
        admin_status: pickStr(item, "admin_status", "adminStatus"),
        hours: Number.isFinite(hours) ? hours : 0,
        is_submitted: typeof item.is_submitted === "boolean" ? item.is_submitted : undefined,
        progress_pct: typeof item.progress_pct === "number" ? item.progress_pct : undefined,
        sections_complete: typeof item.sections_complete === "number" ? item.sections_complete : undefined,
        sections_total: typeof item.sections_total === "number" ? item.sections_total : undefined,
        student_programme: pickStr(item, "student_programme") ?? null,
        student_faculty: pickStr(item, "student_faculty") ?? null,
        started_at: pickStr(item, "started_at", "created_at", "createdAt") ?? null,
        last_activity_at: pickStr(item, "last_activity_at", "last_edited_at", "updated_at", "updatedAt"),
        student_whatsapp: pickStr(item, "student_whatsapp") ?? null,
        report_submitted_at: pickStr(item, "report_submitted_at"),
        required_hours: typeof item.required_hours === "number" ? item.required_hours : undefined,
    };
}

export function mergeCommunityLiveDeck(
    cards: CommunityAwardCard[],
    liveRows: CommunityPipelineRow[],
    isLive: (row: CommunityPipelineRow | CommunityAwardCard) => boolean,
): CommunityAwardCard[] {
    const liveIds = new Set(liveRows.map((r) => r.id));
    const byId = new Map<string, CommunityAwardCard>();
    for (const card of cards) {
        if (liveIds.has(card.id) || isLive(card)) byId.set(card.id, card);
    }
    for (const row of liveRows) {
        if (!byId.has(row.id)) byId.set(row.id, reportRowToAwardCard(row));
    }
    return Array.from(byId.values());
}

/** "SDG 12, 11, 13" — every SDG on an award card; falls back to the primary-only `sdg` text. */
export function awardCardSdgLine(card: Pick<CommunityAwardCard, "sdg" | "sdg_goals">): string {
    const goals = Array.isArray(card.sdg_goals)
        ? card.sdg_goals.filter((n) => Number.isInteger(n) && n >= 1 && n <= 17)
        : [];
    if (goals.length) return `SDG ${goals.join(", ")}`;
    return card.sdg?.trim() || "—";
}
