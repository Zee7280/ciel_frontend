/**
 * Generic list filters for faculty screens (search, drop-downs, multi-selects, date ranges).
 * A screen describes its fields once; filtering, drop-down options (with counts), chips and the
 * "N of M" line all come from that description. Pure and import-free, so node:test loads it.
 */

/** `count`: how many records carry it, when the rows on screen are not all of them (server lists). */
export type ListFilterOption = { id: string; label: string; count?: number };

type Getter<T, R> = (row: T) => R;

/** A date a date-range filter can apply to ("Date basis": created, submitted, activity date …). */
export type ListFilterDateBasis<T> = { id: string; label: string; get: Getter<T, unknown> };

export type ListFilterField<T> = (
    | {
          kind: "search";
          id: string;
          label: string;
          placeholder?: string;
          /** Every text the search should look in (names, titles, ids, emails …). */
          get: Getter<T, unknown[]>;
      }
    | {
          kind: "select";
          id: string;
          label: string;
          allLabel?: string;
          /** One value or several (e.g. SDGs) per row; empty / null = none. */
          get: Getter<T, string | number | null | undefined | Array<string | number | null | undefined>>;
          /** Fixed choices (status lists); otherwise built from the rows with counts. */
          options?: ListFilterOption[];
          /** Tick several values (any of them matches). */
          multi?: boolean;
          /** Text for a chip, when the option label is not enough. */
          chipLabel?: string;
          /** Order of the options built from the rows (default: A–Z, numbers in order). */
          sortOptions?: (a: string, b: string) => number;
      }
    | {
          kind: "dateRange";
          id: string;
          label: string;
          /** The day the range applies to (ISO string / Date / null). */
          get: Getter<T, unknown>;
          /**
           * Optional choice of which date the range applies to, kept in `<id>Basis` ("" = the first
           * basis). With bases, `get` is not used.
           */
          bases?: ListFilterDateBasis<T>[];
      }
) & {
    /** Shown under "Advanced filters" (collapsed until opened). */
    advanced?: boolean;
};

/** Values by field id; a date range uses `<id>From` and `<id>To` (YYYY-MM-DD), and `<id>Basis` with bases. */
export type ListFilterValues = Record<string, string | string[]>;

export function emptyListFilterValues<T>(fields: ReadonlyArray<ListFilterField<T>>): ListFilterValues {
    const out: ListFilterValues = {};
    for (const f of fields) {
        if (f.kind === "dateRange") {
            out[`${f.id}From`] = "";
            out[`${f.id}To`] = "";
            if (f.bases?.length) out[`${f.id}Basis`] = "";
        } else if (f.kind === "select" && f.multi) out[f.id] = [];
        else out[f.id] = "";
    }
    return out;
}

const norm = (v: unknown) =>
    String(v ?? "")
        .replace(/\s+/g, " ")
        .trim();

/** "2026-11-20T10:00:00Z" / Date / "2026-11-20" → "2026-11-20"; anything else → null. */
export function dayKey(value: unknown): string | null {
    if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 10) : null;
    const s = norm(value);
    if (!s) return null;
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const t = new Date(s).getTime();
    return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null;
}

type DateRangeField<T> = Extract<ListFilterField<T>, { kind: "dateRange" }>;

/** The date basis in use: the chosen one, else the first; null when the field has no bases. */
export function dateRangeBasis<T>(field: DateRangeField<T>, values: ListFilterValues): ListFilterDateBasis<T> | null {
    if (!field.bases?.length) return null;
    const id = norm(values[`${field.id}Basis`]);
    return field.bases.find((b) => b.id === id) ?? field.bases[0];
}

function valuesOf<T>(field: Extract<ListFilterField<T>, { kind: "select" }>, row: T): string[] {
    const raw = field.get(row);
    const list = Array.isArray(raw) ? raw : [raw];
    return [...new Set(list.map(norm).filter(Boolean))];
}

const asList = (v: string | string[] | undefined): string[] => (Array.isArray(v) ? v : v ? [v] : []);

