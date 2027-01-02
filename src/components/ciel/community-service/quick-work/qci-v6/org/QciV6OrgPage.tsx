"use client";

/**
 * QCI Open Event v6, a host or partner organisation's own page (`/qci/org/<token>`, no sign-in, opened
 * from email or WhatsApp on a phone). Confirm, ask for a change or say "not involved"; afterwards the
 * headcount when asked. Totals only: never students' names, photos or contact details (prototype renderOrg).
 */
import { useEffect, useState, type ReactNode } from "react";
import { Card, Hero, Notice, QciPage, SdgDot, Stats, errorsOf, useToast } from "../../open-event/QciOpenEventUi";
import { StagePill, activityLabel, longDate } from "../shared/QciV6Shared";
import { SDG_NAMES } from "@/utils/qciV6Sdg";
import { qciV6PublicApi } from "@/utils/qciV6Api";
import type { QciV6OrgAnswerDto, QciV6OrgView } from "@/utils/qciV6Types";
import { EvidenceStrip } from "../faculty/QciV6ReviewParts";
import { QCI_V6_MAX_HEADCOUNT, namesLine, orgConfirmedText, orgDecisionText, readHeadcount } from "../faculty/qciV6Review";

/** The event as the organisation sees it (no emails, no pin, no students). */
function OrgEventCard({ v }: { v: QciV6OrgView }) {
    const e = v.event;
    const rows: Array<[string, ReactNode]> = [
        ["What", activityLabel(e)],
        ["When", `${longDate(e.eventDate)} · ${v.window.startText} to ${v.window.endText}`],
        [e.online ? "Platform" : "Venue", e.location || "—"],
        ["Time", `${e.timeModeLabel}. ${v.window.hoursText}`],
        ["Led by", `${e.leadName}${e.university ? `, ${e.university}` : ""}`],
        ["Faculty", e.facultyName || "—"],
    ];
    return (
        <Card title={e.title || "The event"} testId="qv6-org-event">
            <div className="qv6-facts">
                {e.description ? (
                    <p className="qv6-about">
                        <b>About.</b> {e.description}
                    </p>
                ) : null}
                <dl>
                    {rows.map(([k, val]) => (
                        <div key={k}>
                            <dt>{k}</dt>
                            <dd>{val}</dd>
                        </div>
                    ))}
                    {e.sdgs.length ? (
                        <div>
                            <dt>SDGs</dt>
                            <dd>
                                {e.sdgs.map((n) => (
                                    <span key={n} className="qv6r-sdgline" style={{ display: "inline-flex", marginRight: 10 }}>
                                        <SdgDot n={n} /> {SDG_NAMES[n - 1]}
                                    </span>
                                ))}
                            </dd>
                        </div>
                    ) : null}
                </dl>
            </div>
        </Card>
    );
}

export default function QciV6OrgPage({ token }: { token: string }) {
    const [v, setV] = useState<QciV6OrgView | null>(null);
    const [loadError, setLoadError] = useState("");
    const [toast, setToast] = useToast();

    useEffect(() => {
        let alive = true;
        qciV6PublicApi.org(token).then(
            (x) => alive && setV(x),
            (e: unknown) => alive && setLoadError(errorsOf(e)[0] || "This link is not valid."),
        );
        return () => {
            alive = false;
        };
    }, [token]);

    return (
        <div data-testid="qv6-org-page">
            <QciPage stage={null} timeline={false} narrow backHref="/" backLabel="CIEL PK" toast={toast}>
                {loadError && !v ? (
                    <Card title="Link not valid">
                        <p>{loadError}</p>
                        <p className="muted">If you were asked to confirm a student event, use the newest email or WhatsApp message from CIEL PK.</p>
                    </Card>
                ) : v ? (
                    <OrgScreen v={v} token={token} onView={setV} toast={setToast} />
                ) : (
                    <p className="muted">Loading…</p>
                )}
            </QciPage>
        </div>
    );
}

