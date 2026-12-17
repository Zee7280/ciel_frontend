"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import ImpactWallCiiRing from "@/components/ciel/community-service/ImpactWallCiiRing";
import CommunityFlashCard from "@/components/ciel/community-service/CommunityFlashCard";
import { ContributionStrip, type MyContributionItem } from "@/components/ciel/MyResourceContributions";
import {
    EMPTY_IMPACT_FILTERS,
    IMPACT_WALL_TABS,
    resourceAmountText,
    formatPkr,
    type ImpactKind,
    type ImpactMetric,
    type ImpactWallFilters,
    type ImpactWallRecord,
    type ImpactWallTab,
} from "@/utils/studentImpactWall";

/** Colours per record type (My Impact Wall design): SCI teal, QCI blue, Resources amber. */
export const KIND_THEME: Record<ImpactKind | "overview", { solid: string; cover: string; label: string }> = {
    overview: { solid: "#105c55", cover: "linear-gradient(120deg,#104f50,#168674)", label: "Overview" },
    sci: { solid: "#105c55", cover: "linear-gradient(120deg,#104f50,#168674)", label: "SCI" },
    qci: { solid: "#216b99", cover: "linear-gradient(120deg,#194d78,#3189b8)", label: "QCI" },
    resources: { solid: "#94631f", cover: "linear-gradient(120deg,#76501b,#aa803a)", label: "RESOURCE CONTRIBUTION" },
};

export const fieldClass =
    "w-full rounded-lg border border-[#d6e3e4] bg-white px-3 py-2.5 text-[13px] text-[#16383e] outline-none focus-visible:ring-[3px] focus-visible:ring-[#61bbab]";
export const labelClass = "mb-1.5 block text-[12px] font-semibold text-[#16383e]";
export const ghostBtn =
    "whitespace-nowrap rounded-[9px] border border-[#d6e3e4] bg-white px-3.5 py-2.5 text-[13px] font-semibold text-[#174b4c] hover:shadow-[0_2px_8px_#143b4020] focus-visible:outline-[3px] focus-visible:outline-[#61bbab]";

