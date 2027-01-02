import { stripLeadingEmoji } from "../../../../../utils/stripLeadingEmoji";
import { SHORT_NOTE_MAX_WORDS, SHORT_NOTE_MIN_WORDS } from "./section4Ladder";
/**
 * V19 "streamlined" Section 4 (Activities & Outputs) — pure helpers shared by the wizard UI, the
 * live validation and the auto-generated section summary. Deliberately dependency-free so the
 * node test runner can import it directly.
 *
 * Data contract: everything is written onto the EXISTING report keys (`section4.activity_blocks`,
 * `section4.project_summary`, `section5.*`), so earlier drafts, the backend submit validation,
 * scoring and the impact package keep reading the same fields. V19 only adds optional keys:
 *   activity: `no_output`, `no_output_reason`, `evidence_ref`, `v19`, `beneficiaries_reached`
 *   project_summary: `reach_mode` ('counted' | 'unconfirmed' | 'none'), `activity_overlap` ('same' | 'diff')
 *   measurable outcome: `simple` (the one optional before / after result)
 */

export type ReachMode = "counted" | "unconfirmed" | "none" | "";

export const ACTIVITY_STATUS_OPTIONS = ["Completed", "Partially Completed", "Ongoing", "Cancelled / Not Delivered"] as const;

export const REACH_MODE_OPTIONS: Array<{ value: Exclude<ReachMode, "">; label: string }> = [
    { value: "counted", label: "Yes — I can give one deduplicated count of unique people" },
    { value: "unconfirmed", label: "Yes, people were reached, but a unique count is not confirmed" },
    { value: "none", label: "No direct human beneficiaries (e.g. environmental or systems work)" },
];

/** Output types grouped the way the V19 picker shows them. */
export const OUTPUT_GROUPS: Array<[string, string[]]> = [
    ["People & sessions", ["Sessions Conducted", "Trainings Delivered", "Individuals Reached", "Unique People Reached", "Households Supported", "Participant-Hours", "Volunteers Engaged", "Volunteer Hours"]],
    ["Things delivered", ["Kits Distributed", "Books / Learning Materials", "Meals / Food Packages", "Devices Distributed", "Resources Distributed", "Awareness Materials Produced", "Services Delivered", "Referrals Made"]],
    ["Places & environment", ["Rooms / Classrooms Improved", "Facilities Improved", "Area Covered / Cleaned / Restored", "Trees Planted", "Trees Surviving", "Waste Collected / Diverted", "Water Supplied / Saved"]],
    ["Knowledge & systems", ["Reports / Surveys / Assessments Generated", "Datasets Produced", "Systems / Tools Developed", "SOPs / Policies Developed", "Digital Users"]],
    ["Money & partnerships", ["Financial Support Provided", "Funds Mobilized", "In-Kind Value", "Partnerships Formed", "Businesses Supported", "Jobs / Internships Facilitated"]],
    ["Other", ["Other"]],
];

export const OUTPUT_UNIT_OPTIONS = [
    "Sessions", "Trainings", "Workshops", "Individuals / People", "Households", "Hours", "Days",
    "Kits", "Items", "Packages", "Meals", "Books / Materials", "Devices",
    "Rooms / Classrooms", "Facilities", "Trees", "Kilograms", "Tons", "Liters", "Hectares / Area Units",
    "Reports", "Surveys", "Assessments", "Systems", "Platforms", "Partnerships", "Volunteers", "PKR", "USD", "Other",
];

/** Unit the picker pre-selects for an output type (the student can still change it). */
export function suggestedUnitForOutput(type: string): string {
    const name = String(type || "").toLowerCase();
    if (/session|workshop|training|meeting|consultation|event/.test(name)) return /training/.test(name) ? "Trainings" : "Sessions";
    if (/trees|plants/.test(name)) return "Trees";
    if (/books|learning materials/.test(name)) return "Books / Materials";
    if (/classrooms|rooms/.test(name)) return "Rooms / Classrooms";
    if (/facilit/.test(name)) return "Facilities";
    if (/kilogram|waste/.test(name)) return "Kilograms";
    if (/water/.test(name)) return "Liters";
    if (/area/.test(name)) return "Hectares / Area Units";
    if (/people|participants|students|patients|individuals|users|volunteers engaged/.test(name)) return "Individuals / People";
    if (/household/.test(name)) return "Households";
    if (/hours/.test(name)) return "Hours";
    if (/report|research|survey|assessment|dataset/.test(name)) return "Reports";
    if (/kit/.test(name)) return "Kits";
    if (/meal/.test(name)) return "Meals";
    if (/device/.test(name)) return "Devices";
    if (/fund|financial|value/.test(name)) return "PKR";
    if (/partnership/.test(name)) return "Partnerships";
    if (/system|tool|sop|polic|platform/.test(name)) return "Systems";
    return "Items";
}

