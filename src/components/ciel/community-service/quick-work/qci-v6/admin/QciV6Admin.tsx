"use client";

/**
 * QCI Open Event v6, CIEL PK: steps in when faculty or an organisation is silent for 96 hours (approve
 * instead of faculty; record an organisation's answer by phone) and gives the final approval that
 * credits hours and, once every organisation confirmed, publishes the event (prototype renderCiel).
 */
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Card, Modal, Notice, QciPage, Tag, errorsOf, useToast } from "../../open-event/QciOpenEventUi";
import { ApprovalChain, OrgBlock, StagePill, longDate } from "../shared/QciV6Shared";
import { qciV6AdminApi } from "@/utils/qciV6Api";
import type { QciV6AdminCard, QciV6CielView, QciV6OrgRow } from "@/utils/qciV6Types";
import { AfterView, ApprovedView, EndorseView, facultyDoneText, t12 } from "../faculty/QciV6Faculty";
import { EventCard, Flashcard, HistoryTrail, MarkerTable, NoteBox, RosterTable, ScreenHead, Section, Ticks, Totals } from "../faculty/QciV6ReviewParts";
import { QCI_V6_DAILY_HOURS, QCI_V6_ORG_HOW, approvalSteps, approvalsSoFar, creditSteps, finalButtonLabel, namesLine, plural, waitingOrgs } from "../faculty/qciV6Review";

export const ADMIN_QW_HREF = "/dashboard/admin/quick-work";

/** "They confirmed by phone": CIEL PK records the organisation's part (and an optional note). */
function PhoneModal({ org, busy, onSave, onClose }: { org: QciV6OrgRow; busy: boolean; onSave: (how: string, note: string) => Promise<boolean>; onClose: () => void }) {
    const [how, setHow] = useState("");
    const [note, setNote] = useState("");
    const [err, setErr] = useState("");
    const save = async () => {
        if (!how) return setErr("Choose their part first.");
        setErr("");
        if (await onSave(how, note.trim())) onClose();
    };
    return (
        <Modal title="They confirmed by phone" onClose={onClose}>
            <p className="muted">
                Record what {org.contact || "the contact"} of {org.name} said on the phone.
                {org.phone ? ` WhatsApp: ${org.phone}.` : ""}
            </p>
            <h3 style={{ marginTop: 14 }}>{org.role === "host" ? "How are they hosting?" : "How are they taking part?"}</h3>
            <div className="qv6r-opts" role="radiogroup" aria-label="Their part">
                {QCI_V6_ORG_HOW[org.role].map((x) => (
                    <label className="qv6r-opt" key={x}>
                        <input type="radio" name="qv6PhoneHow" value={x} checked={how === x} onChange={() => setHow(x)} />
                        <span>{x}</span>
                    </label>
                ))}
            </div>
            <NoteBox id="qv6PhoneNote" label="Note" hint="optional" value={note} onChange={setNote} placeholder="e.g. Spoke to the contact at 3 PM" />
            {err ? (
                <Notice tone="bad">
                    <span role="alert">{err}</span>
                </Notice>
            ) : null}
            <div className="qv6r-actbar">
                <button type="button" className="btn" disabled={busy} onClick={() => void save()} data-testid="qv6-phone-save">
                    Record their answer
                </button>
                <button type="button" className="btn outline" onClick={onClose}>
                    Cancel
                </button>
            </div>
        </Modal>
    );
}

