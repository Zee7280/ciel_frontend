"use client";

import { CII_V45_ANCHOR_NAMES } from "@/utils/communityCiiAnalyser";
import { anchorPoints, formatPts } from "@/utils/ciiAnalyserView";
import { LEVEL_PERCENT, levelGuideFor } from "@/utils/ciiLevelGuide";
import { questionsForCriterion } from "@/utils/ciiQuestionBank";

/** Opens the analyser's 40-question bank on one question (CommunityCiiAnalyser listens). */
export const CII_FIND_QUESTION_EVENT = "cii:find-question";

/** "Question-bank links": the bank questions this criterion helps answer. Reference only. */
export function CiiQuestionLinks({ dimension, criterion }: { dimension: string; criterion: string }) {
    const questions = questionsForCriterion(dimension, criterion);
    if (!questions.length) return null;
    return (
        <details className="crit-guide crit-questions" data-testid="cii-question-links">
            <summary>Question-bank links</summary>
            <p>
                {questions.map((q) => (
                    <button
                        key={q.id}
                        type="button"
                        className="sourcechip"
                        title={q.q}
                        onClick={() => window.dispatchEvent(new CustomEvent(CII_FIND_QUESTION_EVENT, { detail: q.id }))}
                    >
                        {q.id}
                    </button>
                ))}
            </p>
        </details>
    );
}

/**
 * Collapsible "what each level means" table for one criterion. Reference only: the points shown are
 * weight × anchor factor, the same figures the server uses, and nothing here changes a mark.
 */
export function CiiLevelGuide({
    dimension,
    criterion,
    weight,
    aiAnchor,
    currentPoints,
}: {
    dimension: string;
    criterion: string;
    weight: number;
    /** The AI's anchor for this criterion (0–4), when there is one. */
    aiAnchor?: number | null;
    /** The mark in force (or being chosen), to highlight the matching level. */
    currentPoints?: number | null;
}) {
    const guide = levelGuideFor(dimension, criterion);
    const links = <CiiQuestionLinks dimension={dimension} criterion={criterion} />;
    if (!guide || !(weight > 0)) return links;
    return (
        <>
        <details className="crit-guide">
            <summary>What each level means</summary>
            <table>
                <tbody>
                    {CII_V45_ANCHOR_NAMES.map((name, i) => {
                        const pts = anchorPoints(weight, i);
                        const isCurrent = currentPoints != null && pts != null && Math.abs(pts - currentPoints) < 1e-9;
                        const isAi = aiAnchor === i;
                        return (
                            <tr key={name} className={isCurrent ? "current" : undefined}>
                                <th scope="row">
                                    {name} · {LEVEL_PERCENT[i]}%
                                </th>
                                <td>
                                    {guide.levels ? guide.levels[i] : null}
                                    {isAi ? <span className="tag crit-tag">AI</span> : null}
                                    {isCurrent ? <span className="tag crit-tag">Current</span> : null}
                                </td>
                                <td className="crit-guide-pts">
                                    {formatPts(pts)} / {weight}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            {guide.note ? <p className="crit-guide-note">{guide.levels ? guide.note : `What the AI checks: ${guide.note}`}</p> : null}
        </details>
        {links}
        </>
    );
}
