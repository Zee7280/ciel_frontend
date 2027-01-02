"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { awardCardSdgLine, awardPartnerLabel, type CommunityAwardCard } from "@/utils/communityAwardModel";
import { cardSdgGoals } from "@/utils/impactWallFilters";
import { SdgBadges } from "@/components/ciel/sdg/SdgBadge";
import FlashcardPeople from "@/components/ciel/community-service/FlashcardPeople";
import { IMPACT_WALL_PACKAGE, type ImpactWallPackageHrefs, type ImpactWallViewer } from "@/utils/impactWallDistribution";
import ImpactWallCiiRing from "@/components/ciel/community-service/ImpactWallCiiRing";

export default function CommunityFlashCard({
    card,
    rank,
    href,
    actions,
    viewer,
    packageHrefs,
}: {
    card: CommunityAwardCard;
    rank?: number;
    href?: string;
    /** Optional extra action row (e.g. "View CII breakdown", "Run AI Analyzer") rendered below
     * the badges — only Super Admin's dashboard passes this today; every other caller is
     * unaffected. */
    actions?: ReactNode;
    viewer?: ImpactWallViewer;
    packageHrefs?: ImpactWallPackageHrefs;
}) {
    const pack = viewer ? IMPACT_WALL_PACKAGE[viewer] : null;
    const packageHref = (pack?.combinedPdf && packageHrefs?.combinedPdf) || href;
    const reportHref = (pack?.detailedPdf && packageHrefs?.detailedPdf) || packageHrefs?.detailedPdf;
    const nationalRank =
        card.npeStanding?.nationalRank ??
        card.awardBadges?.find((b) => b.kind === "ciel")?.rank ??
        rank ??
        null;
    const year = card.year || "";
    const hours = Number(card.hours || 0);
    const uni = card.university || awardPartnerLabel(card.organization_name) || "Community Service";
    const badge = card.level || "Verified";
    const sdg = awardCardSdgLine(card);
    const sdgGoals = cardSdgGoals(card);

    return (
        <article className="flex flex-col overflow-hidden rounded-[22px] border border-[#dde8e5] bg-white shadow-[0_8px_24px_rgba(20,63,59,.06)]">
            <div className="relative bg-[linear-gradient(135deg,#0e4d4e,#117669)] px-5 py-4 text-white">
                <span className="absolute right-3.5 top-3.5 rounded-full border border-white/25 bg-white/12 px-2.5 py-1 text-[8px] font-black tracking-wide">
                    ✓ VERIFIED & PUBLISHED
                </span>
                <p className="pr-28 text-[8.5px] font-black tracking-[0.1em] text-[#9fe2d7]">
                    COMMUNITY SERVICE · {year || "—"}
                </p>
                <h4 className="mt-1.5 break-words text-[17px] font-semibold leading-tight [overflow-wrap:anywhere]">
                    {card.project_title || "Community service"}
                </h4>
                <p className="mt-1 text-[11px] text-[#d7eeea]">
                    {[card.student_name, uni, hours ? `${Math.round(hours)} verified hours` : null].filter(Boolean).join(" · ")}
                </p>
            </div>
            <div className="flex flex-1 flex-col px-5 py-4">
                <div className="flex items-center gap-3">
                    <ImpactWallCiiRing score={card.cii ?? null} />
                    <div className="min-w-0">
                        <p className="text-[8px] font-black uppercase tracking-[0.12em] text-[#7a919a]">Composite Impact Index</p>
                        <p className="mt-0.5 text-[15px] font-semibold leading-tight text-[#16313d]">{badge}</p>
                        <p className="mt-0.5 text-[11px] text-[#7a919a]">Verified CII score</p>
                    </div>
                    {nationalRank != null || rank != null ? (
                        <div className="ml-auto rounded-xl border border-[#efdfb6] bg-[#fff9e9] px-2.5 py-2 text-center">
                            <p className="text-[7.5px] font-black uppercase tracking-wide text-[#875f16]">
                                {nationalRank != null ? "National rank" : "Rank"}
                            </p>
                            <p className="text-[16px] font-black text-[#875f16]">#{nationalRank ?? rank}</p>
                        </div>
                    ) : null}
                </div>
                <FlashcardPeople
                    className="mt-3 border-t border-[#eef2f1] pt-3"
                    studentName={card.student_name}
                    studentDepartment={card.student_department || card.department}
                    instructorName={card.faculty_name}
                    instructorDepartment={card.faculty_department}
                />
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#eef2f1] pt-3 text-center">
                    <div>
                        <p className="text-[8px] font-black uppercase tracking-wide text-[#7a919a]">Hours</p>
                        <p className="mt-1 text-[13px] font-semibold text-[#16313d]">{hours ? `${Math.round(hours)} verified` : "—"}</p>
                    </div>
                    <div>
                        <p className="text-[8px] font-black uppercase tracking-wide text-[#7a919a]">Year</p>
                        <p className="mt-1 text-[13px] font-semibold text-[#16313d]">{year || "—"}</p>
                    </div>
                    <div>
                        <p className="text-[8px] font-black uppercase tracking-wide text-[#7a919a]">SDG link</p>
                        {sdgGoals.length ? (
                            <SdgBadges sdgs={sdgGoals} size="xs" className="mt-1 justify-center" />
                        ) : (
                            <p className="mt-1 text-[13px] font-semibold text-[#16313d]">{sdg}</p>
                        )}
                    </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-[#e8f5ef] px-2.5 py-1 text-[10px] font-bold text-[#1d765d]">✓ Accepted</span>
                </div>
                {card.studioRankings?.length ? (
                    <div className="mt-3 rounded-xl border border-[#eedbb0] bg-[#fffaed] px-3 py-2.5">
                        <p className="text-[8px] font-black uppercase tracking-wide text-[#875f16]">CIEL PK rankings</p>
                        {card.studioRankings.slice(0, 3).map((r) => (
                            <div key={`${r.publicationId}:${r.rank}:${r.label}`} className="mt-1.5 border-t border-[#ecdabb] pt-1.5 first:mt-1 first:border-0 first:pt-0">
                                <p className="text-[11px] font-bold leading-snug text-[#563f1e]">
                                    <span className="text-[14px] font-black text-[#865b18]">#{r.rank}</span> {r.name}
                                </p>
                                <p className="text-[9.5px] text-[#756240]">
                                    of {r.of} · {r.groupBy === "project" ? "project position" : `${r.groupBy}: ${r.label}`} · {new Date(r.publishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                                    {r.movement === "up" && r.previousRank != null ? ` · ▲ ${r.previousRank - r.rank}` : r.movement === "down" && r.previousRank != null ? ` · ▼ ${r.rank - r.previousRank}` : ""}
                                </p>
                            </div>
                        ))}
                        {card.studioRankings.length > 3 ? (
                            <p className="mt-1.5 text-[9.5px] font-bold text-[#875f16]">+{card.studioRankings.length - 3} more published ranking{card.studioRankings.length - 3 === 1 ? "" : "s"}</p>
                        ) : null}
                    </div>
                ) : null}
                {packageHref || reportHref ? (
                <div className="mt-auto flex gap-2 border-t border-[#eef2f1] pt-3">
                    {packageHref ? (
                        <Link
                            href={packageHref}
                            className="flex-1 rounded-full bg-[#0e4d4e] px-4 py-2.5 text-center text-[12px] font-bold text-white"
                        >
                            View package →
                        </Link>
                    ) : (
                        <button
                            type="button"
                            onClick={() => toast.message("Package is not available yet")}
                            className="flex-1 rounded-full bg-[#0e4d4e] px-4 py-2.5 text-[12px] font-bold text-white"
                        >
                            View package →
                        </button>
                    )}
                    {reportHref ? (
                        <Link
                            href={reportHref}
                            className="rounded-full border border-[#d7e4e1] bg-white px-4 py-2.5 text-[12px] font-bold text-[#174b43]"
                        >
                            Report
                        </Link>
                    ) : null}
                </div>
                ) : null}
                {actions ? <div className="mt-2 flex flex-wrap gap-3">{actions}</div> : null}
            </div>
        </article>
    );
}
