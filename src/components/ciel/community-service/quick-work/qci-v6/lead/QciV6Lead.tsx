"use client";

/**
 * QCI Open Event v6, team lead workspace (`?qci=new|<id>` on the student Quick Impact page):
 * create / draft, waiting for approval, registration open, the check-in desk, the report, and the
 * screens after submitting. The view is polled every 10 seconds while registration or check-in is
 * open, so the counts move.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Card, QUICK_WORK_HREF, QciPage, errorsOf, useToast } from "../../open-event/QciOpenEventUi";
import { StagePill, StageTrail } from "../shared/QciV6Shared";
import { qciV6LeadApi, qciV6Links } from "@/utils/qciV6Api";
import type { QciV6LeadView, QciV6SdgAnalysisDto } from "@/utils/qciV6Types";
import { readStoredCurrentUser } from "@/utils/currentUser";
import QciV6LeadForm, { type LeadProfile } from "./QciV6LeadForm";
import { LeadLive, LeadOpen, LeadWaiting } from "./QciV6LeadDesk";
import { LeadAfter, LeadReport } from "./QciV6LeadReport";
import { HistoryTrail, type Act } from "./QciV6LeadParts";
import { QCI_V6_BLANK_FORM, formFromEvent, type QciV6LeadForm as LeadFormState } from "./qciV6LeadRules";

const POLL_MS = 10_000;
const POLL_WAIT_MS = 30_000;

type Seed = { key: number; form: LeadFormState; analysis: QciV6SdgAnalysisDto | null };

const seedOf = (v: QciV6LeadView): Seed => ({ key: Date.now(), form: formFromEvent(v.event, v.orgs), analysis: v.event.sdgAnalysis ?? null });
const BLANK_SEED: Seed = { key: 0, form: QCI_V6_BLANK_FORM, analysis: null };

function storedProfile(): LeadProfile {
    const u = readStoredCurrentUser() ?? {};
    const str = (...keys: string[]) => {
        for (const k of keys) {
            const v = (u as Record<string, unknown>)[k];
            if (typeof v === "string" && v.trim()) return v.trim();
        }
        return "";
    };
    return {
        name: str("name", "fullName", "full_name"),
        studentId: str("registrationNumber", "registration_number", "studentId"),
        department: str("department"),
        university: str("university", "universityName"),
    };
}

export default function QciV6Lead({ eventId }: { eventId: string }) {
    const router = useRouter();
    const [toast, setToast] = useToast();
    const [id, setId] = useState<string | null>(eventId === "new" ? null : eventId);
    const [view, setView] = useState<QciV6LeadView | null>(null);
    const [seed, setSeed] = useState<Seed | null>(eventId === "new" ? BLANK_SEED : null);
    const [loadError, setLoadError] = useState("");
    const [stored, setStored] = useState<LeadProfile | null>(null);
    const [prop, setProp] = useState(eventId);
    const viewRef = useRef<QciV6LeadView | null>(null);
    const justCreated = useRef(false);
    const seq = useRef(0);

    /* Another event opened in the same page (not the "new" -> id step after the first save). */
    if (prop !== eventId) {
        setProp(eventId);
        const next = eventId === "new" ? null : eventId;
        if (next !== id) {
            setId(next);
            setView(null);
            setLoadError("");
            setSeed(next ? null : BLANK_SEED);
        }
    }

    useEffect(() => {
        let live = true;
        void Promise.resolve().then(() => {
            if (live) setStored(storedProfile());
        });
        return () => {
            live = false;
        };
    }, []);

    /** Shows a view from the server; a draft (new, withdrawn or sent back) refills the form. */
    const apply = useCallback((v: QciV6LeadView) => {
        const before = viewRef.current;
        viewRef.current = v;
        setView(v);
        if (v.stage === "draft" && (!before || before.stage !== "draft" || before.event.id !== v.event.id)) setSeed(seedOf(v));
    }, []);

    const load = useCallback(
        async (quiet = false) => {
            if (!id) return;
            const at = seq.current;
            try {
                const v = await qciV6LeadApi.get(id);
                if (quiet && at !== seq.current) return;
                apply(v);
                setLoadError("");
            } catch (e) {
                if (!quiet) setLoadError(errorsOf(e)[0]);
            }
        },
        [id, apply],
    );

    useEffect(() => {
        if (!id) return;
        if (justCreated.current) {
            justCreated.current = false;
            return;
        }
        void load();
    }, [id, load]);

    const stage = view?.stage;
    useEffect(() => {
        const every = stage === "open" || stage === "live" ? POLL_MS : stage === "endorse" ? POLL_WAIT_MS : 0;
        if (!every) return;
        const t = window.setInterval(() => {
            if (document.visibilityState === "visible") void load(true);
        }, every);
        return () => window.clearInterval(t);
    }, [stage, load]);

    const act: Act = useCallback(
        async (fn, ok) => {
            seq.current += 1;
            try {
                const v = await fn();
                seq.current += 1;
                apply(v);
                if (ok) setToast(typeof ok === "function" ? ok(v) : ok);
                return v;
            } catch (e) {
                setToast(errorsOf(e)[0]);
                return null;
            }
        },
        [apply, setToast],
    );

    const onSaved = useCallback(
        (v: QciV6LeadView) => {
            seq.current += 1;
            viewRef.current = v;
            setView(v);
            if (!id) {
                justCreated.current = true;
                setId(v.event.id);
                router.replace(qciV6Links.lead(v.event.id));
            }
        },
        [id, router],
    );

    if (loadError) {
        return (
            <QciPage stage={null} narrow toast={toast}>
                <Card title="This event could not be opened">
                    <p>{loadError}</p>
                    <div className="row" style={{ marginTop: 12 }}>
                        <button type="button" className="btn" onClick={() => void load()}>
                            Try again
                        </button>
                        <Link className="btn outline" href={QUICK_WORK_HREF}>
                            Back to Quick Impact
                        </Link>
                    </div>
                </Card>
            </QciPage>
        );
    }
    if (id && (!view || (view.stage === "draft" && !seed))) {
        return (
            <div className="flex justify-center py-20">
                <Loader2 className="h-6 w-6 animate-spin text-[#4057ca]" />
            </div>
        );
    }

    const profile: LeadProfile = view
        ? { name: view.event.leadName, studentId: view.event.leadStudentId ?? "", department: view.event.department, university: view.event.university }
        : (stored ?? { name: "", studentId: "", department: "", university: "" });
    const notify = setToast;
    const at = view?.stage ?? "draft";

    let body;
    if (at === "draft" && seed) {
        body = (
            <QciV6LeadForm
                key={seed.key}
                id={id}
                view={view}
                seed={seed.form}
                seedAnalysis={seed.analysis}
                profile={profile}
                notify={notify}
                onSaved={onSaved}
                onSent={apply}
                onDeleted={() => router.replace(QUICK_WORK_HREF)}
            />
        );
    } else if (view && at === "endorse") body = <LeadWaiting view={view} act={act} />;
    else if (view && at === "open") body = <LeadOpen view={view} act={act} notify={notify} />;
    else if (view && at === "live") body = <LeadLive view={view} act={act} notify={notify} />;
    else if (view && at === "close") body = <LeadReport key={view.event.id} view={view} act={act} notify={notify} />;
    else if (view) body = <LeadAfter view={view} act={act} />;

    return (
        <QciPage stage={null} toast={toast}>
            <div data-testid="qv6-lead" data-stage={at}>
                <StageTrail info={view ?? { trackIndex: 0, published: false }} />
                {view ? (
                    <div className="row no-print" style={{ margin: "-6px 0 14px" }}>
                        <StagePill info={view} />
                        <span className="muted">{view.stageLabel}</span>
                    </div>
                ) : null}
                {body}
                {view && at !== "draft" ? <HistoryTrail history={view.history} /> : null}
            </div>
        </QciPage>
    );
}
