"use client";

/** Quick Impact Log dashboard: open events this student leads or registered for. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { QCI_STAGE_PILL, longDate, t12 } from "@/utils/qciOpenEvent";
import { qciApi, type QciEventCard } from "@/utils/qciOpenEventApi";
import { QUICK_WORK_HREF } from "@/utils/quickWorkApi";

export default function QciOpenEventMine() {
    const [data, setData] = useState<{ leading: QciEventCard[]; registered: QciEventCard[] } | null>(null);
    useEffect(() => {
        qciApi
            .mine()
            .then(setData)
            .catch(() => setData(null));
    }, []);
    const rows = [
        ...(data?.leading ?? []).map((r) => ({ ...r, mine: true })),
        ...(data?.registered ?? []).map((r) => ({ ...r, mine: false })),
    ];
    if (!rows.length) return null;
    return (
        <section className="mb-6 rounded-2xl border border-[#d9dcef] bg-white p-5" data-testid="qci-open-events-mine">
            <h2 className="mb-3 text-[15px] font-semibold">Open events</h2>
            <ul className="divide-y divide-[#eceef5]">
                {rows.map((r) => (
                    <li key={`${r.mine ? "l" : "r"}-${r.id}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                            <b className="block truncate text-sm">{r.title || "Untitled open event"}</b>
                            <small className="text-xs text-[#6b7c86]">
                                {r.mine ? "You lead this event" : "You registered"}
                                {r.eventDate ? ` · ${longDate(r.eventDate)}, ${t12(r.startTime)}` : ""}
                                {r.stage !== "draft" && r.stage !== "endorse" ? ` · ${r.registered} of ${r.capacity} registered` : ""}
                            </small>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="rounded-full bg-[#f3f4f8] px-2.5 py-1 text-[11px] font-semibold text-[#5d667c]">{QCI_STAGE_PILL[r.stage]}</span>
                            <Link
                                href={r.mine || !r.joinCode ? `${QUICK_WORK_HREF}?event=${encodeURIComponent(r.id)}` : `${QUICK_WORK_HREF}?join=${encodeURIComponent(r.joinCode)}`}
                                className="rounded-lg border border-[#cbe3e0] px-3 py-2 text-xs font-semibold text-[#0e7d74]"
                            >
                                Open
                            </Link>
                        </div>
                    </li>
                ))}
            </ul>
        </section>
    );
}
