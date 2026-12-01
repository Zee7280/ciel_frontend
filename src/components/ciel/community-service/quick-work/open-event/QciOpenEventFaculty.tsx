"use client";

/**
 * QCI open event, coordinating faculty (CIEL_PK_QCI_Open_Event_v4): one decision before registration
 * opens (endorse, or send back with a note). The attendance review after the event is a later phase.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { QCI_BLANK_FORM, QCI_STAGE_LABEL, QCI_STAGE_PILL, activityLabel, longDate, t12, winShort } from "@/utils/qciOpenEvent";
import { QciApiError, qciApi, type QciFacultyCard, type QciFacultyView } from "@/utils/qciOpenEventApi";
import { FACULTY_QUICK_WORK_HREF } from "@/utils/quickWorkApi";
import { CrowdBlock, Errors, EventCard, Hero, QciShell, Summary, useToast } from "./QciOpenEventUi";
import { stringsOf } from "./QciOpenEventLead";

export function QciOpenEventFaculty({ eventId }: { eventId: string }) {
    const [toast, setToast] = useToast();
    const [view, setView] = useState<QciFacultyView | null>(null);
    const [loadError, setLoadError] = useState("");
    const [note, setNote] = useState("");
    const [errors, setErrors] = useState<string[]>([]);
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        try {
            setView(await qciApi.facultyGet(eventId));
        } catch (e) {
            setLoadError(e instanceof QciApiError ? e.message : "Could not load this event.");
        }
    }, [eventId]);
    useEffect(() => {
        void load();
    }, [load]);

    const back = { backHref: FACULTY_QUICK_WORK_HREF, backLabel: "← Quick Community Impact" };
    if (loadError || !view) {
        return (
            <QciShell stage="endorse" title="Open event" sub={loadError || "Loading…"} {...back}>
                <div className="sheet">
                    <p className={loadError ? "note warn" : "hint"}>{loadError || "Loading…"}</p>
                </div>
            </QciShell>
        );
    }

    const e = view.event;
    const decide = async (action: "endorse" | "return") => {
        if (action === "return" && note.trim().length < 8) {
            setErrors(["Add a note of at least 8 characters so the lead knows what to change."]);
            return;
        }
        setBusy(true);
        try {
            setView(await qciApi.endorse(e.id, { action, note: note.trim() || undefined }));
            setErrors([]);
            setToast(action === "endorse" ? "Endorsed. Registration is open." : "Sent back to the lead.");
            window.dispatchEvent(new Event("ciel:quick-work-faculty-pending"));
        } catch (err) {
            setErrors(err instanceof QciApiError ? err.messages : ["Could not save your decision."]);
        } finally {
            setBusy(false);
        }
    };
    const summary = (
        <Summary
            s={{
                stage: e.stage,
                title: e.title,
                activity: activityLabel(e),
                eventDate: e.eventDate,
                startTime: e.startTime,
                endTime: e.endTime,
                location: e.online ? "Online event" : e.location,
                checkIn: winShort({ ...QCI_BLANK_FORM, ...stringsOf(e) }, "in"),
                checkOut: winShort({ ...QCI_BLANK_FORM, ...stringsOf(e) }, "out"),
                sdgs: e.sdgs,
                facultyName: e.facultyName,
                capacity: e.capacity,
                registered: view.registered,
            }}
        />
    );

    if (e.stage === "endorse") {
        return (
            <QciShell stage="endorse" title={e.title} sub={`${QCI_STAGE_LABEL.endorse} · Faculty`} summary={summary} toast={toast} {...back}>
                <Hero
                    stage="endorse"
                    role="faculty"
                    title="Endorse this event?"
                    intro="One decision before registration opens, so students never sign up for an event you would not approve. You review attendance after the event."
                    step="Step 2 of 7"
                />
                <div className="sheet">
                    <Errors errors={errors} />
                    <EventCard e={e} leadName={e.leadName} />
                    <label className="l" htmlFor="uiNote" style={{ marginTop: 18 }}>
                        Note to the lead <span className="opt">(needed only if you send it back)</span>
                    </label>
                    <textarea className="in" id="uiNote" maxLength={400} value={note} onChange={(ev) => setNote(ev.target.value)} />
                    <div className="actbar">
                        <button type="button" className="btn primary" disabled={busy} onClick={() => void decide("endorse")} data-testid="qci-endorse">
                            Endorse and open registration
                        </button>
                        <button type="button" className="btn" disabled={busy} onClick={() => void decide("return")}>
                            Send back to lead
                        </button>
                    </div>
                </div>
            </QciShell>
        );
    }

    return (
        <QciShell stage={e.stage} title={e.title} sub={`${QCI_STAGE_LABEL[e.stage]} · Faculty`} summary={summary} toast={toast} {...back}>
            <Hero stage={e.stage} role="faculty" title="Event endorsed" intro="Nothing for you to do until the lead submits the record after the event." />
            <div className="sheet">
                <CrowdBlock registered={view.registered} capacity={e.capacity} rows={view.roster} />
                <EventCard e={e} leadName={e.leadName} />
            </div>
        </QciShell>
    );
}

/** Faculty Quick Community Impact page: open events that name this faculty member. */
export function QciOpenEventFacultyList() {
    const [rows, setRows] = useState<QciFacultyCard[] | null>(null);
    useEffect(() => {
        qciApi
            .facultyList()
            .then(setRows)
            .catch(() => setRows([]));
    }, []);
    if (!rows || !rows.length) return null;
    const waiting = rows.filter((r) => r.stage === "endorse").length;
    return (
        <section className="mb-6 rounded-2xl border border-[#d9dcef] bg-white p-5" data-testid="qci-faculty-open-events">
            <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-[15px] font-semibold text-[#1a2238]">Open events</h2>
                {waiting ? <span className="rounded-full bg-[#ecedf8] px-3 py-1 text-[11px] font-bold text-[#3b3f8f]">{waiting} to endorse</span> : null}
            </div>
            <ul className="divide-y divide-[#eceef5]">
                {rows.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                            <b className="block truncate text-sm text-[#1a2238]">{r.title}</b>
                            <small className="text-xs text-[#5d667c]">
                                {longDate(r.eventDate)}, {t12(r.startTime)} to {t12(r.endTime)} · {r.location} · {r.registered} of {r.capacity} registered
                            </small>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="rounded-full bg-[#f3f4f8] px-2.5 py-1 text-[11px] font-semibold text-[#5d667c]">{QCI_STAGE_PILL[r.stage]}</span>
                            <Link href={`${FACULTY_QUICK_WORK_HREF}?event=${encodeURIComponent(r.id)}`} className="rounded-lg bg-[#3b3f8f] px-3 py-2 text-xs font-semibold text-white">
                                {r.stage === "endorse" ? "Review and endorse" : "Open"}
                            </Link>
                        </div>
                    </li>
                ))}
            </ul>
        </section>
    );
}
