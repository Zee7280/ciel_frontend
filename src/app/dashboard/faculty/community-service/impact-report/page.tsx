"use client";

import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Loader2 } from "lucide-react";
import { FACULTY_CS_BASE, useFacultyCommunityServiceData } from "../useFacultyCommunityServiceData";
import { readStoredCurrentUser } from "@/utils/currentUser";
import { readFacultyScopeSession } from "@/utils/facultyScopeSession";
import {
    EMPTY_IMPACT_WALL_FILTERS,
    applyImpactWallFilters,
    impactWallFiltersFromQuery,
    impactWallFiltersToQuery,
    type ImpactWallFilters,
} from "@/utils/impactWallFilters";
import {
    ImpactWallReportDocument,
    impactReportCss,
    impactReportFileName,
    impactReportFooter,
    impactReportStamp,
    type ImpactWallReportStamp,
} from "@/components/ciel/community-service/ImpactWallReport";

const subscribeToNothing = () => () => {};

/**
 * Faculty · My Impact Wall as an official PDF: the published Community Service records (with the
 * filters chosen on the wall), summary figures, breakdowns, a register of every project and short
 * project summaries. Opened with ?print=1 it brings up the browser's save dialog with a dated file
 * name; A4 size and page numbers come from the print CSS.
 */
export default function FacultyImpactReportPage() {
    const { loading, deckCards } = useFacultyCommunityServiceData();
    // URL, signed-in faculty and time exist only in the browser: read them once the client renders.
    const isClient = useSyncExternalStore(subscribeToNothing, () => true, () => false);
    const ctx = useMemo<{
        filters: ImpactWallFilters;
        who: { name: string; institution: string };
        stamp: ImpactWallReportStamp;
    } | null>(() => {
        if (!isClient) return null;
        const user = readStoredCurrentUser();
        const rec = (user ?? {}) as Record<string, unknown>;
        const name = typeof rec.name === "string" ? rec.name.trim() : "";
        const scope = readFacultyScopeSession()?.organization_name?.trim() || "";
        const fromUser = ["university", "institution", "organization_name", "department"]
            .map((k) => (typeof rec[k] === "string" ? (rec[k] as string).trim() : ""))
            .find(Boolean);
        return {
            filters: impactWallFiltersFromQuery(window.location.search),
            who: { name, institution: scope || fromUser || "" },
            stamp: impactReportStamp(),
        };
    }, [isClient]);
    const printed = useRef(false);
    const filters = ctx?.filters ?? EMPTY_IMPACT_WALL_FILTERS;
    const who = ctx?.who ?? { name: "", institution: "" };
    const stamp = ctx?.stamp ?? null;

    const cards = useMemo(() => applyImpactWallFilters(deckCards, filters), [deckCards, filters]);

    const savePdf = useCallback(() => {
        if (!stamp) return;
        const previous = document.title;
        document.title = impactReportFileName(who.name, stamp);
        const restore = () => {
            document.title = previous;
            window.removeEventListener("afterprint", restore);
        };
        window.addEventListener("afterprint", restore);
        window.print();
    }, [stamp, who.name]);

    // Opened from "Download PDF": offer the save dialog once the records and the logo are ready.
    useEffect(() => {
        if (loading || !stamp || printed.current) return;
        if (new URLSearchParams(window.location.search).get("print") !== "1") return;
        printed.current = true;
        const logo = document.querySelector<HTMLImageElement>("[data-ciel-report-logo]");
        const go = () => window.setTimeout(savePdf, 400);
        if (logo && !logo.complete) {
            logo.addEventListener("load", go, { once: true });
            logo.addEventListener("error", go, { once: true });
        } else go();
    }, [loading, stamp, savePdf]);

    if (loading || !stamp) {
        return (
            <div className="flex items-center gap-2 p-6 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Preparing the report…
            </div>
        );
    }

    const backQuery = impactWallFiltersToQuery(filters);
    const footer = impactReportFooter(who.name, stamp);

    return (
        <div className="min-w-0 p-3 sm:p-6 print:p-0">
            <style>{impactReportCss(footer)}</style>

            <div className="mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 print:hidden">
                <Link
                    href={`${FACULTY_CS_BASE}?view=impact${backQuery ? `&${backQuery}` : ""}`}
                    className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
                >
                    <ArrowLeft className="h-4 w-4" /> Back to My Impact Wall
                </Link>
                <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs text-slate-500">In the print window choose “Save as PDF”, A4, and turn off “Headers and footers”.</span>
                    <button
                        type="button"
                        onClick={savePdf}
                        className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
                        data-ciel-report-save
                    >
                        <Download className="h-4 w-4" /> Save as PDF
                    </button>
                </div>
            </div>

            <div className="ciel-report-sheet mx-auto max-w-[210mm] rounded-lg border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
                <ImpactWallReportDocument cards={cards} filters={filters} who={who} stamp={stamp} audience="faculty" />
            </div>
        </div>
    );
}