export function fmtDay(iso: string): string {
    if (!iso) return "—";
    const d = new Date(`${iso}T00:00:00`);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function sdgText(sdgs: number[]): string {
    return sdgs.length ? sdgs.map((n) => `SDG ${n}`).join(" + ") : "—";
}

function Tag({ children, tone = "green", className = "" }: { children: ReactNode; tone?: "green" | "new" | "glass"; className?: string }) {
    const tones = {
        green: "bg-[#e5f4ed] text-[#17664e]",
        new: "bg-[#ffe6be] text-[#794400]",
        glass: "bg-white/15 text-white",
    };
    return <span className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-bold ${tones[tone]} ${className}`}>{children}</span>;
}

export { Tag as ImpactTag };

export function ImpactTabs({
    tab,
    counts,
    newCounts,
    onChange,
}: {
    tab: ImpactWallTab;
    counts: Record<ImpactWallTab, number>;
    newCounts: Record<ImpactWallTab, number>;
    onChange: (tab: ImpactWallTab) => void;
}) {
    return (
        <div className="my-5 grid grid-cols-2 gap-2.5 lg:grid-cols-4" role="tablist" aria-label="Impact record types">
            {IMPACT_WALL_TABS.map((t) => {
                const selected = t.id === tab;
                return (
                    <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => onChange(t.id)}
                        className={`min-h-[77px] rounded-[9px] border px-4 py-4 text-left text-[13px] font-semibold transition hover:shadow-[0_2px_8px_#143b4020] focus-visible:outline-[3px] focus-visible:outline-[#61bbab] ${
                            selected ? "border-transparent text-white" : "border-[#d6e3e4] bg-white text-[#174b4c]"
                        }`}
                        style={selected ? { background: KIND_THEME[t.id].solid } : undefined}
                    >
                        <b className="mb-1.5 block text-[15px]">{t.label}</b>
                        {counts[t.id]} {counts[t.id] === 1 ? "record" : "records"}{" "}
                        {newCounts[t.id] ? <Tag tone="new" className="ml-1">New {newCounts[t.id]}</Tag> : null}
                    </button>
                );
            })}
        </div>
    );
}

export function ImpactMetrics({ metrics }: { metrics: ImpactMetric[] }) {
    return (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {metrics.map((m) => (
                <div key={m.label} className="rounded-[15px] border border-[#dce7e7] bg-white p-[18px]">
                    <small className="block text-[12px] text-[#657b81]">{m.label}</small>
                    <strong className="my-2 block break-words text-[26px] font-semibold leading-tight text-[#16383e] sm:text-[30px]">{m.value}</strong>
                    <small className="block text-[12px] text-[#657b81]">{m.note}</small>
                </div>
            ))}
        </div>
    );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
    return (
        <div className="min-w-0">
            <small className="block text-[12px] text-[#657b81]">{label}</small>
            <b className="mt-1 block truncate text-[13px] text-[#16383e]" title={typeof value === "string" ? value : undefined}>
                {value}
            </b>
        </div>
    );
}

/** One verified record as a package card: cover, role, score / hours / amount, four facts, two actions. */
export function ImpactRecordCard({
    record: r,
    isNew,
    highlighted,
    primary,
    secondary,
    onOpenLinked,
}: {
    record: ImpactWallRecord;
    isNew: boolean;
    highlighted?: boolean;
    primary: ReactNode;
    secondary: ReactNode;
    /** Jump to the linked SCI card on this wall (resource records whose project is here). */
    onOpenLinked?: () => void;
}) {
    const theme = KIND_THEME[r.kind];
    const resource = r.resource;
    return (
        <article
            id={`impact-${r.key}`}
            className={`flex flex-col overflow-hidden rounded-[15px] border bg-white shadow-[0_4px_13px_#183d4010] transition ${
                highlighted ? "border-[#f0b44c] ring-4 ring-[#ffe6be]" : "border-[#dce7e7]"
            }`}
            data-impact-kind={r.kind}
        >
            <div className="min-h-[154px] p-[18px] text-white" style={{ background: theme.cover }}>
                <div className="flex items-center justify-between gap-2">
                    <small className="truncate text-[12px] text-[#e0f4f2]">
                        {theme.label} · {r.date.slice(0, 4) || "—"}
                    </small>
                    <Tag tone="glass" className="shrink-0">
                        ✓ Verified
                    </Tag>
                </div>
                <h3 className="mb-2 mt-3 line-clamp-2 break-words text-[21px] font-semibold leading-[1.1] [overflow-wrap:anywhere]" title={r.title}>
                    {r.title}
                </h3>
                <small className="block truncate text-[12px] text-[#e0f4f2]" title={r.org}>
                    {r.org}
                </small>
            </div>
            <div className="flex flex-1 flex-col gap-3 p-[17px]">
                <div className="flex items-center justify-between gap-2">
                    <Tag>{r.role}</Tag>
                    {isNew ? <Tag tone="new">NEW</Tag> : null}
                </div>
                {resource ? (
                    <div>
                        <small className="line-clamp-1 text-[12px] text-[#657b81]" title={resource.type}>
                            {resource.by === "team"
                                ? resource.kind === "Cash"
                                    ? "Student team cash"
                                    : `Student team in-kind${resource.type ? ` · ${resource.type}` : ""}`
                                : resource.kind === "Cash"
                                  ? "Verified cash contribution"
                                  : `Verified in-kind contribution${resource.type ? ` · ${resource.type}` : ""}`}
                        </small>
                        <h4 className="break-words text-[24px] font-semibold leading-tight text-[#16383e]">{resourceAmountText(resource)}</h4>
                        <small className="text-[12px] text-[#657b81]">
                            {resource.joint
                                ? "Given together with an outside contributor"
                                : resource.by === "team"
                                  ? `Credited to ${resource.creditedTo.length ? resource.creditedTo.join(", ") : "the student team"}`
                                  : resource.kind === "Cash"
                                    ? "Monetary donation"
                                    : resource.valuePkr != null
                                      ? `Estimated value: ${formatPkr(resource.valuePkr)}`
                                      : "Value not assessed"}
                        </small>
                        <LinkedProject resource={resource} onOpenLinked={onOpenLinked} />
                    </div>
                ) : r.kind === "sci" ? (
                    <div className="flex items-center gap-3">
                        <ImpactWallCiiRing score={r.cii} />
                        <div className="min-w-0">
                            <small className="text-[12px] text-[#657b81]">Composite Impact Index / 100</small>
                            <b className="line-clamp-2 block text-[14px] text-[#16383e]">{r.recognition}</b>
                        </div>
                    </div>
                ) : (
                    <div>
                        <small className="text-[12px] text-[#657b81]">Quick Community Impact · {r.category}</small>
                        <h4 className="text-[24px] font-semibold leading-tight text-[#16383e]">
                            {r.hours != null ? `${r.hours} verified ${r.hours === 1 ? "hour" : "hours"}` : "Verified activity"}
                        </h4>
                        <Tag className="mt-1">Activity verified</Tag>
                    </div>
                )}
                <div className="grid grid-cols-2 gap-2 border-y border-[#e4eded] py-3">
                    <Stat
                        label={resource ? "Contributed by" : "Verified hours"}
                        value={resource ? (resource.by === "team" ? (resource.joint ? "Team + outside" : "Student team") : "You") : r.hours != null ? `${r.hours}h` : "—"}
                    />
                    <Stat label="SDG" value={sdgText(r.sdgs)} />
                    <Stat label="Verified / published" value={fmtDay(r.date)} />
                    <Stat
                        label={resource ? "Recognition" : r.kind === "qci" ? "Ranking" : "University rank"}
                        value={resource ? (resource.by === "team" ? "Team credit" : "Acknowledged") : r.rank != null ? `#${r.rank}` : "Not ranked"}
                    />
                </div>
                <small className="-mt-1 truncate text-[11px] text-[#657b81]" title={r.code}>
                    ID {r.code}
                    {r.nationalRank != null ? ` · National rank #${r.nationalRank}` : ""}
                </small>
                <div className="mt-auto flex flex-wrap gap-2">
                    {primary}
                    {secondary}
                </div>
            </div>
        </article>
    );
}