/** The final approval (prototype renderCielReview). */
function FinalReview({
    view,
    busy,
    errors,
    toast,
    orgActions,
    onFinal,
}: {
    view: QciV6CielView;
    busy: boolean;
    errors: string[];
    toast: (m: string) => void;
    orgActions: (o: QciV6OrgRow) => ReactNode;
    onFinal: (decision: "approve" | "return", note: string) => Promise<boolean>;
}) {
    const [note, setNote] = useState("");
    const [confirm, setConfirm] = useState(false);
    const [local, setLocal] = useState("");
    const hc = view.headcountCheck;
    const fail = (m: string) => {
        setLocal(m);
        toast(m);
    };
    const approve = async () => {
        if (!confirm) return fail("Tick the box to confirm the rule check.");
        if (view.finalBlockedBy) return fail(view.finalBlockedBy);
        setLocal("");
        await onFinal("approve", note.trim());
    };
    const sendBack = async () => {
        if (!note.trim()) return fail("Add a short note so faculty knows what to check.");
        setLocal("");
        if (await onFinal("return", note.trim())) setNote("");
    };
    const att = view.stats.checkedIn;
    const shownErrors = local ? [local] : errors;
    return (
        <>
            <ScreenHead info={view} kicker="CIEL PK" title="Final approval" intro="How each check held up across everyone who checked in." />
            <Card>
                <ApprovalChain steps={creditSteps(view)} />
                <Flashcard v={view} />
            </Card>
            <Card>
                <Section title="Headcount check" testId="qv6-headcount-check">
                    {hc.status === "confirmed" && hc.headcount !== null ? (
                        <div className={`qv6r-recon ${hc.within ? "ok" : "bad"}`}>
                            <div>
                                <b>{hc.checkedIn}</b>
                                <span>checked in on CIEL</span>
                            </div>
                            <div>
                                <b>{hc.headcount}</b>
                                <span>{hc.orgName}’s headcount</span>
                            </div>
                            <div>
                                <b>{hc.sharePct ?? 0}%</b>
                                <span>{hc.text}</span>
                            </div>
                        </div>
                    ) : (
                        <p className="muted">{hc.text}</p>
                    )}
                </Section>
                <Section title={`Verification signals, ${att} checked in`} testId="qv6-signals">
                    <div className="qv6r-bars">
                        {view.signals.map((s) => (
                            <div className="qv6r-bar" key={s.label}>
                                <b>{s.label}</b>
                                <span>
                                    {s.count} of {s.of}
                                </span>
                                <div>
                                    <i style={{ width: `${s.of ? Math.round((s.count / s.of) * 100) : 0}%` }} />
                                </div>
                            </div>
                        ))}
                    </div>
                    {view.blocked.total ? (
                        <Notice>
                            <b>{plural(view.blocked.total, "scan")} blocked at check-in:</b> {view.blocked.line}. None of these gave attendance.
                        </Notice>
                    ) : null}
                </Section>
                <Section title="Exceptions and how they were resolved" testId="qv6-exceptions">
                    {view.exceptions.length ? (
                        view.exceptions.map((x) => (
                            <div className="qv6r-person" key={x.flag}>
                                <div className="qv6r-who">
                                    <b>{x.flag}</b>
                                    <small>
                                        {plural(x.students, "student")}: {x.cleared} cleared with a reason, {x.notCredited} not credited
                                    </small>
                                </div>
                            </div>
                        ))
                    ) : (
                        <p className="muted">No exceptions on this event.</p>
                    )}
                </Section>
                <Section title="Marked present by hand">
                    <MarkerTable marks={view.manualMarks} />
                </Section>
                {waitingOrgs(view.orgs).length ? (
                    <Section title="Partner confirmation">
                        <OrgBlockFor view={view} orgActions={orgActions} />
                    </Section>
                ) : null}
                <Section title="Approvals so far" testId="qv6-approvals">
                    <Ticks items={approvalsSoFar(view)} />
                </Section>
                <Section title="Your decision">
                    {view.finalBlockedBy ? <Notice tone="bad">{view.finalBlockedBy}</Notice> : null}
                    <label className="check">
                        <input type="checkbox" checked={confirm} onChange={(ev) => setConfirm(ev.target.checked)} data-testid="qv6-final-confirm" />
                        <span>
                            Checked against CIEL PK’s rules: one day, inside the event window, no more than {QCI_V6_DAILY_HOURS} hours per student, and no time claimed twice.
                        </span>
                    </label>
                    <NoteBox id="qv6FinalNote" label="Note" hint="(needed only if you return it)" value={note} onChange={setNote} />
                    {shownErrors.length ? (
                        <Notice tone="bad">
                            <span role="alert">{shownErrors.join(" ")}</span>
                        </Notice>
                    ) : null}
                    <div className="qv6r-actbar">
                        <button type="button" className="btn" disabled={busy || !view.can.final} onClick={() => void approve()} data-testid="qv6-final-approve">
                            {finalButtonLabel(view.orgs)}
                        </button>
                        <button type="button" className="btn outline" disabled={busy} onClick={() => void sendBack()} data-testid="qv6-final-return">
                            Return to faculty
                        </button>
                    </div>
                </Section>
            </Card>
            <Card>
                <Totals v={view} />
                <RosterTable rows={view.roster} own={view.event.timeMode === "own"} />
                <HistoryTrail lines={view.history} />
            </Card>
        </>
    );
}

/** The partner block with CIEL PK's phone action. */
function OrgBlockFor({ view, orgActions }: { view: QciV6CielView; orgActions: (o: QciV6OrgRow) => ReactNode }) {
    return <OrgBlock orgs={view.orgs} afterApproval={view.stage === "approved"} actions={orgActions} />;
}