export const CHALLENGE_TAG_OPTIONS = [
    "⏰ Not enough time",
    "💸 Limited budget",
    "🚪 Access to the site",
    "📐 Hard to measure change",
    "🗓️ Scheduling with partner",
    "👥 Participation / engagement",
    "📦 Limited materials / staff",
    "📊 Missing baseline / follow-up data",
    "✨ Other",
] as const;
export const NO_CHALLENGES_TAG = "No significant challenges";

/** 4.3 "How do you know?" — the evidence basis behind the observed change (V16 list). */
export const EVIDENCE_BASIS_OPTIONS = [
    "Before / after photographs",
    "Attendance / distribution records",
    "Partner feedback / records",
    "Student observation only",
    "No outcome evidence yet",
] as const;
export const NO_OUTCOME_EVIDENCE_TAG = "No outcome evidence yet";

export function wordCount(text: unknown): number {
    return String(text ?? "")
        .trim()
        .split(/\s+/)
        .filter(Boolean).length;
}

const num = (v: unknown): number => {
    const n = Number(String(v ?? "").replace(/,/g, "").trim());
    return Number.isFinite(n) ? n : NaN;
};
const txt = (v: unknown): string => String(v ?? "").trim();
const isOther = (v: unknown): boolean => /other/i.test(txt(v));

export type V19Output = { type?: string; title?: string; type_other?: string; quantity?: string | number; unit?: string; unit_other?: string };

export function outputOk(o: V19Output | null | undefined): boolean {
    if (!o) return false;
    const type = txt(o.type || o.title);
    if (!type) return false;
    if (isOther(type) && !txt(o.type_other)) return false;
    const q = num(o.quantity);
    if (!(q > 0)) return false;
    const unit = txt(o.unit);
    if (!unit) return false;
    if (isOther(unit) && !txt(o.unit_other)) return false;
    return true;
}

export type V19Activity = {
    id?: string;
    title?: string;
    status?: string;
    primary_category?: string;
    sub_category?: string;
    other_category_text?: string;
    other_sub_category_text?: string;
    description?: string;
    outputs?: V19Output[];
    no_output?: boolean;
    no_output_reason?: string;
    evidence_ref?: string;
    beneficiaries_reached?: string | number;
    unique_beneficiaries?: string | number;
    [key: string]: unknown;
};

/** "What did I/we deliver?" is satisfied by ≥1 valid output, or by the explicit no-output declaration. */
export function deliveryOk(a: V19Activity): boolean {
    if (a.no_output === true) return txt(a.no_output_reason).length > 0;
    const outs = Array.isArray(a.outputs) ? a.outputs : [];
    return outs.length > 0 && outs.every(outputOk);
}

export type ActivityIssue = { field: string; message: string };