/**
 * "Linked to": the Structured Community Impact project a resource went to. Opens that project's
 * card on this wall when it is here, else its public verified-report page.
 */
function LinkedProject({ resource, onOpenLinked }: { resource: ImpactWallRecord["resource"]; onOpenLinked?: () => void }) {
    if (!resource) return null;
    const label = (
        <>
            <small className="block text-[11px] font-semibold uppercase tracking-wide text-[#8a6414]">Linked to · Structured Community Impact</small>
            <b className="line-clamp-2 block text-[13px] text-[#16383e]">{resource.project}</b>
        </>
    );
    const box = "mt-2 block w-full rounded-[10px] border border-[#f1dbb4] bg-[#fff9ef] px-3 py-2 text-left";
    if (resource.linkedKey && onOpenLinked) {
        return (
            <button type="button" className={`${box} hover:border-[#e2c088]`} onClick={onOpenLinked} title="Show this project on your wall">
                {label}
                <small className="mt-0.5 block text-[12px] font-semibold text-[#105c55]">Show project on my wall →</small>
            </button>
        );
    }
    if (resource.projectUrl) {
        return (
            <a href={resource.projectUrl} target="_blank" rel="noopener noreferrer" className={`${box} hover:border-[#e2c088]`}>
                {label}
                <small className="mt-0.5 block text-[12px] font-semibold text-[#105c55]">View verified project ↗</small>
            </a>
        );
    }
    return <div className={box}>{label}</div>;
}

/** A student-team resource: what was given, who it is credited to and the project it went to. */
export function TeamResourceModal({
    record,
    packageHref,
    onOpenLinked,
    onClose,
}: {
    record: ImpactWallRecord;
    packageHref: string | null;
    onOpenLinked: () => void;
    onClose: () => void;
}) {
    const res = record.resource;
    if (!res) return null;
    const rows: [string, string][] = [
        ["What", res.type || "Resource"],
        ["How much", resourceAmountText(res)],
        ["What it made possible", res.purpose || "—"],
        ["Contributed by", res.joint ? "The student team with an outside contributor" : "The student team"],
        ["Credited to", res.creditedTo.join(", ") || "The student team"],
        ["Project", res.project],
        ["Verified / published", fmtDay(record.date)],
        ["Record", record.code],
    ];
    return (
        <ImpactModal title={record.title} onClose={onClose}>
            <dl className="grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-2">
                {rows.map(([k, v]) => (
                    <div key={k} className="min-w-0">
                        <dt className="text-[12px] text-[#657b81]">{k}</dt>
                        <dd className="break-words text-[14px] font-semibold text-[#16383e]">{v}</dd>
                    </div>
                ))}
            </dl>
            <p className="mt-3 text-[12px] text-[#657b81]">
                From Section 5 of the published report. Team resources are credited to the whole team, as the report shows; they do
                not add attendance hours, CII scores or rankings.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
                {packageHref ? (
                    <Link href={packageHref} className={primaryActionClass("resources")}>
                        View project package →
                    </Link>
                ) : null}
                <button type="button" className={ghostBtn} onClick={onOpenLinked}>
                    Show project on my wall
                </button>
            </div>
        </ImpactModal>
    );
}