/** CIEL PK's screen for the event's current stage. */
export function CielBody({
    view,
    busy,
    errors,
    toast,
    orgActions,
    onApproveEvent,
    onFinal,
}: {
    view: QciV6CielView;
    busy: boolean;
    errors: string[];
    toast: (m: string) => void;
    orgActions: (o: QciV6OrgRow) => ReactNode;
    onApproveEvent: (decision: "approve" | "return", note: string) => Promise<boolean>;
    onFinal: (decision: "approve" | "return", note: string) => Promise<boolean>;
}) {
    const reasons = view.needsCiel.length ? (
        <div className="row" style={{ marginBottom: 12 }}>
            {view.needsCiel.map((r) => (
                <Tag tone="warn" key={r}>
                    {r}
                </Tag>
            ))}
        </div>
    ) : null;
    switch (view.stage) {
        case "draft":
            return (
                <>
                    <ScreenHead
                        info={view}
                        kicker="CIEL PK"
                        title="Not with CIEL PK yet"
                        intro="CIEL PK gives the final approval at the end, and steps in if faculty or an organisation does not answer within 96 hours."
                    />
                    {view.returnNote ? (
                        <Notice tone="warn">
                            <b>Sent back by {view.returnBy === "ciel" ? "CIEL PK" : view.event.facultyName || "faculty"}:</b> {view.returnNote}
                        </Notice>
                    ) : null}
                    <EventCard e={view.event} w={view.window} orgs={view.orgs} />
                </>
            );
        case "endorse":
            if (view.can.approveEvent) {
                return (
                    <>
                        {reasons}
                        <EndorseView view={view} by="ciel" kicker="CIEL PK" busy={busy} errors={errors} toast={toast} onDecide={onApproveEvent} />
                    </>
                );
            }
            return (
                <>
                    <ScreenHead info={view} kicker="CIEL PK" title="Waiting for faculty" intro="Read-only. If faculty does not answer within 96 hours, you can approve instead." />
                    {view.timers.faculty.reminded ? (
                        <Notice tone="warn">
                            <b>48 hours without an answer.</b> A reminder went to {view.event.facultyName || "the faculty member"}.
                        </Notice>
                    ) : null}
                    <Card>
                        <ApprovalChain steps={approvalSteps(view)} />
                    </Card>
                    <EventCard e={view.event} w={view.window} orgs={view.orgs} />
                </>
            );
        case "open":
        case "live":
        case "close": {
            const phone = view.orgs.some((o) => o.canPhoneConfirm);
            return (
                <>
                    {reasons}
                    <ApprovedView
                        view={view}
                        kicker="CIEL PK"
                        title="Event in progress"
                        intro={phone ? "A partner has not answered in 96 hours. Phone them and record what they said." : "Read-only until the record reaches CIEL PK for final approval."}
                        orgActions={orgActions}
                    />
                    <Card>
                        <HistoryTrail lines={view.history} />
                    </Card>
                </>
            );
        }
        case "ciel":
            return (
                <>
                    {reasons}
                    <FinalReview view={view} busy={busy} errors={errors} toast={toast} orgActions={orgActions} onFinal={onFinal} />
                </>
            );
        default:
            return (
                <AfterView view={view} kicker="CIEL PK" orgActions={orgActions}>
                    {reasons}
                    {view.stage === "faculty" && view.returnNote && view.returnBy === "ciel" ? (
                        <Notice tone="warn">
                            <b>Returned to faculty by CIEL PK:</b> {view.returnNote}
                        </Notice>
                    ) : null}
                </AfterView>
            );
    }
}