/** Per-activity V19 rules; `subsFor` tells whether the chosen category has sub-categories. */
export function activityIssues(a: V19Activity, index: number, subsFor: (category: string) => string[]): ActivityIssue[] {
    const n = index + 1;
    const out: ActivityIssue[] = [];
    const f = (k: string) => `activity_blocks.${index}.${k}`;
    if (!txt(a.title)) out.push({ field: f("title"), message: `Activity ${n}: enter the activity name` });
    if (!txt(a.status)) out.push({ field: f("status"), message: `Activity ${n}: choose the activity status` });
    const cat = txt(a.primary_category);
    if (!cat) out.push({ field: f("primary_category"), message: `Activity ${n}: choose the activity category` });
    else if (isOther(cat) && !txt(a.other_category_text)) out.push({ field: f("other_category_text"), message: `Activity ${n}: name the custom category` });
    else if (!isOther(cat) && subsFor(cat).length && !txt(a.sub_category)) out.push({ field: f("sub_category"), message: `Activity ${n}: choose the activity subcategory` });
    if (isOther(a.sub_category) && !txt(a.other_sub_category_text)) out.push({ field: f("other_sub_category_text"), message: `Activity ${n}: name the custom subcategory` });
    if (!txt(a.description)) out.push({ field: f("description"), message: `Activity ${n}: describe what you actually did` });
    if (!deliveryOk(a)) {
        out.push({
            field: f("outputs"),
            message:
                a.no_output === true
                    ? `Activity ${n}: explain briefly why this activity has no countable output`
                    : `Activity ${n}: enter each output with its quantity and unit, or mark no countable output`,
        });
    }
    return out;
}

export type ActivityOverlap = "same" | "diff" | "";
export type ProjectReach = {
    reach_mode?: ReachMode;
    distinct_total_beneficiaries?: string | number;
    counting_method?: string;
    /** When 2+ activities: same people across activities, or different people (then unique = sum). */
    activity_overlap?: ActivityOverlap | string;
    [key: string]: unknown;
};

export const ACTIVITY_OVERLAP_OPTIONS: Array<{ value: Exclude<ActivityOverlap, "">; label: string }> = [
    { value: "same", label: "Same people — count each person once across activities" },
    { value: "diff", label: "Different people — add the activity counts together" },
];

/** People counted on one activity (engagements for that activity). */
export function activityPeopleCount(a: V19Activity): number {
    const n = num(a.beneficiaries_reached ?? a.unique_beneficiaries);
    return n > 0 ? n : 0;
}

export function activitiesHavePeopleCounts(activities: V19Activity[]): boolean {
    return activities.some((a) => activityPeopleCount(a) > 0);
}

/** Already-saved unique total and no new overlap answer: keep the old submit path. */
export function isLegacyProjectReachOnly(summary: ProjectReach | null | undefined): boolean {
    return num(summary?.distinct_total_beneficiaries) > 0 && !activityOverlapOf(summary);
}

export function activityOverlapOf(summary: ProjectReach | null | undefined): ActivityOverlap {
    const v = txt(summary?.activity_overlap).toLowerCase();
    if (v === "same" || v === "diff") return v;
    return "";
}

/**
 * Unique people for the form / flashcard.
 * Saved unique total wins, so older reports keep their published number.
 * Multiple + different people → sum of activity counts. One activity with no saved total → that activity's count.
 */
export function derivedUniquePeople(summary: ProjectReach | null | undefined, activities: V19Activity[]): number {
    const stored = num(summary?.distinct_total_beneficiaries);
    const overlap = activityOverlapOf(summary);
    if (overlap === "diff" && activities.length >= 2) {
        const counted = activities.filter((a) => activityPeopleCount(a) > 0);
        if (counted.length === activities.length) {
            return activities.reduce((sum, a) => sum + activityPeopleCount(a), 0);
        }
    }
    if (stored > 0) return stored;
    if (activities.length === 1) {
        const only = activityPeopleCount(activities[0]);
        if (only > 0) return only;
    }
    return stored;
}

