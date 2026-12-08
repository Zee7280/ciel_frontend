/**
 * The official Impact Summary report (Download PDF on the admin Impact summary page): pure helpers
 * that turn the live admin summary into the report's tables, so the page and the tests agree.
 */

export type ReportInKindRow = {
    type: string;
    unit: string;
    quantity: number;
    entries: number;
    projects: number;
    items?: string[];
};
export type ReportActivityRow = { activity: string; projects: number; hours: number; peopleServed: number };
export type ReportFacultyRow = {
    faculty: string;
    students: number;
    projects: number;
    hours: number;
    peopleServed: number;
    programmes: { name: string; students: number }[];
};

export type InKindCategory = {
    category: string;
    /** "PKR 131,493 value", "5,189 units", "100 items*" … */
    parts: string[];
    entries: number;
    valuePkr: number;
    /** A few of the students' notes on what was given, shortest (most name-like) first. */
    examples: string[];
};

const nf = new Intl.NumberFormat("en-PK");
const num = (v: number) => nf.format(Math.round(v * 100) / 100);

export function isPkrUnit(unit: string): boolean {
    return /^(?:pkr|rs\.?|rupees?)$/i.test(unit.trim());
}

/** No real unit given: blank, "Other (Specify)", "Number (#)", "Nos" — shown as a plain count. */
export function isCountUnit(unit: string): boolean {
    return /^(?:|[—-]|other\b.*|number\b.*|#|nos?\.?|count|quantity)$/i.test(unit.trim());
}

const OTHER_CATEGORY = /^other\b/i;

/** "Hours" → "hours", "Kg" → "kg"; longer typed units stay as written. */
function unitLabel(unit: string): string {
    const u = unit.trim();
    return /^[A-Z][a-z]+$/.test(u) || /^[A-Z][a-z]*$/.test(u) ? u.toLowerCase() : u;
}

/**
 * Non-cash resources one line per category: the quantities in each unit, rupee values marked
 * "value", unit-less counts as "items*", and up to `exampleCount` of the students' notes.
 */
export function inKindByCategory(
    rows: ReportInKindRow[],
    exampleCount = 3,
): { categories: InKindCategory[]; totalEntries: number; totalValuePkr: number; hasCountOnly: boolean } {
    const byCategory = new Map<string, { rows: ReportInKindRow[] }>();
    for (const r of rows) {
        const label = OTHER_CATEGORY.test(r.type.trim()) ? "Other (as specified by students)" : r.type.trim() || "Other";
        byCategory.set(label, { rows: [...(byCategory.get(label)?.rows ?? []), r] });
    }
    let hasCountOnly = false;
    const categories: InKindCategory[] = [...byCategory].map(([category, { rows: rs }]) => {
        let valuePkr = 0;
        let count = 0;
        const units = new Map<string, number>();
        for (const r of rs) {
            if (r.quantity <= 0) continue;
            if (isPkrUnit(r.unit)) valuePkr += r.quantity;
            else if (isCountUnit(r.unit)) count += r.quantity;
            else {
                const key = unitLabel(r.unit);
                units.set(key, (units.get(key) ?? 0) + r.quantity);
            }
        }
        const parts: string[] = [];
        if (valuePkr > 0) parts.push(`PKR ${num(valuePkr)} value`);
        for (const [unit, q] of [...units].sort((a, b) => b[1] - a[1])) parts.push(`${num(q)} ${unit}`);
        if (count > 0) {
            parts.push(`${num(count)} items*`);
            hasCountOnly = true;
        }
        if (!parts.length) parts.push("Not quantified");
        const seen = new Set<string>();
        const examples = rs
            .flatMap((r) => r.items ?? [])
            .map((x) => x.trim().replace(/[.;,:]+$/, ""))
            .filter((x) => {
                const k = x.toLowerCase();
                if (!x.trim() || seen.has(k)) return false;
                seen.add(k);
                return true;
            })
            .sort((a, b) => a.length - b.length)
            .slice(0, exampleCount);
        return { category, parts, entries: rs.reduce((a, r) => a + r.entries, 0), valuePkr, examples };
    });
    categories.sort(
        (a, b) =>
            Number(OTHER_CATEGORY.test(a.category)) - Number(OTHER_CATEGORY.test(b.category)) ||
            b.entries - a.entries ||
            a.category.localeCompare(b.category),
    );
    return {
        categories,
        totalEntries: categories.reduce((a, c) => a + c.entries, 0),
        totalValuePkr: categories.reduce((a, c) => a + c.valuePkr, 0),
        hasCountOnly,
    };
}

const UNCATEGORISED = /^(?:other|not specified|uncategori[sz]ed)?$/i;

/** The report's activity table: the top `top` named kinds, the other names, and the uncategorised count. */
export function activitiesForReport(rows: ReportActivityRow[], top = 10) {
    const named = rows.filter((a) => !UNCATEGORISED.test(a.activity.trim()));
    const uncategorisedProjects = rows
        .filter((a) => UNCATEGORISED.test(a.activity.trim()))
        .reduce((s, a) => s + a.projects, 0);
    return {
        kinds: named.length,
        top: named.slice(0, top),
        others: named.slice(top).map((a) => a.activity),
        uncategorisedProjects,
    };
}

/** "7 December 2026" in Pakistan time. */
export function reportDate(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Karachi" }).format(d);
}

/**
 * File name the browser offers when saving: "CIEL-PK-Impact-Summary-7-Dec-2026", or with a faculty
 * "CIEL-PK-Impact-Summary-Computer-Information-Technology-7-Dec-2026".
 */
export function reportFileName(iso: string, faculty?: string | null): string {
    const slug = String(faculty ?? "")
        .replace(/[^A-Za-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    const base = `CIEL-PK-Impact-Summary${slug ? `-${slug}` : ""}`;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return base;
    const parts = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Karachi" })
        .format(d)
        .replace(/\./g, "")
        .split(" ");
    return `${base}-${parts.join("-")}`;
}

/** "Computer Science (12), Software Engineering (3) +2 more" — the largest programmes in a faculty. */
export function programmesLine(programmes: ReadonlyArray<{ name: string; students: number }>, max = 4): string {
    const shown = programmes.slice(0, max).map((p) => `${p.name} (${num(p.students)})`);
    const more = programmes.length - shown.length;
    return shown.join(", ") + (more > 0 ? ` +${more} more` : "");
}

/** Faculties with recorded work, and whether any work is not linked to a programme. */
export function facultiesForReport(rows: ReadonlyArray<ReportFacultyRow> | null | undefined) {
    const all = [...(rows ?? [])];
    const unassigned = all.filter((r) => r.faculty === "Not specified");
    return {
        rows: all,
        named: all.filter((r) => r.faculty !== "Not specified" && r.faculty !== "Other programmes").length,
        unassignedHours: unassigned.reduce((a, r) => a + r.hours, 0),
        totalHours: all.reduce((a, r) => a + r.hours, 0),
    };
}
