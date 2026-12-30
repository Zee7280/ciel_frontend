/**
 * SDG linking shared by every stakeholder view (student, faculty, university, NGO / partner, admin)
 * and the public goal pages. No imports, so `npm test` can load it directly (tests/sdgLinking.test.mjs).
 *
 * Counting rule — the same as ciel_backend's public ledger (platform-stats.service.ts): a record
 * counts once under EVERY goal it is tagged to, with its full hours. A goal's hours are therefore
 * "hours on records tagged to this goal", and the goals' hours added together can exceed the total.
 */

export const SDG_COUNT = 17;

/** The public page of a goal: /sdgs/4. */
export function sdgHref(goal: number): string {
    return `/sdgs/${goal}`;
}

/** A goal number 1–17 from 4, "4", "SDG 4", "sdg-04", "Goal 4: Quality Education"; null otherwise. */
export function parseSdgNumber(value: unknown): number | null {
    if (typeof value === "number") return Number.isInteger(value) && value >= 1 && value <= SDG_COUNT ? value : null;
    if (typeof value !== "string") return null;
    const m = value.trim().match(/^(?:(?:un\s*)?sdg|goal)?\s*[-_#:]?\s*0*(\d{1,2})(?!\d)/i);
    if (!m) return null;
    const n = Number(m[1]);
    return n >= 1 && n <= SDG_COUNT ? n : null;
}

/** Distinct valid goal numbers, ascending, from any mix of numbers and labels. */
export function sdgNumbers(values: ReadonlyArray<unknown> | null | undefined): number[] {
    const out = new Set<number>();
    for (const v of values ?? []) {
        const n = parseSdgNumber(v);
        if (n) out.add(n);
    }
    return [...out].sort((a, b) => a - b);
}

/** Distinct valid goal numbers in the order given (a record's primary goal first stays first). */
export function sdgNumbersInOrder(values: ReadonlyArray<unknown> | null | undefined): number[] {
    const out: number[] = [];
    for (const v of values ?? []) {
        const n = parseSdgNumber(v);
        if (n && !out.includes(n)) out.push(n);
    }
    return out;
}

export type SdgContributionInput = {
    sdgs: ReadonlyArray<unknown>;
    hours?: number | null;
    /** Optional record kind ("sci", "qci", "resources", "community", …) for the per-goal breakdown. */
    kind?: string | null;
};

export type SdgContributionRow = {
    goal: number;
    /** Records tagged to this goal (each record once, however it spells the goal). */
    records: number;
    /** Full hours of those records, to one decimal place. */
    hours: number;
    /** Records per kind, when the inputs carry one. */
    kinds: Record<string, number>;
    /** People reached, only when the source supplies it per goal (admin / public ledger). */
    people?: number;
    /** Distinct partner organisations, only when the source supplies it per goal. */
    partners?: number;
};

export type SdgContribution = {
    /** Goals with at least one record, ascending. */
    rows: SdgContributionRow[];
    /** How many of the 17 goals have a record. */
    goalsTouched: number;
    /** Records that name no valid goal (not in any row). */
    untagged: number;
    /** All records looked at. */
    total: number;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Per-goal records and hours for a list of records (see the counting rule above). */
export function sdgContribution(records: ReadonlyArray<SdgContributionInput>): SdgContribution {
    const acc = new Map<number, { records: number; hours: number; kinds: Record<string, number> }>();
    let untagged = 0;
    for (const r of records) {
        const goals = sdgNumbers(r.sdgs);
        if (!goals.length) {
            untagged += 1;
            continue;
        }
        const hours = typeof r.hours === "number" && Number.isFinite(r.hours) && r.hours > 0 ? r.hours : 0;
        for (const g of goals) {
            const row = acc.get(g) ?? { records: 0, hours: 0, kinds: {} };
            row.records += 1;
            row.hours += hours;
            if (r.kind) row.kinds[r.kind] = (row.kinds[r.kind] ?? 0) + 1;
            acc.set(g, row);
        }
    }
    const rows = [...acc.entries()]
        .sort(([a], [b]) => a - b)
        .map(([goal, row]) => ({ goal, records: row.records, hours: round1(row.hours), kinds: row.kinds }));
    return { rows, goalsTouched: rows.length, untagged, total: records.length };
}

/** Rows straight from a ledger that already counts per goal (admin impact summary, public stats). */
export function sdgContributionFromLedger(
    goals: ReadonlyArray<{ number: unknown; projects?: unknown; hours?: unknown; attributedHours?: unknown; people_served?: unknown; peopleServed?: unknown; partners?: unknown }>,
): SdgContribution {
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);
    const byGoal = new Map<number, SdgContributionRow>();
    for (const g of goals) {
        const goal = parseSdgNumber(g.number);
        if (!goal) continue;
        const records = num(g.projects);
        if (records <= 0) continue;
        byGoal.set(goal, {
            goal,
            records,
            hours: round1(num(g.hours ?? g.attributedHours)),
            kinds: {},
            people: Math.round(num(g.people_served ?? g.peopleServed)),
            ...(typeof g.partners === "number" ? { partners: num(g.partners) } : {}),
        });
    }
    const rows = [...byGoal.values()].sort((a, b) => a.goal - b.goal);
    return { rows, goalsTouched: rows.length, untagged: 0, total: rows.reduce((s, r) => s + r.records, 0) };
}
