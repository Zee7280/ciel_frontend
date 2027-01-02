"use client";

/**
 * /qci/in#<joinCode>.<slot>.<sig>: what a phone's own camera opens from the changing check-in QR.
 * The hash never reaches the server, so this page reads it, keeps the full scanned text for the event
 * page (sessionStorage, used as the first read) and sends the student to /qci/join/<joinCode>.
 */
import { useEffect, useState } from "react";
import { Notice, QciPage } from "../../open-event/QciOpenEventUi";
import { qciV6Links } from "@/utils/qciV6Api";
import { QCI_V6_CARRIED_SCAN_KEY, parseInHash } from "./qciV6StudentUtil";
import "./qci-v6-student.css";

export default function QciV6InLanding() {
    const [bad, setBad] = useState(false);
    useEffect(() => {
        const hit = parseInHash(window.location.hash, window.location.origin);
        if (!hit) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setBad(true);
            return;
        }
        try {
            sessionStorage.setItem(QCI_V6_CARRIED_SCAN_KEY, JSON.stringify({ code: hit.joinCode, text: hit.text, at: Date.now() }));
        } catch {
            /* private mode: the student scans again on the page */
        }
        window.location.replace(qciV6Links.join(hit.joinCode));
    }, []);
    return (
        <div data-testid="qci-v6-in">
            <QciPage stage={null} timeline={false} narrow backHref="/" backLabel="CIEL PK">
                <div className="qv6s">
                    {bad ? (
                        <>
                            <h2 className="qv6s-sh">This is not a CIEL PK check-in QR.</h2>
                            <Notice>Open the event link you registered with and tap “Scan the QR”.</Notice>
                        </>
                    ) : (
                        <p className="muted">Opening your event…</p>
                    )}
                </div>
            </QciPage>
        </div>
    );
}
