/**
 * Filters, sort, summary and PDF query for a My Impact Wall deck (Community Service award cards).
 * Pure module (type-only import), so node:test can load it directly.
 */
import type { CommunityAwardCard } from "./communityAwardModel";

export type ImpactWallSort = "default" | "newest" | "oldest" | "cii" | "hours" | "title";

export type ImpactWallFilters = {
    q: string;
    /** Programme on the report (card.department). */
    programme: string;
    university: string;
    /** Faculty supervisor named on the report. */
    faculty: string;
    year: string;
    /** "YYYY-MM" inclusive bounds on the report date. */
    from: string;
    to: string;
    sdg: string;
    level: string;
    partner: string;
    /** Year of study (card.semester). */
    studyYear: string;
    minCii: string;
    sort: ImpactWallSort;
};

export const EMPTY_IMPACT_WALL_FILTERS: ImpactWallFilters = {
    q: "",
    programme: "",
    university: "",
    faculty: "",
    year: "",
    from: "",
    to: "",
    sdg: "",
    level: "",
    partner: "",
    studyYear: "",
    minCii: "",
    sort: "default",
};

const SORTS: ImpactWallSort[] = ["default", "newest", "oldest", "cii", "hours", "title"];
const FILTER_KEYS = ["q", "programme", "university", "faculty", "year", "from", "to", "sdg", "level", "partner", "studyYear", "minCii"] as const;

/** A card value that means "not recorded". */
function known(value: unknown): string {
    const s = typeof value === "string" || typeof value === "number" ? String(value).replace(/\s+/g, " ").trim() : "";
    return s === "—" || s === "-" || /^n\/?a$/i.test(s) ? "" : s;
}

export function cardSdgGoals(card: Pick<CommunityAwardCard, "sdg" | "sdg_goals">): number[] {
    const goals = Array.isArray(card.sdg_goals) ? card.sdg_goals.filter((n) => Number.isInteger(n) && n >= 1 && n <= 17) : [];
    if (goals.length) return Array.from(new Set(goals));
    const m = String(card.sdg ?? "").match(/\d{1,2}/);
    const n = m ? Number(m[0]) : 0;
    return n >= 1 && n <= 17 ? [n] : [];
}

export function cardLevel(card: Pick<CommunityAwardCard, "level">): string {
    return known(card.level) || "Verified";
}

export function cardCii(card: Pick<CommunityAwardCard, "cii">): number | null {
    const n = Number(card.cii);
    return card.cii != null && Number.isFinite(n) ? n : null;
}

/** Faculty supervisor on the card ("" for the "Faculty" placeholder). */
export function cardFaculty(card: Pick<CommunityAwardCard, "faculty_name">): string {
    const name = known(card.faculty_name);
    return name.toLowerCase() === "faculty" ? "" : name;
}

/** Partner / NGO decks carry no CII (stripped server-side): hide CII and level controls there. */
export function impactWallHasCii(cards: readonly CommunityAwardCard[]): boolean {
    return cards.some((c) => cardCii(c) != null);
}

export function isImpactWallFilterActive(f: ImpactWallFilters): boolean {
    return FILTER_KEYS.some((k) => Boolean(f[k].trim()));
}

export function filterImpactCards(cards: readonly CommunityAwardCard[], f: ImpactWallFilters): CommunityAwardCard[] {
    const q = f.q.trim().toLowerCase();
    const sdg = Number(f.sdg);
    const minCii = f.minCii.trim() ? Number(f.minCii) : null;
    return cards.filter((c) => {
        if (q) {
            const hay = [c.project_title, c.student_name, c.organization_name, c.university, c.department, c.faculty_name]
                .map((v) => String(v ?? "").toLowerCase())
                .join(" ");
            if (!hay.includes(q)) return false;
        }
        if (f.programme && known(c.department) !== f.programme) return false;
        if (f.university && known(c.university) !== f.university) return false;
        if (f.faculty && cardFaculty(c) !== f.faculty) return false;
        if (f.year && known(c.year) !== f.year) return false;
        if (f.studyYear && known(c.semester) !== f.studyYear) return false;
        if (f.partner && known(c.organization_name) !== f.partner) return false;
        if (f.level && cardLevel(c) !== f.level) return false;
        if (f.sdg && !cardSdgGoals(c).includes(sdg)) return false;
        const month = known(c.month);
        if (f.from && (!month || month < f.from)) return false;
        if (f.to && (!month || month > f.to)) return false;
        if (minCii != null && Number.isFinite(minCii)) {
            const cii = cardCii(c);
            if (cii == null || cii < minCii) return false;
        }
        return true;
    });
}

