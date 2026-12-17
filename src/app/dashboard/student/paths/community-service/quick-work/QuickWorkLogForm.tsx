"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { apiMessages, QUICK_WORK_HREF, QUICK_WORK_PRESIGN_PATH, quickWorkApi, saveQuickWorkOnLeave, type FacultyLookup } from "@/utils/quickWorkApi";
import { uploadFileViaPresign } from "@/utils/presignedFileUpload";
import SearchableSelect from "@/components/ui/SearchableSelect";
import PhoneConnectivityRow from "@/components/ui/PhoneConnectivityRow";
import {
    composeInternationalPhone,
    DEFAULT_PHONE_COUNTRY_KEY,
    formatInternationalPhoneDisplay,
    parsePhoneForDisplay,
    validateOptionalNationalPhone,
} from "@/utils/countryCallingCodes";
import { facultyDepartmentOptionsForInstitution } from "@/utils/universityData";
import { compressImageForUpload } from "@/utils/compressImageForUpload";
import {
    activityErrors,
    activityLabel,
    attendanceErrors,
    attendanceFor,
    attendanceMinutes,
    EMAIL_RE,
    emptyAttendance,
    evidenceErrors,
    evidenceTypeOf,
    formatHours,
    formFromLog,
    attendees,
    formPeople,
    joinErrors,
    evidenceFileKey,
    payloadFromForm,
    withViewableEvidence,
    pktNow,
    QUICK_WORK_ACTIVITY_TYPES,
    QUICK_WORK_EVIDENCE_ACCEPT,
    QUICK_WORK_EVIDENCE_HINT,
    QUICK_WORK_MAX_EVIDENCE,
    QUICK_WORK_MAX_BREAK_MINUTES,
    QUICK_WORK_MAX_DAILY_MINUTES,
    QUICK_WORK_MAX_EVIDENCE_BYTES,
    QUICK_WORK_MAX_PEOPLE,
    QUICK_WORK_MAX_PARTNERS,
    QUICK_WORK_OTHER_ACTIVITY,
    QUICK_WORK_SUMMARY_MAX,
    QUICK_WORK_TEMPLATES,
    QUICK_WORK_VISIBILITY,
    formSdgFields,
    formSdgs,
    shortDate,
    teamErrors,
    unconfirmedTeammates,
    type QuickWorkForm,
    type QuickWorkLog,
} from "@/utils/quickWorkRules";
import {
    EvidenceTile,
    ModalClose,
    PhotoIcon,
    QuickWorkModal,
    QuickWorkReminder,
    QuickWorkStatusPill,
} from "@/components/ciel/community-service/quick-work/QuickWorkShared";
import { QuickImpactReview } from "@/components/ciel/community-service/quick-work/QuickImpactReview";
import QuickSdgPicker from "@/components/ciel/community-service/quick-work/QuickSdgPicker";
import { useQuickWorkRoutes } from "@/components/ciel/community-service/quick-work/QuickWorkRoutes";
import { teammateReminder } from "@/utils/quickWorkReminders";

const LocationPicker = dynamic(() => import("@/components/ui/LocationPicker"), {
    ssr: false,
    loading: () => (
        <div className="flex h-[180px] w-full animate-pulse items-center justify-center rounded-lg bg-[#f4f8f9] text-xs text-[#6b7c86]">Loading map…</div>
    ),
});

const HUB = "/dashboard/student/paths/community-service";
const MAX_EVIDENCE_MB = Math.round(QUICK_WORK_MAX_EVIDENCE_BYTES / (1024 * 1024));
/** Step order: the activity comes first; the team and the coordinating faculty second. */
const STEP_KEYS = ["activity", "team", "attendance", "evidence"] as const;
type StepKey = (typeof STEP_KEYS)[number];
const STEPS = ["Activity details", "Team & faculty", "Attendance", "Evidence & submit"] as const;
/** Autosave waits this long after the last edit. */
const AUTOSAVE_DELAY_MS = 1500;

const inputCls =
    "w-full min-w-0 rounded-lg border border-[#d3e3e6] bg-white px-3 py-2.5 text-[13px] text-[#16313d] outline-none focus:border-[#0e7d74] focus:ring-2 focus:ring-[#0e7d74]/30 disabled:bg-[#f4f7f8] disabled:text-[#6b7c86]";
const btnCls =
    "inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#cbe3e0] bg-white px-4 py-2.5 text-xs font-semibold text-[#0e7d74] hover:bg-[#f2faf9] disabled:cursor-not-allowed disabled:opacity-50";
const primaryCls =
    "inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#0e7d74] bg-[#0e7d74] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0b6760] disabled:cursor-not-allowed disabled:opacity-50";