/** The organisation's screen for a loaded view (the page above loads it and keeps the latest). */
export function OrgScreen({ v, token, onView, toast }: { v: QciV6OrgView; token: string; onView: (next: QciV6OrgView) => void; toast: (msg: string) => void }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [how, setHow] = useState("");
    const [detailsOk, setDetailsOk] = useState(false);
    const [note, setNote] = useState("");
    const [count, setCount] = useState("");

    const fail = (m: string) => {
        setError(m);
        toast(m);
    };
    const send = async (fn: () => Promise<QciV6OrgView>, done: (next: QciV6OrgView) => string) => {
        setBusy(true);
        setError("");
        try {
            const next = await fn();
            onView(next);
            setHow("");
            setDetailsOk(false);
            setNote("");
            toast(done(next));
        } catch (err) {
            fail(errorsOf(err)[0]);
        } finally {
            setBusy(false);
        }
    };
    const answer = (kind: QciV6OrgAnswerDto["answer"]) => {
        if (kind === "confirm") {
            if (!how) return fail("Choose your part first.");
            if (!detailsOk) return fail("Tick the box to confirm the details.");
            void send(
                () => qciV6PublicApi.orgAnswer(token, { answer: "confirm", how, detailsOk: true }),
                (n) =>
                    n.published
                        ? "Confirmed. The event is published."
                        : n.waitingNames.length
                          ? `${n.org.name} confirmed. ${namesLine(n.waitingNames)} still to answer.`
                          : "Confirmed. Nothing holds up publishing from the partner side.",
            );
            return;
        }
        if (kind === "change" && !note.trim()) return fail("Add a short note so the lead knows what to change.");
        void send(() => qciV6PublicApi.orgAnswer(token, { answer: kind, note: note.trim() || undefined }), () => "Sent to the team lead");
    };
    const giveHeadcount = () => {
        const r = readHeadcount(count);
        if ("error" in r) return fail(r.error);
        void send(
            () => qciV6PublicApi.orgHeadcount(token, r.value),
            () => "Confirmed. Sent to CIEL PK.",
        );
    };

    const o = v.org;
    const kicker = `${o.roleLabel} · ${o.name}`;
    const head = (title: string, intro: string) => (
        <Hero kicker={kicker} title={title} desc={intro}>
            <div className="row">
                <StagePill info={v} />
            </div>
        </Hero>
    );
    const errorBox = error ? (
        <Notice tone="bad">
            <span role="alert">{error}</span>
        </Notice>
    ) : null;

    // Not asked yet (the link exists only once faculty approved, so this is rare).
    if (v.stage === "draft" || v.stage === "endorse") {
        return (
            <>
                {head("No request yet", "Organisations are asked only after faculty approves the event.")}
                <p className="muted">Nothing to answer.</p>
            </>
        );
    }

    // Confirm, ask for a change, or say "not involved".
    if (o.status !== "confirmed") {
        const t = orgDecisionText(v);
        if (!v.canConfirm && !v.canSayNo) {
            return (
                <>
                    {head(t.title, "There is nothing to answer on this link now.")}
                    <OrgEventCard v={v} />
                </>
            );
        }
        return (
            <>
                {head(t.title, t.intro)}
                {t.answered ? (
                    <Notice>{t.answered}</Notice>
                ) : (
                    <div className="qv6r-ask">
                        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flex: "none", color: "var(--blue)", marginTop: 2 }}>
                            <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                            <path d="M13.7 21a2 2 0 0 1-3.4 0" />
                        </svg>
                        <div>
                            <b>
                                {v.event.university || "University"} students named {o.name} as {o.role === "host" ? "the host of" : "a partner in"} their event
                            </b>
                            <small>Faculty ({v.event.facultyName || "the faculty member"}) has approved it. It will be published with your name only after you confirm.</small>
                        </div>
                    </div>
                )}
                <OrgEventCard v={v} />
                <Card title={t.how} testId="qv6-org-decision">
                    <div className="qv6r-opts" role="radiogroup" aria-label="Your part">
                        {v.howOptions.map((x) => (
                            <label className="qv6r-opt" key={x}>
                                <input type="radio" name="qv6OrgHow" value={x} checked={how === x} onChange={() => setHow(x)} />
                                <span>{x}</span>
                            </label>
                        ))}
                    </div>
                    <label className="check">
                        <input type="checkbox" checked={detailsOk} onChange={(ev) => setDetailsOk(ev.target.checked)} data-testid="qv6-org-ok" />
                        <span>{t.check}</span>
                    </label>
                    {errorBox}
                    <div className="qv6r-actbar">
                        <button type="button" className="btn" disabled={busy} onClick={() => answer("confirm")} data-testid="qv6-org-yes">
                            {t.yes}
                        </button>
                    </div>
                    {v.canSayNo || v.canAskChange ? (
                        <details style={{ marginTop: 16 }}>
                            <summary>{t.more}</summary>
                            <textarea
                                className="qv6r-note"
                                style={{ marginTop: 10 }}
                                maxLength={400}
                                aria-label="Note to the team lead"
                                placeholder="e.g. The hall is free only after 11 AM"
                                value={note}
                                onChange={(ev) => setNote(ev.target.value)}
                                data-testid="qv6-org-note"
                            />
                            <div className="qv6r-actbar" style={{ marginTop: 10 }}>
                                {v.canAskChange ? (
                                    <button type="button" className="btn outline small" disabled={busy} onClick={() => answer("change")} data-testid="qv6-org-change">
                                        Ask for a change
                                    </button>
                                ) : null}
                                {v.canSayNo ? (
                                    <button type="button" className="btn danger small" disabled={busy} onClick={() => answer("no")} data-testid="qv6-org-no">
                                        We are not involved
                                    </button>
                                ) : null}
                            </div>
                        </details>
                    ) : null}
                </Card>
            </>
        );
    }

    // The headcount (after faculty review): one number, own estimate, no check-in figure shown.
    if (v.headcount.asked) {
        return (
            <>
                {head("Did the event take place?", "One number, and you are done. CIEL PK compares it with the check-ins.")}
                <OrgEventCard v={v} />
                <Card testId="qv6-org-headcount">
                    <div className="field">
                        <label className="lbl" htmlFor="qv6HostCount">
                            Roughly how many students took part? <span aria-hidden="true">*</span>
                        </label>
                        <input
                            id="qv6HostCount"
                            className="qv6r-num"
                            type="number"
                            min={0}
                            max={QCI_V6_MAX_HEADCOUNT}
                            step={1}
                            inputMode="numeric"
                            placeholder="Your own estimate"
                            value={count}
                            onChange={(ev) => setCount(ev.target.value)}
                        />
                        <small className="hint" style={{ marginTop: 6 }}>
                            Please give your own estimate. We do not show you the check-in number, so the two stay independent.
                        </small>
                    </div>
                    {errorBox}
                    <div className="qv6r-actbar">
                        <button type="button" className="btn" disabled={busy} onClick={giveHeadcount} data-testid="qv6-org-headcount-yes">
                            Confirm the event took place
                        </button>
                    </div>
                </Card>
            </>
        );
    }
    if (v.headcount.byOther) {
        return (
            <>
                {head("Nothing to do", `${v.headcount.byOther} is confirming the headcount. You will receive the approved record.`)}
                <OrgEventCard v={v} />
            </>
        );
    }

    // Confirmed: totals only.
    const t = orgConfirmedText(v);
    const showTotals = Boolean(v.totals) && ["open", "live", "ciel", "approved"].includes(v.stage);
    return (
        <>
            {head(t.title, t.intro)}
            <p className="muted" style={{ marginBottom: 14 }}>
                You see totals only. Students’ names, photos and contact details are not shared with organisations.
            </p>
            {o.how ? (
                <Notice tone="good">
                    You confirmed: {o.how}
                    {o.answeredBy === "ciel" ? " (recorded by CIEL PK by phone)" : ""}.
                </Notice>
            ) : null}
            {v.headcount.value !== null ? <Notice tone="good">You confirmed the event took place, with about {v.headcount.value} students.</Notice> : null}
            {showTotals && v.totals ? (
                <Stats
                    items={
                        v.stage === "open"
                            ? [[v.totals.registered, "students registered"]]
                            : [
                                  [v.totals.registered, "students registered"],
                                  [v.totals.checkedIn, "checked in"],
                              ]
                    }
                />
            ) : null}
            {v.evidence.length ? (
                <Card title="Group photos">
                    <EvidenceStrip items={v.evidence} />
                </Card>
            ) : null}
            <OrgEventCard v={v} />
        </>
    );
}
