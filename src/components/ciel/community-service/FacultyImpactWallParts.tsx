"use client";

import { useMemo, useState, type ReactNode } from "react";
import MultiSelectFilter from "@/components/admin/MultiSelectFilter";
import ImpactWallCiiRing from "@/components/ciel/community-service/ImpactWallCiiRing";
import { SdgBadges } from "@/components/ciel/sdg/SdgBadge";
import FlashcardPeople from "@/components/ciel/community-service/FlashcardPeople";
import { ImpactModal, ImpactTag, KIND_THEME, fieldClass, fmtDay, ghostBtn, labelClass, primaryActionClass } from "@/components/ciel/community-service/StudentImpactWallParts";
import { uniFormatPkr, uniResourceAmountText, type UniImpactRecord, type UniResourceSource } from "@/utils/universityImpactWall";
import {
    DATE_BASES,
    EMPTY_WALL_FILTERS,
    RANKED_OPTIONS,
    WALL_TABS,
    ciiRangeError,
    dateRangeError,
    wallFilterOptions,
    type WallFilters,
    type WallItem,
    type WallKind,
    type WallTab,
} from "@/utils/facultyImpactWallFilters";

/** Colours per record type: SCI teal, QCI blue and Resources amber as on the university wall; one each for the academic pathways. */
export const FACULTY_KIND_THEME: Record<WallTab, { solid: string; cover: string; short: string }> = {
    all: { solid: KIND_THEME.overview.solid, cover: KIND_THEME.overview.cover, short: "All" },
    community: { solid: KIND_THEME.sci.solid, cover: KIND_THEME.sci.cover, short: "SCI" },
    qci: { solid: KIND_THEME.qci.solid, cover: KIND_THEME.qci.cover, short: "QCI" },
    coursework: { solid: "#4a55a2", cover: "linear-gradient(120deg,#39437f,#5d68b8)", short: "Coursework" },
    fyp: { solid: "#6f4a9e", cover: "linear-gradient(120deg,#573a7d,#8660b5)", short: "FYP / Thesis" },
    startup: { solid: "#9a4436", cover: "linear-gradient(120deg,#7a3529,#b65a48)", short: "Startup" },
    resources: { solid: KIND_THEME.resources.solid, cover: KIND_THEME.resources.cover, short: "Resources" },
};

export const FACULTY_TAB_LABEL = (id: WallTab): string => (id === "all" ? "Faculty overview" : (WALL_TABS.find((t) => t.id === id)?.label ?? id));

export const FACULTY_SOURCE_LABEL: Record<UniResourceSource, string> = {
    institution: "Institution",
    student: "Student team",
    external: "External contributor",
};

/** The faculty member's own contribution: acknowledged to their account (GET /contributions/me) or a Section 5 line naming their email. */
export const isOwnContribution = (r: UniImpactRecord) => r.key.startsWith("resources:ack:") || r.resource?.byAccount === true;

/** Button colours of the academic pathways (written out so Tailwind generates them). */
const ACADEMIC_BUTTON: Record<"coursework" | "fyp" | "startup", string> = {
    coursework: "border-[#4a55a2] bg-[#4a55a2]",
    fyp: "border-[#6f4a9e] bg-[#6f4a9e]",
    startup: "border-[#9a4436] bg-[#9a4436]",
};

/** The university wall's primary button, in the colour of the record's pathway. */
export function facultyPrimaryClass(kind: WallKind): string {
    if (kind === "qci") return primaryActionClass("qci");
    if (kind === "resources") return primaryActionClass("resources");
    if (kind === "community") return primaryActionClass("sci");
    return primaryActionClass("sci").replace("border-[#105c55] bg-[#105c55]", ACADEMIC_BUTTON[kind]);
}