export function sortImpactCards(cards: readonly CommunityAwardCard[], sort: ImpactWallSort): CommunityAwardCard[] {
    const list = [...cards];
    const when = (c: CommunityAwardCard) => known(c.month) || known(c.year);
    switch (sort) {
        case "newest":
            return list.sort((a, b) => when(b).localeCompare(when(a)));
        case "oldest":
            return list.sort((a, b) => when(a).localeCompare(when(b)));
        case "cii":
            return list.sort((a, b) => (cardCii(b) ?? -1) - (cardCii(a) ?? -1));
        case "hours":
            return list.sort((a, b) => (Number(b.hours) || 0) - (Number(a.hours) || 0));
        case "title":
            return list.sort((a, b) => String(a.project_title).localeCompare(String(b.project_title)));
        default:
            return list;
    }
}

export function applyImpactWallFilters(cards: readonly CommunityAwardCard[], f: ImpactWallFilters): CommunityAwardCard[] {
    return sortImpactCards(filterImpactCards(cards, f), f.sort);
}

function distinctSorted(values: string[]): string[] {
    return Array.from(new Set(values.filter(Boolean))).sort((a, b) => a.localeCompare(b));
}

export type ImpactWallOptions = {
    programmes: string[];
    universities: string[];
    faculties: string[];
    years: string[];
    months: string[];
    studyYears: string[];
    partners: string[];
    levels: string[];
    sdgs: number[];
};

/** Choices for each filter, taken from the deck itself (never an empty or "—" option). */
export function impactWallOptions(cards: readonly CommunityAwardCard[]): ImpactWallOptions {
    return {
        programmes: distinctSorted(cards.map((c) => known(c.department))),
        universities: distinctSorted(cards.map((c) => known(c.university))),
        faculties: distinctSorted(cards.map(cardFaculty)),
        years: distinctSorted(cards.map((c) => known(c.year))).reverse(),
        months: distinctSorted(cards.map((c) => known(c.month))),
        studyYears: distinctSorted(cards.map((c) => known(c.semester))),
        partners: distinctSorted(cards.map((c) => known(c.organization_name))),
        levels: distinctSorted(cards.map(cardLevel)),
        sdgs: Array.from(new Set(cards.flatMap(cardSdgGoals))).sort((a, b) => a - b),
    };
}

export type ImpactWallSummary = {
    projects: number;
    hours: number;
    students: number;
    partners: number;
    sdgs: number[];
    avgCii: number | null;
    topCii: number | null;
    levels: Array<{ level: string; count: number }>;
    programmes: Array<{ programme: string; projects: number; hours: number }>;
    universities: Array<{ university: string; projects: number; hours: number }>;
    bySdg: Array<{ sdg: number; projects: number }>;
};

