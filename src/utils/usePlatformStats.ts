"use client";

import { useEffect, useState } from "react";

export type CityImpactStat = {
    id: string;
    name: string;
    province: string;
    lat: number;
    lon: number;
    peopleServing: number;
    peopleServed: number;
    verifiedHours: number;
    resourcesDeployedPkr: number;
    outOfPocketPkr: number;
    communityDividendPkr: number;
    verifiedReports: number;
    sdgs: number[];
    partners: string[];
};

export type RecentActivityItem = {
    city: string | null;
    hours: number;
    beneficiaries: number;
    partnerName: string | null;
    verifiedAt: string;
};

export type SdgProjectItem = {
    title: string;
    city: string | null;
    path: string;
    verifiedAt: string;
    /** Named partner organisations of the record (absent on an older API). */
    partners?: string[];
};

export type SdgImpactStat = {
    number: number;
    projects: number;
    attributedHours: number;
    peopleServed: number;
    cities: number;
    /** Distinct partner organisations on this goal (absent on an older API). */
    partners?: number;
    /** The goal's 12 most recently verified records. */
    items: SdgProjectItem[];
};

/** The verified Community Service record with the highest CIEL PK-approved CII (no personal data). */
export type TopCommunityRecord = {
    title: string;
    city: string | null;
    sdgs: number[];
    cii: number;
    badge: string | null;
    verifiedAt: string;
};

export type PlatformStats = {
    contributors: number;
    impact_hours: number | null;
    impact_hours_label: string | null;
    universities: number;
    sdgs_impacted: number;
    students_enrolled: number;
    engagement_hours: number;
    sdgs_covered: number;
    active_projects: number;
    avg_cii_score: number;
    verified_records: number;
    people_reached: number;
    people_serving: number;
    report_verified_hours: number;
    resources_deployed_pkr: number;
    out_of_pocket_pkr: number;
    community_dividend_pkr: number;
    dividend_hourly_rate_pkr: number;
    partner_organisations: number;
    verified_projects_all_paths: number;
    verified_by_path?: {
        community_service: number;
        course_project: number;
        fyp_thesis: number;
        startup_business: number;
    };
    cities_live: number;
    sdgs_touched_by_reports: number;
    partners_come_back_pct: number;
    cities: CityImpactStat[];
    recent_activity: RecentActivityItem[];
    sdgs: SdgImpactStat[];
    top_community_record?: TopCommunityRecord | null;
};

/** How often an open homepage re-reads the ledger (the edge cache refreshes about as often). */
export const PLATFORM_STATS_REFRESH_MS = 60_000;

type Listener = (stats: PlatformStats | null, loading: boolean) => void;

/**
 * One shared copy for every homepage section (hero, strip, map, wheel...): a single request per
 * refresh, not one per component. Polls only while a section is mounted and the tab is visible.
 */
const store: {
    stats: PlatformStats | null;
    loading: boolean;
    listeners: Set<Listener>;
    timer: ReturnType<typeof setInterval> | null;
    inFlight: Promise<void> | null;
} = { stats: null, loading: true, listeners: new Set(), timer: null, inFlight: null };

function emit() {
    for (const l of store.listeners) l(store.stats, store.loading);
}

function refreshPlatformStats(): Promise<void> {
    if (store.inFlight) return store.inFlight;
    store.inFlight = fetch("/api/v1/public/platform-stats", { headers: { Accept: "application/json" } })
        .then((res) => res.json())
        .then((payload) => {
            if (payload?.data) store.stats = payload.data as PlatformStats;
        })
        .catch(() => {})
        .finally(() => {
            store.loading = false;
            store.inFlight = null;
            emit();
        });
    return store.inFlight;
}

function onVisibility() {
    if (typeof document !== "undefined" && document.visibilityState === "visible") void refreshPlatformStats();
}

function startPolling() {
    if (store.timer) return;
    store.timer = setInterval(() => {
        if (typeof document === "undefined" || document.visibilityState === "visible") void refreshPlatformStats();
    }, PLATFORM_STATS_REFRESH_MS);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisibility);
}

function stopPolling() {
    if (store.timer) clearInterval(store.timer);
    store.timer = null;
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisibility);
}

/** Fetches the real, backend-computed public impact ledger — same endpoint every homepage stats
 * section reads from, so the hero, the stats strip, and the map never disagree with each other.
 * Re-reads it about every minute while the page is open, so "LIVE" stays true. */
export function usePlatformStats() {
    const [state, setState] = useState<{ stats: PlatformStats | null; loading: boolean }>(() => ({
        stats: store.stats,
        loading: store.stats ? false : store.loading,
    }));

    useEffect(() => {
        const listener: Listener = (stats, loading) => setState({ stats, loading });
        store.listeners.add(listener);
        if (!store.stats) void refreshPlatformStats();
        else listener(store.stats, false);
        startPolling();
        return () => {
            store.listeners.delete(listener);
            if (!store.listeners.size) stopPolling();
        };
    }, []);

    return state;
}
