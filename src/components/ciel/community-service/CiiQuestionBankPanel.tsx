"use client";

import { useEffect, useRef, useState } from "react";
import { CII_BANK_DIMENSION_NAMES, CII_BANK_SECTIONS, CII_QUESTION_BANK, filterQuestionBank, type CiiBankQuestion } from "@/utils/ciiQuestionBank";
import { CII_FIND_QUESTION_EVENT } from "./CiiLevelGuide";

export const CII_ANSWER_STATUSES = ["Fully supported", "Partially supported", "Unsupported", "Not applicable"] as const;
export type CiiAnswerStatus = (typeof CII_ANSWER_STATUSES)[number];

/** A saved package answer from the Admin review record (`answers[questionId]`). */
export type CiiQuestionAnswerView = { status: CiiAnswerStatus; reason: string; refs: string[]; by: string; at: string };

/** A package source an answer can cite: OPP, ATTEND, FLASH, S1–S9, E01 …, ADD-1 …, SIGN. */
export type CiiAnswerSource = { id: string; label: string };

const supported = (s: string) => s === "Fully supported" || s === "Partially supported";

/** Same rules the backend applies; returns the first problem, or "" when the answer can be saved. */
export function ciiAnswerProblem(status: string, reason: string, refs: string[]): string {
    if (!status || !reason.trim()) return "Choose a support status and record the answer or reason.";
    if (supported(status) && !refs.length) return "Cite a source for the supported answer.";
    return "";
}

/** The internal question annex (design: "Export question annex"). Coverage has no score weight. */
export function buildCiiQuestionAnnex(input: {
    projectId: string;
    reviewRecordRevision: number;
    rubricVersion: string;
    answers: Record<string, CiiQuestionAnswerView>;
}) {
    return {
        format: "cii-project-question-annex",
        projectId: input.projectId,
        reviewRecordRevision: input.reviewRecordRevision,
        rubricVersion: input.rubricVersion,
        scope: "Internal project answers. Coverage has no score weight.",
        questions: CII_QUESTION_BANK.map((q) => {
            const a = input.answers[q.id];
            return {
                id: q.id,
                question: q.q,
                dimension: q.dim,
                ...(a ? { status: a.status, reason: a.reason, refs: a.refs } : { status: "Not reviewed", reason: "", refs: [] as string[] }),
            };
        }),
    };
}

function AnswerForm({
    q,
    saved,
    sources,
    busy,
    onSave,
}: {
    q: CiiBankQuestion;
    saved: CiiQuestionAnswerView | undefined;
    sources: CiiAnswerSource[];
    busy: boolean;
    onSave: (status: CiiAnswerStatus, reason: string, refs: string[]) => void;
}) {
    const [status, setStatus] = useState<string>(saved?.status ?? "");
    const [reason, setReason] = useState(saved?.reason ?? "");
    const [refs, setRefs] = useState<string[]>(saved?.refs ?? []);
    const [problem, setProblem] = useState("");
    // The sign-off is offered only when an earlier answer already cites it (as in the design).
    const offered = sources.filter((s) => s.id !== "SIGN" || refs.includes("SIGN"));
    const toggle = (id: string, on: boolean) => setRefs((cur) => (on ? [...cur.filter((x) => x !== id), id] : cur.filter((x) => x !== id)));
    return (
        <form
            className="qanswer"
            data-question-form={q.id}
            onSubmit={(e) => {
                e.preventDefault();
                const ordered = offered.map((s) => s.id).filter((id) => refs.includes(id));
                const why = ciiAnswerProblem(status, reason, ordered);
                setProblem(why);
                if (!why) onSave(status as CiiAnswerStatus, reason.trim(), ordered);
            }}
        >
            <label className="group">
                Support status
                <select name="status" value={status} onChange={(e) => setStatus(e.target.value)}>
                    <option value="">Choose status</option>
                    {CII_ANSWER_STATUSES.map((s) => (
                        <option key={s} value={s}>
                            {s}
                        </option>
                    ))}
                </select>
            </label>
            <label className="group">
                Answer, limitation or inapplicability reason
                <textarea name="reason" value={reason} maxLength={2000} onChange={(e) => setReason(e.target.value)} />
            </label>
            <div className="refchecks" role="group" aria-label="Package sources">
                {offered.map((s) => (
                    <label key={s.id} title={s.label}>
                        <input type="checkbox" name="refs" value={s.id} checked={refs.includes(s.id)} onChange={(e) => toggle(s.id, e.target.checked)} />
                        {s.id}
                    </label>
                ))}
            </div>
            {problem ? (
                <p className="cii-note qanswer-problem" role="alert">
                    {problem}
                </p>
            ) : null}
            <button type="submit" className="secondary tiny" disabled={busy}>
                {busy ? "Saving…" : "Save package answer"}
            </button>
        </form>
    );
}

