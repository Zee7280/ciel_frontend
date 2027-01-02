"use client";

/** Quick Impact hub: the student's QCI Open Events (v6), the ones they lead and the ones they joined. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { StagePill, longDate } from "../shared/QciV6Shared";
import { qciV6LeadApi, qciV6Links } from "@/utils/qciV6Api";
import type { QciV6Card } from "@/utils/qciV6Types";
import { t12 } from "./qciV6LeadRules";
import "../../open-event/qci-open-event.css";

function Row({ e, href, joined }: { e: QciV6Card; href: string; joined: boolean }) {
    const when = e.eventDate ? `${longDate(e.eventDate)}${e.startTime ? ` · ${t12(e.startTime)}–${t12(e.endTime)}` : ""}` : "Date not set";
    return (
        <Link className="eventrow" href={href}>
            <div style={{ minWidth: 0 }}>
                <b>{e.title || "Untitled event"}</b>
                <small>{[when, e.location].filter(Boolean).join(" · ")}</small>
                {!joined && e.stage !== "draft" && e.stage !== "endorse" ? (
                    <small style={{ display: "block" }}>
                        {e.registered} of {e.capacity} registered
                        {e.checkedIn ? ` · ${e.checkedIn} checked in` : ""}
                    </small>
                ) : null}
            </div>
            <StagePill info={e} />
        </Link>
    );
}

export default function QciV6LeadMine() {
    const [data, setData] = useState<{ led: QciV6Card[]; joined: QciV6Card[] } | null>(null);
    useEffect(() => {
        let live = true;
        qciV6LeadApi
            .mine()
            .then((d) => {
                if (live) setData(d);
            })
            .catch(() => {
                if (live) setData(null);
            });
        return () => {
            live = false;
        };
    }, []);
    const led = data?.led ?? [];
    const joined = (data?.joined ?? []).filter((e) => e.joinCode);
    if (!led.length && !joined.length) return null;
    return (
        <div className="qcx" style={{ background: "transparent", minHeight: 0 }}>
            <section className="card" data-testid="qci-v6-events-mine" style={{ marginBottom: 24 }}>
                <div className="eyebrow">QCI Open Event</div>
                {led.length ? (
                    <>
                        <h2 style={{ margin: "6px 0 10px" }}>Events I lead</h2>
                        <div className="eventlist">
                            {led.map((e) => (
                                <Row key={`l-${e.id}`} e={e} href={qciV6Links.lead(e.id)} joined={false} />
                            ))}
                        </div>
                    </>
                ) : null}
                {joined.length ? (
                    <>
                        <h2 style={{ margin: led.length ? "18px 0 10px" : "6px 0 10px" }}>Events I joined</h2>
                        <div className="eventlist">
                            {joined.map((e) => (
                                <Row key={`j-${e.id}`} e={e} href={qciV6Links.join(e.joinCode ?? "")} joined />
                            ))}
                        </div>
                    </>
                ) : null}
            </section>
        </div>
    );
}