export function impactWallSummary(cards: readonly CommunityAwardCard[]): ImpactWallSummary {
    const ciis = cards.map(cardCii).filter((n): n is number => n != null);
    const levelCount = new Map<string, number>();
    const programme = new Map<string, { projects: number; hours: number }>();
    const sdgCount = new Map<number, number>();
    const university = new Map<string, { projects: number; hours: number }>();
    for (const c of cards) {
        const u = known(c.university) || "Not recorded";
        const urow = university.get(u) ?? { projects: 0, hours: 0 };
        urow.projects += 1;
        urow.hours += Number(c.hours) || 0;
        university.set(u, urow);
        levelCount.set(cardLevel(c), (levelCount.get(cardLevel(c)) ?? 0) + 1);
        const p = known(c.department) || "Not recorded";
        const row = programme.get(p) ?? { projects: 0, hours: 0 };
        row.projects += 1;
        row.hours += Number(c.hours) || 0;
        programme.set(p, row);
        for (const g of cardSdgGoals(c)) sdgCount.set(g, (sdgCount.get(g) ?? 0) + 1);
    }
    return {
        projects: cards.length,
        hours: Math.round(cards.reduce((s, c) => s + (Number(c.hours) || 0), 0)),
        students: cards.reduce((s, c) => s + Math.max(1, Number(c.teamSize) || 1), 0),
        partners: new Set(cards.map((c) => known(c.organization_name).toLowerCase()).filter(Boolean)).size,
        sdgs: Array.from(sdgCount.keys()).sort((a, b) => a - b),
        avgCii: ciis.length ? Math.round(ciis.reduce((a, b) => a + b, 0) / ciis.length) : null,
        topCii: ciis.length ? Math.max(...ciis) : null,
        levels: Array.from(levelCount, ([level, count]) => ({ level, count })).sort((a, b) => b.count - a.count),
        programmes: Array.from(programme, ([name, v]) => ({ programme: name, ...v })).sort((a, b) => b.projects - a.projects || b.hours - a.hours),
        universities: Array.from(university, ([name, v]) => ({ university: name, ...v })).sort(
            (a, b) => b.projects - a.projects || b.hours - a.hours,
        ),
        bySdg: Array.from(sdgCount, ([sdg, projects]) => ({ sdg, projects })).sort((a, b) => b.projects - a.projects || a.sdg - b.sdg),
    };
}

/** "2026-03" → "Mar 2026". */
export function monthLabel(month: string): string {
    const m = month.match(/^(\d{4})-(\d{2})$/);
    if (!m) return month;
    const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${names[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
}

/** Human list of the filters in force, for the report header ("All verified records" when none). */
export function impactWallFilterLabels(f: ImpactWallFilters): string[] {
    const out: string[] = [];
    if (f.q.trim()) out.push(`Search: “${f.q.trim()}”`);
    if (f.university) out.push(`University: ${f.university}`);
    if (f.faculty) out.push(`Faculty supervisor: ${f.faculty}`);
    if (f.programme) out.push(`Programme: ${f.programme}`);
    if (f.year) out.push(`Year: ${f.year}`);
    if (f.from || f.to) out.push(`Period: ${f.from ? monthLabel(f.from) : "start"} – ${f.to ? monthLabel(f.to) : "today"}`);
    if (f.studyYear) out.push(`Year of study: ${f.studyYear}`);
    if (f.sdg) out.push(`SDG ${f.sdg}`);
    if (f.level) out.push(`Level: ${f.level}`);
    if (f.minCii.trim()) out.push(`CII ≥ ${f.minCii.trim()}`);
    if (f.partner) out.push(`Partner: ${f.partner}`);
    return out;
}

export function impactWallFiltersToQuery(f: ImpactWallFilters): string {
    const q = new URLSearchParams();
    for (const k of FILTER_KEYS) if (f[k].trim()) q.set(k, f[k].trim());
    if (f.sort !== "default") q.set("sort", f.sort);
    return q.toString();
}

export function impactWallFiltersFromQuery(search: string | URLSearchParams): ImpactWallFilters {
    const q = typeof search === "string" ? new URLSearchParams(search) : search;
    const f: ImpactWallFilters = { ...EMPTY_IMPACT_WALL_FILTERS };
    for (const k of FILTER_KEYS) f[k] = (q.get(k) ?? "").trim();
    const sort = (q.get("sort") ?? "") as ImpactWallSort;
    f.sort = SORTS.includes(sort) ? sort : "default";
    return f;
}