/** Solid card button in the record's colour (link or button). */
export function primaryActionClass(kind: ImpactKind): string {
    return `flex-1 whitespace-nowrap rounded-[9px] border px-3.5 py-2.5 text-center text-[13px] font-semibold text-white hover:opacity-95 focus-visible:outline-[3px] focus-visible:outline-[#61bbab] ${
        kind === "qci" ? "border-[#216b99] bg-[#216b99]" : kind === "resources" ? "border-[#94631f] bg-[#94631f]" : "border-[#105c55] bg-[#105c55]"
    }`;
}

/** Centred dialog: Escape or a click outside closes it; body scroll is locked while open. */
export function ImpactModal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => {
            document.body.style.overflow = prev;
            window.removeEventListener("keydown", onKey);
        };
    }, [onClose]);
    return (
        <div
            className="fixed inset-0 z-[120] flex items-center justify-center overflow-auto bg-[#102f3b88] p-4"
            role="presentation"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label={title}
                className={`max-h-[90vh] w-full overflow-auto rounded-2xl border border-[#d6e3e4] bg-white p-6 text-[#16383e] ${wide ? "max-w-[760px]" : "max-w-[620px]"}`}
            >
                <div className="mb-3 flex items-start justify-between gap-3">
                    <h2 className="text-[24px] font-semibold leading-tight">{title}</h2>
                    <button type="button" onClick={onClose} className={ghostBtn} aria-label="Close">
                        ×
                    </button>
                </div>
                {children}
            </div>
        </div>
    );
}

/** "Filters" dialog: verified date range, partner / organisation, SDG and role. */
export function ImpactFiltersModal({
    value,
    options,
    onApply,
    onClose,
}: {
    value: ImpactWallFilters;
    options: { orgs: string[]; roles: string[]; sdgs: number[] };
    onApply: (next: Pick<ImpactWallFilters, "from" | "to" | "org" | "sdg" | "role">) => void;
    onClose: () => void;
}) {
    const [draft, setDraft] = useState({ from: value.from, to: value.to, org: value.org, sdg: value.sdg, role: value.role });
    const [error, setError] = useState("");
    const set = (k: keyof typeof draft) => (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [k]: e.target.value }));
    const select = (k: "org" | "sdg" | "role", label: string, values: { value: string; label: string }[]) => (
        <div>
            <label className={labelClass} htmlFor={`impact-adv-${k}`}>
                {label}
            </label>
            <select id={`impact-adv-${k}`} className={fieldClass} value={draft[k]} onChange={set(k)}>
                <option value="">All</option>
                {values.map((v) => (
                    <option key={v.value} value={v.value}>
                        {v.label}
                    </option>
                ))}
            </select>
        </div>
    );
    return (
        <ImpactModal title="Filter your impact" onClose={onClose}>
            <p className="text-[13px] leading-relaxed text-[#657b81]">Date range refers to the verified publication or contribution date.</p>
            <div className="my-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                    <label className={labelClass} htmlFor="impact-adv-from">
                        From
                    </label>
                    <input id="impact-adv-from" type="date" className={fieldClass} value={draft.from} onChange={set("from")} />
                </div>
                <div>
                    <label className={labelClass} htmlFor="impact-adv-to">
                        To
                    </label>
                    <input id="impact-adv-to" type="date" className={fieldClass} value={draft.to} onChange={set("to")} />
                </div>
                {select("org", "Partner / organisation", options.orgs.map((o) => ({ value: o, label: o })))}
                {select("sdg", "SDG", options.sdgs.map((n) => ({ value: String(n), label: `SDG ${n}` })))}
                {select("role", "Contribution role", options.roles.map((o) => ({ value: o, label: o })))}
            </div>
            {error ? (
                <p className="mb-3 text-[12px] font-semibold text-[#b42318]" role="alert">
                    {error}
                </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
                <button
                    type="button"
                    className={primaryActionClass("sci")}
                    onClick={() => {
                        if (draft.from && draft.to && draft.from > draft.to) {
                            setError("Start date must precede end date.");
                            return;
                        }
                        onApply(draft);
                    }}
                >
                    Apply filters
                </button>
                <button
                    type="button"
                    className={ghostBtn}
                    onClick={() => {
                        const { from, to, org, sdg, role } = EMPTY_IMPACT_FILTERS;
                        onApply({ from, to, org, sdg, role });
                    }}
                >
                    Reset
                </button>
            </div>
        </ImpactModal>
    );
}

export function ImpactNotificationsModal({
    records,
    onView,
    onMarkAll,
    onClose,
}: {
    records: ImpactWallRecord[];
    onView: (r: ImpactWallRecord) => void;
    onMarkAll: () => void;
    onClose: () => void;
}) {
    return (
        <ImpactModal title="Impact notifications" onClose={onClose}>
            {records.length ? (
                <>
                    <p className="text-[13px] text-[#657b81]">Verified since your last visit.</p>
                    <ul className="my-3 space-y-2">
                        {records.map((r) => (
                            <li key={r.key} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e4eded] p-3">
                                <div className="min-w-0">
                                    <b className="block truncate text-[13px]">
                                        ● {r.kind === "resources" ? "New contribution acknowledgement" : "New verified impact package"}
                                    </b>
                                    <small className="block truncate text-[12px] text-[#657b81]">
                                        {r.title} · {IMPACT_WALL_TABS.find((t) => t.id === r.kind)?.label} · {fmtDay(r.date)}
                                    </small>
                                </div>
                                <button type="button" className={ghostBtn} onClick={() => onView(r)}>
                                    View record
                                </button>
                            </li>
                        ))}
                    </ul>
                    <button type="button" className={ghostBtn} onClick={onMarkAll}>
                        Mark all read
                    </button>
                </>
            ) : (
                <p className="text-[13px] text-[#657b81]">You are all caught up.</p>
            )}
        </ImpactModal>
    );
}

