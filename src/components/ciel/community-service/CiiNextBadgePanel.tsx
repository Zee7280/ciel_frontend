"use client";

import { formatPts, type NextBadgeOutlook } from "@/utils/ciiAnalyserView";

/**
 * Collapsed "next badge" card for the R3 analyser: how far the CII is from the next band and which
 * one-level improvements would add the most. A what-if view only; it never changes a mark.
 */
export function CiiNextBadgePanel({ outlook }: { outlook: NextBadgeOutlook | null }) {
    if (!outlook) return null;
    const { current, next, gap, moves, movesTotal, remaining, l6Checks } = outlook;
    const headline = next
        ? `L${next.level} · ${next.name}: ${formatPts(gap)} more point${gap === 1 ? "" : "s"}`
        : `L${current.level} · ${current.name}: highest band reached`;
    return (
        <details className="card next-badge" data-testid="next-badge-panel">
            <summary>
                <span className="eyebrow">NEXT BADGE</span>
                <strong>{headline}</strong>
            </summary>
            {next ? (
                <p className="optional">
                    The CII is in L{current.level} · {current.name}. L{next.level} starts at {next.min}.
                </p>
            ) : null}
            {moves.length ? (
                <>
                    <h4>Where better evidence would add the most</h4>
                    <ul className="next-badge-moves">
                        {moves.map((m) => (
                            <li key={`${m.dimension}.${m.criterion}`}>
                                <b>+{formatPts(m.gain)}</b>
                                <span>
                                    {m.label} · {m.fromLevel} → {m.toLevel} <small className="next-badge-dim">Dimension {m.dimension}</small>
                                </span>
                            </li>
                        ))}
                    </ul>
                    <p className="optional">
                        What-if only: each line moves one criterion up one level, if the report or evidence supports it. Together they add{" "}
                        {formatPts(movesTotal)}
                        {next && remaining ? `; ${formatPts(remaining)} more would still be needed for L${next.level}` : ""}.
                    </p>
                </>
            ) : null}
            {l6Checks.length ? (
                <>
                    <h4>L6 minimums</h4>
                    <ul className="next-badge-checks">
                        {l6Checks.map((c) => (
                            <li key={c.label} className={c.ok ? "ok" : undefined}>
                                <span aria-hidden="true">{c.ok ? "✓" : "○"}</span> {c.label} · {c.detail}
                            </li>
                        ))}
                    </ul>
                    <p className="optional">
                        L6 also needs the Admin to confirm observed retained benefits, community ownership or adoption, and corroboration from
                        outside the student team, with a source.
                    </p>
                </>
            ) : null}
        </details>
    );
}
