type ActivityReachBlock = {
    unique_beneficiaries?: unknown;
    beneficiaries_reached?: unknown;
};

type Section4Reach = {
    project_summary?: { distinct_total_beneficiaries?: unknown; activity_overlap?: unknown } | null;
    distinct_total_beneficiaries?: unknown;
    activity_blocks?: ActivityReachBlock[] | null;
} | null | undefined;

function positiveCount(value: unknown): number {
    const count = Number(String(value ?? "").replace(/,/g, ""));
    return Number.isFinite(count) && count > 0 ? count : 0;
}

function activityCount(block: ActivityReachBlock | null | undefined): number {
    // Keep the historical field order so older reports without a project total stay unchanged.
    return positiveCount(block?.unique_beneficiaries) || positiveCount(block?.beneficiaries_reached);
}

function overlapOf(section4: Section4Reach): string {
    return String(section4?.project_summary?.activity_overlap ?? "")
        .trim()
        .toLowerCase();
}

/** Saved project total wins. Derive only when that field is missing. Same-people activities are never silently summed. */
export function distinctBeneficiaryTotal(section4: Section4Reach): number {
    const stored = positiveCount(
        section4?.project_summary?.distinct_total_beneficiaries ?? section4?.distinct_total_beneficiaries,
    );
    if (stored) return stored;
    const blocks = Array.isArray(section4?.activity_blocks) ? section4.activity_blocks : [];
    const overlap = overlapOf(section4);
    if (overlap === "diff" && blocks.length >= 2) {
        const sum = blocks.reduce((total, block) => total + activityCount(block), 0);
        if (sum) return sum;
    }
    // Same people across activities must not be inflated by adding activity counts.
    if (overlap === "same") return 0;
    return blocks.reduce((sum, block) => sum + activityCount(block), 0);
}
