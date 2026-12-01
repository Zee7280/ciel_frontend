"use client";

/**
 * Revised CII analyser panels (Badge progression, Source packet, Review decision). Presentational:
 * CommunityCiiAnalyser passes the data and the handlers. Nothing here computes or changes a mark,
 * the CII or the badge; the backend stays the only authority for those.
 */
import { useState } from "react";
import type { V9Package } from "@/app/dashboard/student/report/impact-package/v9/buildStudentPackageV9";
import { CII_FINAL_BADGE_SRC } from "./CiiFinalOnePageSheet";
import type { CiiAnswerSource, CiiQuestionAnswerView } from "./CiiQuestionBankPanel";

/* ---------------- shared types ---------------- */

export type CiiReviewConcernStatus = "none" | "open" | "resolved";

/** Admin review record from `GET …/cii-v4-5/review-record` (advisory; never part of the score). */
export type CiiReviewRecordView = {
    revision: number;
    inspected: Record<string, { name: string; by: string; at: string }>;
    concern: { status: CiiReviewConcernStatus; note: string; by: string; at: string } | null;
    /** 40-question bank package answers by question ID (absent from an older backend). */
    answers?: Record<string, CiiQuestionAnswerView>;
    events: Array<{ event: string; detail: string; by: string; at: string }>;
};

