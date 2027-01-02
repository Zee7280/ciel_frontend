"use client";

/**
 * QCI Open Event v6, the faculty email link (`/qci/approve/<token>`, no sign-in). Before the event it
 * approves the event or sends it back; once the report is in, it reviews the record. On the link the
 * lead-attendance choice and the students not credited are kept on the page and sent with the decision.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Card, Notice, QciPage, errorsOf, useToast } from "../../open-event/QciOpenEventUi";
import { qciV6PublicApi } from "@/utils/qciV6Api";
import type { QciV6ApproveLinkView } from "@/utils/qciV6Types";
import { FacultyBody, facultyDoneText, type FacultyHandlers, type LeadDecision } from "./QciV6Faculty";
import { EventCard, ScreenHead } from "./QciV6ReviewParts";

export default function QciV6ApproveLink({ token }: { token: string }) {
    const [data, setData] = useState<QciV6ApproveLinkView | null>(null);
    const [loadError, setLoadError] = useState("");
    const [busy, setBusy] = useState(false);
    const [errors, setErrors] = useState<string[]>([]);
    const [toast, setToast] = useToast();
    const [lead, setLead] = useState<LeadDecision | null>(null);
    const [rejects, setRejects] = useState<string[]>([]);

    useEffect(() => {
        let alive = true;
        qciV6PublicApi.approveView(token).then(
            (v) => alive && setData(v),
            (e: unknown) => alive && setLoadError(errorsOf(e)[0] || "This link is not valid. A newer email may have replaced it."),
        );
        return () => {
            alive = false;
        };
    }, [token]);

    const frame = (children: ReactNode) => (
        <div data-testid="qv6-approve-link">
            <QciPage stage={null} timeline={false} backHref="/" backLabel="CIEL PK" toast={toast}>
                {children}
            </QciPage>
        </div>
    );
    if (loadError && !data) {
        return frame(
            <Card title="Link not valid">
                <p>{loadError}</p>
                <p className="muted">If you are the faculty member for this event, sign in to CIEL PK and open it from your Quick Impact review page.</p>
            </Card>,
        );
    }
    if (!data) return frame(<p className="muted">Loading…</p>);

    const view = data.view;
    const leadDecision: LeadDecision = lead ?? view.leadAttendance;
    const run = async (kind: "endorse" | "review", decision: "approve" | "return", note: string) => {
        setBusy(true);
        setErrors([]);
        try {
            const next = await qciV6PublicApi.approveDecide(
                token,
                kind === "endorse"
                    ? { decision, note: note || undefined }
                    : {
                          decision,
                          note: note || undefined,
                          confirm: decision === "approve",
                          leadAttendance: view.leadNeedsDecision ? leadDecision : undefined,
                          reject: rejects.length ? rejects : undefined,
                      },
            );
            setData(next);
            setLead(null);
            setRejects([]);
            setToast(facultyDoneText(kind, decision, next.view));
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
    const h: FacultyHandlers = {
        busy,
        errors,
        toast: setToast,
        leadDecision,
        isRejected: (r) => r.facultyRejected || rejects.includes(r.id),
        // A rejection already saved (e.g. before CIEL PK returned the record) is undone from the dashboard.
        canUndoReject: (r) => !r.facultyRejected && rejects.includes(r.id),
        onLead: (d) => setLead(d),
        onReject: (r, reject) => setRejects((list) => (reject ? [...list.filter((x) => x !== r.id), r.id] : list.filter((x) => x !== r.id))),
        onEndorse: (decision, note) => run("endorse", decision, note),
        onReview: (decision, note) => run("review", decision, note),
    };

    if (data.step === "done" && (data.outcome === "returned" || data.outcome === "withdrawn")) {
        const report = view.stage === "close";
        const title = data.outcome === "withdrawn" ? "The lead withdrew this event" : report ? "Report sent back to the lead" : "Sent back to the lead";
        const intro =
            data.outcome === "withdrawn"
                ? "The lead took the event back to edit it. Nothing for you to do now. You get a new email when it is sent again."
                : report
                  ? "The lead is fixing the record. You get a new email when it is submitted again."
                  : "The lead is changing the event. You get a new email when it is sent again.";
        return frame(
            <>
                <ScreenHead info={view} kicker="Faculty" title={title} intro={intro} />
                {data.note ? (
                    <Notice tone="warn">
                        <b>{view.returnBy === "ciel" ? "Sent back by CIEL PK:" : "Your note:"}</b> {data.note}
                    </Notice>
                ) : null}
                <EventCard e={view.event} w={view.window} orgs={view.orgs} asked={view.stage !== "draft"} />
            </>,
        );
    }
    return frame(<FacultyBody key={`${view.stage}-${data.step}`} view={view} h={h} />);
}