/** Project-level unique reach (4.2): one deduplicated count + source, or an honest "unconfirmed" / "none". */
export function reachIssues(summary: ProjectReach | null | undefined, activities: V19Activity[]): ActivityIssue[] {
    const s = summary || {};
    const mode = effectiveReachMode(s, activities);
    if (!mode) return [{ field: "project_summary.reach_mode", message: "Say whether the project directly reached people" }];
    if (mode === "counted") {
        const out: ActivityIssue[] = [];
        const legacy = isLegacyProjectReachOnly(s);
        if (!legacy) {
            activities.forEach((a, index) => {
                if (!(activityPeopleCount(a) > 0)) {
                    out.push({
                        field: `activity_blocks.${index}.beneficiaries_reached`,
                        message: `Activity ${index + 1}: enter how many people this activity reached`,
                    });
                }
            });
            if (activities.length >= 2 && !activityOverlapOf(s)) {
                out.push({
                    field: "project_summary.activity_overlap",
                    message: "Say whether these activities reached the same people or different people",
                });
            }
            if (activities.length >= 2 && activityOverlapOf(s) === "diff") {
                const sum = activityLevelEngagements(activities);
                if (!(sum > 0)) {
                    out.push({ field: "project_summary.distinct_total_beneficiaries", message: "Enter people reached on each activity so the total can be added" });
                }
            }
        }
        const unique = derivedUniquePeople(s, activities) || num(s.distinct_total_beneficiaries);
        if (!(unique > 0)) out.push({ field: "project_summary.distinct_total_beneficiaries", message: "Enter the unique number of people reached (counted once)" });
        if (!txt(s.counting_method)) out.push({ field: "project_summary.counting_method", message: "Say how the unique count was established" });
        if (reachConflict({ ...s, distinct_total_beneficiaries: unique || s.distinct_total_beneficiaries }, activities)) {
            out.push({ field: "project_summary.distinct_total_beneficiaries", message: "Conflicting project and activity counts: the unique total cannot exceed the activity-level engagements. Reconcile the figures." });
        }
        if (activities.length >= 2 && activityOverlapOf(s) === "same") {
            const sum = activityLevelEngagements(activities);
            const entered = num(s.distinct_total_beneficiaries);
            if (sum > 0 && entered > 0 && entered >= sum) {
                out.push({
                    field: "project_summary.distinct_total_beneficiaries",
                    message: "Same people were selected, so the unique total must be less than the sum of activity counts. If the people were different, choose Different people.",
                });
            }
        }
        return out;
    }
    return [];
}

/**
 * Unique people can never exceed the engagements recorded on the activities (a person counted once
 * cannot be more than everyone counted per activity). Only meaningful when activity counts exist.
 */
export function reachConflict(summary: ProjectReach | null | undefined, activities: V19Activity[]): boolean {
    const unique = num(summary?.distinct_total_beneficiaries);
    const engagements = activityLevelEngagements(activities);
    return engagements > 0 && unique > engagements;
}

/** Legacy drafts carried a deduplicated total without a mode: treat that as "counted". */
export function effectiveReachMode(summary: ProjectReach | null | undefined, activities: V19Activity[]): ReachMode {
    const s = summary || {};
    const mode = txt(s.reach_mode) as ReachMode;
    if (mode === "counted" || mode === "unconfirmed" || mode === "none") return mode;
    if (num(s.distinct_total_beneficiaries) > 0) return "counted";
    if (activities.some((a) => num(a.unique_beneficiaries ?? a.beneficiaries_reached) > 0)) return "counted";
    return "";
}

/** Sum of per-activity counts still present on older ladder activities (engagements, not unique people). */
export function activityLevelEngagements(activities: V19Activity[]): number {
    return activities.reduce((sum, a) => {
        const n = num(a.beneficiaries_reached ?? a.unique_beneficiaries);
        return sum + (n > 0 ? n : 0);
    }, 0);
}

export function reachStatusLine(summary: ProjectReach | null | undefined, activities: V19Activity[]): string {
    const mode = effectiveReachMode(summary, activities);
    const engagements = activityLevelEngagements(activities);
    const engText = `${engagements} activity-level engagement${engagements === 1 ? "" : "s"}`;
    if (mode === "counted") {
        const n = derivedUniquePeople(summary, activities) || num(summary?.distinct_total_beneficiaries);
        const overlap = activityOverlapOf(summary);
        const overlapText =
            activities.length >= 2 && overlap === "diff"
                ? " · different people, activity counts added"
                : activities.length >= 2 && overlap === "same"
                  ? " · same people, counted once"
                  : "";
        const conflict = reachConflict({ ...(summary || {}), distinct_total_beneficiaries: n || summary?.distinct_total_beneficiaries }, activities)
            ? " · Conflicting project and activity counts — reconcile"
            : "";
        return `${n > 0 ? n.toLocaleString() : "—"} unique people · ${engText}${overlapText} · ${txt(summary?.counting_method) ? `Source: ${txt(summary?.counting_method)}` : "source pending"}${conflict}`;
    }
    if (mode === "none") return `No direct human beneficiaries · ${engText}`;
    return `Unique reach unconfirmed · ${engText} · Unique reach unconfirmed`;
}