/** `/dashboard/admin/quick-work?qci=<id>`. */
export function QciV6AdminDesk({ eventId }: { eventId: string }) {
    const [view, setView] = useState<QciV6CielView | null>(null);
    const [loadError, setLoadError] = useState("");
    const [busy, setBusy] = useState(false);
    const [errors, setErrors] = useState<string[]>([]);
    const [toast, setToast] = useToast();
    const [attempt, setAttempt] = useState(0);
    const [phoneFor, setPhoneFor] = useState<QciV6OrgRow | null>(null);

    useEffect(() => {
        let alive = true;
        qciV6AdminApi.get(eventId).then(
            (v) => {
                if (!alive) return;
                setView(v);
                setLoadError("");
            },
            (e: unknown) => alive && setLoadError(errorsOf(e)[0] || "This event could not be opened."),
        );
        return () => {
            alive = false;
        };
    }, [eventId, attempt]);

    const frame = (children: ReactNode) => (
        <QciPage stage={null} backHref={ADMIN_QW_HREF} backLabel="← Quick Impact logs" toast={toast}>
            {children}
        </QciPage>
    );
    if (loadError && !view) {
        return frame(
            <Card title="This event could not be opened">
                <p>{loadError}</p>
                <div className="row" style={{ marginTop: 12 }}>
                    <button type="button" className="btn outline" onClick={() => setAttempt((n) => n + 1)}>
                        Try again
                    </button>
                </div>
            </Card>,
        );
    }
    if (!view) return frame(<p className="muted">Loading…</p>);

    const id = view.event.id;
    const run = async (fn: () => Promise<QciV6CielView>, done: (next: QciV6CielView) => string) => {
        setBusy(true);
        setErrors([]);
        try {
            const next = await fn();
            setView(next);
            setToast(done(next));
            return true;
        } catch (err) {
            const list = errorsOf(err);
            setErrors(list);
            setToast(list[0]);
            return false;
        } finally {
            setBusy(false);
        }
    };
    const orgActions = (o: QciV6OrgRow): ReactNode =>
        o.canPhoneConfirm ? (
            <button type="button" className="btn small" onClick={() => setPhoneFor(o)} data-testid="qv6-phone-confirm">
                They confirmed by phone
            </button>
        ) : null;
    const confirmedText = (o: QciV6OrgRow, next: QciV6CielView) => {
        const waiting = waitingOrgs(next.orgs).map((x) => x.name);
        return next.published ? "Confirmed. The event is published." : waiting.length ? `${o.name} confirmed. ${namesLine(waiting)} still to answer.` : "Confirmed. Nothing holds up publishing from the partner side.";
    };
    return frame(
        <>
            <CielBody
                key={`${view.stage}-${id}`}
                view={view}
                busy={busy}
                errors={errors}
                toast={setToast}
                orgActions={orgActions}
                onApproveEvent={(decision, note) => run(() => qciV6AdminApi.approveEvent(id, { decision, note: note || undefined }), (n) => facultyDoneText("endorse", decision, n))}
                onFinal={(decision, note) =>
                    run(
                        () => qciV6AdminApi.final(id, { decision, note: note || undefined, confirm: decision === "approve" }),
                        (n) =>
                            decision === "return"
                                ? "Returned to faculty"
                                : n.published
                                  ? "Approved and published. Hours credited."
                                  : `Hours credited. Publishing waits for ${namesLine(waitingOrgs(n.orgs).map((o) => o.name))}.`,
                    )
                }
            />
            {phoneFor ? (
                <PhoneModal
                    org={phoneFor}
                    busy={busy}
                    onClose={() => setPhoneFor(null)}
                    onSave={(how, note) => run(() => qciV6AdminApi.phoneConfirm(id, phoneFor.id, { how, note: note || undefined }), (n) => confirmedText(phoneFor, n))}
                />
            ) : null}
        </>,
    );
}

/** CIEL PK's v6 events on the Quick Impact admin page (next to the V11 list), the ones that need CIEL PK first. */
export function QciV6AdminList() {
    const [rows, setRows] = useState<QciV6AdminCard[] | null>(null);
    useEffect(() => {
        let alive = true;
        qciV6AdminApi.list().then(
            (r) => alive && setRows(r),
            () => alive && setRows([]),
        );
        return () => {
            alive = false;
        };
    }, []);
    if (!rows || !rows.length) return null;
    // The backend already puts rows that need CIEL PK first; keep that order (stable sort as a guard).
    const sorted = [...rows].sort((a, b) => Number(b.needsCiel.length > 0) - Number(a.needsCiel.length > 0));
    const need = rows.filter((r) => r.needsCiel.length).length;
    const live = rows.filter((r) => r.stage === "live").length;
    return (
        <div className="qcx qv6r-list" style={{ background: "transparent", minHeight: 0, marginBottom: 16 }}>
            <section className="card" data-testid="qv6-admin-events">
                <div className="row between">
                    <div>
                        <span className="eyebrow">QCI Open Event</span>
                        <h2>Open events</h2>
                        <p className="muted">CIEL PK steps in when faculty or an organisation does not answer within 96 hours, and gives the final approval.</p>
                    </div>
                    <div className="row">
                        {need ? <Tag tone="warn">{need} need CIEL PK</Tag> : null}
                        {live ? <Tag>{live} live now</Tag> : null}
                    </div>
                </div>
                <div className="eventlist" style={{ marginTop: 12 }}>
                    {sorted.map((r) => (
                        <Link key={r.id} className="eventrow" href={`${ADMIN_QW_HREF}?qci=${encodeURIComponent(r.id)}`}>
                            <div style={{ minWidth: 0 }}>
                                <b>{r.title || "Untitled event"}</b>
                                <div className="muted">
                                    {[r.leadName ? `Led by ${r.leadName}` : "", r.facultyName ? `Faculty ${r.facultyName}` : "", r.university, `${longDate(r.eventDate)}, ${t12(r.startTime)} to ${t12(r.endTime)}`]
                                        .filter(Boolean)
                                        .join(" · ")}
                                </div>
                                <div className="muted mini">
                                    {r.registered} of {r.capacity} registered
                                    {r.checkedIn ? ` · ${r.checkedIn} checked in` : ""}
                                </div>
                            </div>
                            <div className="row">
                                {r.needsCiel.map((x) => (
                                    <Tag tone="warn" key={x}>
                                        {x}
                                    </Tag>
                                ))}
                                <StagePill info={r} />
                            </div>
                        </Link>
                    ))}
                </div>
            </section>
        </div>
    );
}