/**
 * Revised analyser "40-question bank": the 40 CIEL PK questions (selected from the 440-question
 * university bank) this report can help answer, with the package source and how to interpret it.
 * The Super Admin can record a package answer per question (support status, reason, cited
 * sources); answers live in the Admin review record. Coverage adds no points to the project CII.
 */
export function CiiQuestionBankPanel({
    dimensionNames,
    answers = {},
    sources = [],
    canEdit = false,
    busyId = null,
    onSaveAnswer,
    onExportAnnex,
}: {
    dimensionNames: Record<string, string>;
    answers?: Record<string, CiiQuestionAnswerView>;
    sources?: CiiAnswerSource[];
    canEdit?: boolean;
    busyId?: string | null;
    onSaveAnswer?: (questionId: string, status: CiiAnswerStatus, reason: string, refs: string[]) => void;
    onExportAnnex?: () => void;
}) {
    const [query, setQuery] = useState("");
    const [section, setSection] = useState("");
    const [active, setActive] = useState("");
    const listRef = useRef<HTMLDivElement | null>(null);

    // A criterion's "Question-bank links" chip opens its question here.
    useEffect(() => {
        const onFind = (event: Event) => {
            const id = String((event as CustomEvent).detail || "");
            if (!id) return;
            setSection("");
            setQuery(id);
            setActive(id);
            requestAnimationFrame(() => listRef.current?.querySelector(`[data-question="${id}"]`)?.scrollIntoView({ block: "center" }));
        };
        window.addEventListener(CII_FIND_QUESTION_EVENT, onFind);
        return () => window.removeEventListener(CII_FIND_QUESTION_EVENT, onFind);
    }, []);

    const rows = filterQuestionBank(query, section);
    const answered = CII_QUESTION_BANK.filter((q) => answers[q.id]).length;
    const sourceLabel = (id: string) => sources.find((s) => s.id === id)?.label || id;
    return (
        <div className="card qbank" data-testid="cii-question-bank">
            <div className="eyebrow">UNIVERSITY INTELLIGENCE</div>
            <h2>40-question evidence map</h2>
            <p className="muted">
                These 40 original IDs were selected from the 440-question university bank. The questions help identify reusable evidence. Coverage adds no
                points to the project CII.
            </p>
            <div className="qbank-tools filterbar">
                <label className="group">
                    Search questions
                    <input
                        type="search"
                        value={query}
                        onChange={(e) => {
                            setQuery(e.target.value);
                            setActive("");
                        }}
                        placeholder="Search a question, record or ID"
                    />
                </label>
                <label className="group">
                    Report dimension
                    <select value={section} onChange={(e) => setSection(e.target.value)}>
                        <option value="">All dimensions</option>
                        {CII_BANK_SECTIONS.map((id) => (
                            <option key={id} value={id}>
                                {id}
                                {CII_BANK_DIMENSION_NAMES[id] || dimensionNames[id] ? ` · ${CII_BANK_DIMENSION_NAMES[id] || dimensionNames[id]}` : ""}
                            </option>
                        ))}
                    </select>
                </label>
                {onExportAnnex ? (
                    <button type="button" className="secondary" onClick={onExportAnnex}>
                        Export question annex
                    </button>
                ) : null}
            </div>
            <p className="cii-note">
                {rows.length} of {CII_QUESTION_BANK.length} questions · {answered} package {answered === 1 ? "answer" : "answers"} saved
            </p>
            <div className="qbank-list results" ref={listRef}>
                {rows.map((q) => {
                    const ans = answers[q.id];
                    return (
                        <article key={q.id} className={`qrow${active === q.id ? " active" : ""}`} data-question={q.id}>
                            <div className="qrow-tags">
                                <span className="tag">{q.id}</span>
                                <span className="tag">Section {q.dim}</span>
                                {ans ? <span className="tag warn">{ans.status}</span> : null}
                            </div>
                            <h3>{q.q}</h3>
                            <p className="cii-note">
                                {q.condition} · {q.source}
                            </p>
                            <details open={active === q.id} className="fold">
                                <summary>Interpretation and package answer</summary>
                                <p>{q.rule}</p>
                                {canEdit && onSaveAnswer ? (
                                    <AnswerForm
                                        key={`${q.id}:${ans?.at ?? ""}`}
                                        q={q}
                                        saved={ans}
                                        sources={sources}
                                        busy={busyId === `answer:${q.id}`}
                                        onSave={(status, reason, refs) => onSaveAnswer(q.id, status, reason, refs)}
                                    />
                                ) : (
                                    <>
                                        <p>{ans?.reason || "No project answer saved."}</p>
                                        {ans?.refs.length ? (
                                            <p>
                                                {ans.refs.map((id) => (
                                                    <span key={id} className="sourcechip" title={sourceLabel(id)}>
                                                        {id}
                                                    </span>
                                                ))}
                                            </p>
                                        ) : null}
                                    </>
                                )}
                            </details>
                        </article>
                    );
                })}
                {!rows.length ? <p className="cii-note">No matching questions.</p> : null}
            </div>
        </div>
    );
}