export type SimpleMeasure = {
    id?: string;
    simple?: boolean;
    metric?: string;
    unit?: string;
    /** The student's own unit name when `unit` is "Other" (charts, books, households …). */
    unit_other?: string;
    baseline?: string | number;
    endline?: string | number;
    measurement_explanation?: string;
    [key: string]: unknown;
};

export const SIMPLE_MEASURE_UNITS = ["%", "percentage points", "score", "count", "kg", "liters", "hours", "PKR", "minutes", "days", "Other"];

/** The one optional before / after result is either empty (fine) or complete. */
export function simpleMeasureIssues(m: SimpleMeasure | null | undefined): ActivityIssue[] {
    if (!m) return [];
    const filled = [txt(m.metric), txt(m.unit), txt(m.baseline), txt(m.endline), txt(m.measurement_explanation)].filter(Boolean).length;
    if (filled === 0) return [];
    const out: ActivityIssue[] = [];
    if (!txt(m.metric)) out.push({ field: "measurable_outcomes.0.metric", message: "Name what was measured, or clear the optional result" });
    if (!txt(m.unit)) out.push({ field: "measurable_outcomes.0.unit", message: "Choose the unit of the measured result" });
    else if (txt(m.unit) === "Other" && !txt(m.unit_other)) {
        out.push({ field: "measurable_outcomes.0.unit_other", message: "Name the unit (for example: charts, books, households)" });
    }
    if (txt(m.baseline) === "" || !Number.isFinite(num(m.baseline))) out.push({ field: "measurable_outcomes.0.baseline", message: "Enter the before value (a number)" });
    if (txt(m.endline) === "" || !Number.isFinite(num(m.endline))) out.push({ field: "measurable_outcomes.0.endline", message: "Enter the after value (same unit)" });
    if (!txt(m.measurement_explanation)) out.push({ field: "measurable_outcomes.0.measurement_explanation", message: "Say where these figures come from" });
    return out;
}

/** The unit as the student means it: their own name for "Other", else the chosen unit. */
export function simpleMeasureUnitLabel(m: SimpleMeasure | null | undefined): string {
    if (!m) return "";
    return txt(m.unit) === "Other" ? txt(m.unit_other) : txt(m.unit);
}

/** Before / after as numbers once both are typed — drives the live preview while the rest is still being filled. */
export function simpleMeasureDelta(
    m: SimpleMeasure | null | undefined,
): { before: number; after: number; diff: number; pct: number | null; unit: string; points: boolean } | null {
    if (!m || txt(m.baseline) === "" || txt(m.endline) === "") return null;
    const before = num(m.baseline);
    const after = num(m.endline);
    if (!Number.isFinite(before) || !Number.isFinite(after)) return null;
    const unit = simpleMeasureUnitLabel(m);
    const points = unit === "%" || unit === "percentage points";
    const diff = Number((after - before).toFixed(6));
    return { before, after, diff, pct: before !== 0 && !points ? (diff / before) * 100 : null, unit, points };
}

export function simpleMeasureChangeLine(m: SimpleMeasure | null | undefined): string {
    if (!m || simpleMeasureIssues(m).length || !txt(m.metric)) return "";
    const b = num(m.baseline);
    const e = num(m.endline);
    const diff = Number((e - b).toFixed(6));
    const sign = diff >= 0 ? "+" : "";
    const unit = simpleMeasureUnitLabel(m);
    const rel = b !== 0 && unit !== "%" && unit !== "percentage points" ? ` (${sign}${((diff / b) * 100).toFixed(1)}%)` : "";
    const unitWord = unit === "%" ? " percentage points" : unit ? ` ${unit}` : "";
    return `${txt(m.metric)}: ${b} → ${e} = ${sign}${diff}${unitWord}${rel} · student-reported, not independently verified. Attribution not established.`;
}

/**
 * Older report versions stored several detailed outcome rows (no `simple` flag), and the old form
 * created an empty row by default. Such a row carries no information: it must never block submit
 * or be counted as a "previously recorded comparison".
 */