export function FacultyTabs({
    tabs,
    tab,
    counts,
    newCounts,
    onChange,
}: {
    /** The tabs this wall shows, with their labels. */
    tabs: { id: WallTab; label: string }[];
    tab: WallTab;
    counts: Record<WallTab, number>;
    newCounts: Partial<Record<WallTab, number>>;
    onChange: (tab: WallTab) => void;
}) {
    return (
        <div
            className={`my-5 grid grid-cols-2 gap-2.5 ${tabs.length > 4 ? "md:grid-cols-4 xl:grid-cols-7" : "lg:grid-cols-4"}`}
            role="tablist"
            aria-label="Impact record types"
        >
            {tabs.map((t) => {
                const selected = t.id === tab;
                return (
                    <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => onChange(t.id)}
                        className={`min-h-[90px] rounded-[9px] border px-4 py-4 text-left text-[13px] font-semibold transition hover:shadow-[0_2px_8px_#143b4020] focus-visible:outline-[3px] focus-visible:outline-[#61bbab] ${
                            selected ? "border-transparent text-white" : "border-[#d6e3e4] bg-white text-[#174b4c]"
                        }`}
                        style={selected ? { background: FACULTY_KIND_THEME[t.id].solid } : undefined}
                    >
                        <b className="mb-1.5 block text-[15px] leading-tight">{t.label}</b>
                        {counts[t.id]} {counts[t.id] === 1 ? "record" : "records"}{" "}
                        {newCounts[t.id] ? (
                            <ImpactTag tone="new" className="ml-1">
                                {newCounts[t.id]} new
                            </ImpactTag>
                        ) : null}
                    </button>
                );
            })}
        </div>
    );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
    return (
        <div className="min-w-0">
            <small className="block text-[12px] text-[#657b81]">{label}</small>
            {typeof value === "string" || value == null ? (
                <b className="mt-1 block truncate text-[13px] text-[#16383e]" title={value ?? undefined}>
                    {value || "—"}
                </b>
            ) : (
                <div className="mt-1 min-w-0">{value}</div>
            )}
        </div>
    );
}

type Loose = Record<string, unknown>;
const txt = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");

/** What a card's big line says for each kind (the university card's score / activity / resource block). */
function CardBody({ item, source, linked }: { item: WallItem; source: unknown; linked: ReactNode }) {
    const src = (source && typeof source === "object" ? source : {}) as Loose;
    if (item.kind === "resources") {
        const r = source as UniImpactRecord;
        const res = r.resource;
        if (!res) return null;
        const label = isOwnContribution(r) ? "Your contribution" : FACULTY_SOURCE_LABEL[res.source];
        return (
            <div>
                <div className="rounded-md border-l-4 border-[#ad843d] bg-[#fbf6ed] p-2.5">
                    <small className="line-clamp-1 text-[12px] text-[#657b81]" title={res.sourceType}>
                        {label} · {res.kind}
                        {res.kind === "In-kind" && res.type ? ` · ${res.type}` : ""}
                    </small>
                    <h4 className="break-words text-[22px] font-semibold leading-tight text-[#16383e]">{uniResourceAmountText(res)}</h4>
                    <small className="text-[12px] text-[#657b81]">
                        {res.joint
                            ? "Given together with the student team"
                            : res.kind === "Cash"
                              ? res.cashPkr != null
                                  ? "Verified cash"
                                  : "Other currency · not in PKR totals"
                              : res.valuePkr != null
                                ? `${uniFormatPkr(res.valuePkr)} estimated value`
                                : "No monetary valuation"}
                    </small>
                </div>
                {linked}
            </div>
        );
    }
    if (item.kind === "community") {
        return (
            <div className="flex items-center gap-3">
                <ImpactWallCiiRing score={item.cii} />
                <div className="min-w-0">
                    <small className="text-[12px] text-[#657b81]">Composite Impact Index</small>
                    <b className="block text-[14px] text-[#16383e]">{item.cii != null ? "Verified CII / 100" : "CII not published yet"}</b>
                    {item.level ? <small className="text-[12px] text-[#657b81]">{item.level}</small> : null}
                </div>
            </div>
        );
    }
    const [label, big, small] =
        item.kind === "qci"
            ? [
                  `Verified quick activity${item.category ? ` · ${item.category}` : ""}`,
                  item.hours ? `${item.hours} verified ${item.hours === 1 ? "hour" : "hours"}` : "Verified activity",
                  txt(src.location),
              ]
            : item.kind === "coursework"
              ? ["Faculty-approved coursework", txt(src.course) || "Coursework project", item.period ?? ""]
              : item.kind === "fyp"
                ? ["Supervised FYP / Thesis", item.programmes[0] || "Final year project", item.year ? `Graduation ${item.year}` : ""]
                : ["Supervised venture", txt((src.ideaInfo as Loose | undefined)?.sector) || "Startup / Business", txt((src.ideaInfo as Loose | undefined)?.pitch)];
    return (
        <div>
            <small className="line-clamp-1 text-[12px] text-[#657b81]">{label}</small>
            <h4 className="line-clamp-2 break-words text-[22px] font-semibold leading-tight text-[#16383e]">{big}</h4>
            {small ? <small className="line-clamp-1 text-[12px] text-[#657b81]">{small}</small> : null}
        </div>
    );
}

