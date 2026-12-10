"use client";

/** Quick Impact dashboard: QCI Express events this student leads, and events they joined. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { QCI_STAGE_LABEL, whenLine } from "@/utils/qciOpenEvent";
import { qciApi, type QciEventCard } from "@/utils/qciOpenEventApi";
import { QUICK_WORK_HREF } from "@/utils/quickWorkApi";
import "./qci-open-event.css";

function EventRow({ e, href }: { e: QciEventCard; href: string }) {
    const tone = e.stage === "approved" ? " good" : e.stage === "rejected" || e.stage === "cancelled" ? " bad" : "";
    return (
        <Link className="eventrow" href={href}>
            <div style={{ minWidth: 0 }}>
                <b>{e.title || "Untitled event"}</b>
                <small>{[whenLine(e), e.location].filter(Boolean).join(" · ")}</small>
                {e.joinCode ? (
                    <small style={{ display: "block" }}>
                        {e.registered} of {e.capacity} registered
                    </small>
                ) : null}
            </div>
            <span className={`tag${tone}`}>{QCI_STAGE_LABEL[e.stage] ?? e.stage}</span>
        </Link>
    );
}

export default function QciOpenEventMine() {
    const [data, setData] = useState<{ leading: QciEventCard[]; registered: QciEventCard[] } | null>(null);
    useEffect(() => {
        qciApi
            .mine()
            .then(setData)
            .catch(() => setData(null));
    }, []);
    const leading = data?.leading ?? [];
    const joined = data?.registered ?? [];
    if (!leading.length && !joined.length) return null;
    return (
        <div className="qcx" style={{ background: "transparent", minHeight: 0 }}>
            <section className="card" data-testid="qci-open-events-mine" style={{ marginBottom: 24 }}>
                <div className="eyebrow">QCI Express</div>
                {leading.length ? (
                    <>
                        <h2 style={{ margin: "6px 0 10px" }}>Events I lead</h2>
                        <div className="eventlist">
                            {leading.map((e) => (
                                <EventRow key={`l-${e.id}`} e={e} href={`${QUICK_WORK_HREF}?event=${encodeURIComponent(e.id)}`} />
                            ))}
                        </div>
                    </>
                ) : null}
                {joined.length ? (
                    <>
                        <h2 style={{ margin: leading.length ? "18px 0 10px" : "6px 0 10px" }}>Events I joined</h2>
                        <div className="eventlist">
                            {joined.map((e) => (
                                <EventRow
                                    key={`r-${e.id}`}
                                    e={e}
                                    href={e.joinCode ? `${QUICK_WORK_HREF}?join=${encodeURIComponent(e.joinCode)}` : `${QUICK_WORK_HREF}?event=${encodeURIComponent(e.id)}`}
                                />
                            ))}
                        </div>
                    </>
                ) : null}
            </section>
        </div>
    );
}