export function outcomeHasContent(row: unknown): boolean {
    if (!row || typeof row !== "object") return false;
    const r = row as Record<string, unknown>;
    return [
        r.metric,
        r.metric_other,
        r.outcome_area,
        r.outcome_sub_category,
        r.unit,
        r.unit_other,
        r.baseline,
        r.endline,
        r.measurement_explanation,
    ].some((v) => txt(v) !== "");
}

/** A comparison worth reporting: something named, and both numbers present. */
export function outcomeIsMeasured(row: unknown): boolean {
    if (!row || typeof row !== "object") return false;
    const r = row as Record<string, unknown>;
    const named = txt(r.metric) || txt(r.metric_other) || txt(r.outcome_sub_category) || txt(r.outcome_area);
    return Boolean(named) && txt(r.baseline) !== "" && Number.isFinite(num(r.baseline)) && txt(r.endline) !== "" && Number.isFinite(num(r.endline));
}

export type OutcomeSplit = {
    /** The V19 single result (`simple: true`), if any, with its index in the stored list. */
    simple: SimpleMeasure | null;
    simpleIndex: number;
    /** Earlier-version rows that hold information, with their stored index. */
    legacy: Array<{ row: Record<string, unknown>; index: number }>;
    /** Earlier-version rows with nothing in them (safe to drop). */
    blankIndexes: number[];
};

/** Splits the stored `measurable_outcomes` list the way the form, validation and summary all read it. */
export function splitOutcomes(list: unknown): OutcomeSplit {
    const rows = Array.isArray(list) ? list : [];
    const out: OutcomeSplit = { simple: null, simpleIndex: -1, legacy: [], blankIndexes: [] };
    rows.forEach((entry, index) => {
        const row = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {};
        if (row.simple === true) {
            if (out.simpleIndex < 0) {
                out.simple = row as SimpleMeasure;
                out.simpleIndex = index;
            }
            return;
        }
        if (outcomeHasContent(row)) out.legacy.push({ row, index });
        else out.blankIndexes.push(index);
    });
    return out;
}

/** Label for an earlier-version row as the student named it. */
export function legacyOutcomeLabel(row: Record<string, unknown>): string {
    const metric = txt(row.metric);
    const metricName = /^other$/i.test(metric) ? txt(row.metric_other) : "";
    return txt(row.outcome_sub_category) || metricName || metric || txt(row.outcome_area) || "Earlier comparison";
}

/** The original detailed-outcome rules, applied only to rows that hold information. */
export function legacyOutcomeIssues(row: Record<string, unknown>, index: number): ActivityIssue[] {
    const f = (key: string) => `measurable_outcomes.${index}.${key}`;
    const out: ActivityIssue[] = [];
    if (!txt(row.outcome_area)) out.push({ field: f("outcome_area"), message: "Outcome category is required" });
    if (!txt(row.outcome_sub_category) && txt(row.outcome_area) !== "Other") out.push({ field: f("outcome_sub_category"), message: "Outcome sub-category is required" });
    if (!txt(row.metric_category)) out.push({ field: f("metric_category"), message: "Metric category is required" });
    if (!txt(row.metric)) out.push({ field: f("metric"), message: "Primary metric unit is required" });
    else if (/^other$/i.test(txt(row.metric)) && !txt(row.metric_other)) out.push({ field: f("metric_other"), message: "Please specify the custom metric unit" });
    if (txt(row.baseline) === "") out.push({ field: f("baseline"), message: "Baseline value is required" });
    if (txt(row.endline) === "") out.push({ field: f("endline"), message: "Endline value is required" });
    if (!txt(row.unit)) out.push({ field: f("unit"), message: "Unit of measurement is required" });
    const confidence = Array.isArray(row.confidence_level) ? row.confidence_level.map(txt).filter(Boolean) : [txt(row.confidence_level)].filter(Boolean);
    if (!confidence.length) out.push({ field: f("confidence_level"), message: "At least one confidence level is required" });
    // Same rule as the submit gates (frontend validateSection5 and the backend): the explanation is
    // required and sized like every short note, so the card, the summary and Next all agree.
    const words = txt(row.measurement_explanation).split(/\s+/).filter(Boolean).length;
    if (words < SHORT_NOTE_MIN_WORDS || words > SHORT_NOTE_MAX_WORDS) {
        out.push({ field: f("measurement_explanation"), message: `Measurement explanation must be ${SHORT_NOTE_MIN_WORDS}–${SHORT_NOTE_MAX_WORDS} words (${words} current)` });
    }
    return out;
}