function Field({ id, label, optional, required, children, full }: { id: string; label: string; optional?: boolean; required?: boolean; children: ReactNode; full?: boolean }) {
    return (
        <div className={full ? "sm:col-span-2" : undefined}>
            <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-[#16313d]">
                {label}
                {required ? <span className="text-[#0e7d74]"> *</span> : null}
                {optional ? <span className="font-normal text-[#6b7c86]"> (optional)</span> : null}
            </label>
            {children}
        </div>
    );
}

export default function QuickWorkLogForm({ logId }: { logId: string }) {
    const router = useRouter();
    const routes = useQuickWorkRoutes(() => router.push(`${HUB}#structured-tools`));
    const [log, setLog] = useState<QuickWorkLog | null>(null);
    const [form, setForm] = useState<QuickWorkForm | null>(null);
    const [step, setStep] = useState(1);
    const [errors, setErrors] = useState<string[]>([]);
    const [saving, setSaving] = useState(false);
    const [dirty, setDirty] = useState(false);
    /** Why the last save failed (shown in the footer); autosave waits for the next edit before retrying. */
    const [saveError, setSaveError] = useState<string | null>(null);
    /** Bumped on every edit, so a save that started before an edit does not mark the form saved. */
    const editRev = useRef(0);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [preview, setPreview] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [confirmSolo, setConfirmSolo] = useState(false);
    const [mate, setMate] = useState({ name: "", email: "", studentId: "", phoneCountryKey: DEFAULT_PHONE_COUNTRY_KEY, phoneNational: "" });
    /** Host phone as picked (country + national); the form keeps the composed +92... number. */
    const [hostPhone, setHostPhone] = useState({ phoneCountryKey: DEFAULT_PHONE_COUNTRY_KEY, national: "" });
    const [partnerDraft, setPartnerDraft] = useState({ name: "", email: "", phoneCountryKey: DEFAULT_PHONE_COUNTRY_KEY, phoneNational: "" });
    const [uploading, setUploading] = useState(0);
    const errorBox = useRef<HTMLDivElement>(null);
    const panel = useRef<HTMLElement>(null);
    const loadedId = useRef<string | null>(null);
    /** Faculty this student named on earlier logs, offered as suggestions in Step 1. */
    const [pastFaculty, setPastFaculty] = useState<{ name: string; email: string }[]>([]);
    /** Step 1 hint: whether the typed faculty email has a CIEL PK account that can approve hours. */
    const [facultyCheck, setFacultyCheck] = useState<{ email: string; result: FacultyLookup | null } | null>(null);
    /** The last payload stored on CIEL PK, and any save of it still in flight: an identical repeat save reuses them. */
    const lastSaved = useRef("");
    const inFlight = useRef<{ json: string; promise: Promise<QuickWorkLog | null> } | null>(null);

    /* ---------------------------------------------------------------- load */

    useEffect(() => {
        if (loadedId.current && loadedId.current === logId) return;
        let cancelled = false;
        (async () => {
            try {
                let l: QuickWorkLog;
                if (logId === "new") {
                    // Reuse an untouched draft instead of leaving a new empty one behind on every visit.
                    const mine = await quickWorkApi.mine();
                    const blank = mine.logs.find(
                        (x) => x.isLead && x.status === "draft" && !x.title.trim() && x.participants.length === 1 && !x.evidence.length,
                    );
                    l = blank ?? (await quickWorkApi.create({ activityDate: pktNow().date }));
                    if (blank && blank.createdAt.slice(0, 10) !== pktNow().date) {
                        toast.info(`Continuing the empty draft you started on ${shortDate(blank.createdAt.slice(0, 10))}. Nothing else was in it.`);
                    }
                } else {
                    l = await quickWorkApi.get(logId);
                }
                if (cancelled) return;
                loadedId.current = l.id;
                setLog(l);
                setForm(formFromLog(l));
                if (l.hostContact) setHostPhone(parsePhoneForDisplay(l.hostContact));
                if (logId === "new") router.replace(`${QUICK_WORK_HREF}?log=${encodeURIComponent(l.id)}`);
            } catch (e) {
                if (!cancelled) setLoadError(apiMessages(e).join(" "));
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [logId, router]);

    useEffect(() => {
        let cancelled = false;
        quickWorkApi
            .mine()
            .then(({ logs }) => {
                if (cancelled) return;
                const seen = new Map<string, { name: string; email: string }>();
                for (const l of logs) {
                    const email = l.facultyEmail.trim().toLowerCase();
                    if (email && !seen.has(email)) seen.set(email, { name: l.facultyName.trim(), email });
                }
                setPastFaculty(Array.from(seen.values()));
            })
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, []);

    const editable = Boolean(log?.isLead && (log.status === "draft" || log.status === "changes"));

    // Closing or reloading the tab with unsaved edits: warn, and send them with a keepalive request.
    useEffect(() => {
        if (!dirty || !editable || !log || !form) return;
        const warn = (e: BeforeUnloadEvent) => {
            saveQuickWorkOnLeave(log.id, payloadFromForm(form));
            e.preventDefault();
            e.returnValue = "";
        };
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [dirty, editable, log, form]);

    const showErrors = useCallback((list: string[]) => {
        setErrors(list);
        if (list.length) requestAnimationFrame(() => errorBox.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
    }, []);

    const markDirty = () => {
        editRev.current += 1;
        setDirty(true);
        setSaveError(null);
    };
    const patch = (p: Partial<QuickWorkForm>) => {
        setForm((f) => (f ? { ...f, ...p } : f));
        markDirty();
    };
    const setAttendance = (email: string, p: Partial<ReturnType<typeof emptyAttendance>>) => {
        setForm((f) => (f ? { ...f, attendance: { ...f.attendance, [email]: { ...attendanceFor(f, email), ...p } } } : f));
        markDirty();
    };

    /**
     * Saves the draft; on success keeps the server's view of the team (names, join status) and viewable
     * evidence links. `quiet` (autosave) reports a failure in the footer instead of the error list.
     */
    const persist = async (next: QuickWorkForm | null = form, { quiet = false }: { quiet?: boolean } = {}): Promise<QuickWorkLog | null> => {
        if (!log || !next) return null;
        const payload = payloadFromForm(next);
        const json = JSON.stringify(payload);
        // Continue / Review while an autosave of the same data is in flight, or with nothing new since
        // the last save: one request, not one per button.
        if (inFlight.current?.json === json) return inFlight.current.promise;
        if (!dirty && json === lastSaved.current) return log;
        const run = (async (): Promise<QuickWorkLog | null> => {
            const startedAt = editRev.current;
            setSaving(true);
            try {
                const saved = await quickWorkApi.save(log.id, payload);
                lastSaved.current = json;
                // A teammate just added from another university: faculty approve their own students
                // only, so say it now rather than at approval.
                const teammateWarnings = (saved as { teammate_warnings?: unknown }).teammate_warnings;
                if (Array.isArray(teammateWarnings)) {
                    for (const w of teammateWarnings) {
                        if (typeof w === "string" && w.trim()) toast.warning(w, { duration: 12000 });
                    }
                }
                const fresh = formFromLog(saved);
                setLog(saved);
                setForm((f) =>
                    f
                        ? {
                              ...f,
                              teammates: fresh.teammates,
                              leadName: fresh.leadName,
                              leadEmail: fresh.leadEmail,
                              evidence: withViewableEvidence(f.evidence, saved.evidence),
                          }
                        : fresh,
                );
                // Edits made while this save was in flight are still unsaved: autosave picks them up.
                if (editRev.current === startedAt) setDirty(false);
                setSaveError(null);
                if (!quiet) setErrors([]);
                return saved;
            } catch (e) {
                const messages = apiMessages(e);
                setSaveError(messages.join(" "));
                if (!quiet) showErrors(messages);
                return null;
            } finally {
                setSaving(false);
            }
        })();
        inFlight.current = { json, promise: run };
        try {
            return await run;
        } finally {
            if (inFlight.current?.promise === run) inFlight.current = null;
        }
    };

    // Autosave: shortly after the last edit. After a failed save it waits for the next edit (no retry loop).
    const persistRef = useRef(persist);
    useEffect(() => {
        persistRef.current = persist;
    });
    useEffect(() => {
        if (!dirty || saving || saveError || !editable || !form) return;
        const timer = window.setTimeout(() => void persistRef.current(undefined, { quiet: true }), AUTOSAVE_DELAY_MS);
        return () => window.clearTimeout(timer);
    }, [form, dirty, saving, saveError, editable]);

    // Leaving the page inside the app (sidebar, links) unmounts the form: send any unsaved edits.
    const unsaved = useRef<{ id: string; form: QuickWorkForm } | null>(null);
    useEffect(() => {
        unsaved.current = dirty && editable && log && form ? { id: log.id, form } : null;
    }, [dirty, editable, log, form]);
    useEffect(
        () => () => {
            const left = unsaved.current;
            if (left) void quickWorkApi.save(left.id, payloadFromForm(left.form)).catch(() => undefined);
        },
        [],
    );

    // Step 1: shortly after the faculty email is typed, ask CIEL PK whether that account exists and
    // may approve hours, and fill in the name when the student has not typed one.
    const facultyEmail = form?.facultyEmail.trim().toLowerCase() ?? "";
    const patchRef = useRef({ patch, form });
    useEffect(() => {
        patchRef.current = { patch, form };
    });
    useEffect(() => {
        if (!editable || !EMAIL_RE.test(facultyEmail)) {
            setFacultyCheck(null);
            return;
        }
        let cancelled = false;
        setFacultyCheck({ email: facultyEmail, result: null });
        const timer = window.setTimeout(() => {
            quickWorkApi
                .facultyLookup(facultyEmail)
                .then((result) => {
                    if (cancelled) return;
                    setFacultyCheck({ email: facultyEmail, result });
                    const latest = patchRef.current;
                    if (result.registered && result.name && latest.form && !latest.form.facultyName.trim()) {
                        latest.patch({ facultyName: result.name });
                    }
                })
                .catch(() => !cancelled && setFacultyCheck(null));
        }, 600);
        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [facultyEmail, editable]);

    if (loadError) {
        return (
            <div className="mx-auto max-w-[760px] py-10 text-[#16313d]">
                <div role="alert" className="rounded-[9px] border border-[#edccc5] bg-[#fff0ed] px-4 py-3 text-sm text-[#9b3832]">
                    {loadError}
                </div>
                <Link href={QUICK_WORK_HREF} className={`${btnCls} mt-4`}>
                    ← Quick Impact Log
                </Link>
            </div>
        );
    }
    if (!log || !form) {
        return (
            <div className="flex justify-center py-20">
                <Loader2 className="h-6 w-6 animate-spin text-[#6b7c86]" />
            </div>
        );
    }

    if (!log.isLead || (log.status !== "draft" && log.status !== "changes")) {
        return (
            <div className="mx-auto max-w-[760px] py-10 text-[#16313d]">
                <h1 className="text-2xl font-semibold">{log.title || "Quick Community Impact log"}</h1>
                <div className="mt-3">
                    <QuickWorkStatusPill status={log.status} />
                </div>
                <p className="mt-3 text-sm text-[#6b7c86]">
                    {log.isLead ? "This log has been submitted, so it can no longer be edited." : "Only the activity lead can edit this log."}
                </p>
                <Link href={QUICK_WORK_HREF} className={`${btnCls} mt-4`}>
                    ← Quick Impact Log
                </Link>
            </div>
        );
    }

    /* ---------------------------------------------------------------- actions */

    /** Optional host email / phone must be valid when given. */
    const hostErrors = (f: QuickWorkForm): string[] => {
        const e: string[] = [];
        if (f.hostEmail.trim() && !EMAIL_RE.test(f.hostEmail.trim())) e.push("Enter a valid email for the host organisation, or leave it empty.");
        const phone = validateOptionalNationalPhone(hostPhone.phoneCountryKey, hostPhone.national);
        if (phone) e.push(`Host contact number: ${phone}`);
        return e;
    };
    const stepCheck: Record<Exclude<StepKey, "evidence">, (f: QuickWorkForm) => string[]> = {
        activity: (f) => [...activityErrors(f), ...hostErrors(f)],
        team: teamErrors,
        attendance: (f) => attendanceErrors(f),
    };
    const stepKey: StepKey = STEP_KEYS[step - 1] ?? "activity";

    const goTo = async (target: number) => {
        if (target === step) return;
        if (dirty) await persist();
        setErrors([]);
        setStep(target);
        panel.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    const next = async () => {
        const e: string[] = stepKey === "evidence" ? [] : stepCheck[stepKey](form);
        // Details typed for a teammate but never added would be lost on Continue; say so plainly.
        if (stepKey === "team" && form.mode === "team" && (mate.name.trim() || mate.email.trim() || mate.studentId.trim())) {
            e.unshift("You typed a teammate’s details but have not added them yet. Press “+ Add teammate” first, or clear those fields.");
        }
        if (e.length) return showErrors(e);
        if (await persist()) {
            setStep(step + 1);
            panel.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
    };

    /** "Save draft": saves now (autosave may already have) and says so, so the button never looks dead. */
    const saveDraft = async () => {
        if (await persist()) toast.success("Draft saved.");
    };

    const review = async () => {
        const e = [...teamErrors(form), ...activityErrors(form), ...hostErrors(form), ...attendanceErrors(form), ...evidenceErrors(form), ...joinErrors(form)];
        if (e.length) return showErrors(Array.from(new Set(e)));
        if (await persist()) setPreview(true);
    };

    const submit = async () => {
        setSubmitting(true);
        try {
            await quickWorkApi.submit(log.id);
            setDirty(false);
            toast.success("Quick Community Impact log submitted. Hours stay pending until faculty and then CIEL PK approve.");
            router.push(QUICK_WORK_HREF);
        } catch (e) {
            setPreview(false);
            showErrors(apiMessages(e));
        } finally {
            setSubmitting(false);
        }
    };

    const addMate = async () => {
        const name = mate.name.trim();
        const email = mate.email.trim().toLowerCase();
        const studentId = mate.studentId.trim();
        // Same format as profiles: country code + national number, stored as +923001234567.
        const contactError = validateOptionalNationalPhone(mate.phoneCountryKey, mate.phoneNational);
        const contact = composeInternationalPhone(mate.phoneCountryKey, mate.phoneNational);
        if (!name || !EMAIL_RE.test(email) || !studentId) return toast.error("Enter the teammate's name, a valid email and their student ID.");
        if (contactError) return toast.error(`Contact number: ${contactError}`);
        // The invitation email names the activity, so the activity comes first (Activity details).
        if (!form.title.trim()) return toast.error("Add the activity title in Activity details first, so your teammate's invitation email names the activity.");
        if (formPeople(form).some((p) => p.email === email || p.studentId.trim().toLowerCase() === studentId.toLowerCase())) {
            return toast.error("That email or student ID is already on this team.");
        }
        const nextForm: QuickWorkForm = {
            ...form,
            mode: "team",
            teammates: [...form.teammates, { email, studentId, name, contact, joinStatus: "invited" }],
            attendance: { ...form.attendance, [email]: attendanceFor(form, email) },
        };
        setForm(nextForm);
        if (await persist(nextForm)) {
            setMate({ name: "", email: "", studentId: "", phoneCountryKey: mate.phoneCountryKey, phoneNational: "" });
            toast.success("Join request sent by email. If they are new to CIEL they sign up first, then confirm from their Quick Impact Log page.");
        } else {
            setForm((f) => (f ? { ...f, teammates: f.teammates.filter((t) => t.email !== email) } : f));
        }
    };

    const removeMate = async (email: string) => {
        const nextForm = { ...form, teammates: form.teammates.filter((t) => t.email !== email) };
        setForm(nextForm);
        await persist(nextForm);
    };

    const refreshTeam = async () => {
        try {
            const fresh = formFromLog(await quickWorkApi.get(log.id));
            setForm((f) => (f ? { ...f, teammates: fresh.teammates } : f));
        } catch (e) {
            toast.error(apiMessages(e).join(" "));
        }
    };

    const switchMode = async (mode: "solo" | "team") => {
        if (mode === form.mode) return;
        if (mode === "solo" && form.teammates.length) return setConfirmSolo(true);
        patch({ mode });
    };

    const addPartner = () => {
        const name = partnerDraft.name.trim();
        const email = partnerDraft.email.trim().toLowerCase();
        if (!name) return toast.error("Enter the organisation's name.");
        if (email && !EMAIL_RE.test(email)) return toast.error("Enter a valid email for the organisation, or leave it empty.");
        const phoneError = validateOptionalNationalPhone(partnerDraft.phoneCountryKey, partnerDraft.phoneNational);
        if (phoneError) return toast.error(`Contact number: ${phoneError}`);
        if (form.partners.some((p) => p.name.toLowerCase() === name.toLowerCase())) return toast.error("That partner is already added.");
        if (form.partners.length >= QUICK_WORK_MAX_PARTNERS) return toast.error(`Add up to ${QUICK_WORK_MAX_PARTNERS} partners.`);
        const contact = composeInternationalPhone(partnerDraft.phoneCountryKey, partnerDraft.phoneNational);
        patch({ partners: [...form.partners, { name, email, contact }] });
        setPartnerDraft((d) => ({ name: "", email: "", phoneCountryKey: d.phoneCountryKey, phoneNational: "" }));
    };

    const applyEventTimes = () => {
        if (activityErrors(form).length) return toast.error("Set a valid activity time window in Step 2 first.");
        const attendance = { ...form.attendance };
        for (const p of attendees(form)) {
            const a = attendanceFor(form, p.email);
            if (a.present) attendance[p.email] = { ...a, startTime: form.startTime, endTime: form.endTime, breakMinutes: "0" };
        }
        patch({ attendance });
    };

    const addFiles = async (files: File[]) => {
        let evidence = [...form.evidence];
        for (const original of files) {
            if (evidence.length >= QUICK_WORK_MAX_EVIDENCE) {
                toast.error(`Use up to ${QUICK_WORK_MAX_EVIDENCE} evidence files per activity.`);
                break;
            }
            setUploading((n) => n + 1);
            try {
                // Some phones and Windows report no type (or an alias) for HEIC / JPEG; use the extension.
                const type = evidenceTypeOf(original);
                if (!type) {
                    toast.error(`${original.name}: use a photo, PDF, Word, Excel, PowerPoint, text, video or audio file.`);
                    continue;
                }
                const typed = type === original.type ? original : new File([original], original.name, { type, lastModified: original.lastModified });
                const file = await compressImageForUpload(typed);
                if (file.size > QUICK_WORK_MAX_EVIDENCE_BYTES) {
                    toast.error(`${original.name} exceeds ${MAX_EVIDENCE_MB} MB.`);
                    continue;
                }
                const url = await uploadFileViaPresign(QUICK_WORK_PRESIGN_PATH, file);
                evidence = [...evidence, { url, name: file.name, type: file.type, size: file.size, caption: "" }];
                setForm((f) => (f ? { ...f, evidence } : f));
            } catch (e) {
                toast.error((e as Error).message || `Could not upload ${original.name}.`);
            } finally {
                setUploading((n) => n - 1);
            }
        }
        await persist({ ...form, evidence });
    };

    /* ---------------------------------------------------------------- render */

    const people = formPeople(form);
    const attending = attendees(form);
    const teamMinutes = attending.reduce((a, p) => a + attendanceMinutes(attendanceFor(form, p.email)), 0);
    const myMinutes = attendanceMinutes(attendanceFor(form, form.leadEmail));
    const today = pktNow().date;

    return (
        <div className="mx-auto min-w-0 max-w-[1280px] pb-16 text-[#16313d]">
            <Link href={QUICK_WORK_HREF} className="text-xs font-semibold text-[#0e7d74] underline underline-offset-[3px]">
                ← Quick Impact Log
            </Link>
            <section className="flex flex-wrap items-end justify-between gap-3 pb-5 pt-4">
                <div className="min-w-0">
                    <h1 className="break-words text-[21px] font-semibold leading-tight">{form.title.trim() || "Quick Community Impact Log"}</h1>
                    <p className="mt-1 text-[13px] text-[#6b7c86]">
                        {log.status === "changes" ? "Changes requested" : "Draft"} · started {shortDate(log.createdAt.slice(0, 10))}
                        {log.facultyName ? ` · faculty: ${log.facultyName}` : ""}
                    </p>
                </div>
                <button type="button" onClick={routes.openCompare} className="text-xs font-semibold text-[#0e7d74] underline underline-offset-[3px]">
                    Which route should I use?
                </button>
            </section>

            {log.status === "changes" && log.reviewNote ? (
                <div className="mb-4 rounded-lg bg-[#fff6e5] px-3.5 py-3 text-[13px] leading-relaxed text-[#79571c]">
                    <b>{log.facultyName || "Faculty"} asked for changes:</b> {log.reviewNote}
                </div>
            ) : null}

            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_290px] lg:gap-6">
                <section ref={panel} className="scroll-mt-20 overflow-hidden rounded-2xl border border-[#dcebee] bg-white shadow-[0_3px_12px_#16313d12]">
                    <div aria-label="Form steps" className="grid grid-cols-4 gap-1.5 border-b border-[#dcebee] bg-[#f8fbfc] px-2 py-3 sm:px-4 sm:py-4">
                        {STEPS.map((label, i) => {
                            const active = step === i + 1;
                            return (
                                <button
                                    key={label}
                                    type="button"
                                    onClick={() => void goTo(i + 1)}
                                    aria-current={active ? "step" : undefined}
                                    className={`flex flex-col items-center gap-1 p-1 text-center text-[11px] font-semibold sm:flex-row sm:text-left sm:text-xs ${active ? "text-[#0e7d74]" : "text-[#6b7c86]"}`}
                                >
                                    <span
                                        className={`grid h-[26px] w-[26px] flex-none place-items-center rounded-full border ${active ? "border-[#0e7d74] bg-[#0e7d74] text-white" : "border-[#dcebee] bg-white"}`}
                                    >
                                        {i + 1}
                                    </span>
                                    <span>{label}</span>
                                </button>
                            );
                        })}
                    </div>

                    <div className="px-4 py-5 sm:px-7 sm:py-6">
                        {errors.length ? (
                            <div ref={errorBox} role="alert" className="mb-4 rounded-[9px] border border-[#edccc5] bg-[#fff0ed] px-4 py-3 text-xs text-[#9b3832]">
                                <b>Please check the following:</b>
                                <ul className="mt-1 list-disc pl-4">
                                    {errors.map((x) => (
                                        <li key={x}>{x}</li>
                                    ))}
                                </ul>
                            </div>
                        ) : null}

                        {stepKey === "team" ? (
                            <>
                                <StepHead title="Who’s taking part?" n={2} intro="Add yourself, your teammates and one coordinating faculty member." />
                                <div className="mb-4 inline-flex rounded-lg border border-[#dcebee] bg-[#eef4f5] p-[3px]" aria-label="Participation mode">
                                    {(["solo", "team"] as const).map((m) => (
                                        <button
                                            key={m}
                                            type="button"
                                            onClick={() => void switchMode(m)}
                                            aria-pressed={form.mode === m}
                                            className={`rounded-[5px] px-4 py-1.5 text-xs ${form.mode === m ? "bg-white font-semibold text-[#16313d] shadow-[0_1px_4px_#16313d1a]" : "text-[#6b7c86]"}`}
                                        >
                                            {m === "solo" ? "Just me" : "With a team"}
                                        </button>
                                    ))}
                                </div>
                                <h3 className="mb-3 text-[15px] font-semibold">You · Activity lead</h3>
                                <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 sm:grid-cols-2">
                                    <Field id="qwLeadName" label="Full name">
                                        <input id="qwLeadName" className={inputCls} value={form.leadName} disabled />
                                    </Field>
                                    <Field id="qwLeadEmail" label="University email">
                                        <input id="qwLeadEmail" className={inputCls} value={form.leadEmail} disabled />
                                    </Field>
                                    <Field id="qwLeadSid" label="Student ID" required>
                                        <input
                                            id="qwLeadSid"
                                            className={inputCls}
                                            value={form.leadStudentId}
                                            maxLength={60}
                                            placeholder="Your registration number"
                                            onChange={(e) => patch({ leadStudentId: e.target.value })}
                                        />
                                    </Field>
                                    <Field id="qwUni" label="University" required>
                                        <input id="qwUni" className={inputCls} value={form.university} maxLength={120} placeholder="Your university" onChange={(e) => patch({ university: e.target.value })} />
                                    </Field>
                                    <Field id="qwDept" label="Department / programme" required>
                                        <SearchableSelect
                                            value={form.department}
                                            onChange={(department) => patch({ department: department.slice(0, 120) })}
                                            options={facultyDepartmentOptionsForInstitution(form.university)}
                                            placeholder="Select your department"
                                            searchPlaceholder="Search departments…"
                                            ariaLabel="Department / programme"
                                            variant="field"
                                        />
                                    </Field>
                                </div>
                                <p className="mt-2 text-xs text-[#6b7c86]">Your name and email come from your CIEL profile.</p>

                                {form.mode === "team" ? (
                                    <>
                                        <hr className="my-6 border-[#dcebee]" />
                                        <div className="mb-3 flex items-center justify-between gap-3">
                                            <h3 className="text-[15px] font-semibold">Teammates</h3>
                                            <div className="flex items-center gap-3">
                                                <small className="text-xs text-[#6b7c86]">
                                                    {people.length} {people.length === 1 ? "member" : "members"}, including you
                                                </small>
                                                {form.teammates.length ? (
                                                    <button type="button" onClick={() => void refreshTeam()} className="text-xs font-semibold text-[#0e7d74] underline">
                                                        Refresh
                                                    </button>
                                                ) : null}
                                            </div>
                                        </div>
                                        {form.teammates.length ? (
                                            form.teammates.map((t) => (
                                                <div key={t.email} className="my-2 flex flex-wrap items-center gap-2.5 rounded-[9px] border border-[#dcebee] p-3">
                                                    <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-[#e6f6f4] font-bold text-[#0e7d74]">
                                                        {(t.name || t.email).slice(0, 1).toUpperCase()}
                                                    </span>
                                                    <div className="min-w-[60%] flex-1 sm:min-w-0">
                                                        <b className="block break-words text-[13px]">{t.name || t.email}</b>
                                                        <small className="block break-words text-xs text-[#6b7c86]">
                                                            {t.email} · {t.studentId || "Student ID needed"}
                                                            {t.contact ? ` · ${formatInternationalPhoneDisplay(t.contact)}` : ""}
                                                        </small>
                                                        {t.joinStatus !== "joined" && t.joinStatus !== "declined" ? (
                                                            <QuickWorkReminder
                                                                label="Remind:"
                                                                email={t.email}
                                                                phone={t.contact}
                                                                message={teammateReminder({ teammateName: t.name, title: form.title, leadName: form.leadName })}
                                                            />
                                                        ) : null}
                                                    </div>
                                                    <span
                                                        className={`rounded-md px-2.5 py-1.5 text-[11px] font-semibold ${
                                                            t.joinStatus === "joined"
                                                                ? "bg-[#e6f6f4] text-[#0e7d74]"
                                                                : t.joinStatus === "declined"
                                                                  ? "bg-[#fae9e7] text-[#ac3c3c]"
                                                                  : "bg-[#fff5de] text-[#916b21]"
                                                        }`}
                                                    >
                                                        {t.joinStatus === "joined"
                                                            ? "Joined"
                                                            : t.joinStatus === "declined"
                                                              ? "Declined"
                                                              : t.joinStatus === "awaiting_signup"
                                                                ? "Waiting to sign up"
                                                                : "Waiting for confirmation"}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => void removeMate(t.email)}
                                                        disabled={saving}
                                                        aria-label={`Remove ${t.name || t.email}`}
                                                        className="p-1 text-xs text-[#6b7c86] hover:text-[#ac3c3c]"
                                                    >
                                                        Remove
                                                    </button>
                                                </div>
                                            ))
                                        ) : (
                                            <p className="text-xs text-[#6b7c86]">Add each participant once. Their hours will appear on their own Quick Impact Log page.</p>
                                        )}
                                        <div className="mt-3 rounded-[10px] border border-dashed border-[#a8d3cd] bg-[#f8fbfc] p-3.5">
                                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:items-end">
                                                <Field id="qwMateName" label="Teammate’s full name" required>
                                                    <input
                                                        id="qwMateName"
                                                        className={inputCls}
                                                        maxLength={100}
                                                        placeholder="Full name"
                                                        value={mate.name}
                                                        onChange={(e) => setMate((m) => ({ ...m, name: e.target.value }))}
                                                    />
                                                </Field>
                                                <Field id="qwMateEmail" label="Teammate’s CIEL account email" required>
                                                    <input
                                                        id="qwMateEmail"
                                                        type="email"
                                                        className={inputCls}
                                                        maxLength={120}
                                                        placeholder="teammate@university.edu.pk"
                                                        value={mate.email}
                                                        onChange={(e) => setMate((m) => ({ ...m, email: e.target.value }))}
                                                    />
                                                </Field>
                                                <Field id="qwMateSid" label="Student ID" required>
                                                    <input
                                                        id="qwMateSid"
                                                        className={inputCls}
                                                        maxLength={60}
                                                        placeholder="Registration number"
                                                        value={mate.studentId}
                                                        onChange={(e) => setMate((m) => ({ ...m, studentId: e.target.value }))}
                                                    />
                                                </Field>
                                                <Field id="qwMateContact" label="Contact number" optional>
                                                    <PhoneConnectivityRow
                                                        phoneCountryKey={mate.phoneCountryKey}
                                                        nationalDigits={mate.phoneNational}
                                                        onPhoneCountryKeyChange={(phoneCountryKey) => setMate((m) => ({ ...m, phoneCountryKey }))}
                                                        onNationalDigitsChange={(phoneNational) => setMate((m) => ({ ...m, phoneNational }))}
                                                        rowClassName="flex-nowrap"
                                                        selectClassName="w-[6.5rem] max-w-none rounded-lg border border-[#d3e3e6] bg-white py-2.5 text-[13px] font-normal text-[#16313d] focus:border-[#0e7d74] sm:w-[6.5rem] sm:max-w-none"
                                                        inputClassName="min-w-0 basis-0 rounded-lg border border-[#d3e3e6] bg-white py-2.5 text-[13px] font-normal text-[#16313d] placeholder:text-[#9aa8b0] focus:border-[#0e7d74] sm:px-3"
                                                    />
                                                </Field>
                                            </div>
                                            <button type="button" onClick={() => void addMate()} disabled={saving} className={`${btnCls} mt-2.5 w-full sm:w-auto`}>
                                                + Add teammate
                                            </button>
                                            {!form.title.trim() ? (
                                                <p className="mt-2 rounded-md bg-[#fff6e5] px-3 py-2 text-xs text-[#79571c]">
                                                    Add the activity title in <b>Activity details</b> first. Your teammate’s invitation email names the activity.
                                                </p>
                                            ) : null}
                                            <p className="mt-2 text-xs text-[#6b7c86]">
                                                Teammates must be students. Each gets a join request by email and confirms from their own Quick Impact Log page; someone new to CIEL signs up first with that same email. Add students of your own university: faculty approve hours for their own students only.
                                                You can submit without waiting: they can confirm until CIEL PK’s final approval, and hours are credited only to
                                                teammates who confirm.
                                            </p>
                                        </div>
                                    </>
                                ) : null}

                                <hr className="my-6 border-[#dcebee]" />
                                <div className="mb-3 flex items-center justify-between gap-3">
                                    <h3 className="text-[15px] font-semibold">Coordinating faculty</h3>
                                    <span className="rounded-md bg-[#e6f6f4] px-2.5 py-1.5 text-[11px] font-semibold text-[#0e7d74]">Required approver</span>
                                </div>
                                <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 sm:grid-cols-2">
                                    <Field id="qwFaculty" label="Faculty member’s name" required>
                                        <input
                                            id="qwFaculty"
                                            className={inputCls}
                                            value={form.facultyName}
                                            maxLength={100}
                                            placeholder="Full name"
                                            list={pastFaculty.length ? "qwPastFacultyNames" : undefined}
                                            onChange={(e) => {
                                                const name = e.target.value;
                                                const known = pastFaculty.find((f) => f.name && f.name === name);
                                                patch(known && !form.facultyEmail.trim() ? { facultyName: name, facultyEmail: known.email } : { facultyName: name });
                                            }}
                                        />
                                    </Field>
                                    <Field id="qwFacultyEmail" label="Faculty email (their CIEL PK account)" required>
                                        <input
                                            id="qwFacultyEmail"
                                            type="email"
                                            className={inputCls}
                                            value={form.facultyEmail}
                                            maxLength={120}
                                            placeholder="faculty@university.edu.pk"
                                            list={pastFaculty.length ? "qwPastFacultyEmails" : undefined}
                                            onChange={(e) => {
                                                const email = e.target.value;
                                                const known = pastFaculty.find((f) => f.email === email.trim().toLowerCase());
                                                patch(known && !form.facultyName.trim() ? { facultyEmail: email, facultyName: known.name } : { facultyEmail: email });
                                            }}
                                        />
                                    </Field>
                                </div>
                                {pastFaculty.length ? (
                                    <>
                                        <datalist id="qwPastFacultyNames">
                                            {pastFaculty.filter((f) => f.name).map((f) => (
                                                <option key={f.email} value={f.name} />
                                            ))}
                                        </datalist>
                                        <datalist id="qwPastFacultyEmails">
                                            {pastFaculty.map((f) => (
                                                <option key={f.email} value={f.email}>
                                                    {f.name}
                                                </option>
                                            ))}
                                        </datalist>
                                    </>
                                ) : null}
                                {facultyCheck ? <FacultyHint check={facultyCheck} /> : null}
                                <p className="mt-2.5 text-xs text-[#6b7c86]">
                                    This faculty member reviews your completed work after you submit, from their CIEL dashboard. Selecting them does not
                                    send an approval request yet.
                                </p>
                            </>
                        ) : null}

                        {stepKey === "activity" ? (
                            <>
                                <StepHead title="What’s the activity?" n={1} intro="A brief event record is enough. Start with a type, then add the details." />
                                <div className="mb-5 flex flex-wrap gap-1.5">
                                    {QUICK_WORK_TEMPLATES.map((t) => {
                                        const other = t.type === QUICK_WORK_OTHER_ACTIVITY;
                                        const active = form.activityType === t.type;
                                        return (
                                            <button
                                                key={t.label}
                                                type="button"
                                                aria-pressed={active}
                                                onClick={() => {
                                                    // “Other” has no meaningful default title or SDG, so keep what the student has.
                                                    // A template replaces the main goal with its own (or none); goals the student added stay.
                                                    const others = formSdgs(form).slice(1).filter((n) => n !== String(t.sdg));
                                                    patch(other ? { activityType: t.type } : { activityType: t.type, title: form.title || t.type, ...formSdgFields(t.sdg ? [String(t.sdg), ...others] : others) });
                                                    if (other) requestAnimationFrame(() => document.getElementById("qwTypeOther")?.focus());
                                                }}
                                                className={`rounded-md border px-2.5 py-1.5 text-xs hover:border-[#0e7d74] hover:text-[#0e7d74] ${
                                                    active ? "border-[#0e7d74] bg-[#e6f6f4] font-semibold text-[#0e7d74]" : "border-[#dcebee] bg-[#f4f8f9] text-[#6b7c86]"
                                                }`}
                                            >
                                                {other ? "+ Other" : t.label}
                                            </button>
                                        );
                                    })}
                                </div>
                                <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 sm:grid-cols-2">
                                    <Field id="qwTitle" label="Activity title" required full>
                                        <input id="qwTitle" className={inputCls} value={form.title} maxLength={120} placeholder="e.g. Pinktober awareness circle" onChange={(e) => patch({ title: e.target.value })} />
                                    </Field>
                                    <Field id="qwType" label="Activity type" required>
                                        <select id="qwType" className={inputCls} value={form.activityType} onChange={(e) => patch({ activityType: e.target.value })}>
                                            <option value="">Choose activity type</option>
                                            {QUICK_WORK_ACTIVITY_TYPES.map((t) => (
                                                <option key={t}>{t}</option>
                                            ))}
                                        </select>
                                    </Field>
                                    {form.activityType === QUICK_WORK_OTHER_ACTIVITY ? (
                                        <Field id="qwTypeOther" label="Describe the activity type" required>
                                            <input
                                                id="qwTypeOther"
                                                className={inputCls}
                                                value={form.activityTypeOther}
                                                maxLength={60}
                                                placeholder="e.g. Blood donation camp"
                                                onChange={(e) => patch({ activityTypeOther: e.target.value })}
                                            />
                                        </Field>
                                    ) : null}
                                    <Field id="qwDate" label="Activity date" required>
                                        <input id="qwDate" type="date" className={inputCls} value={form.activityDate} max={today} onChange={(e) => patch({ activityDate: e.target.value })} />
                                    </Field>
                                    <Field id="qwStart" label="Starts at" required>
                                        <input id="qwStart" type="time" className={inputCls} value={form.startTime} onChange={(e) => patch({ startTime: e.target.value })} />
                                    </Field>
                                    <Field id="qwEnd" label="Ends at" required>
                                        <input id="qwEnd" type="time" className={inputCls} value={form.endTime} onChange={(e) => patch({ endTime: e.target.value })} />
                                    </Field>
                                    <Field id="qwLocation" label="Location / venue" required full>
                                        <input
                                            id="qwLocation"
                                            className={inputCls}
                                            value={form.location}
                                            maxLength={180}
                                            placeholder="Venue and city, or online platform"
                                            onChange={(e) => patch({ location: e.target.value })}
                                        />
                                    </Field>
                                    <Field id="qwLocationPin" label="Pin on map" optional full>
                                        <div id="qwLocationPin" className="min-w-0 rounded-lg border border-[#d3e3e6] bg-white p-3">
                                            <LocationPicker
                                                initialLocation={pinLatLng(form.locationPin)}
                                                onLocationSelect={(loc) =>
                                                    patch({
                                                        location: form.location.trim() ? form.location : (loc.address ?? "").slice(0, 180),
                                                        locationPin: `${loc.lat},${loc.lng}`,
                                                    })
                                                }
                                            />
                                        </div>
                                        <p className="mt-1.5 text-xs text-[#6b7c86]">
                                            {form.locationPin ? (
                                                <>
                                                    Pinned · GPS {form.locationPin} ·{" "}
                                                    <button type="button" onClick={() => patch({ locationPin: "" })} className="font-semibold text-[#ac3c3c] underline">
                                                        Remove pin
                                                    </button>
                                                </>
                                            ) : (
                                                "Search the venue by name or drop a pin. Helps faculty verify where the work took place; skip for online activities."
                                            )}
                                        </p>
                                    </Field>
                                    <Field id="qwHost" label="Host / organisation" optional>
                                        <input id="qwHost" className={inputCls} value={form.host} maxLength={120} placeholder="If hosted by an organisation" onChange={(e) => patch({ host: e.target.value })} />
                                    </Field>
                                    <Field id="qwSdg" label="SDGs" optional>
                                        <QuickSdgPicker id="qwSdg" goals={formSdgs(form)} onChange={(goals) => patch(formSdgFields(goals))} selectClassName={inputCls} />
                                    </Field>
                                    {form.host.trim() ? (
                                        <Field id="qwHostEmail" label="Host organisation’s email and contact" optional full>
                                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                                <input
                                                    id="qwHostEmail"
                                                    type="email"
                                                    className={inputCls}
                                                    value={form.hostEmail}
                                                    maxLength={120}
                                                    placeholder="Email (optional)"
                                                    onChange={(e) => patch({ hostEmail: e.target.value })}
                                                />
                                                <PhoneConnectivityRow
                                                    phoneCountryKey={hostPhone.phoneCountryKey}
                                                    nationalDigits={hostPhone.national}
                                                    onPhoneCountryKeyChange={(phoneCountryKey) => {
                                                        setHostPhone((h) => ({ ...h, phoneCountryKey }));
                                                        patch({ hostContact: composeInternationalPhone(phoneCountryKey, hostPhone.national) });
                                                    }}
                                                    onNationalDigitsChange={(national) => {
                                                        setHostPhone((h) => ({ ...h, national }));
                                                        patch({ hostContact: composeInternationalPhone(hostPhone.phoneCountryKey, national) });
                                                    }}
                                                    placeholderNational="Contact (optional)"
                                                    rowClassName="flex-nowrap"
                                                    selectClassName="w-[6.5rem] max-w-none rounded-lg border border-[#d3e3e6] bg-white py-2.5 text-[13px] font-normal text-[#16313d] focus:border-[#0e7d74] sm:w-[6.5rem] sm:max-w-none"
                                                    inputClassName="min-w-0 basis-0 rounded-lg border border-[#d3e3e6] bg-white py-2.5 text-[13px] font-normal text-[#16313d] placeholder:text-[#9aa8b0] focus:border-[#0e7d74] sm:px-3"
                                                />
                                            </div>
                                        </Field>
                                    ) : null}
                                    <Field id="qwPartner" label="Partner organisations" optional full>
                                        {form.partners.length ? (
                                            <ul className="mb-2 space-y-1.5" aria-label="Added partners">
                                                {form.partners.map((p) => (
                                                    <li key={p.name} className="flex items-start gap-2 rounded-lg bg-[#e6f6f4] px-3 py-2 text-xs text-[#0e7d74]">
                                                        <span className="min-w-0 flex-1 break-words">
                                                            <b>{p.name}</b>
                                                            {p.email || p.contact ? (
                                                                <span className="block text-[#4d6b70]">
                                                                    {[p.email, p.contact ? formatInternationalPhoneDisplay(p.contact) : ""].filter(Boolean).join(" · ")}
                                                                </span>
                                                            ) : null}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            aria-label={`Remove ${p.name}`}
                                                            onClick={() => patch({ partners: form.partners.filter((x) => x.name !== p.name) })}
                                                            className="font-semibold text-[#6b7c86] hover:text-[#ac3c3c]"
                                                        >
                                                            Remove
                                                        </button>
                                                    </li>
                                                ))}
                                            </ul>
                                        ) : null}
                                        {form.partners.length < QUICK_WORK_MAX_PARTNERS ? (
                                            <div className="rounded-[10px] border border-dashed border-[#a8d3cd] bg-[#f8fbfc] p-3">
                                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                                    <input
                                                        id="qwPartner"
                                                        aria-label="Organisation name"
                                                        className={`${inputCls} sm:col-span-2`}
                                                        value={partnerDraft.name}
                                                        maxLength={120}
                                                        placeholder="Organisation name, e.g. Edhi Foundation"
                                                        onChange={(e) => setPartnerDraft((d) => ({ ...d, name: e.target.value }))}
                                                    />
                                                    <input
                                                        type="email"
                                                        aria-label="Organisation email (optional)"
                                                        className={inputCls}
                                                        value={partnerDraft.email}
                                                        maxLength={120}
                                                        placeholder="Email (optional)"
                                                        onChange={(e) => setPartnerDraft((d) => ({ ...d, email: e.target.value }))}
                                                    />
                                                    <PhoneConnectivityRow
                                                        phoneCountryKey={partnerDraft.phoneCountryKey}
                                                        nationalDigits={partnerDraft.phoneNational}
                                                        onPhoneCountryKeyChange={(phoneCountryKey) => setPartnerDraft((d) => ({ ...d, phoneCountryKey }))}
                                                        onNationalDigitsChange={(phoneNational) => setPartnerDraft((d) => ({ ...d, phoneNational }))}
                                                        placeholderNational="Contact (optional)"
                                                        rowClassName="flex-nowrap"
                                                        selectClassName="w-[6.5rem] max-w-none rounded-lg border border-[#d3e3e6] bg-white py-2.5 text-[13px] font-normal text-[#16313d] focus:border-[#0e7d74] sm:w-[6.5rem] sm:max-w-none"
                                                        inputClassName="min-w-0 basis-0 rounded-lg border border-[#d3e3e6] bg-white py-2.5 text-[13px] font-normal text-[#16313d] placeholder:text-[#9aa8b0] focus:border-[#0e7d74] sm:px-3"
                                                    />
                                                </div>
                                                <button type="button" onClick={addPartner} disabled={!partnerDraft.name.trim()} className={`${btnCls} mt-2.5 w-full sm:w-auto`}>
                                                    + Add partner
                                                </button>
                                            </div>
                                        ) : null}
                                        <p className="mt-1.5 text-xs text-[#6b7c86]">
                                            Organisations you worked with on this activity. Add as many as apply (up to {QUICK_WORK_MAX_PARTNERS}).
                                        </p>
                                    </Field>
                                </div>
                                <p className="mt-3 text-xs text-[#6b7c86]">Enter the actual date and times of work already completed, in Pakistan time (PKT).</p>
                            </>
                        ) : null}

                        {step === 3 ? (
                            <>
                                <StepHead title="Record each person’s time" n={3} intro="Mark who attended, then enter their actual times. Absentees receive zero hours." />
                                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                                    <div className="text-xs text-[#6b7c86]">
                                        {shortDate(form.activityDate)} · {form.startTime || "—"}–{form.endTime || "—"}
                                        <br />
                                        {form.location || "Set the venue in Activity details"}
                                    </div>
                                    <button type="button" onClick={applyEventTimes} className={`${btnCls} px-3 py-2 text-xs`}>
                                        Use event times for all
                                    </button>
                                </div>
                                <p className="mb-2 text-[11px] text-[#6b7c86] sm:hidden">Swipe the attendance table to see all fields →</p>
                                <div className="overflow-x-auto">
                                    <table className="w-full min-w-[520px] border-collapse">
                                        <thead>
                                            <tr className="bg-[#f4f8f9] text-left text-[11px] tracking-[0.5px] text-[#6b7c86]">
                                                <th className="px-2 py-2.5 font-semibold">Participant</th>
                                                <th className="px-2 py-2.5 font-semibold">Present</th>
                                                <th className="px-2 py-2.5 font-semibold">Arrival</th>
                                                <th className="px-2 py-2.5 font-semibold">Departure</th>
                                                <th className="px-2 py-2.5 font-semibold">
                                                    Break
                                                    <br />
                                                    (min)
                                                </th>
                                                <th className="px-2 py-2.5 font-semibold">Hours</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {attending.map((p) => {
                                                const a = attendanceFor(form, p.email);
                                                return (
                                                    <tr key={p.email} className="border-b border-[#dcebee] text-xs">
                                                        <td className="min-w-[100px] px-2 py-3 font-semibold">
                                                            {p.name || p.email}
                                                            <small className="block text-[11px] font-normal text-[#6b7c86]">
                                                                {p.isLead ? "Activity lead" : p.joinStatus === "joined" ? "Joined" : "Join confirmation needed"}
                                                            </small>
                                                        </td>
                                                        <td className="px-2 py-3">
                                                            <input
                                                                type="checkbox"
                                                                className="h-[17px] w-[17px] accent-[#0e7d74]"
                                                                aria-label={`${p.name || p.email} attended`}
                                                                checked={a.present}
                                                                onChange={(e) => setAttendance(p.email, { present: e.target.checked })}
                                                            />
                                                        </td>
                                                        <td className="px-2 py-3">
                                                            <input
                                                                type="time"
                                                                aria-label={`${p.name || p.email} arrival`}
                                                                className={`${inputCls} max-w-[110px] px-1.5 py-1.5 text-xs`}
                                                                value={a.startTime}
                                                                disabled={!a.present}
                                                                onChange={(e) => setAttendance(p.email, { startTime: e.target.value })}
                                                            />
                                                        </td>
                                                        <td className="px-2 py-3">
                                                            <input
                                                                type="time"
                                                                aria-label={`${p.name || p.email} departure`}
                                                                className={`${inputCls} max-w-[110px] px-1.5 py-1.5 text-xs`}
                                                                value={a.endTime}
                                                                disabled={!a.present}
                                                                onChange={(e) => setAttendance(p.email, { endTime: e.target.value })}
                                                            />
                                                        </td>
                                                        <td className="px-2 py-3">
                                                            <input
                                                                type="number"
                                                                min={0}
                                                                max={QUICK_WORK_MAX_BREAK_MINUTES}
                                                                step={1}
                                                                aria-label={`${p.name || p.email} break minutes`}
                                                                className={`${inputCls} max-w-[64px] px-2 py-1.5 text-xs`}
                                                                value={a.breakMinutes}
                                                                disabled={!a.present}
                                                                onChange={(e) => setAttendance(p.email, { breakMinutes: e.target.value })}
                                                            />
                                                        </td>
                                                        <td className="whitespace-nowrap px-2 py-3 font-bold text-[#0e7d74]">{formatHours(attendanceMinutes(a))} h</td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                                <p className="mt-3 text-xs text-[#6b7c86]">
                                    Record actual service time, excluding breaks. Up to {formatHours(QUICK_WORK_MAX_DAILY_MINUTES)} hours per student per day;
                                    the same time cannot be claimed twice, including time logged in a structured project.
                                </p>
                                {form.teammates.some((t) => t.joinStatus === "awaiting_signup") ? (
                                    <p className="mt-2 rounded-md bg-[#fff6e5] px-3 py-2 text-xs text-[#79571c]">
                                        Teammates who have not signed up on CIEL yet are not in this table: no hours can be recorded for them. You can still submit.
                                    </p>
                                ) : null}
                            </>
                        ) : null}

                        {step === 4 ? (
                            <>
                                <StepHead title="A few words. A little evidence." n={4} intro="Describe what happened and attach at least one supporting photo or PDF." />
                                <label htmlFor="qwSummary" className="mb-1.5 block text-xs font-semibold">
                                    What did you do? <span className="text-[#0e7d74]">*</span>
                                </label>
                                <textarea
                                    id="qwSummary"
                                    className={`${inputCls} min-h-[84px] resize-y`}
                                    maxLength={QUICK_WORK_SUMMARY_MAX}
                                    placeholder="e.g. We ran a one-hour Pinktober awareness desk, shared information leaflets and guided visitors to the health team."
                                    value={form.summary}
                                    onChange={(e) => patch({ summary: e.target.value })}
                                />
                                <div className="mt-1 text-right text-[11px] text-[#6b7c86]">
                                    {form.summary.length} / {QUICK_WORK_SUMMARY_MAX} characters · 2–3 sentences are enough
                                </div>
                                <div className="my-4 grid grid-cols-1 gap-x-4 gap-y-3.5 sm:grid-cols-2">
                                    <Field id="qwTarget" label="Target people to reach" optional>
                                        <input
                                            id="qwTarget"
                                            type="number"
                                            min={1}
                                            max={QUICK_WORK_MAX_PEOPLE}
                                            step={1}
                                            className={inputCls}
                                            placeholder="e.g. 40"
                                            value={form.peopleTarget ?? ""}
                                            onChange={(e) => patch({ peopleTarget: e.target.value })}
                                        />
                                    </Field>
                                    <Field id="qwReach" label="People reached" optional>
                                        <input
                                            id="qwReach"
                                            type="number"
                                            min={0}
                                            max={QUICK_WORK_MAX_PEOPLE}
                                            step={1}
                                            className={inputCls}
                                            placeholder="e.g. 30"
                                            value={form.peopleReached}
                                            onChange={(e) => patch({ peopleReached: e.target.value })}
                                        />
                                    </Field>
                                    <Field id="qwVisibility" label="Evidence visibility">
                                        <select id="qwVisibility" className={inputCls} value={form.visibility} onChange={(e) => patch({ visibility: e.target.value })}>
                                            {QUICK_WORK_VISIBILITY.map((v) => (
                                                <option key={v}>{v}</option>
                                            ))}
                                        </select>
                                    </Field>
                                </div>
                                <label
                                    htmlFor="qwFiles"
                                    className="mb-2 block cursor-pointer rounded-xl border-[1.5px] border-dashed border-[#a8d3cd] bg-[#f8fbfc] p-5 text-center"
                                >
                                    <PhotoIcon className="mx-auto mb-1.5 h-7 w-7 text-[#0e7d74]" />
                                    <b className="block text-[13px]">Add activity photos or supporting documents</b>
                                    <span className="mt-1 block text-xs text-[#6b7c86]">
                                        {QUICK_WORK_EVIDENCE_HINT} · up to {QUICK_WORK_MAX_EVIDENCE} files · {MAX_EVIDENCE_MB} MB each
                                    </span>
                                    <input
                                        id="qwFiles"
                                        type="file"
                                        multiple
                                        accept={QUICK_WORK_EVIDENCE_ACCEPT}
                                        disabled={uploading > 0 || form.evidence.length >= QUICK_WORK_MAX_EVIDENCE}
                                        className="mx-auto mt-3 block max-w-[240px] text-xs"
                                        onChange={(e) => {
                                            const files = Array.from(e.target.files ?? []);
                                            e.target.value = "";
                                            if (files.length) void addFiles(files);
                                        }}
                                    />
                                    {uploading > 0 ? (
                                        <span className="mt-2 inline-flex items-center gap-1.5 text-xs text-[#0e7d74]">
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Uploading…
                                        </span>
                                    ) : null}
                                </label>
                                <p className="text-xs text-[#6b7c86]">Choose images that show the activity and participation. Add a short caption.</p>
                                {form.evidence.length ? (
                                    <div className="my-4 grid grid-cols-1 gap-3 min-[481px]:grid-cols-2">
                                        {form.evidence.map((ev) => (
                                            <EvidenceTile key={evidenceFileKey(ev.url)} item={ev}>
                                                <label className="sr-only" htmlFor={`cap-${evidenceFileKey(ev.url)}`}>
                                                    Evidence caption
                                                </label>
                                                <input
                                                    id={`cap-${evidenceFileKey(ev.url)}`}
                                                    className={`${inputCls} my-1.5 px-2 py-1.5 text-xs`}
                                                    maxLength={160}
                                                    placeholder="What does this evidence show?"
                                                    value={ev.caption}
                                                    onChange={(e) =>
                                                        patch({ evidence: form.evidence.map((x) => (x.url === ev.url ? { ...x, caption: e.target.value } : x)) })
                                                    }
                                                />
                                                <button
                                                    type="button"
                                                    className="p-0.5 text-[11px] text-[#ac3c3c]"
                                                    onClick={() => patch({ evidence: form.evidence.filter((x) => x.url !== ev.url) })}
                                                >
                                                    Remove
                                                </button>
                                            </EvidenceTile>
                                        ))}
                                    </div>
                                ) : null}
                                <label className="my-3 flex items-start gap-2.5 text-xs">
                                    <input type="checkbox" className="mt-0.5 h-[17px] w-[17px] flex-none accent-[#0e7d74]" checked={form.consent} onChange={(e) => patch({ consent: e.target.checked })} />
                                    <span>I have permission to share this evidence and have protected participants’ privacy.</span>
                                </label>
                                <label className="my-3 flex items-start gap-2.5 text-xs">
                                    <input type="checkbox" className="mt-0.5 h-[17px] w-[17px] flex-none accent-[#0e7d74]" checked={form.honest} onChange={(e) => patch({ honest: e.target.checked })} />
                                    <span>I confirm these attendance entries are accurate and have not been claimed in another service log or academic report.</span>
                                </label>
                            </>
                        ) : null}
                    </div>

                    <footer className="flex flex-col items-start justify-between gap-3 border-t border-[#dcebee] bg-[#f8fbfc] px-4 py-4 sm:flex-row sm:items-center sm:px-7">
                        <span role="status" aria-live="polite" className={`text-xs ${saveError && !saving ? "text-[#ac3c3c]" : "text-[#6b7c86]"}`}>
                            {saving ? (
                                "Saving…"
                            ) : saveError ? (
                                <>
                                    Save failed: {saveError}{" "}
                                    <button type="button" onClick={() => void persist()} className="font-semibold underline">
                                        Try again
                                    </button>
                                </>
                            ) : dirty ? (
                                "Unsaved changes · saving…"
                            ) : (
                                `Saved · ${new Date(log.updatedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`
                            )}
                        </span>
                        <div className="flex w-full gap-2 sm:w-auto">
                            {step > 1 ? (
                                <button type="button" onClick={() => void goTo(step - 1)} disabled={saving} className={`${btnCls} flex-1 sm:flex-none`}>
                                    ← Back
                                </button>
                            ) : null}
                            {editable ? (
                                <button type="button" onClick={() => void saveDraft()} disabled={saving} className={`${btnCls} flex-1 sm:flex-none`}>
                                    Save draft
                                </button>
                            ) : null}
                            {step < 4 ? (
                                <button type="button" onClick={() => void next()} disabled={saving} className={`${primaryCls} flex-1 sm:flex-none`}>
                                    Continue →
                                </button>
                            ) : (
                                <button type="button" onClick={() => void review()} disabled={saving || uploading > 0} className={`${primaryCls} flex-1 sm:flex-none`}>
                                    Review & submit →
                                </button>
                            )}
                        </div>
                    </footer>
                </section>

                <aside className="rounded-2xl border border-[#dcebee] bg-white p-5 lg:sticky lg:top-5">
                    <div className="flex items-start justify-between gap-3">
                        <h3 className="text-[15px] font-semibold">Summary</h3>
                        <QuickWorkStatusPill status={log.status} />
                    </div>
                    <dl className="mt-3 space-y-1.5 text-[13px]">
                        <SummaryRow label="Activity" value={activityLabel(form)} />
                        <SummaryRow label="Date" value={form.activityDate ? shortDate(form.activityDate) : ""} />
                        <SummaryRow label="Time" value={form.startTime && form.endTime ? `${form.startTime}–${form.endTime}` : ""} />
                        <SummaryRow label="Venue" value={form.location} />
                        <SummaryRow label="SDGs" value={formSdgs(form).length ? `SDG ${formSdgs(form).join(", ")}` : ""} />
                        <SummaryRow label="Faculty" value={form.facultyName} />
                    </dl>
                    <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#dcebee] pt-4">
                        <Stat value={String(people.length)} label={people.length === 1 ? "participant" : "participants"} />
                        <Stat value={`${formatHours(myMinutes)} h`} label="your hours" />
                        {people.length > 1 ? <Stat value={`${formatHours(teamMinutes)} h`} label="team person-hours" /> : null}
                        <Stat value={`${form.evidence.length} / ${QUICK_WORK_MAX_EVIDENCE}`} label="evidence files" />
                    </div>
                    <p className="mt-4 text-xs text-[#6b7c86]">Hours count only after faculty approval and CIEL PK final approval.</p>
                </aside>
            </div>

            {preview ? (
                <QuickWorkModal labelledBy="quickPreviewTitle" onClose={() => !submitting && setPreview(false)} wide>
                    <header className="mb-3 flex items-start justify-between gap-5">
                        <div className="min-w-0">
                            <span className="text-xs font-bold uppercase tracking-[1.6px] text-[#0e7d74]">Student pre-submission review</span>
                            <h2 id="quickPreviewTitle" className="mt-1 break-words text-lg font-bold">
                                Check your flashcard before submission
                            </h2>
                            <p className="mt-0.5 text-xs text-[#6b7c86]">Nothing is submitted until you select Submit.</p>
                        </div>
                        <ModalClose onClose={() => !submitting && setPreview(false)} />
                    </header>
                    <QuickImpactReview log={log} />
                    {unconfirmedTeammates(form).length ? (
                        <p className="mt-3 rounded-lg bg-[#fff6e5] px-3.5 py-3 text-xs leading-relaxed text-[#79571c]">
                            <b>
                                {unconfirmedTeammates(form).length === 1
                                    ? "1 teammate has not confirmed yet"
                                    : `${unconfirmedTeammates(form).length} teammates have not confirmed yet`}
                                :
                            </b>{" "}
                            {unconfirmedTeammates(form)
                                .map((t) => t.name || t.email)
                                .join(", ")}
                            . You can still submit. They can confirm until CIEL PK’s final approval; hours are credited only to teammates who confirm.
                        </p>
                    ) : null}
                    <p className="mt-3 text-xs text-[#6b7c86]">
                        {form.evidence.length} evidence {form.evidence.length === 1 ? "file" : "files"} · {form.visibility}. {log.facultyName} reviews the complete record before any hours count.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2.5 border-t border-[#dcebee] pt-4">
                        <button type="button" onClick={() => setPreview(false)} disabled={submitting} className={btnCls}>
                            Back to edit
                        </button>
                        <button type="button" onClick={() => void submit()} disabled={submitting} className={primaryCls}>
                            {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                            Submit service record
                        </button>
                    </div>
                </QuickWorkModal>
            ) : null}

            {confirmSolo ? (
                <QuickWorkModal labelledBy="soloTitle" onClose={() => setConfirmSolo(false)}>
                    <header className="mb-3 flex items-start justify-between gap-5">
                        <h2 id="soloTitle" className="text-lg font-bold">
                            Switch to individual participation?
                        </h2>
                        <ModalClose onClose={() => setConfirmSolo(false)} />
                    </header>
                    <p className="text-[13px] text-[#6b7c86]">This removes teammates and their draft attendance from this activity only.</p>
                    <div className="mt-4 flex flex-wrap gap-2.5 border-t border-[#dcebee] pt-4">
                        <button type="button" onClick={() => setConfirmSolo(false)} className={btnCls}>
                            Keep team
                        </button>
                        <button
                            type="button"
                            className={primaryCls}
                            onClick={() => {
                                setConfirmSolo(false);
                                const nextForm: QuickWorkForm = { ...form, mode: "solo", teammates: [] };
                                setForm(nextForm);
                                void persist(nextForm);
                            }}
                        >
                            Switch to just me
                        </button>
                    </div>
                </QuickWorkModal>
            ) : null}

            {routes.dialogs}
        </div>
    );
}

/** `lat,lng` → map centre, or undefined when no valid pin is stored. */
function pinLatLng(pin: string) {
    const [lat, lng] = pin.split(",").map((s) => parseFloat(s.trim()));
    return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : undefined;
}

/** What CIEL PK knows about the typed faculty email: can this person review and approve the hours? */
function FacultyHint({ check }: { check: { email: string; result: FacultyLookup | null } }) {
    const r = check.result;
    const tone = !r ? "bg-[#f4f8f9] text-[#6b7c86]" : r.registered && r.university ? "bg-[#e6f6f4] text-[#0b6760]" : "bg-[#fff6e5] text-[#79571c]";
    return (
        <p role="status" className={`mt-2.5 rounded-lg px-3 py-2 text-xs leading-relaxed ${tone}`}>
            {!r ? (
                "Checking this email on CIEL PK…"
            ) : !r.registered ? (
                <>
                    <b>No CIEL PK faculty account uses {check.email} yet.</b> Your faculty member must sign up with this exact email before they can
                    review. Check the address with them; you can still save and submit.
                </>
            ) : r.university ? (
                <>
                    <b>✓ {r.name || check.email} is registered on CIEL PK</b> and can approve hours for {r.university}.
                </>
            ) : (
                <>
                    <b>{r.name || check.email} is registered on CIEL PK but not yet linked to a university</b>, so they cannot approve hours yet. Ask
                    them to get their university to authorise them on CIEL PK (or CIEL PK to set it on their profile). You can still submit; the log
                    waits with them until then.
                </>
            )}
        </p>
    );
}

function StepHead({ title, n, intro }: { title: string; n: number; intro: string }) {
    return (
        <>
            <p className="text-xs font-semibold text-[#0e7d74]">
                Step {n} of {STEPS.length}
            </p>
            <h2 className="mb-1 text-lg font-semibold">{title}</h2>
            <p className="mb-5 text-[13px] text-[#6b7c86]">{intro}</p>
        </>
    );
}

function Stat({ value, label }: { value: string; label: string }) {
    return (
        <div>
            <b className="block text-lg font-semibold text-[#0e7d74]">{value}</b>
            <span className="text-xs text-[#6b7c86]">{label}</span>
        </div>
    );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex gap-3">
            <dt className="w-16 flex-none text-[#6b7c86]">{label}</dt>
            <dd className={`min-w-0 break-words ${value ? "" : "text-[#9aa8b0]"}`}>{value || "Not added yet"}</dd>
        </div>
    );
}