/** Same key the backend uses: the stored URL without its signed query string, or the name. */
export function ciiReviewFileKey(urlOrName: string): string {
    return String(urlOrName || "").trim().split(/[?#]/)[0].slice(0, 1000);
}

const when = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleString();
};
const who = (id: string) => (id ? `Admin ${String(id).slice(0, 8)}` : "CIEL PK Super Admin");

/* ---------------- Badge progression ---------------- */

export const CII_BADGE_BANDS = [
    {
        level: 1,
        min: 0,
        name: "Participation Acknowledgement",
        meaning: "Initial participation is recorded. Some substantial claims or their sources still need development.",
        next: "For Foundation, show who took part, the minimum hours, the need and at least one clearly described activity or output.",
    },
    {
        level: 2,
        min: 50,
        name: "Foundation Stage Contributor",
        meaning: "The record establishes a basic account of the need, the activity and the team's involvement.",
        next: "For Emerging, connect an identifiable need to delivered work and link the claimed quantities to their source.",
    },
    {
        level: 3,
        min: 60,
        name: "Emerging Community Contributor",
        meaning: "Delivery is identifiable and some contributions can be checked. The reach or change may still be uncertain.",
        next: "For Developing, distinguish people from repeat encounters, document individual contributions and explain what changed or is still unknown.",
    },
    {
        level: 4,
        min: 70,
        name: "Developing Impact Contributor",
        meaning: "The project connects need, delivery and results with a credible account of its limitations.",
        next: "For Distinguished, strengthen a material result with comparable records, make contributions traceable and document the handover or ending.",
    },
    {
        level: 5,
        min: 80,
        name: "Distinguished Impact Contributor",
        meaning: "Strong delivery and evidence support a bounded account of the project's contribution.",
        next: "For Transformative, reach 90 points, meet the section minima for measured change, sustainability and evidence, and substantiate post-exit retention, local ownership and outside corroboration.",
    },
    {
        level: 6,
        min: 90,
        name: "Transformative Impact Contributor",
        meaning: "The numerical band and the sourced sustained-impact qualification have both been met.",
        next: "The highest badge has been reached. Later evidence can extend the project record.",
    },
] as const;

export function CiiBadgeLevels({ currentLevel }: { currentLevel: number | null }) {
    return (
        <section className="cii-levels" data-testid="cii-badge-levels">
            <h2>The six badge levels</h2>
            <p className="muted">
                The band follows the unrounded CII after approval. The examples describe typical evidence for advancement. L6 has additional
                qualification checks.
            </p>
            <div className="cii-levels-grid">
                {CII_BADGE_BANDS.map((b, i) => (
                    <article key={b.level} className={`levelcard${currentLevel === b.level ? " active" : ""}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={CII_FINAL_BADGE_SRC[b.level]} alt={`L${b.level} badge artwork`} loading="lazy" />
                        <div className="code">
                            L{b.level} · {b.min}
                            {i === CII_BADGE_BANDS.length - 1 ? "–100" : ` to below ${CII_BADGE_BANDS[i + 1].min}`}
                        </div>
                        <h3>{b.name}</h3>
                        <p>{b.meaning}</p>
                        <p className="muted">{b.next}</p>
                    </article>
                ))}
            </div>
        </section>
    );
}

export function CiiPriorityTable({
    sections,
}: {
    sections: Array<{ dimension: string; name: string; score: number | null; maximumPoints: number }>;
}) {
    if (!sections.length) return null;
    return (
        <div className="card cii-priority" data-testid="cii-priority-table">
            <h3>How each section enters the CII</h3>
            <p className="cii-note">The section maxima of this rubric, and the points currently reviewed. All packages reuse the approved project CII.</p>
            <div className="scrolltable">
                <table>
                    <thead>
                        <tr>
                            <th>Report dimension</th>
                            <th>Maximum</th>
                            <th>Reviewed points</th>
                        </tr>
                    </thead>
                    <tbody>
                        {sections.map((s) => (
                            <tr key={s.dimension}>
                                <td>
                                    {s.dimension} · {s.name}
                                </td>
                                <td>{s.maximumPoints}</td>
                                <td>{s.score != null ? Number(s.score.toFixed(2)) : "Pending"}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

export function CiiParticipantPanel({ pkg }: { pkg: V9Package }) {
    const [key, setKey] = useState(pkg.people[0]?.key || "");
    const person = pkg.people.find((p) => p.key === key) || pkg.people[0];
    if (!person) return null;
    const min = pkg.project.minHoursPerMember;
    const met = person.hours >= min;
    const activity = pkg.entries.filter((e) => e.personKey === person.key && e.done).slice(0, 2);
    return (
        <div className="card cii-participant" data-testid="cii-participant">
            <h3>What this means for a participant</h3>
            <div className="cii-participant-row">
                <label>
                    Participant
                    <select value={person.key} onChange={(e) => setKey(e.target.value)}>
                        {pkg.people.map((p) => (
                            <option key={p.key} value={p.key}>
                                {p.name}
                                {p.lead ? " · Lead" : ""}
                            </option>
                        ))}
                    </select>
                </label>
                <div>
                    <small>Eligible individual hours</small>
                    <strong>
                        {Number(person.hours.toFixed(2))} of {min} · {met ? "minimum met" : "review needed"}
                    </strong>
                </div>
            </div>
            <p>
                {person.name} has {person.entries} individual attendance {person.entries === 1 ? "entry" : "entries"}. The team&apos;s project CII
                sets the badge band; each participant&apos;s attendance is checked separately.
            </p>
            {activity.map((e) => (
                <p key={e.index} className="cii-note">
                    {e.date} · {e.done}
                </p>
            ))}
        </div>
    );
}

/* ---------------- Source packet ---------------- */

export type CiiPacketFile = { key: string; id: string; name: string; url: string; meta: string; linked: string };

export const PACKAGE_CHIPS: Array<{ id: string; label: string; view: "flash" | "report"; section?: string }> = [
    { id: "OPP", label: "Approved opportunity and roster", view: "flash" },
    { id: "ATTEND", label: "Attendance: per-person entries and activities", view: "report", section: "s1" },
    { id: "FLASH", label: "Impact flashcard", view: "flash" },
    ...Array.from({ length: 9 }, (_, i) => ({ id: `S${i + 1}`, label: `Detailed report, section ${i + 1}`, view: "report" as const, section: `s${i + 1}` })),
    { id: "SIGN", label: "Final declaration and sign-off", view: "report", section: "signoff" },
];

/** Sources a 40-question bank answer can cite: package parts, then each original (E01 …, ADD-1 …). */
export function ciiAnswerSources(files: Array<{ id: string; name: string }>): CiiAnswerSource[] {
    const parts = PACKAGE_CHIPS.filter((c) => c.id !== "SIGN").map((c) => ({ id: c.id, label: c.label }));
    const originals = files.map((f) => ({ id: f.id, label: f.name }));
    return [...parts, ...originals, { id: "SIGN", label: "Final declaration and sign-off" }];
}

export function CiiSourcePacket({
    files,
    pkg,
    record,
    canInspect,
    busyKey,
    onToggleInspect,
    packageHref,
}: {
    files: CiiPacketFile[];
    pkg: V9Package | null;
    record: CiiReviewRecordView | null;
    canInspect: boolean;
    busyKey: string | null;
    onToggleInspect: (file: CiiPacketFile, inspected: boolean) => void;
    /** Admin package page; chips open its flashcard or the matching report section. */
    packageHref?: string;
}) {
    const inspectedCount = files.filter((f) => record?.inspected[f.key]).length;
    const min = pkg?.project.minHoursPerMember ?? 0;
    const chipHref = (c: (typeof PACKAGE_CHIPS)[number]) => {
        if (!packageHref) return "";
        const sep = packageHref.includes("?") ? "&" : "?";
        return `${packageHref}${sep}view=${c.view}${c.section ? `#spv9-r-${c.section}` : ""}`;
    };
    return (
        <section className="cii-packet" data-testid="cii-source-packet">
            <div className="eyebrow">RECORDS UNDERLYING THIS REVIEW</div>
            <h2>Source packet</h2>
            <p className="muted">One inventory keeps each original and the sections it supports. File counts and filenames alone earn no marks.</p>
            <div className="cii-packet-grid">
                <div className="card">
                    <div className="cii-packet-head">
                        <h3>Student evidence and Admin additions</h3>
                        <span className="tag">
                            {inspectedCount} of {files.length} inspected
                        </span>
                    </div>
                    <p className="cii-note">
                        Every privacy level is open for CIEL PK review. Inspection is your own record that you opened the original; it does not change a
                        mark and does not block Approve.
                    </p>
                    {files.map((f) => {
                        const done = record?.inspected[f.key];
                        const missing = !f.url;
                        return (
                            <div key={f.key} className="packetrow" data-testid="cii-packet-file">
                                <div className="cii-packet-head">
                                    <b>
                                        {f.id} · {f.name}
                                    </b>
                                    <span className={`tag${missing ? " bad" : done ? "" : " warn"}`}>
                                        {missing ? "Original missing" : done ? "Inspected" : "Awaiting inspection"}
                                    </span>
                                </div>
                                <p>{f.meta}</p>
                                <p className="cii-note">Linked to {f.linked || "general project evidence"}</p>
                                {done ? (
                                    <p className="cii-note">
                                        Inspected by {who(done.by)} · {when(done.at)}
                                    </p>
                                ) : null}
                                <div className="cii-packet-actions">
                                    {f.url ? (
                                        <a className="secondary" href={f.url} target="_blank" rel="noopener noreferrer">
                                            Open original
                                        </a>
                                    ) : null}
                                    {canInspect && !missing ? (
                                        <button type="button" className="secondary" disabled={busyKey === f.key} onClick={() => onToggleInspect(f, !done)}>
                                            {busyKey === f.key ? "Saving…" : done ? "Undo inspected" : "Mark inspected"}
                                        </button>
                                    ) : null}
                                </div>
                            </div>
                        );
                    })}
                    {!files.length ? <p className="cii-note">No evidence originals are listed in this package.</p> : null}
                </div>
                <div className="cii-packet-side">
                    {pkg && pkg.people.length ? (
                        <div className="card">
                            <h3>Individual participation</h3>
                            <p className="cii-note">
                                Required per student · {min} hours{pkg.s1.firstDate ? ` · ${pkg.s1.firstDate} to ${pkg.s1.lastDate}` : ""}.
                            </p>
                            <table>
                                <thead>
                                    <tr>
                                        <th>Participant</th>
                                        <th>Entries</th>
                                        <th>Eligible hours</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pkg.people.map((p) => (
                                        <tr key={p.key}>
                                            <td>
                                                {p.name}
                                                {p.lead ? " · Lead" : ""}
                                            </td>
                                            <td>{p.entries}</td>
                                            <td>
                                                {Number(p.hours.toFixed(2))} {p.hours >= min ? "✓" : "· below minimum"}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : null}
                    {packageHref ? (
                        <div className="card">
                            <h3>Flashcard and detailed report</h3>
                            <p className="cii-note">Open a part of the submitted package. The signed report is the source of the scores.</p>
                            <p>
                                {PACKAGE_CHIPS.map((c) => (
                                    <a key={c.id} className="sourcechip" href={chipHref(c)} target="_blank" rel="noopener noreferrer" title={c.label}>
                                        {c.id}
                                    </a>
                                ))}
                            </p>
                        </div>
                    ) : null}
                </div>
            </div>
        </section>
    );
}

/* ---------------- Review decision ---------------- */

export type CiiDecisionCheck = { label: string; ok: boolean; detail: string };

export function CiiDecisionRequirements({ checks }: { checks: CiiDecisionCheck[] }) {
    return (
        <div className="card cii-requirements" data-testid="cii-decision-requirements">
            <h3>Decision requirements</h3>
            {checks.map((c) => (
                <div key={c.label} className={`checkrow${c.ok ? "" : " unmet"}`}>
                    <span className="icon" aria-hidden="true">
                        {c.ok ? "✓" : "○"}
                    </span>
                    <div>
                        {c.label}
                        <small>{c.detail}</small>
                    </div>
                </div>
            ))}
        </div>
    );
}

export function CiiConcernRecord({
    record,
    canEdit,
    busy,
    onSave,
}: {
    record: CiiReviewRecordView | null;
    canEdit: boolean;
    busy: boolean;
    onSave: (status: CiiReviewConcernStatus, note: string) => void;
}) {
    const saved = record?.concern ?? null;
    const [status, setStatus] = useState<CiiReviewConcernStatus>(saved?.status ?? "none");
    const [note, setNote] = useState(saved?.note ?? "");
    const changed = status !== (saved?.status ?? "none") || note.trim() !== (saved?.note ?? "");
    return (
        <div className="card cii-concern" data-testid="cii-concern-record">
            <h3>Material integrity or safeguarding</h3>
            <label>
                Concern status
                <select value={status} disabled={!canEdit} onChange={(e) => setStatus(e.target.value as CiiReviewConcernStatus)}>
                    <option value="none">No open material concern</option>
                    <option value="open">Open concern: approval waits for a resolution</option>
                    <option value="resolved">Concern resolved</option>
                </select>
            </label>
            <label>
                Concern, resolution or revision request
                <textarea
                    value={note}
                    disabled={!canEdit}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={status === "none" ? "Optional" : "At least 8 characters"}
                />
            </label>
            {saved?.at ? (
                <p className="cii-note">
                    Last saved by {who(saved.by)} · {when(saved.at)}
                </p>
            ) : null}
            {canEdit ? (
                <button type="button" className="secondary" disabled={busy || !changed} onClick={() => onSave(status, note.trim())}>
                    {busy ? "Saving…" : "Save concern record"}
                </button>
            ) : null}
        </div>
    );
}

export function CiiFeedbackPreview({ strengths, steps }: { strengths: string[]; steps: string[] }) {
    return (
        <div className="card cii-feedback-preview" data-testid="cii-feedback-preview">
            <h3>Student feedback preview</h3>
            <p className="cii-note">Strengths and next steps from the reviewed analysis. Internal file references and reviewer notes stay in the private record.</p>
            <h4>Strengths</h4>
            {strengths.length ? (
                <ul>
                    {strengths.map((x) => (
                        <li key={x}>{x}</li>
                    ))}
                </ul>
            ) : (
                <p className="cii-note">Awaiting supported ratings.</p>
            )}
            <h4>Next evidence to develop</h4>
            {steps.length ? (
                <ul>
                    {steps.map((x) => (
                        <li key={x}>{x}</li>
                    ))}
                </ul>
            ) : (
                <p className="cii-note">See badge progression for pending requirements.</p>
            )}
        </div>
    );
}

export type CiiHistoryItem = { event: string; detail: string; by: string; at: string };

export function CiiReviewHistory({ items, rubricVersion }: { items: CiiHistoryItem[]; rubricVersion: string }) {
    const sorted = [...items].sort((a, b) => String(b.at).localeCompare(String(a.at)));
    return (
        <div className="card cii-history" data-testid="cii-review-history">
            <h3>Review history</h3>
            <p className="cii-note">
                {rubricVersion ? `Version ${rubricVersion} · ` : ""}
                {sorted.length} recorded {sorted.length === 1 ? "event" : "events"}.
            </p>
            {sorted.length ? (
                <div className="auditlist">
                    {sorted.slice(0, 60).map((x, i) => (
                        <div key={`${x.at}-${i}`} className="logrow">
                            <b>{x.event}</b>
                            {x.detail ? <div className="cii-note">{x.detail}</div> : null}
                            <div className="cii-note">
                                {who(x.by)} · {when(x.at)}
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <p className="cii-note">No decisions recorded yet.</p>
            )}
        </div>
    );
}