/**
 * Turns an earlier-version row into the V19 single result so the student can finish or correct it
 * in the form instead of carrying a hidden row they cannot edit.
 */
export function legacyOutcomeToSimple(row: Record<string, unknown>): SimpleMeasure {
    return {
        ...row,
        id: txt(row.id) || `oc-${Date.now().toString(36)}`,
        simple: true,
        metric: legacyOutcomeLabel(row) === "Earlier comparison" ? "" : legacyOutcomeLabel(row),
        outcome_sub_category: legacyOutcomeLabel(row) === "Earlier comparison" ? "" : legacyOutcomeLabel(row),
        outcome_area: txt(row.outcome_area) || "Observed result",
        metric_category: txt(row.metric_category) || "Measured result",
        unit: SIMPLE_MEASURE_UNITS.includes(txt(row.unit)) ? txt(row.unit) : txt(row.unit) ? "Other" : "",
        // An unknown old unit becomes the unit name; an old "Other (Specify)" style unit is not a name.
        unit_other: SIMPLE_MEASURE_UNITS.includes(txt(row.unit)) || /^other\b/i.test(txt(row.unit)) ? txt(row.unit_other) : txt(row.unit) || txt(row.unit_other),
        // Old rows may hold "1,200" or "~40"; the number input and the backend need a plain number.
        baseline: txt(row.baseline) && Number.isFinite(num(row.baseline)) ? String(num(row.baseline)) : "",
        endline: txt(row.endline) && Number.isFinite(num(row.endline)) ? String(num(row.endline)) : "",
        measurement_explanation: txt(row.measurement_explanation),
        confidence_level: Array.isArray(row.confidence_level) && row.confidence_level.length ? row.confidence_level : ["Student-reported"],
    };
}

export function challengeTagIssues(tags: unknown): ActivityIssue[] {
    const list = Array.isArray(tags) ? tags.map(txt).filter(Boolean) : [];
    if (!list.length) return [{ field: "challenge_tags", message: "Select one or more challenges, or No significant challenges" }];
    if (list.includes(NO_CHALLENGES_TAG) && list.length > 1) {
        return [{ field: "challenge_tags", message: "No significant challenges cannot be selected together with other challenges" }];
    }
    return [];
}

/** Section 2 text shown read-only as the baseline (never re-typed in Section 4). */
export function baselineFromSection2(section2: Record<string, unknown> | null | undefined): string {
    const s = section2 || {};
    const draft = txt(s.baseline_smart_draft);
    const problem = txt(s.problem_statement);
    const who = txt(s.affected_group);
    const count = txt(s.affected_count);
    const base = draft || problem;
    if (!base) return "";
    const tail = who || count ? ` Affected: ${[who, count ? `~${count}` : ""].filter(Boolean).join(", ")}.` : "";
    return `${base}${tail}`;
}

export type Section4SummaryInput = {
    activities: V19Activity[];
    projectSummary?: ProjectReach | null;
    observedChange?: string;
    howWeKnow?: string;
    measure?: SimpleMeasure | null;
    /** Earlier-version rows that hold a complete before / after comparison. */
    legacyOutcomeCount?: number;
    /** Earlier-version rows that hold information but are incomplete (shown in 4.3 to finish or remove). */
    legacyIncompleteCount?: number;
    challenges?: string;
    challengeTags?: string[];
};

export type Section4Summary = {
    majorActivities: number;
    outputRecords: number;
    uniqueLabel: string;
    activitiesText: string;
    reachText: string;
    resultsText: string;
    challengesText: string;
    text: string;
};

export function outputLine(o: V19Output): string {
    const type = isOther(o.type || o.title) ? txt(o.type_other) || "Other output" : txt(o.type || o.title);
    const unit = isOther(o.unit) ? txt(o.unit_other) || "" : txt(o.unit);
    const q = num(o.quantity);
    return `${Number.isFinite(q) ? q.toLocaleString() : txt(o.quantity)} ${unit} (${type})`.replace(/\s+/g, " ").trim();
}

