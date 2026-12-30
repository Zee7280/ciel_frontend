"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { SDG } from "@/utils/sdgDetailedData";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { usePlatformStats } from "@/utils/usePlatformStats";

const nf = new Intl.NumberFormat("en-PK");
const fmtDay = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

export default function SDGClient({ sdg }: { sdg: SDG }) {
    const [openIndex, setOpenIndex] = useState<number | null>(0);
    // CIEL PK's own verified figures for this goal: the public ledger every homepage section reads.
    const { stats, loading } = usePlatformStats();
    const goal = stats?.sdgs?.find((g) => g.number === sdg.number) ?? null;
    const pending = loading && !stats;
    const figure = (v: number | undefined) => (pending ? "…" : nf.format(v ?? 0));
    const projects = goal?.projects ?? 0;
    const items = goal?.items ?? [];

    const totalTargets = sdg.targets.length;
    const totalIndicators = sdg.targets.reduce(
        (acc, target) => acc + target.indicators.length,
        0
    );

    return (
        <div className="min-h-screen bg-gray-50 text-gray-900 font-sans">
            <Navbar />

            {/* HERO */}
            <section
                className="text-white pt-32 pb-16 px-6 shadow-lg relative"
                style={{ backgroundColor: sdg.color }}
            >
                <div className="absolute inset-0 bg-black/10 mix-blend-multiply pointer-events-none" />
                <div className="max-w-7xl mx-auto relative z-10 text-left">
                    <Link
                        href="/"
                        className="inline-flex items-center text-white/90 hover:text-white mb-8 transition-colors font-medium"
                    >
                        <ArrowLeft className="w-5 h-5 mr-2" />
                        Back to Home
                    </Link>

                    <div className="flex flex-col sm:flex-row items-center gap-6">
                        <div className="bg-white font-bold text-4xl w-24 h-24 flex items-center justify-center rounded-2xl shadow-xl shrink-0" style={{ color: sdg.color }}>
                            {sdg.number.toString().padStart(2, '0')}
                        </div>
                        <div>
                            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">
                                SDG {sdg.number}: {sdg.title}
                            </h1>
                            <p className="mt-3 text-white/90 max-w-2xl text-lg font-medium">
                                {sdg.description}
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            {/* KPI STRIP: CIEL PK's verified figures for this goal (public ledger), then the UN framework size */}
            <section className="max-w-7xl mx-auto px-6 -mt-10 relative z-20" data-sdg-ciel-figures>
                <div className="bg-white rounded-2xl shadow-lg p-6">
                    <p className="text-center text-[11px] font-bold uppercase tracking-wider text-gray-400">Verified on CIEL PK</p>
                    <div className="mt-3 grid grid-cols-2 gap-y-4 md:grid-cols-5 md:divide-x divide-gray-100">
                        <StatItem label="Verified projects" value={figure(goal?.projects)} color={sdg.color} />
                        <StatItem label="Verified hours" value={figure(goal?.attributedHours)} color={sdg.color} />
                        <StatItem label="People reached" value={figure(goal?.peopleServed)} color={sdg.color} />
                        <StatItem label="Cities" value={figure(goal?.cities)} color={sdg.color} />
                        <StatItem label="Partner organisations" value={goal && goal.partners == null ? "—" : figure(goal?.partners)} color={sdg.color} />
                    </div>
                    <p className="mt-4 text-center text-xs text-gray-500">
                        UN framework: {totalTargets} targets · {totalIndicators} indicators. A project tagged to several goals counts under each, with its full hours.
                    </p>
                </div>
            </section>

            {/* VERIFIED PROJECTS ON THIS GOAL */}
            <section className="max-w-7xl mx-auto px-6 pt-14 text-left" data-sdg-projects>
                <h2 className="text-2xl font-bold text-gray-800">Verified CIEL PK work on this goal</h2>
                <p className="mt-2 text-sm text-gray-500">
                    {pending
                        ? "Loading the verified ledger…"
                        : projects > 0
                          ? `${nf.format(projects)} verified ${projects === 1 ? "project" : "projects"} by students, universities and partner organisations${items.length < projects ? ` — the ${items.length} most recently verified are listed` : ""}.`
                          : "No verified CIEL PK project has been tagged to this goal yet. It will appear here the moment one clears review."}
                </p>
                {items.length ? (
                    <ul className="mt-6 grid gap-4 md:grid-cols-2">
                        {items.map((item, i) => (
                            <li key={`${item.title}-${item.verifiedAt}-${i}`} className="relative overflow-hidden rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                                <div className="absolute left-0 top-0 h-full w-1" style={{ backgroundColor: sdg.color }} />
                                <p className="text-xs font-bold uppercase tracking-wider" style={{ color: sdg.color }}>
                                    {item.path}
                                </p>
                                <h3 className="mt-1 text-lg font-semibold leading-snug text-gray-900">{item.title}</h3>
                                <p className="mt-2 text-sm text-gray-600">
                                    {[item.city, item.verifiedAt ? `Verified ${fmtDay(item.verifiedAt)}` : ""].filter(Boolean).join(" · ")}
                                </p>
                                {item.partners?.length ? (
                                    <p className="mt-1 text-sm text-gray-600">
                                        <span className="font-semibold text-gray-700">Partner:</span> {item.partners.join(", ")}
                                    </p>
                                ) : null}
                            </li>
                        ))}
                    </ul>
                ) : null}
            </section>

            {/* CONTENT */}
            <section className="max-w-7xl mx-auto px-6 py-16 text-left">
                <h2 className="text-2xl font-bold mb-10 text-gray-800">
                    Targets & Indicators
                </h2>

                <div className="space-y-6">
                    {sdg.targets.map((target, index) => (
                        <div
                            key={target.id}
                            className="bg-white rounded-2xl shadow-sm hover:shadow-lg transition duration-300 border border-gray-100 overflow-hidden"
                        >
                            <div
                                className="p-6 cursor-pointer flex justify-between items-center bg-white hover:bg-gray-50/50 transition-colors"
                                onClick={() => setOpenIndex(openIndex === index ? null : index)}
                            >
                                <div className="pr-8">
                                    <span className="text-sm font-bold uppercase tracking-wider" style={{ color: sdg.color }}>
                                        Target {target.id}
                                    </span>
                                    <h3 className="text-lg font-semibold mt-2 text-gray-900 leading-snug">
                                        {target.description}
                                    </h3>
                                </div>

                                <div
                                    className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-transform duration-300 shadow-sm"
                                    style={{
                                        backgroundColor: openIndex === index ? sdg.color : '#f3f4f6',
                                        color: openIndex === index ? 'white' : '#9ca3af',
                                        transform: openIndex === index ? 'rotate(180deg)' : 'rotate(0deg)'
                                    }}
                                >
                                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="m6 9 6 6 6-6" />
                                    </svg>
                                </div>
                            </div>

                            {openIndex === index && (
                                <div className="px-6 pb-6 border-t border-gray-100 bg-gray-50/30">
                                    <ul className="mt-6 grid md:grid-cols-2 gap-4">
                                        {target.indicators.map((indicator) => (
                                            <li
                                                key={indicator.id}
                                                className="bg-white p-5 rounded-xl text-sm shadow-sm border border-gray-100 hover:shadow-md transition-shadow relative overflow-hidden"
                                            >
                                                <div className="absolute top-0 left-0 w-1 h-full" style={{ backgroundColor: sdg.color }} />
                                                <span className="font-bold mb-2 block" style={{ color: sdg.color }}>
                                                    Indicator {indicator.id}
                                                </span>
                                                <p className="mt-1 text-gray-700 leading-relaxed font-medium">
                                                    {indicator.description}
                                                </p>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </section>

            {/* SOURCE CITATION */}
            <section className="max-w-7xl mx-auto px-6 mt-12 border-t border-gray-200 pt-8 pb-12 text-left">
                <h2 className="text-xl font-semibold mb-4 text-gray-800">Source</h2>
                <a
                    href="https://unstats.un.org/sdgs/indicators/Global-Indicator-Framework-after-2025-review-English.pdf"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 underline hover:text-blue-800 transition-colors inline-block"
                >
                    United Nations — Global Indicator Framework (2025 Review)
                </a>
            </section>

            <Footer />
        </div>
    );
}

function StatItem({ label, value, color }: { label: string; value: string; color: string }) {
    return (
        <div className="px-6 py-4 md:py-0 text-center flex-1">
            <p className="text-gray-500 text-sm font-medium uppercase tracking-wider">{label}</p>
            <p className="text-3xl font-black mt-2 drop-shadow-sm" style={{ color }}>
                {value}
            </p>
        </div>
    );
}
