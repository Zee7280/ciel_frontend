"use client";

import { useEffect, useRef, useState } from "react";
import { CII_BANK_SECTIONS, CII_QUESTION_BANK, filterQuestionBank } from "@/utils/ciiQuestionBank";
import { CII_FIND_QUESTION_EVENT } from "./CiiLevelGuide";

/**
 * Revised analyser "40-question bank": the CIEL PK questions this report can help answer, with the
 * package source for each and how to interpret it. Count distinct project facts once. Reference
 * only: a question adds no marks and nothing here changes a score.
 */
export function CiiQuestionBankPanel({ dimensionNames }: { dimensionNames: Record<string, string> }) {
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
    return (
        <div className="card qbank" data-testid="cii-question-bank">
            <div className="eyebrow">QUESTION ALIGNMENT</div>
            <h2>40-question evidence map</h2>
            <p className="muted">
                Count distinct project facts once. Question coverage adds no marks: the CII comes from the criterion levels only.
            </p>
            <div className="qbank-tools">
                <input
                    type="search"
                    value={query}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        setActive("");
                    }}
                    placeholder="Search a question, id or source"
                    aria-label="Search the question bank"
                />
                <div className="qbank-filters" role="group" aria-label="Filter by report section">
                    <button type="button" aria-pressed={section === ""} onClick={() => setSection("")}>
                        All
                    </button>
                    {CII_BANK_SECTIONS.map((id) => (
                        <button key={id} type="button" aria-pressed={section === id} onClick={() => setSection(id)} title={dimensionNames[id] || `Section ${id}`}>
                            {id}
                            {dimensionNames[id] ? ` · ${dimensionNames[id]}` : ""}
                        </button>
                    ))}
                </div>
            </div>
            <p className="cii-note">
                {rows.length} of {CII_QUESTION_BANK.length} questions
            </p>
            <div className="qbank-list" ref={listRef}>
                {rows.map((q) => (
                    <article key={q.id} className={`qrow${active === q.id ? " active" : ""}`} data-question={q.id}>
                        <div className="qrow-tags">
                            <span className="tag">{q.id}</span>
                            <span className="tag">Section {q.dim}</span>
                        </div>
                        <h3>{q.q}</h3>
                        <p className="cii-note">
                            {q.condition} · {q.source}
                        </p>
                        <details open={active === q.id}>
                            <summary>Interpretation and package answer</summary>
                            <p>{q.rule}</p>
                        </details>
                    </article>
                ))}
                {!rows.length ? <p className="cii-note">No question matches this search.</p> : null}
            </div>
        </div>
    );
}