/** "Linked to": the Community Service package a resource went to: its card on this wall, else its public page. */
export function LinkedProject({ record, onOpenLinked }: { record: UniImpactRecord; onOpenLinked?: () => void }) {
    const res = record.resource;
    if (!res) return null;
    const label = (
        <>
            <small className="block text-[11px] font-semibold uppercase tracking-wide text-[#8a6414]">Linked to{res.linkedCode ? ` · ${res.linkedCode}` : ""}</small>
            <b className="mt-0.5 block line-clamp-2 text-[13px] text-[#16383e]">{res.linkedTitle}</b>
        </>
    );
    const box = "mt-2.5 block w-full rounded-[10px] border border-[#f1dbb4] bg-[#fffaf2] p-2.5 text-left";
    if (onOpenLinked) {
        return (
            <button type="button" className={`${box} hover:border-[#e2c088]`} onClick={onOpenLinked}>
                {label}
                <small className="mt-0.5 block text-[12px] font-semibold text-[#105c55]">Show package on the wall →</small>
            </button>
        );
    }
    if (res.projectUrl) {
        return (
            <a href={res.projectUrl} target="_blank" rel="noopener noreferrer" className={`${box} hover:border-[#e2c088]`}>
                {label}
                <small className="mt-0.5 block text-[12px] font-semibold text-[#105c55]">View verified project ↗</small>
            </a>
        );
    }
    return <div className={box}>{label}</div>;
}

/** One verified record as a package card (the university wall's card: cover, headline block, facts, actions). */
export function FacultyRecordCard({
    item,
    source,
    isNew,
    highlighted,
    primary,
    secondary,
    onOpenLinked,
}: {
    item: WallItem;
    source: unknown;
    isNew: boolean;
    highlighted?: boolean;
    primary: ReactNode;
    secondary?: ReactNode;
    /** Resources: jump to the project's card on this wall. */
    onOpenLinked?: () => void;
}) {
    const theme = FACULTY_KIND_THEME[item.kind];
    const src = (source && typeof source === "object" ? source : {}) as Loose;
    const resource = item.kind === "resources" ? (source as UniImpactRecord) : null;
    const sdgs = <SdgBadges sdgs={item.sdgs} size="xs" />;
    const stats: [string, ReactNode][] =
        item.kind === "resources" && resource?.resource
            ? [
                  ["Contributor", resource.resource.contributor],
                  ["SDGs", sdgs],
                  ["Funding source", isOwnContribution(resource) ? "You" : FACULTY_SOURCE_LABEL[resource.resource.source]],
                  ["Programme", item.programmes[0] ?? ""],
              ]
            : item.kind === "community"
              ? [
                    ["Verified hours", item.hours ? `${item.hours} h` : ""],
                    ["SDGs", sdgs],
                    ["Students", item.students.join(", ")],
                    ["Programme", item.programmes[0] ?? ""],
                ]
              : item.kind === "qci"
                ? [
                      ["Verified hours", item.hours ? `${item.hours} h` : ""],
                      ["SDGs", sdgs],
                      ["Students credited", item.students.length ? String(item.students.length) : ""],
                      ["People reached", typeof src.peopleReached === "number" ? String(src.peopleReached) : ""],
                  ]
                : [
                      ["Students", item.students.join(", ")],
                      ["SDGs", sdgs],
                      ["Department", item.departments[0] ?? ""],
                      ["Programme", item.programmes[0] ?? ""],
                  ];
    const subline = resource != null ? [resource.department, resource.partner] : [item.departments[0] || item.programmes[0], item.partners[0]];
    const sub = subline.filter((v) => v && v !== "—").join(" · ");
    const footer = [item.period, fmtDay((item.published || item.date || "").slice(0, 10)), item.code].filter((v) => v && v !== "—");
    return (
        <article
            id={`faculty-impact-${item.key}`}
            className={`flex flex-col overflow-hidden rounded-[15px] border bg-white shadow-[0_4px_13px_#183d4010] transition ${
                highlighted ? "border-[#f0b44c] ring-4 ring-[#ffe6be]" : "border-[#dce7e7]"
            }`}
            data-impact-kind={item.kind}
        >
            <div className="min-h-[154px] p-[18px] text-white" style={{ background: theme.cover }}>
                <div className="flex items-center justify-between gap-2">
                    <small className="truncate text-[12px] text-[#e0f4f2]">
                        {theme.short} · {item.year || "—"}
                    </small>
                    <span className="flex shrink-0 gap-1.5">
                        <ImpactTag tone="glass">✓ Verified</ImpactTag>
                        {isNew ? <ImpactTag tone="new">NEW</ImpactTag> : null}
                    </span>
                </div>
                <h3 className="mb-2 mt-3 line-clamp-2 break-words text-[21px] font-semibold leading-[1.1] [overflow-wrap:anywhere]" title={item.title}>
                    {item.title}
                </h3>
                <small className="block truncate text-[12px] text-[#e0f4f2]" title={sub}>
                    {sub}
                </small>
            </div>
            <div className="flex flex-1 flex-col gap-3 p-[17px]">
                {item.people ? <FlashcardPeople {...item.people} /> : null}
                <CardBody item={item} source={source} linked={resource ? <LinkedProject record={resource} onOpenLinked={onOpenLinked} /> : null} />
                <div className="grid grid-cols-2 gap-2 border-y border-[#e4eded] py-3">
                    {stats.map(([label, value]) => (
                        <Stat key={label} label={label} value={value} />
                    ))}
                </div>
                <small className="-mt-1 truncate text-[11px] text-[#657b81]" title={footer.join(" · ")}>
                    {footer.join(" · ")}
                </small>
                <div className="mt-auto flex flex-wrap gap-2">
                    {primary}
                    {secondary}
                </div>
            </div>
        </article>
    );
}

