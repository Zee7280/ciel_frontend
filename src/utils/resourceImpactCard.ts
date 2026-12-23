/**
 * The Resource Impact Card (CIEL_PK_Resource_Card design) a My Impact Wall shows for a resource: the
 * student, university and NGO walls each turn their resource record into this shape. Pure, no imports,
 * so `node --test` runs it.
 */
export type ResourceImpactCardData = {
    contributor: string;
    /** The big line: "PKR 10,000", "1 Lab session". */
    amount: string;
    /** What it made possible (purpose), else the resource type. */
    description: string;
    /** Type · source · joint · estimate. */
    typeLine: string;
    project: string;
    university: string;
    community: string;
    /** YYYY-MM-DD: when CIEL PK verified / published it. */
    date: string;
    reference: string;
};

type Loose = Record<string, unknown>;

const str = (v: unknown): string => (v == null ? "" : typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const rec = (v: unknown): Loose | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Loose) : null);

/** "Community supported" from a report: Section 2's affected group, else its primary beneficiary and the opportunity's city. */
export function reportCommunitySupported(report: unknown): string {
    const data = rec(report);
    const s2 = rec(data?.section2);
    const city = str(rec(data?.opportunity)?.city);
    return str(s2?.affected_group) || [str(s2?.primary_beneficiary), city].filter(Boolean).join(", ");
}

/** The card's table. Project, date and reference always show; university and community only when recorded. */
export function resourceCardRows(d: ResourceImpactCardData, formatDay: (iso: string) => string): [string, string][] {
    const rows: [string, string][] = [
        ["Project", d.project || "—"],
        ["University", d.university],
        ["Community supported", d.community],
        ["Contribution date", formatDay(d.date)],
        ["Reference ID", d.reference || "—"],
    ];
    return rows.filter(([, value]) => value);
}
