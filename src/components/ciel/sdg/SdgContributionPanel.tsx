"use client";

import Link from "next/link";
import { SDG_COUNT, sdgHref, type SdgContribution } from "@/utils/sdgContribution";
import { sdgColor, sdgTitle } from "@/components/ciel/sdg/SdgBadge";

const fmt = (n: number) => n.toLocaleString("en-PK", { maximumFractionDigits: 1 });
const plural = (n: number, one: string, many: string) => `${fmt(n)} ${n === 1 ? one : many}`;

/**
 * The 17 goals with this stakeholder's verified records on each (records, hours and, from a
 * ledger, people reached / partners). Each goal opens its public page in a new tab; with `onPick`
 * a goal with records also offers "Show these", which filters the wall below to that goal.
 */
export default function SdgContributionPanel({
    data,
    title = "SDG contribution",
    lead,
    recordWord = ["record", "records"],
    kindLabels,
    onPick,
    pickedGoal = null,
    loading = false,
    className = "",
}: {
    data: SdgContribution;
    title?: string;
    lead?: string;
    recordWord?: [string, string];
    kindLabels?: Record<string, string>;
    onPick?: (goal: number) => void;
    pickedGoal?: number | null;
    loading?: boolean;
    className?: string;
}) {
    const byGoal = new Map(data.rows.map((r) => [r.goal, r]));
    const [one, many] = recordWord;
    return (
        <section className={`my-[18px] rounded-[15px] border border-[#dce7e7] bg-white p-5 text-[#16383e] ${className}`} aria-labelledby="sdgContributionTitle" data-sdg-contribution>
            <div className="flex flex-wrap items-end justify-between gap-2">
                <div className="min-w-0 max-w-3xl">
                    <h2 id="sdgContributionTitle" className="text-[22px] font-semibold leading-tight text-[#143f3b]">
                        {title}
                    </h2>
                    {lead ? <p className="mt-1 text-[13px] leading-relaxed text-[#657b81]">{lead}</p> : null}
                </div>
                <p className="text-[12px] font-semibold text-[#28504e]">
                    {loading ? "Loading…" : `${data.goalsTouched} of ${SDG_COUNT} goals`}
                    {!loading && data.untagged > 0 ? ` · ${plural(data.untagged, `${one} has`, `${many} have`)} no SDG` : ""}
                </p>
            </div>

            <ul className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                {Array.from({ length: SDG_COUNT }, (_, i) => i + 1).map((goal) => {
                    const row = byGoal.get(goal);
                    const color = sdgColor(goal);
                    const picked = pickedGoal === goal;
                    const kinds = row
                        ? Object.entries(row.kinds)
                              .filter(([, n]) => n > 0)
                              .map(([k, n]) => `${kindLabels?.[k] ?? k.toUpperCase()} ${n}`)
                        : [];
                    return (
                        <li
                            key={goal}
                            className={`flex min-w-0 flex-col overflow-hidden rounded-[12px] border bg-white ${row ? "border-[#dce7e7]" : "border-dashed border-[#e3eaea] opacity-60"}`}
                            style={picked ? { boxShadow: `0 0 0 2px ${color}` } : undefined}
                        >
                            <Link
                                href={sdgHref(goal)}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={`SDG ${goal}: ${sdgTitle(goal)} (opens the goal page)`}
                                className="flex min-w-0 flex-1 flex-col gap-1.5 p-2.5 no-underline hover:bg-[#f6faf9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#143f3b]"
                            >
                                <span className="flex min-w-0 items-center gap-2">
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[13px] font-black text-white" style={{ backgroundColor: color }}>
                                        {goal}
                                    </span>
                                    <span className="line-clamp-2 min-w-0 text-[12px] font-semibold leading-tight text-[#143f3b]">{sdgTitle(goal)}</span>
                                </span>
                                {row ? (
                                    <span className="text-[12px] leading-snug text-[#28504e]">
                                        <b className="font-bold">{plural(row.records, one, many)}</b>
                                        {" · "}
                                        {fmt(row.hours)} h
                                        {row.people != null ? <span className="block text-[11px] text-[#657b81]">{plural(row.people, "person", "people")} reached</span> : null}
                                        {row.partners != null && row.partners > 0 ? (
                                            <span className="block text-[11px] text-[#657b81]">{plural(row.partners, "partner", "partners")}</span>
                                        ) : null}
                                        {kinds.length ? <span className="block text-[11px] text-[#657b81]">{kinds.join(" · ")}</span> : null}
                                    </span>
                                ) : (
                                    <span className="text-[11px] text-[#8a9ba0]">{loading ? "…" : "No verified record yet"}</span>
                                )}
                            </Link>
                            {onPick && row ? (
                                <button
                                    type="button"
                                    onClick={() => onPick(goal)}
                                    aria-pressed={picked}
                                    className="border-t border-[#edf2f2] px-2.5 py-1.5 text-left text-[11px] font-semibold text-[#105c55] hover:bg-[#f0f7f5]"
                                >
                                    {picked ? "Showing these ✓" : "Show these below"}
                                </button>
                            ) : null}
                        </li>
                    );
                })}
            </ul>

            <p className="mt-3 text-[11px] leading-relaxed text-[#8a9ba0]">
                A {one} counts under every goal it is tagged to, with its full hours, so the goals&apos; hours can add up to more than the total — the same rule as the CIEL PK homepage. Click a goal to open its page.
            </p>
        </section>
    );
}
