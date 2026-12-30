"use client";

import { useMemo, useState, type ReactNode } from "react";
import type { CommunityAwardCard } from "@/utils/communityAwardModel";
import { EMPTY_IMPACT_WALL_FILTERS, applyImpactWallFilters, cardSdgGoals, type ImpactWallFilters } from "@/utils/impactWallFilters";
import { sdgContribution } from "@/utils/sdgContribution";
import SdgContributionPanel from "@/components/ciel/sdg/SdgContributionPanel";
import ImpactWallFilterBar from "./ImpactWallFilterBar";
import { useImpactWallPdf, type ImpactWallReportAudience, type ImpactWallReportWho } from "./ImpactWallReport";

/**
 * A My Impact Wall with filters, sort, a live summary and "Download PDF" of the filtered selection
 * (Admin, Partner, NGO and University walls). Each wall keeps its own flashcard (links, actions)
 * through `renderCard`; this only decides which cards show and in what order.
 */
export default function FilteredImpactWall({
    cards,
    audience,
    who,
    renderCard,
}: {
    cards: readonly CommunityAwardCard[];
    audience: ImpactWallReportAudience;
    who: ImpactWallReportWho;
    renderCard: (card: CommunityAwardCard) => ReactNode;
}) {
    const [filters, setFilters] = useState<ImpactWallFilters>(EMPTY_IMPACT_WALL_FILTERS);
    const shown = useMemo(() => applyImpactWallFilters(cards, filters), [cards, filters]);
    const pdf = useImpactWallPdf({ cards: shown, filters, who, audience });
    // Every filter but the goal itself, so picking a goal never makes the other goals look empty.
    const sdgPanel = useMemo(
        () => sdgContribution(applyImpactWallFilters(cards, { ...filters, sdg: "" }).map((c) => ({ sdgs: cardSdgGoals(c), hours: c.hours }))),
        [cards, filters],
    );

    return (
        <div data-ciel-filtered-impact-wall={audience}>
            <ImpactWallFilterBar cards={cards} shown={shown} value={filters} onChange={setFilters} onPdf={pdf.print} />
            <SdgContributionPanel
                data={sdgPanel}
                title={audience === "admin" ? "SDG contribution of verified Community Service" : "SDG contribution of our verified projects"}
                lead="Published Community Service records on each UN Sustainable Development Goal, for the filters you have chosen."
                recordWord={["project", "projects"]}
                pickedGoal={filters.sdg ? Number(filters.sdg) : null}
                onPick={(goal) => setFilters((f) => ({ ...f, sdg: f.sdg === String(goal) ? "" : String(goal) }))}
            />
            {shown.length === 0 ? (
                <p className="mt-4 rounded-xl border border-dashed border-[#dde5ea] bg-white px-4 py-6 text-center text-sm text-slate-500">
                    No published record matches these filters.
                </p>
            ) : (
                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">{shown.map((c) => renderCard(c))}</div>
            )}
            {pdf.layer}
        </div>
    );
}
