"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import ImpactWallCiiRing from "@/components/ciel/community-service/ImpactWallCiiRing";
import CommunityFlashCard from "@/components/ciel/community-service/CommunityFlashCard";
import { SdgBadges } from "@/components/ciel/sdg/SdgBadge";
import FlashcardPeople from "@/components/ciel/community-service/FlashcardPeople";
import { ImpactModal, ImpactTag, KIND_THEME, fieldClass, fmtDay, ghostBtn, labelClass, primaryActionClass } from "@/components/ciel/community-service/StudentImpactWallParts";
import type { CommunityAwardCard } from "@/utils/communityAwardModel";
import type { ImpactWallViewer } from "@/utils/impactWallDistribution";
import {
    UNI_KIND_SHORT,
    uniAdvancedFiltersFor,
    uniFormatPkr,
    uniResourceAmountText,
    uniWallCopy,
    type UniAdvancedKey,
    type UniImpactFilters,
    type UniImpactRecord,
    type UniImpactTab,
    type UniMetric,
    type UniWallCopy,
} from "@/utils/universityImpactWall";

/** University wording unless the wall says otherwise (the NGO wall passes its own). */
const UNI_COPY = uniWallCopy("university");

export function UniTabs({
    tab,
    counts,
    newCounts,
    onChange,
    copy = UNI_COPY,
}: {
    tab: UniImpactTab;
    counts: Record<UniImpactTab, number>;
    newCounts: Record<UniImpactTab, number>;
    onChange: (tab: UniImpactTab) => void;
    copy?: UniWallCopy;
}) {
    return (
        <div className="my-5 grid grid-cols-2 gap-2.5 lg:grid-cols-4" role="tablist" aria-label="Impact record types">
            {copy.tabs.map((t) => {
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
                        style={selected ? { background: KIND_THEME[t.id].solid } : undefined}
                    >
                        <b className="mb-1.5 block text-[15px]">{t.label}</b>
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

export function UniMetrics({ metrics }: { metrics: UniMetric[] }) {
    return (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {metrics.map((m) => (
                <div key={m.label} className="min-w-0 rounded-[15px] border border-[#dce7e7] bg-white p-[18px]">
                    <small className="block text-[12px] text-[#657b81]">{m.label}</small>
                    <strong className="my-2 block break-words text-[22px] font-semibold leading-tight text-[#16383e] sm:text-[25px]">{m.value}</strong>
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

/** One verified record as a package card (cover, score / activity / resource, facts, two actions). */
export function UniRecordCard({
    record: r,
    isNew,
    highlighted,
    primary,
    secondary,
    onOpenLinked,
    copy = UNI_COPY,
}: {
    record: UniImpactRecord;
    isNew: boolean;
    highlighted?: boolean;
    primary: ReactNode;
    secondary: ReactNode;
    /** Jump to the SCI package a resource went to (when it is on this wall). */
    onOpenLinked?: () => void;
    copy?: UniWallCopy;
}) {
    const theme = KIND_THEME[r.kind];
    const res = r.resource;
    const stats: [string, ReactNode][] = res
        ? [
              ["Contributor", res.contributor],
              ["SDGs", <SdgBadges key="sdgs" sdgs={r.sdgs} size="xs" />],
              ["Funding source", copy.sourceLabel[res.source]],
              ["Programme", r.programme],
          ]
        : [
              ["Verified hours", r.hours != null ? `${r.hours} h` : ""],
              ["SDGs", <SdgBadges key="sdgs" sdgs={r.sdgs} size="xs" />],
              [r.kind === "qci" ? "Students credited" : "Students", r.studentCount ? String(r.studentCount) : ""],
              r.kind === "qci" ? ["People reached", r.qci?.peopleReached != null ? String(r.qci.peopleReached) : ""] : ["Programme", r.programme],
          ];
    const footer = [r.faculty, fmtDay(r.date), res?.linkedCode ? `Linked to ${res.linkedCode}` : r.code].filter((v) => v && v !== "—");
    return (
        <article
            id={`uni-impact-${r.key}`}
            className={`flex flex-col overflow-hidden rounded-[15px] border bg-white shadow-[0_4px_13px_#183d4010] transition ${
                highlighted ? "border-[#f0b44c] ring-4 ring-[#ffe6be]" : "border-[#dce7e7]"
            }`}
            data-impact-kind={r.kind}
        >
            <div className="min-h-[154px] p-[18px] text-white" style={{ background: theme.cover }}>
                <div className="flex items-center justify-between gap-2">
                    <small className="truncate text-[12px] text-[#e0f4f2]">
                        {UNI_KIND_SHORT[r.kind]} · {r.date.slice(0, 4) || "—"}
                    </small>
                    <span className="flex shrink-0 gap-1.5">
                        <ImpactTag tone="glass">✓ Verified</ImpactTag>
                        {isNew ? <ImpactTag tone="new">NEW</ImpactTag> : null}
                    </span>
                </div>
                <h3 className="mb-2 mt-3 line-clamp-2 break-words text-[21px] font-semibold leading-[1.1] [overflow-wrap:anywhere]" title={r.title}>
                    {r.title}
                </h3>
                <small className="block truncate text-[12px] text-[#e0f4f2]" title={[r.department, r.partner].filter(Boolean).join(" · ")}>
                    {[r.department, r.partner].filter(Boolean).join(" · ")}
                </small>
            </div>
            <div className="flex flex-1 flex-col gap-3 p-[17px]">
                {r.people ? <FlashcardPeople {...r.people} /> : null}
                {res ? (
                    <div>
                        <div className="rounded-md border-l-4 border-[#ad843d] bg-[#fbf6ed] p-2.5">
                            <small className="line-clamp-1 text-[12px] text-[#657b81]" title={res.sourceType}>
                                {copy.sourceLabel[res.source]} · {res.kind}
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
                        <LinkedPackage record={r} onOpenLinked={onOpenLinked} />
                    </div>
                ) : r.kind === "sci" ? (
                    <div className="flex items-center gap-3">
                        <ImpactWallCiiRing score={r.cii} />
                        <div className="min-w-0">
                            <small className="text-[12px] text-[#657b81]">Composite Impact Index</small>
                            <b className="block text-[14px] text-[#16383e]">{r.cii != null ? "Verified CII / 100" : "CII not published yet"}</b>
                        </div>
                    </div>
                ) : (
                    <div>
                        <small className="line-clamp-1 text-[12px] text-[#657b81]">Verified quick activity · {r.category}</small>
                        <h4 className="text-[22px] font-semibold leading-tight text-[#16383e]">
                            {r.hours != null ? `${r.hours} verified ${r.hours === 1 ? "hour" : "hours"}` : "Verified activity"}
                        </h4>
                        {r.qci?.venue ? <small className="line-clamp-1 text-[12px] text-[#657b81]">{r.qci.venue}</small> : null}
                    </div>
                )}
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

/** "Linked to": the SCI package a resource went to — its card on this wall, else its public page. */
function LinkedPackage({ record, onOpenLinked }: { record: UniImpactRecord; onOpenLinked?: () => void }) {
    const res = record.resource;
    if (!res) return null;
    const label = (
        <>
            <small className="block text-[11px] font-semibold uppercase tracking-wide text-[#8a6414]">
                Linked to · {res.linkedCode || "Structured Community Impact"}
            </small>
            <b className="line-clamp-1 block text-[13px] text-[#16383e]">{res.linkedTitle}</b>
        </>
    );
    const box = "mt-2 block w-full rounded-[10px] border border-[#f1dbb4] bg-[#fff9ef] px-3 py-2 text-left";
    if (res.linkedKey && onOpenLinked) {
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

function Facts({ rows }: { rows: [string, ReactNode][] }) {
    return (
        <dl className="grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-2">
            {rows.map(([k, v]) => (
                <div key={k} className="min-w-0">
                    <dt className="text-[12px] text-[#657b81]">{k}</dt>
                    <dd className="break-words text-[14px] font-semibold text-[#16383e]">{v === "" || v == null ? "—" : v}</dd>
                </div>
            ))}
        </dl>
    );
}

export type UniPackageLinks = { package: string; report: string; evidence: string; verify: string };

/** A published SCI package: its facts, the resources it used, its flashcard and the package documents. */
export function UniSciModal({
    record: r,
    card,
    links,
    resources,
    onOpenResource,
    onClose,
    copy = UNI_COPY,
    flashViewer,
}: {
    record: UniImpactRecord;
    card: CommunityAwardCard | undefined;
    links: UniPackageLinks;
    resources: UniImpactRecord[];
    onOpenResource: (r: UniImpactRecord) => void;
    onClose: () => void;
    copy?: UniWallCopy;
    /** Whose view the flashcard renders (default: the wall's viewer). */
    flashViewer?: ImpactWallViewer;
}) {
    const cash = resources.reduce((s, x) => s + (x.resource?.cashPkr ?? 0), 0);
    const inKind = resources.reduce((s, x) => s + (x.resource?.valuePkr ?? 0), 0);
    return (
        <ImpactModal title={r.title} onClose={onClose} wide>
            <p className="-mt-1 mb-3 text-[13px] text-[#657b81]">
                {r.code} · Structured Community Impact · Verified {fmtDay(r.date)}
            </p>
            <Facts
                rows={[
                    [copy.group, r.department],
                    ["Programme", r.programme],
                    ["Faculty / supervisor", r.faculty],
                    ["Instructor's department", r.people?.instructorDepartment ?? ""],
                    ["Partner", r.partner],
                    ["Participants", r.students.join(", ")],
                    ["Student's department", r.people?.studentDepartment ?? ""],
                    ["Verified hours", r.hours != null ? `${r.hours} h` : ""],
                    ["CII", r.cii != null ? `${r.cii}/100` : "Not published yet"],
                    ["SDGs", <SdgBadges key="sdgs" sdgs={r.sdgs} size="xs" />],
                    ["Semester", r.semester],
                    ["Year of study", r.yearOfStudy],
                ]}
            />
            {resources.length ? (
                <div className="mt-4 rounded-[12px] border border-[#f1dbb4] bg-[#fffaf2] p-3">
                    <b className="block text-[13px] text-[#78531d]">
                        Resources deployed · {resources.length} · Cash {uniFormatPkr(cash)} · In-kind {uniFormatPkr(inKind)} (est.)
                    </b>
                    <ul className="mt-2 space-y-1.5">
                        {resources.map((x) => (
                            <li key={x.key} className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                                <span className="min-w-0 truncate">
                                    {x.resource ? `${copy.sourceLabel[x.resource.source]} · ${uniResourceAmountText(x.resource)} · ${x.resource.contributor}` : x.title}
                                </span>
                                <button type="button" className="text-[12px] font-semibold text-[#105c55] hover:underline" onClick={() => onOpenResource(x)}>
                                    Details
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            ) : null}
            {card ? (
                <div className="mx-auto mt-4 max-w-[420px]">
                    <CommunityFlashCard
                        card={card}
                        href={links.package}
                        viewer={flashViewer ?? copy.viewer}
                        packageHrefs={{ detailedPdf: links.report, combinedPdf: links.package, verify: links.verify || undefined }}
                    />
                </div>
            ) : null}
            <div className="mt-4 flex flex-wrap gap-2">
                <Link href={links.package} className={primaryActionClass("sci")}>
                    Open impact package →
                </Link>
                <Link href={links.report} className={ghostBtn}>
                    Detailed report
                </Link>
                <Link href={links.evidence} className={ghostBtn}>
                    Evidence
                </Link>
                {links.verify ? (
                    <a href={links.verify} target="_blank" rel="noopener noreferrer" className={ghostBtn}>
                        QR verification ↗
                    </a>
                ) : null}
            </div>
        </ImpactModal>
    );
}

/** An approved Quick Community Impact record: counts only, no student names. */
export function UniQciModal({
    record: r,
    dashboardHref,
    onClose,
    copy = UNI_COPY,
}: {
    record: UniImpactRecord;
    /** The viewer's QCI dashboard (the university has one; an NGO does not). */
    dashboardHref?: string;
    onClose: () => void;
    copy?: UniWallCopy;
}) {
    const q = r.qci;
    return (
        <ImpactModal title={r.title} onClose={onClose}>
            <p className="-mt-1 mb-3 text-[13px] text-[#657b81]">
                {r.code} · Quick Community Impact · {fmtDay(r.date)}
            </p>
            {r.summary ? <p className="mb-3 text-[14px] leading-relaxed text-[#16383e]">{r.summary}</p> : null}
            <Facts
                rows={[
                    ["Activity type", r.category],
                    // The partner feed does not say whether a record is an open event.
                    ...(copy.viewer === "university" ? ([["Record", q?.openEvent ? "QCI open event" : "Team log"]] as [string, string][]) : []),
                    [copy.group, r.department],
                    ["Venue", q?.venue ?? ""],
                    ["Host", q?.host ?? ""],
                    ["Partners", (q?.partners ?? []).join(", ")],
                    ["Students credited", r.studentCount ? String(r.studentCount) : ""],
                    ["Verified hours", r.hours != null ? `${r.hours} h` : ""],
                    ["People reached", q?.peopleReached != null ? String(q.peopleReached) : ""],
                    ["Evidence items", q ? String(q.evidenceCount) : ""],
                    ["SDGs", <SdgBadges key="sdgs" sdgs={r.sdgs} size="xs" />],
                    ["Semester", r.semester],
                ]}
            />
            <p className="mt-3 text-[12px] text-[#657b81]">
                Quick Community Impact is shared with {copy.audience} as counts only: student names and contacts stay private. QCI is not
                ranked and has no CII.
            </p>
            {dashboardHref ? (
                <div className="mt-4 flex flex-wrap gap-2">
                    <Link href={dashboardHref} className={primaryActionClass("qci")}>
                        Open QCI dashboard →
                    </Link>
                </div>
            ) : null}
        </ImpactModal>
    );
}

/** "Advanced filters": the fields the open tab offers (see uniAdvancedFiltersFor). */
export function UniFiltersModal({
    tab,
    value,
    options,
    onApply,
    onClose,
    copy = UNI_COPY,
}: {
    tab: UniImpactTab;
    value: UniImpactFilters;
    options: Record<UniAdvancedKey, { value: string; label: string }[]>;
    onApply: (next: Partial<UniImpactFilters>) => void;
    onClose: () => void;
    copy?: UniWallCopy;
}) {
    const fields = uniAdvancedFiltersFor(tab);
    const [draft, setDraft] = useState<Partial<UniImpactFilters>>(() => Object.fromEntries(fields.map(({ key }) => [key, value[key]])));
    const [error, setError] = useState("");
    return (
        <ImpactModal title="Advanced filters" onClose={onClose}>
            <p className="text-[13px] leading-relaxed text-[#657b81]">Filter across {copy.groupPlural} and verified records.</p>
            <div className="my-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {fields.map(({ key, label }) => {
                    const id = `uni-adv-${key}`;
                    const set = (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [key]: e.target.value }));
                    return (
                        <div key={key}>
                            <label className={labelClass} htmlFor={id}>
                                {label}
                            </label>
                            {key === "from" || key === "to" ? (
                                <input id={id} type="date" className={fieldClass} value={draft[key] ?? ""} onChange={set} />
                            ) : key === "minCii" ? (
                                <input id={id} type="number" min={0} max={100} className={fieldClass} value={draft[key] ?? ""} onChange={set} />
                            ) : (
                                <select id={id} className={fieldClass} value={draft[key] ?? ""} onChange={set}>
                                    <option value="">All</option>
                                    {options[key].map((o) => (
                                        <option key={o.value} value={o.value}>
                                            {o.label}
                                        </option>
                                    ))}
                                </select>
                            )}
                        </div>
                    );
                })}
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
                            setError("From date must precede To date.");
                            return;
                        }
                        onApply(draft);
                    }}
                >
                    Apply filters
                </button>
                <button type="button" className={ghostBtn} onClick={onClose}>
                    Cancel
                </button>
            </div>
        </ImpactModal>
    );
}

export function UniNotificationsModal({
    records,
    onView,
    onMarkAll,
    onClose,
}: {
    records: UniImpactRecord[];
    onView: (r: UniImpactRecord) => void;
    onMarkAll: () => void;
    onClose: () => void;
}) {
    return (
        <ImpactModal title="Impact notifications" onClose={onClose}>
            <p className="text-[13px] text-[#657b81]">
                {records.length} unread {records.length === 1 ? "update" : "updates"} · verified since your last visit.
            </p>
            {records.length ? (
                <>
                    <ul className="my-3 space-y-2">
                        {records.map((r) => (
                            <li key={r.key} className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dde8e5] py-3">
                                <div className="min-w-0">
                                    <b className="block truncate text-[13px]">
                                        ● {UNI_KIND_SHORT[r.kind]} · {r.title}
                                    </b>
                                    <small className="block truncate text-[12px] text-[#657b81]">
                                        {r.department} · {r.kind === "resources" ? "Verified resource received" : "Verified package received"} · {fmtDay(r.date)}
                                    </small>
                                </div>
                                <button type="button" className={ghostBtn} onClick={() => onView(r)}>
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

const PRINT_CSS = `
@media screen { .ciel-print-root { display: none !important; } }
@media print {
  body > *:not(.ciel-print-root) { display: none !important; }
  .ciel-print-root { display: block !important; font: 11px Inter, Arial, sans-serif; color: #16383e; }
  .ciel-print-root table { width: 100%; border-collapse: collapse; }
  .ciel-print-root th, .ciel-print-root td { border-bottom: 1px solid #dce7e7; padding: 5px 6px; text-align: left; vertical-align: top; }
  .ciel-print-root tr { break-inside: avoid; }
}`;

/** "Print / Save PDF": a wall's analytics and filtered records as one table on a print-only layer. */
export function ImpactPrintLayer({
    title,
    subtitle,
    metrics,
    columns,
    rows,
    onDone,
}: {
    /** Printed heading; also the document title while printing. */
    title: string;
    subtitle: string;
    metrics: { label: string; value: string }[];
    columns: string[];
    /** One row per record: its key, then one cell per column. */
    rows: { key: string; cells: string[] }[];
    onDone: () => void;
}) {
    useEffect(() => {
        const previous = document.title;
        document.title = `${title} - ${new Date().toISOString().slice(0, 10)}`;
        let done = false;
        const finish = () => {
            if (done) return;
            done = true;
            document.title = previous;
            onDone();
        };
        window.addEventListener("afterprint", finish);
        const timer = window.setTimeout(() => window.print(), 250);
        return () => {
            window.clearTimeout(timer);
            window.removeEventListener("afterprint", finish);
            if (!done) document.title = previous;
        };
    }, [title, onDone]);
    if (typeof document === "undefined") return null;
    return createPortal(
        <div className="ciel-print-root" data-ciel-print-root>
            <style>{PRINT_CSS}</style>
            <h1 style={{ fontSize: 22, margin: 0 }}>{title}</h1>
            <p style={{ margin: "4px 0 10px", color: "#657b81" }}>
                {subtitle} · Verified records only · Printed {fmtDay(new Date().toISOString().slice(0, 10))}
            </p>
            <table style={{ marginBottom: 12 }}>
                <tbody>
                    <tr>
                        {metrics.map((m) => (
                            <td key={m.label}>
                                <div style={{ color: "#657b81" }}>{m.label}</div>
                                <b style={{ fontSize: 14 }}>{m.value}</b>
                            </td>
                        ))}
                    </tr>
                </tbody>
            </table>
            <table>
                <thead>
                    <tr>
                        {columns.map((c) => (
                            <th key={c}>{c}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row) => (
                        <tr key={row.key}>
                            {row.cells.map((cell, i) => (
                                <td key={columns[i] ?? i}>{cell || "—"}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>,
        document.body,
    );
}

/** "Print / Save PDF": the open tab's analytics and the filtered records on a print-only layer. */
export function UniPrintLayer({
    orgName,
    heading,
    filtersLine,
    metrics,
    records,
    onDone,
    copy = UNI_COPY,
}: {
    orgName: string;
    heading: string;
    filtersLine: string;
    metrics: UniMetric[];
    records: UniImpactRecord[];
    onDone: () => void;
    copy?: UniWallCopy;
}) {
    return (
        <ImpactPrintLayer
            title={`${orgName} · My Impact Wall`}
            subtitle={`${heading} · ${filtersLine}`}
            metrics={metrics}
            columns={["ID", "Type", "Title", copy.group, "Partner", "Verified", "Hours", "CII", "Resource", "SDGs"]}
            rows={records.map((r) => ({
                key: r.key,
                cells: [
                    r.code,
                    UNI_KIND_SHORT[r.kind],
                    r.title,
                    r.department,
                    r.partner,
                    fmtDay(r.date),
                    r.hours != null ? String(r.hours) : "",
                    r.cii != null ? String(r.cii) : "",
                    r.resource ? `${copy.sourceLabel[r.resource.source]} · ${uniResourceAmountText(r.resource)}` : "",
                    r.sdgs.join(", "),
                ],
            }))}
            onDone={onDone}
        />
    );
}