export type PendingContribution = {
    project_title?: string;
    resource_lines?: string[];
    submitted_at?: string;
    status?: string;
};

export function PendingContributionsModal({ pending, onClose }: { pending: PendingContribution[]; onClose: () => void }) {
    return (
        <ImpactModal title="Contribution status" onClose={onClose}>
            <p className="text-[13px] leading-relaxed text-[#657b81]">
                Contributions a student team named you for, still awaiting CIEL PK verification. They stay outside your verified
                analytics until the report is verified; then they move to Resource Contributions with an acknowledgement.
            </p>
            {pending.length ? (
                <ul className="mt-3 space-y-2">
                    {pending.map((p, i) => (
                        <li key={`${p.project_title}-${i}`} className="rounded-[10px] border border-[#f1dbb4] bg-[#fff7e8] p-3 text-[#78531d]">
                            <b className="block text-[13px]">{p.project_title || "Community Service project"}</b>
                            <small className="block text-[12px]">{(p.resource_lines || []).join(" · ") || "Contribution"}</small>
                            <small className="block text-[12px]">
                                Awaiting verification{p.submitted_at ? ` · named on ${fmtDay(p.submitted_at.slice(0, 10))}` : ""}
                            </small>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="mt-3 rounded-[10px] border border-[#dce7e7] bg-[#f6fafa] p-3 text-[13px] text-[#657b81]">
                    No contributions are waiting for verification.
                </p>
            )}
        </ImpactModal>
    );
}

/** A verified contribution: the project's flashcard (while live) with what this account gave and its certificate. */
export function ContributionDetailModal({ item, onClose }: { item: MyContributionItem; onClose: () => void }) {
    return (
        <ImpactModal title={item.project_title || "Resource contribution"} onClose={onClose} wide>
            <p className="mb-3 text-[13px] text-[#657b81]">
                {[item.partner_name, item.lead_name ? `Led by ${item.lead_name}` : "", item.verified_at ? `Verified ${fmtDay(item.verified_at.slice(0, 10))}` : ""]
                    .filter(Boolean)
                    .join(" · ")}
            </p>
            {item.card ? (
                <div className="mx-auto max-w-[420px]">
                    <CommunityFlashCard card={item.card} href={item.report_verify_url || undefined} actions={<ContributionStrip item={item} />} />
                </div>
            ) : (
                <ContributionStrip item={item} />
            )}
            <p className="mt-3 text-[12px] text-[#657b81]">
                Verified donations are recognised on their own: they do not earn attendance hours, CII scores or SCI/QCI rankings.
            </p>
        </ImpactModal>
    );
}