/** Field-generated, no AI: the same wording the detailed report and flashcard reuse. */
export function buildSection4Summary(input: Section4SummaryInput): Section4Summary {
    const acts = input.activities.filter((a) => txt(a.title));
    const outputRecords = acts.reduce((n, a) => n + (Array.isArray(a.outputs) ? a.outputs.filter(outputOk).length : 0), 0);
    const mode = effectiveReachMode(input.projectSummary, input.activities);
    const unique = num(input.projectSummary?.distinct_total_beneficiaries);
    const uniqueLabel = mode === "counted" && unique > 0 ? unique.toLocaleString() : mode === "none" ? "None" : "Unconfirmed";

    const activitiesText = acts.length
        ? acts
              .map((a) => {
                  const outs = Array.isArray(a.outputs) ? a.outputs.filter(outputOk) : [];
                  const delivered = a.no_output === true
                      ? `No countable output declared: ${txt(a.no_output_reason) || "reason not supplied"}`
                      : outs.length
                        ? `Reported outputs: ${outs.map(outputLine).join("; ")}`
                        : "Outputs not yet entered.";
                  return `${txt(a.title)} — ${txt(a.status) || "status pending"}. ${delivered}`;
              })
              .join("\n")
        : "No major activities recorded yet.";

    const reachText =
        mode === "none"
            ? "No direct human beneficiaries were reported."
            : mode === "counted" && unique > 0
              ? `${(derivedUniquePeople(input.projectSummary, input.activities) || unique).toLocaleString()} reported as unique beneficiaries. Source: ${txt(input.projectSummary?.counting_method) || "not stated"}.`
              : "A defensible unique beneficiary total has not yet been established. Activity-level engagements and unique people should not be treated as equivalent.";

    const change = txt(input.observedChange);
    const know = txt(input.howWeKnow);
    const measureLine = simpleMeasureChangeLine(input.measure);
    const measureStarted = Boolean(input.measure) && simpleMeasureIssues(input.measure).length > 0;
    const measureName = txt(input.measure?.metric);
    const legacy = input.legacyOutcomeCount || 0;
    const legacyIncomplete = input.legacyIncompleteCount || 0;
    const measureText = measureLine
        ? measureLine
        : measureStarted
          ? `The before / after result${measureName ? ` (${measureName})` : ""} is started but incomplete — finish it or clear it before submitting.`
          : legacy
            ? `${legacy} previously recorded quantitative comparison${legacy === 1 ? " was" : "s were"} retained from the earlier report version.`
            : "No comparable before-and-after measurements were reported.";
    const legacyNote = legacyIncomplete
        ? ` ${legacyIncomplete} earlier comparison${legacyIncomplete === 1 ? " is" : "s are"} incomplete — finish or remove ${legacyIncomplete === 1 ? "it" : "them"} in 4.3.`
        : "";
    const resultsText = [
        change ? change.replace(/[.!?]+$/, "") + "." : "Observed changes have not been described.",
        know ? `Evidence basis: ${know.replace(/[.!?]+$/, "")}.` : "Evidence basis not yet supplied.",
        `${measureText}${legacyNote}`,
    ].join(" ");

    const tags = (input.challengeTags || []).map((t) => stripLeadingEmoji(t)).filter(Boolean);
    const noneReported = tags.some((t) => t.toLowerCase() === NO_CHALLENGES_TAG.toLowerCase());
    const tagLine = noneReported
        ? "No significant challenges were reported."
        : tags.length
          ? `Reported challenges: ${tags.join(", ")}.`
          : "";
    const challengesText = txt(input.challenges)
        ? `${tagLine ? `${tagLine} ` : ""}${txt(input.challenges)}`
        : tagLine
          ? noneReported
              ? tagLine
              : `${tagLine} Limitations narrative pending.`
          : "Challenges and limitations not yet documented.";

    const text = [
        `Activities and deliverables: ${activitiesText.replace(/\n/g, " ")}`,
        `Community reach: ${reachText}`,
        `Results and evidence: ${resultsText}`,
        `Challenges and limitations: ${challengesText}`,
    ].join("\n");

    return { majorActivities: acts.length, outputRecords, uniqueLabel, activitiesText, reachText, resultsText, challengesText, text };
}