export function matchesListFilters<T>(row: T, fields: ReadonlyArray<ListFilterField<T>>, values: ListFilterValues): boolean {
    for (const f of fields) {
        if (f.kind === "search") {
            const q = norm(values[f.id]).toLowerCase();
            if (!q) continue;
            const hay = f.get(row).map((v) => norm(v).toLowerCase()).join(" \u0001 ");
            // Every word must appear somewhere ("ali bba" finds Ali in BBA).
            if (!q.split(" ").every((w) => hay.includes(w))) return false;
        } else if (f.kind === "select") {
            const wanted = asList(values[f.id]);
            if (!wanted.length) continue;
            const have = valuesOf(f, row);
            if (!wanted.some((w) => have.includes(w))) return false;
        } else {
            const from = norm(values[`${f.id}From`]);
            const to = norm(values[`${f.id}To`]);
            if (!from && !to) continue;
            const day = dayKey((dateRangeBasis(f, values)?.get ?? f.get)(row));
            if (!day) return false;
            if (from && day < from) return false;
            if (to && day > to) return false;
        }
    }
    return true;
}

export function applyListFilters<T>(rows: ReadonlyArray<T>, fields: ReadonlyArray<ListFilterField<T>>, values: ListFilterValues): T[] {
    return rows.filter((r) => matchesListFilters(r, fields, values));
}

/** Drop-down choices: fixed options, or the values found on the rows with how many rows carry each. */
export function listFilterOptions<T>(rows: ReadonlyArray<T>, field: ListFilterField<T>): ListFilterOption[] {
    if (field.kind !== "select") return [];
    const counts = new Map<string, number>();
    for (const r of rows) for (const v of valuesOf(field, r)) counts.set(v, (counts.get(v) ?? 0) + 1);
    if (field.options) {
        return field.options.map((o) => {
            const n = counts.get(o.id) ?? o.count;
            return { id: o.id, label: n != null ? `${o.label} (${n})` : o.label };
        });
    }
    const order = field.sortOptions ?? ((a: string, b: string) => a.localeCompare(b, undefined, { numeric: true }));
    return [...counts.entries()]
        .sort((a, b) => order(a[0], b[0]))
        .map(([id, n]) => ({ id, label: `${id} (${n})` }));
}

export function listDateRangeError<T>(fields: ReadonlyArray<ListFilterField<T>>, values: ListFilterValues): string | null {
    for (const f of fields) {
        if (f.kind !== "dateRange") continue;
        const from = norm(values[`${f.id}From`]);
        const to = norm(values[`${f.id}To`]);
        if (from && to && from > to) return `${f.label}: the From date must not be after the To date.`;
    }
    return null;
}

export type ListFilterChip = { key: string; value?: string; label: string };

export function listFilterChips<T>(fields: ReadonlyArray<ListFilterField<T>>, values: ListFilterValues): ListFilterChip[] {
    const chips: ListFilterChip[] = [];
    for (const f of fields) {
        if (f.kind === "search") {
            const q = norm(values[f.id]);
            if (q) chips.push({ key: f.id, label: `Search: ${q}` });
        } else if (f.kind === "select") {
            for (const v of asList(values[f.id])) {
                const opt = f.options?.find((o) => o.id === v);
                chips.push({ key: f.id, value: v, label: `${f.chipLabel ?? f.label}: ${opt?.label ?? v}` });
            }
        } else {
            const from = norm(values[`${f.id}From`]);
            const to = norm(values[`${f.id}To`]);
            const label = dateRangeBasis(f, values)?.label ?? f.label;
            if (from) chips.push({ key: `${f.id}From`, label: `${label} from ${from}` });
            if (to) chips.push({ key: `${f.id}To`, label: `${label} to ${to}` });
        }
    }
    return chips;
}

export function removeListFilterChip(values: ListFilterValues, chip: ListFilterChip): ListFilterValues {
    const current = values[chip.key];
    if (Array.isArray(current)) return { ...values, [chip.key]: current.filter((v) => v !== chip.value) };
    return { ...values, [chip.key]: "" };
}

/** Filters in use. A date basis on its own filters nothing, so it is not counted. */
export function activeListFilterCount(values: ListFilterValues): number {
    return Object.entries(values).reduce((n, [k, v]) => (k.endsWith("Basis") ? n : n + (Array.isArray(v) ? v.length : norm(v) ? 1 : 0)), 0);
}