/** Keys the "Advanced filters" dialog edits (search, year and academic period sit on the page). */
const ADVANCED_KEYS = ["dateBasis", "from", "to", "department", "programme", "student", "coFaculty", "sdg", "partner", "category", "level", "minCii", "maxCii", "ranked"] as const;

export function advancedFilterCount(f: WallFilters): number {
    return ADVANCED_KEYS.filter((k) => {
        if (k === "dateBasis") return false;
        const v = f[k];
        return Array.isArray(v) ? v.length > 0 : Boolean(String(v).trim());
    }).length;
}

/**
 * "Advanced filters": date basis with a From / To range, Academic (department, programme, student,
 * co-faculty), Impact, SDGs & partnerships (QCI activity category on the QCI tab) and, outside QCI and
 * Resources, Achievement (CII level, CII range and Recognition).
 */
export function FacultyFiltersModal({
    tab,
    items,
    value,
    onApply,
    onClose,
}: {
    tab: WallTab;
    /** Every record on the wall, so the dropdowns offer what exists. */
    items: ReadonlyArray<WallItem>;
    value: WallFilters;
    onApply: (next: WallFilters) => void;
    onClose: () => void;
}) {
    const [draft, setDraft] = useState<WallFilters>(value);
    const [error, setError] = useState<string | null>(null);
    const options = useMemo(() => wallFilterOptions(items), [items]);
    const set = <K extends keyof WallFilters>(key: K, v: WallFilters[K]) => setDraft((d) => ({ ...d, [key]: v }));
    const isQci = tab === "qci";
    const achievement = tab !== "qci" && tab !== "resources";
    const apply = () => {
        const problem = dateRangeError(draft) || (achievement ? ciiRangeError(draft) : null);
        if (problem) {
            setError(problem);
            return;
        }
        onApply(draft);
    };
    const reset = () => {
        const next = { ...draft };
        for (const k of ADVANCED_KEYS) (next as Record<string, unknown>)[k] = EMPTY_WALL_FILTERS[k];
        setDraft(next);
        setError(null);
    };
    const group = "mt-4 text-[12px] font-bold uppercase tracking-wide text-[#657b81]";
    return (
        <ImpactModal title="Advanced filters" onClose={onClose} wide>
            <h3 className={group.replace("mt-4 ", "")}>Dates</h3>
            <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div>
                    <label className={labelClass} htmlFor="fw-basis">
                        Date basis
                    </label>
                    <select id="fw-basis" className={fieldClass} value={draft.dateBasis} onChange={(e) => set("dateBasis", e.target.value as WallFilters["dateBasis"])}>
                        {DATE_BASES.map((b) => (
                            <option key={b.id} value={b.id}>
                                {b.label}
                            </option>
                        ))}
                    </select>
                </div>
                <div>
                    <label className={labelClass} htmlFor="fw-from">
                        From
                    </label>
                    <input id="fw-from" type="date" className={fieldClass} value={draft.from} onChange={(e) => set("from", e.target.value)} />
                </div>
                <div>
                    <label className={labelClass} htmlFor="fw-to">
                        To
                    </label>
                    <input id="fw-to" type="date" className={fieldClass} value={draft.to} onChange={(e) => set("to", e.target.value)} />
                </div>
            </div>

            <h3 className={group}>Academic filters</h3>
            <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <MultiSelectFilter label="Department" options={options.department} value={draft.department} onChange={(v) => set("department", v)} />
                <MultiSelectFilter label="Programme" options={options.programme} value={draft.programme} onChange={(v) => set("programme", v)} />
                <MultiSelectFilter label="Student" options={options.student} value={draft.student} onChange={(v) => set("student", v)} />
                <MultiSelectFilter label="Co-faculty" options={options.coFaculty} value={draft.coFaculty} onChange={(v) => set("coFaculty", v)} />
            </div>

            <h3 className={group}>Impact, SDGs & partnerships</h3>
            <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <MultiSelectFilter label="SDG" options={options.sdg} value={draft.sdg} onChange={(v) => set("sdg", v)} />
                <MultiSelectFilter label="Partner / contributor" options={options.partner} value={draft.partner} onChange={(v) => set("partner", v)} />
                {isQci ? (
                    <div>
                        <label className={labelClass} htmlFor="fw-category">
                            QCI activity category
                        </label>
                        <select id="fw-category" className={fieldClass} value={draft.category} onChange={(e) => set("category", e.target.value)}>
                            <option value="">All activities</option>
                            {options.category.map((o) => (
                                <option key={o.id} value={o.id}>
                                    {o.label}
                                </option>
                            ))}
                        </select>
                    </div>
                ) : null}
            </div>

            {achievement ? (
                <>
                    <h3 className={group}>Achievement (Community Service CII & ranking)</h3>
                    <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        <div>
                            <label className={labelClass} htmlFor="fw-level">
                                CII level
                            </label>
                            <select id="fw-level" className={fieldClass} value={draft.level} onChange={(e) => set("level", e.target.value)}>
                                <option value="">All levels</option>
                                {options.level.map((o) => (
                                    <option key={o.id} value={o.id}>
                                        {o.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={labelClass} htmlFor="fw-min">
                                Minimum CII
                            </label>
                            <input id="fw-min" type="number" min={0} max={100} className={fieldClass} value={draft.minCii} onChange={(e) => set("minCii", e.target.value)} />
                        </div>
                        <div>
                            <label className={labelClass} htmlFor="fw-max">
                                Maximum CII
                            </label>
                            <input id="fw-max" type="number" min={0} max={100} className={fieldClass} value={draft.maxCii} onChange={(e) => set("maxCii", e.target.value)} />
                        </div>
                        <div>
                            <label className={labelClass} htmlFor="fw-ranked">
                                Recognition
                            </label>
                            <select id="fw-ranked" className={fieldClass} value={draft.ranked} onChange={(e) => set("ranked", e.target.value as WallFilters["ranked"])}>
                                <option value="">All</option>
                                {RANKED_OPTIONS.map((o) => (
                                    <option key={o.id} value={o.id}>
                                        {o.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                </>
            ) : null}

            {error ? (
                <p className="mt-3 text-[12px] font-semibold text-[#a8322a]" role="alert">
                    {error}
                </p>
            ) : null}
            <div className="mt-5 flex flex-wrap gap-2">
                <button type="button" className={primaryActionClass("sci")} onClick={apply}>
                    Apply filters
                </button>
                <button type="button" className={ghostBtn} onClick={reset}>
                    Reset all
                </button>
                <button type="button" className={ghostBtn} onClick={onClose}>
                    Cancel
                </button>
            </div>
        </ImpactModal>
    );
}

export function FacultyNotificationsModal({
    items,
    onView,
    onMarkAll,
    onClose,
}: {
    items: WallItem[];
    onView: (item: WallItem) => void;
    onMarkAll: () => void;
    onClose: () => void;
}) {
    return (
        <ImpactModal title="Impact notifications" onClose={onClose}>
            <p className="text-[13px] text-[#657b81]">
                {items.length} unread {items.length === 1 ? "update" : "updates"} · verified since your last visit.
            </p>
            {items.length ? (
                <>
                    <ul className="my-3 space-y-2">
                        {items.map((item) => (
                            <li key={item.key} className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dde8e5] py-3">
                                <div className="min-w-0">
                                    <b className="block truncate text-[13px]">
                                        ● {FACULTY_KIND_THEME[item.kind].short} · {item.title}
                                    </b>
                                    <small className="block truncate text-[12px] text-[#657b81]">
                                        {[item.departments[0], item.kind === "resources" ? "Verified resource received" : "Verified record received", fmtDay((item.published || item.date || "").slice(0, 10))]
                                            .filter(Boolean)
                                            .join(" · ")}
                                    </small>
                                </div>
                                <button type="button" className={ghostBtn} onClick={() => onView(item)}>
                                    View record
                                </button>
                            </li>
                        ))}
                    </ul>
                    <button type="button" className={ghostBtn} onClick={onMarkAll}>
                        Mark all as read
                    </button>
                </>
            ) : (
                <p className="mt-3 text-[13px] text-[#657b81]">No new records. You are all caught up.</p>
            )}
        </ImpactModal>
    );
}
