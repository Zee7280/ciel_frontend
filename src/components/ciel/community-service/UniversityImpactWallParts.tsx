"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import ImpactWallCiiRing from "@/components/ciel/community-service/ImpactWallCiiRing";
import CommunityFlashCard from "@/components/ciel/community-service/CommunityFlashCard";
import { ImpactModal, ImpactTag, KIND_THEME, fieldClass, fmtDay, ghostBtn, labelClass, primaryActionClass, sdgText } from "@/components/ciel/community-service/StudentImpactWallParts";
import type { CommunityAwardCard } from "@/utils/communityAwardModel";
import {
    UNI_IMPACT_TABS,
    UNI_KIND_SHORT,
    UNI_SOURCE_LABEL,
    uniAdvancedFiltersFor,
    uniFormatPkr,
    uniResourceAmountText,
    type UniAdvancedKey,
    type UniImpactFilters,
    type UniImpactRecord,
    type UniImpactTab,
    type UniMetric,
} from "@/utils/universityImpactWall";

export function UniTabs({
    tab,
    counts,
    newCounts,
    onChange,
}: {
    tab: UniImpactTab;
    counts: Record<UniImpactTab, number>;
    newCounts: Record<UniImpactTab, number>;
    onChange: (tab: UniImpactTab) => void;
}) {
    return (
        <div className="my-5 grid grid-cols-2 gap-2.5 lg:grid-cols-4" role="tablist" aria-label="Impact record types">
            {UNI_IMPACT_TABS.map((t) => {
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

function Stat({ label, value }: { label: string; value: string }) {
    return (
        <div className="min-w-0">
            <small className="block text-[12px] text-[#657b81]">{label}</small>
            <b className="mt-1 block truncate text-[13px] text-[#16383e]" title={value}>
                {value || "—"}
            </b>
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
}: {
    record: UniImpactRecord;
    isNew: boolean;
    highlighted?: boolean;
    primary: ReactNode;
    secondary: ReactNode;
    /** Jump to the SCI package a resource went to (when it is on this wall). */
    onOpenLinked?: () => void;
}) {
    const theme = KIND_THEME[r.kind];
    const res = r.resource;
    const stats: [string, string][] = res
        ? [
              ["Contributor", res.contributor],
              ["SDGs", r.sdgs.join(", ")],
              ["Funding source", UNI_SOURCE_LABEL[res.source]],
              ["Programme", r.programme],
          ]
        : [
              ["Verified hours", r.hours != null ? `${r.hours} h` : ""],
              ["SDGs", r.sdgs.join(", ")],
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
                {res ? (
                    <div>
                        <div className="rounded-md border-l-4 border-[#ad843d] bg-[#fbf6ed] p-2.5">
                            <small className="line-clamp-1 text-[12px] text-[#657b81]" title={res.sourceType}>
                                {UNI_SOURCE_LABEL[res.source]} · {res.kind}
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
}: {
    record: UniImpactRecord;
    card: CommunityAwardCard | undefined;
    links: UniPackageLinks;
    resources: UniImpactRecord[];
    onOpenResource: (r: UniImpactRecord) => void;
    onClose: () => void;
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
                    ["Department", r.department],
                    ["Programme", r.programme],
                    ["Faculty / supervisor", r.faculty],
                    ["Partner", r.partner],
                    ["Participants", r.students.join(", ")],
                    ["Verified hours", r.hours != null ? `${r.hours} h` : ""],
                    ["CII", r.cii != null ? `${r.cii}/100` : "Not published yet"],
                    ["SDGs", sdgText(r.sdgs)],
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
                                    {x.resource ? `${UNI_SOURCE_LABEL[x.resource.source]} · ${uniResourceAmountText(x.resource)} · ${x.resource.contributor}` : x.title}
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
                        viewer="university"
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
export function UniQciModal({ record: r, dashboardHref, onClose }: { record: UniImpactRecord; dashboardHref: string; onClose: () => void }) {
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
                    ["Record", q?.openEvent ? "QCI open event" : "Team log"],
                    ["Department", r.department],
                    ["Venue", q?.venue ?? ""],
                    ["Host", q?.host ?? ""],
                    ["Partners", (q?.partners ?? []).join(", ")],
                    ["Students credited", r.studentCount ? String(r.studentCount) : ""],
                    ["Verified hours", r.hours != null ? `${r.hours} h` : ""],
                    ["People reached", q?.peopleReached != null ? String(q.peopleReached) : ""],
                    ["Evidence items", q ? String(q.evidenceCount) : ""],
                    ["SDGs", sdgText(r.sdgs)],
                    ["Semester", r.semester],
                ]}
            />
            <p className="mt-3 text-[12px] text-[#657b81]">
                Quick Community Impact is shared with the university as counts only: student names and contacts stay private. QCI is not
                ranked and has no CII.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
                <Link href={dashboardHref} className={primaryActionClass("qci")}>
                    Open QCI dashboard →
                </Link>
            </div>
        </ImpactModal>
    );
}

/** A deployed resource: what, how much, from whom, the package it went to and the proof the report records. */
export function UniResourceModal({
    record: r,
    mode,
    links,
    onMode,
    onOpenLinked,
    onClose,
}: {
    record: UniImpactRecord;
    mode: "details" | "evidence";
    links: UniPackageLinks | null;
    onMode: (mode: "details" | "evidence") => void;
    onOpenLinked?: () => void;
    onClose: () => void;
}) {
    const res = r.resource;
    if (!res) return null;
    return (
        <ImpactModal title={r.title} onClose={onClose}>
            <p className="-mt-1 mb-3 text-[13px] text-[#657b81]">
                {r.code} · {mode === "evidence" ? "Evidence" : "Resource deployed"} · Verified {fmtDay(r.date)}
            </p>
            {mode === "details" ? (
                <Facts
                    rows={[
                        ["What", res.type || "Resource"],
                        ["How much", uniResourceAmountText(res)],
                        ["Resource type", res.kind],
                        ["Funding source", `${UNI_SOURCE_LABEL[res.source]}${res.sourceType ? ` · ${res.sourceType}` : ""}`],
                        ["Contributor", res.contributor],
                        ["Estimated value", res.kind === "In-kind" ? (res.valuePkr != null ? uniFormatPkr(res.valuePkr) : "Not valued") : "—"],
                        ["What it made possible", res.purpose],
                        ["Linked package", [res.linkedCode, res.linkedTitle].filter(Boolean).join(" · ")],
                        ["Department", r.department],
                        ["Faculty / supervisor", r.faculty],
                    ]}
                />
            ) : (
                <>
                    <Facts
                        rows={[
                            ["Proof recorded", res.verification.length ? res.verification.join(", ") : "Not stated"],
                            ["Evidence trail", res.evidenceTrail || "Not stated"],
                        ]}
                    />
                    <p className="mt-3 text-[12px] text-[#657b81]">
                        Receipts and photos open with the published package (university view is read-only).
                    </p>
                </>
            )}
            <p className="mt-3 text-[12px] text-[#657b81]">
                From Section 5 of the CIEL PK-published report. Resources do not add attendance hours or CII; in-kind values are the
                contributor&apos;s own estimates.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
                {mode === "details" ? (
                    <button type="button" className={primaryActionClass("resources")} onClick={() => onMode("evidence")}>
                        Evidence
                    </button>
                ) : links ? (
                    <Link href={links.evidence} className={primaryActionClass("resources")}>
                        Open package evidence →
                    </Link>
                ) : null}
                {mode === "evidence" ? (
                    <button type="button" className={ghostBtn} onClick={() => onMode("details")}>
                        Details
                    </button>
                ) : null}
                {onOpenLinked ? (
                    <button type="button" className={ghostBtn} onClick={onOpenLinked}>
                        Show linked package
                    </button>
                ) : null}
                {res.certificateUrl ? (
                    <a href={res.certificateUrl} target="_blank" rel="noopener noreferrer" className={ghostBtn}>
                        Acknowledgement ↗
                    </a>
                ) : null}
            </div>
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
}: {
    tab: UniImpactTab;
    value: UniImpactFilters;
    options: Record<UniAdvancedKey, { value: string; label: string }[]>;
    onApply: (next: Partial<UniImpactFilters>) => void;
    onClose: () => void;
}) {
    const fields = uniAdvancedFiltersFor(tab);
    const [draft, setDraft] = useState<Partial<UniImpactFilters>>(() => Object.fromEntries(fields.map(({ key }) => [key, value[key]])));
    const [error, setError] = useState("");
    return (
        <ImpactModal title="Advanced filters" onClose={onClose}>
            <p className="text-[13px] leading-relaxed text-[#657b81]">Filter across departments and verified records.</p>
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

/** "Print / Save PDF": the open tab's analytics and the filtered records on a print-only layer. */
export function UniPrintLayer({
    orgName,
    heading,
    filtersLine,
    metrics,
    records,
    onDone,
}: {
    orgName: string;
    heading: string;
    filtersLine: string;
    metrics: UniMetric[];
    records: UniImpactRecord[];
    onDone: () => void;
}) {
    useEffect(() => {
        const previous = document.title;
        document.title = `${orgName} - Impact Wall - ${new Date().toISOString().slice(0, 10)}`;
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
    }, [orgName, onDone]);
    if (typeof document === "undefined") return null;
    return createPortal(
        <div className="ciel-print-root" data-ciel-print-root>
            <style>{PRINT_CSS}</style>
            <h1 style={{ fontSize: 22, margin: 0 }}>{orgName} · My Impact Wall</h1>
            <p style={{ margin: "4px 0 10px", color: "#657b81" }}>
                {heading} · {filtersLine} · Verified records only · Printed {fmtDay(new Date().toISOString().slice(0, 10))}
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
                        <th>ID</th>
                        <th>Type</th>
                        <th>Title</th>
                        <th>Department</th>
                        <th>Partner</th>
                        <th>Verified</th>
                        <th>Hours</th>
                        <th>CII</th>
                        <th>Resource</th>
                        <th>SDGs</th>
                    </tr>
                </thead>
                <tbody>
                    {records.map((r) => (
                        <tr key={r.key}>
                            <td>{r.code}</td>
                            <td>{UNI_KIND_SHORT[r.kind]}</td>
                            <td>{r.title}</td>
                            <td>{r.department}</td>
                            <td>{r.partner || "—"}</td>
                            <td>{fmtDay(r.date)}</td>
                            <td>{r.hours ?? "—"}</td>
                            <td>{r.cii ?? "—"}</td>
                            <td>{r.resource ? `${UNI_SOURCE_LABEL[r.resource.source]} · ${uniResourceAmountText(r.resource)}` : "—"}</td>
                            <td>{r.sdgs.join(", ") || "—"}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>,
        document.body,
    );
}
