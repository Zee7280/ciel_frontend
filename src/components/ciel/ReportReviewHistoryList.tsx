"use client";

import React from "react";
import {
    formatReviewEventTime,
    isSendBack,
    reviewEventTitle,
    reviewEventWho,
    type ReportReviewEvent,
} from "@/utils/reportReviewHistory";

/**
 * Every review event of a report, newest first, with each reviewer note in full (line breaks
 * kept). Shared by the student revision notice and the admin verify page.
 */
export default function ReportReviewHistoryList({
    history,
    testId = "report-review-history",
}: {
    history: ReportReviewEvent[];
    testId?: string;
}) {
    if (!history.length) return null;
    const newestFirst = [...history].reverse();
    return (
        <ol className="space-y-3" data-testid={testId}>
            {newestFirst.map((e, i) => {
                const sendBack = isSendBack(e.kind);
                return (
                    <li
                        key={`${e.kind}-${e.at ?? "na"}-${i}`}
                        data-testid={`${testId}-item`}
                        data-kind={e.kind}
                        className={`rounded-xl border px-4 py-3 text-left ${
                            sendBack
                                ? "border-red-200 bg-red-50/70"
                                : e.kind === "resubmitted"
                                  ? "border-sky-200 bg-sky-50/70"
                                  : e.kind === "approved"
                                    ? "border-emerald-200 bg-emerald-50/70"
                                    : "border-slate-200 bg-slate-50"
                        }`}
                    >
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                            <p className="text-sm font-bold text-slate-900">{reviewEventTitle(e)}</p>
                            <p className="text-xs font-medium text-slate-500">
                                {reviewEventWho(e)} · {formatReviewEventTime(e.at)}
                            </p>
                        </div>
                        {sendBack ? (
                            e.note ? (
                                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800" data-testid={`${testId}-note`}>
                                    {e.note}
                                </p>
                            ) : (
                                <p className="mt-2 text-sm italic text-slate-500">No written note was attached.</p>
                            )
                        ) : e.note ? (
                            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">{e.note}</p>
                        ) : null}
                        {e.legacy ? (
                            <p className="mt-1 text-[11px] text-slate-500">Recorded before revision history was kept.</p>
                        ) : null}
                    </li>
                );
            })}
        </ol>
    );
}
