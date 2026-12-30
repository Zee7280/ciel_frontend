"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { findSdgById } from "@/utils/sdgData";
import RichSummaryText from "@/components/ciel/RichSummaryText";
import {
    type CourseProjectEntry,
    type CourseProjectMetric,
    type CourseProjectModuleInclusion,
    COURSEWORK_RIBBON_LEVEL_LABEL,
    courseProjectMetricLine,
    courseworkRibbons,
    normalizeGroupMembers,
    resolveSectionSummaries,
    stripEmoji,
} from "@/utils/courseProjectTypes";
import { courseworkStatusLabel } from "@/utils/courseworkSectionReview";
import {
    courseworkApprovedFiles,
    courseworkHistoryLines,
    courseworkRankTrend,
    courseworkRecordCode,
    courseworkRibbonBadgeClass,
    fileNameFromUrl,
    formatFlashDate,
} from "@/utils/courseworkFlashCard";
import "./coursework-flashcard.css";
import { openSafeUrl } from "@/utils/safeUrl";
import { sdgLinkProps } from "@/components/ciel/sdg/SdgBadge";

/**
 * Coursework portfolio package — one record in three views (Flashcard · Detailed report · Evidence),
 * from the approved CIEL PK Coursework Package design. Print / Save PDF prints all three views.
 */

type Tab = "flashcard" | "report" | "evidence";

export type CourseworkFlashcardViewer = "student" | "faculty" | "admin" | "university";

const STAFF_CRUMB: Record<CourseworkFlashcardViewer, string> = {
    student: "My Paths",
    faculty: "Faculty",
    admin: "CIEL PK Admin",
    university: "University",
};

type EvidenceItem = {
    id: string;
    url: string;
    title: string;
    ext: string;
    isImage: boolean;
    chapter: string;
    claim: string;
    source: string;
    status: string;
};

const NOT_PROVIDED = "Not provided";

const MODULE_LABELS: { key: keyof CourseProjectModuleInclusion; label: string }[] = [
    { key: "aim", label: "Aim & objectives" },
    { key: "act", label: "Activities" },
    { key: "meth", label: "Method / research" },
    { key: "find", label: "Findings" },
    { key: "res", label: "Results & evidence" },
    { key: "lim", label: "Limitations" },
];

function clean(value?: string | null): string {
    return stripEmoji(String(value ?? "")).trim();
}

/** Picked options without emoji, the generic "Other" pick replaced by what the student typed. */
function withOther(list: string[] | null | undefined, other?: string | null): string[] {
    const out = (list || []).map(clean).filter((x) => x && !/^other\b/i.test(x));
    const typed = clean(other);
    if (typed) out.push(typed);
    return out;
}

function textList(list: string[] | null | undefined): string[] {
    return (list || []).map((x) => String(x ?? "").trim()).filter(Boolean);
}

function unitText(m: CourseProjectMetric): string {
    if (m.unit === "Percentage (%)") return "%";
    if (m.unit === "Other") return m.unitOther || "";
    return m.unit || "";
}

function initialsOf(name: string): string {
    return (
        name
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((t) => t[0] || "")
            .join("")
            .toUpperCase() || "S"
    );
}

function openApprovedFile(files: string[]) {
    if (!files.length) {
        toast.message("No files attached (optional)");
        return;
    }
    // Student-supplied link: only http(s) ever opens (never javascript: / data:).
    if (!openSafeUrl(files[0])) toast.error("This file link cannot be opened.");
}

function Missing() {
    return <span className="cwp-muted">{NOT_PROVIDED}</span>;
}

function Text({ value }: { value?: string | null }) {
    const v = String(value ?? "").trim();
    return v ? <>{v}</> : <Missing />;
}

function Chips({ items }: { items: string[] }) {
    if (!items.length) return <Missing />;
    return (
        <div className="cwp-chips">
            {items.map((x, i) => (
                <span key={`${x}-${i}`} className="cwp-pill">
                    {x}
                </span>
            ))}
        </div>
    );
}

function OrderedList({ items }: { items: string[] }) {
    if (!items.length) return <Missing />;
    return (
        <ol>
            {items.map((x, i) => (
                <li key={`${i}-${x.slice(0, 20)}`}>{x}</li>
            ))}
        </ol>
    );
}

function Field({ label, full, children }: { label: string; full?: boolean; children: ReactNode }) {
    return (
        <div className={`cwp-field${full ? " cwp-field--full" : ""}`}>
            <dt>{label}</dt>
            <dd>{children}</dd>
        </div>
    );
}

function SectionSummary({ text }: { text?: string }) {
    return (
        <div className="cwp-summary">
            <span className="cwp-eyebrow">Section summary</span>
            <p>{text?.trim() ? <RichSummaryText text={text} /> : NOT_PROVIDED}</p>
        </div>
    );
}

function DataTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
    return (
        <div className="cwp-table-wrap">
            <table>
                <thead>
                    <tr>
                        {headers.map((h) => (
                            <th key={h}>{h}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, r) => (
                        <tr key={r}>
                            {row.map((v, c) => (
                                <td key={c}>{v?.trim() ? v : NOT_PROVIDED}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function SdgTiles({ goals }: { goals: number[] }) {
    if (!goals.length) return <p className="cwp-muted">No SDG mapping provided.</p>;
    return (
        <div className="cwp-sdg-row">
            {goals.map((n, i) => {
                const sdg = findSdgById(n);
                return (
                    <div key={n} {...(sdg ? sdgLinkProps(sdg.number) : {})} className={`cwp-sdg${sdg ? " cursor-pointer hover:brightness-110" : ""}`} style={{ background: sdg?.color || "#5a7772" }}>
                        <strong>{n}</strong>
                        <span>{sdg?.title || "Unspecified"}</span>
                        <small>{i === 0 ? "PRIMARY" : "SUPPORTING"}</small>
                    </div>
                );
            })}
        </div>
    );
}

function ChapterArt({ gradientId }: { gradientId: string }) {
    const nodes: [number, number][] = [
        [150, 65],
        [224, 108],
        [224, 192],
        [150, 235],
        [76, 192],
        [76, 108],
    ];
    return (
        <svg viewBox="0 0 300 300" role="img" aria-label="Six-chapter coursework record">
            <defs>
                <linearGradient id={gradientId} x2="1" y2="1">
                    <stop stopColor="#b7e1c7" />
                    <stop offset="1" stopColor="#409c8e" />
                </linearGradient>
            </defs>
            <circle cx="150" cy="150" r="119" fill="none" stroke="#a4d5c4" strokeOpacity=".18" />
            <circle cx="150" cy="150" r="99" fill="none" stroke="#a4d5c4" strokeOpacity=".25" strokeDasharray="2 7" />
            <circle cx="150" cy="150" r="75" fill="#063036" stroke="#8fcbba" strokeWidth="1.5" />
            <path d="M150 65L224 108 224 192 150 235 76 192 76 108Z" fill="none" stroke={`url(#${gradientId})`} strokeWidth="1.5" />
            <path
                d="M150 65V150L224 108M150 150L224 192M150 150V235M150 150L76 192M150 150L76 108"
                fill="none"
                stroke="#7ec6b4"
                strokeOpacity=".5"
            />
            {nodes.map(([x, y], i) => (
                <g key={i}>
                    <circle cx={x} cy={y} r="13" fill="#d0e5c7" />
                    <text x={x} y={y + 4} textAnchor="middle" fontSize="11" fill="#0b4944" fontWeight="bold">
                        0{i + 1}
                    </text>
                </g>
            ))}
            <circle cx="150" cy="150" r="43" fill="#0a4144" stroke="#92d3bd" />
            <text x="150" y="147" textAnchor="middle" fontSize="25" fill="#e1f0dc" fontWeight="650">
                06
            </text>
            <text x="150" y="164" textAnchor="middle" fontSize="8" letterSpacing="1.5" fill="#b0d4c8">
                CHAPTERS
            </text>
        </svg>
    );
}

export default function CourseworkFlashCardModal({
    entry,
    onClose,
    viewer = "student",
    studentName: studentNameOverride,
}: {
    entry: CourseProjectEntry;
    onClose: () => void;
    /** Who is reading: the student's own record ("Your name…") or staff (faculty, CIEL PK admin, university) viewing a student's record. */
    viewer?: CourseworkFlashcardViewer;
    /** Account name of the record's owner, when the viewer is not the student (falls back to studentInfo). */
    studentName?: string;
}) {
    const isStaff = viewer !== "student";
    const [mounted, setMounted] = useState(false);
    const [tab, setTab] = useState<Tab>("flashcard");
    const [query, setQuery] = useState("");
    const [preview, setPreview] = useState<EvidenceItem | null>(null);
    const rootRef = useRef<HTMLDivElement>(null);
    const shellRef = useRef<HTMLDivElement>(null);
    const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");

    useEffect(() => setMounted(true), []);

    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = prev;
            document.body.classList.remove("cwp-printing");
        };
    }, []);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== "Escape") return;
            if (preview) setPreview(null);
            else onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose, preview]);

    useEffect(() => {
        if (mounted) shellRef.current?.focus();
    }, [mounted]);

    if (!mounted) return null;

    const si = entry.studentInfo || {};
    const ai = entry.assignmentInfo || {};
    const am = entry.aimsInfo || {};
    const pr = entry.processInfo || {};
    const re = entry.resultsInfo || {};
    const sm = entry.sdgMapping || {};
    const rf = entry.reflectionInfo || {};
    const summaries = resolveSectionSummaries(entry);

    const code = courseworkRecordCode(entry);
    const status = courseworkStatusLabel(entry, isStaff ? "other" : "student");
    const approved = status.tone === "approved";
    const statusText = approved ? "Approved · Faculty verified" : status.label;
    const approvedOn = formatFlashDate(entry.facultyApprovalAt);
    const ribbons = courseworkRibbons(entry);
    const history = courseworkHistoryLines(entry);
    const files = courseworkApprovedFiles(entry);

    const studentName = studentNameOverride?.trim() || si.studentName?.trim() || "Student";
    const your = (label: string, other: string) => (isStaff ? other : label);
    const members = normalizeGroupMembers(si.groupMembers)
        .map((m) => (m.name || "").trim())
        .filter(Boolean);
    const isTeam = !!si.teamMode && !/individual|solo/i.test(si.teamMode);
    const completion = clean(si.teamMode);
    const courseName = [entry.course?.trim(), si.courseCode?.trim()].filter(Boolean).join(" · ");
    const discipline = [si.disciplineName, si.department]
        .map((x) => (x || "").trim())
        .filter(Boolean)
        .join(" · ");
    const teacherWhatsapp = si.teacherWhatsappNumber?.trim() ? `${si.teacherWhatsappCode || ""} ${si.teacherWhatsappNumber}`.trim() : "";
    const courseworkTypes = withOther(si.courseworkTypes?.length ? si.courseworkTypes : si.courseworkType ? [si.courseworkType] : [], si.courseworkTypeOther);

    const formats = withOther(ai.formats?.length ? ai.formats : ai.format ? [ai.format] : [], ai.formatOther);
    const moduleInclusion = entry.moduleInclusion || {};
    const sections = MODULE_LABELS.filter(({ key }) => (key === "res" ? moduleInclusion.res || moduleInclusion.imp : moduleInclusion[key])).map((m) => m.label);

    const objectives = textList(am.objectives);
    const beneficiaries = withOther(am.beneficiaries, am.beneficiariesOther);
    const activities = withOther(pr.activities, pr.activitiesOther);
    const methods = withOther(pr.methods, pr.methodsOther);
    const engaged = withOther(pr.stakeholders, pr.stakeholdersOther);

    const outputs = withOther(re.outputs, re.outputsOther);
    const findings = textList(re.findings);
    const legacyMetric: CourseProjectMetric[] =
        !re.metrics?.length && re.metricName
            ? [{ id: "legacy", name: re.metricName, value: re.metricValue, unit: re.metricUnit, meaning: re.numberRepresents, status: re.evidenceStatus }]
            : [];
    const metrics = [...(re.metrics || []), ...legacyMetric].filter((m) => m.name?.trim());
    const measured = clean(re.measured);
    const limitationRaw = re.limitationType === "Other — describe below" ? re.limitationOther : re.limitationType;
    const limitation = clean(limitationRaw);
    const recommendations = textList(re.recommendations);
    const mainOutput = re.outputDescription?.trim() || outputs.join(", ");
    const mainResult = re.resultsSummary?.trim() || (metrics[0] ? courseProjectMetricLine(metrics[0]) : "") || measured;
    const impact =
        clean(re.measurableImpact) ||
        (metrics.some((m) => m.status === "Actual — measured")
            ? "Measured result reported by the student — real-world impact not independently verified."
            : "Not demonstrated — no measured real-world change reported.");
    const keyLimitation = re.limitationInterpretation?.trim() || [limitation, re.limitationDetail?.trim()].filter(Boolean).join(" — ");

    const sdgEntries = sm.entries || [];
    const sdgGoals = sdgEntries.map((e) => e.goalNumber);
    const sdgRationale = sdgEntries.map((e) => {
        const sdg = findSdgById(e.goalNumber);
        const targets = e.targets?.length ? ` · targets ${e.targets.join(", ")}` : "";
        const how = e.how?.trim() ? ` — ${e.how.trim()}` : "";
        const strength = e.strength ? ` (${clean(e.strength)})` : "";
        return `SDG ${e.goalNumber}${sdg ? ` ${sdg.title}` : ""}${targets}${how}${strength}`;
    });

    const integration = clean(rf.integrationLevel || rf.sdgLinkHonesty);
    const skills = withOther(rf.skills, rf.skillsOther);
    const nextSteps = withOther(rf.nextSteps ? [rf.nextSteps] : [], rf.nextStepsOther);

    const flashMetrics = metrics.filter((m) => String(m.value ?? "").trim()).slice(0, 3);

    const declaredTypes = (entry.evidenceTypes || []).map(clean).filter(Boolean);
    const evidenceStatus = approved ? `Approved with record${approvedOn ? ` · ${approvedOn}` : ""}` : status.label;
    const evidence: EvidenceItem[] = files.map((url, i) => {
        const isAssignment = i === 0 && !!entry.assignmentFileUrl;
        const name = fileNameFromUrl(url, 80);
        const ext = (name.includes(".") ? name.split(".").pop() || "" : "").slice(0, 6).toUpperCase() || "FILE";
        return {
            id: `E-${String(i + 1).padStart(2, "0")}`,
            url,
            title: isAssignment ? "Assignment file" : name,
            ext,
            isImage: /^(PNG|JPE?G|GIF|WEBP|AVIF)$/.test(ext),
            chapter: isAssignment ? "2 · Brief & problem" : "6 · Reflection & evidence",
            claim: isAssignment
                ? "The coursework submission itself — the work this record describes."
                : declaredTypes.length
                  ? `Supporting evidence for this record · student-declared contents: ${declaredTypes.join(", ")}.`
                  : "Supporting evidence attached by the student for this record.",
            source: isTeam ? "Student team upload" : "Student upload",
            status: evidenceStatus,
        };
    });
    const term = query.trim().toLowerCase();
    const shownEvidence = evidence.filter((e) => [e.id, e.title, e.chapter, e.claim, e.ext].join(" ").toLowerCase().includes(term));

    const showTab = (next: Tab) => {
        setTab(next);
        rootRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    };

    const scrollToChapter = (n: number) => {
        document.getElementById(`cwp-${uid}-ch${n}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    const printPackage = () => {
        const done = () => {
            document.body.classList.remove("cwp-printing");
            window.removeEventListener("afterprint", done);
        };
        document.body.classList.add("cwp-printing");
        window.addEventListener("afterprint", done);
        window.print();
    };

    const chapters: { title: string; body: ReactNode }[] = [
        {
            title: "Course & faculty",
            body: (
                <>
                    <dl className="cwp-fields">
                        <Field label={your("Your name", "Student name")}>
                            <Text value={si.studentName || studentNameOverride} />
                        </Field>
                        <Field label="Roll no.">
                            <Text value={si.rollNumber} />
                        </Field>
                        <Field label={your("Your email", "Student email")}>
                            <Text value={si.studentEmail} />
                        </Field>
                        <Field label="Course name">
                            <Text value={courseName} />
                        </Field>
                        <Field label="Programme">
                            <Text value={si.programme} />
                        </Field>
                        <Field label="University">
                            <Text value={si.universityName} />
                        </Field>
                        <Field label="Discipline">
                            <Text value={discipline} />
                        </Field>
                        <Field label="Semester">
                            <Text value={si.semester} />
                        </Field>
                        <Field label="Instructor">
                            <Text value={si.teacherName} />
                        </Field>
                        <Field label="Instructor’s email">
                            <Text value={si.teacherEmail} />
                        </Field>
                        <Field label="Instructor’s WhatsApp (optional)">
                            <Text value={teacherWhatsapp} />
                        </Field>
                        <Field label="How was this coursework completed?">
                            <Text value={completion} />
                        </Field>
                        {isTeam ? (
                            <Field label="Team members" full>
                                <Chips items={members} />
                            </Field>
                        ) : null}
                        <Field label="Type of coursework" full>
                            <Chips items={courseworkTypes} />
                        </Field>
                        <Field label={your("Anything else about you or the course?", "Anything else about the student or the course?")} full>
                            <Text value={si.notes} />
                        </Field>
                    </dl>
                    <SectionSummary text={summaries.course} />
                </>
            ),
        },
        {
            title: "Brief & problem",
            body: (
                <>
                    <dl className="cwp-fields">
                        <Field label="Title of your coursework" full>
                            <Text value={entry.projectTitle} />
                        </Field>
                        <Field label="What format did the work take?" full>
                            <Chips items={formats} />
                        </Field>
                        <Field label="Which sections apply to your work?" full>
                            <Chips items={sections} />
                        </Field>
                        <Field label="What were you asked to do? (one line)" full>
                            <Text value={ai.whatAsked} />
                        </Field>
                        <Field label="What issue, question, need or opportunity did it address?" full>
                            <Text value={ai.realWorldIssue} />
                        </Field>
                        {entry.projectDescription?.trim() ? (
                            <Field label="Project description" full>
                                <Text value={entry.projectDescription} />
                            </Field>
                        ) : null}
                        <Field label="Anything else about the coursework?" full>
                            <Text value={ai.notes} />
                        </Field>
                    </dl>
                    <SectionSummary text={summaries.assignment} />
                </>
            ),
        },
        {
            title: "Aim & method",
            body: (
                <>
                    <h4>A · Aims</h4>
                    <dl className="cwp-fields">
                        <Field label="The overall aim (one line)" full>
                            <Text value={am.aimStatement} />
                        </Field>
                        <Field label="Objectives" full>
                            <OrderedList items={objectives} />
                        </Field>
                        <Field label="Who or what was it intended to benefit, influence or improve?" full>
                            <Chips items={beneficiaries} />
                        </Field>
                        <Field label="Anything else?" full>
                            <Text value={am.notes} />
                        </Field>
                    </dl>
                    <SectionSummary text={summaries.aims} />
                    <h4>B · Process</h4>
                    <dl className="cwp-fields">
                        <Field label="Activities conducted" full>
                            <Chips items={activities} />
                        </Field>
                        <Field label="Research / method used" full>
                            <Chips items={methods} />
                        </Field>
                        <Field label="Scale / scope of the work" full>
                            <Text value={pr.sampleScale} />
                        </Field>
                        <Field label="Who did you engage or work with?" full>
                            <Chips items={engaged} />
                        </Field>
                        <Field label="Anything else about the process?" full>
                            <Text value={pr.notes} />
                        </Field>
                    </dl>
                    <SectionSummary text={summaries.process} />
                </>
            ),
        },
        {
            title: "Results",
            body: (
                <>
                    <div className="cwp-note" style={{ marginTop: 0 }}>
                        Output = what was made · Finding = what was learned · Result = what was measured · Impact = evidenced real-world change.
                    </div>
                    <h4>A · Your output</h4>
                    <dl className="cwp-fields">
                        <Field label="What did you produce?" full>
                            <Chips items={outputs} />
                        </Field>
                        <Field label="Describe the main output in one sentence" full>
                            <Text value={re.outputDescription} />
                        </Field>
                    </dl>
                    <h4>B · What you found</h4>
                    <dl className="cwp-fields">
                        <Field label="Most important findings, conclusions or insights (up to 5)" full>
                            <OrderedList items={findings} />
                        </Field>
                    </dl>
                    <h4>C · Your numbers</h4>
                    <dl className="cwp-fields">
                        <Field label="Did anything countable come out of this work?" full>
                            <Text value={measured} />
                        </Field>
                        <Field label="Quantitative results / supporting evidence" full>
                            {metrics.length ? (
                                <DataTable
                                    headers={["Measure", "Value", "Unit", "Status", "Sample / source"]}
                                    rows={metrics.map((m) => [
                                        m.name || "",
                                        String(m.value ?? ""),
                                        unitText(m),
                                        clean(m.status),
                                        [m.sample, m.source === "Other" ? m.sourceOther : m.source]
                                            .map((x) => (x || "").trim())
                                            .filter(Boolean)
                                            .join(" · "),
                                    ])}
                                />
                            ) : (
                                <Missing />
                            )}
                        </Field>
                    </dl>
                    <h4>D · Limitations</h4>
                    <dl className="cwp-fields">
                        <Field label="Main limitation">
                            <Text value={limitation} />
                        </Field>
                        <Field label="Briefly explain the limitation (optional)">
                            <Text value={re.limitationDetail} />
                        </Field>
                        <Field label="How should this limitation be considered when reading your results?" full>
                            <Text value={re.limitationInterpretation} />
                        </Field>
                    </dl>
                    <h4>E · Recommendations</h4>
                    <dl className="cwp-fields">
                        <Field label="What should happen next? (optional, up to 3)" full>
                            <OrderedList items={recommendations} />
                        </Field>
                        <Field label="Summarise your most important result in 2–3 sentences" full>
                            <Text value={re.resultsSummary} />
                        </Field>
                        <Field label="Anything else about your results?" full>
                            <Text value={re.notes} />
                        </Field>
                        <Field label="Impact claim status" full>
                            {impact}
                        </Field>
                    </dl>
                    <SectionSummary text={summaries.results} />
                </>
            ),
        },
        {
            title: "SDG mapping",
            body: (
                <>
                    <dl className="cwp-fields">
                        <Field label="How did sustainability become part of this coursework?" full>
                            <Text value={clean(sm.origin)} />
                        </Field>
                        <Field label="Which SDGs does this work support? (up to 3)" full>
                            <SdgTiles goals={sdgGoals} />
                        </Field>
                        <Field label="SDG connection / rationale" full>
                            <OrderedList items={sdgRationale} />
                        </Field>
                        <Field label="Anything else about the SDG link?" full>
                            <Text value={sm.notes} />
                        </Field>
                        <Field label="Not applicable — assignment has no genuine SDG link" full>
                            {sm.notApplicable ? "Selected" : "Not selected"}
                        </Field>
                    </dl>
                    <SectionSummary text={summaries.sdg} />
                </>
            ),
        },
        {
            title: "Reflection & evidence",
            body: (
                <>
                    <h4>A · Reflection</h4>
                    <dl className="cwp-fields">
                        <Field label="What did this work teach you?" full>
                            <Text value={rf.lessonLearned} />
                        </Field>
                        <Field label="How strongly was sustainability connected to the actual work?" full>
                            <Text value={integration} />
                        </Field>
                        <Field label="Skills you developed" full>
                            <Chips items={skills} />
                        </Field>
                        <Field label="What could happen next with this work?" full>
                            <Chips items={nextSteps} />
                        </Field>
                        <Field label="Optional — one line on what’s next" full>
                            <Text value={rf.whatsNext} />
                        </Field>
                        <Field label="One line you’d tell next semester’s class" full>
                            <Text value={rf.adviceNextSemester} />
                        </Field>
                        <Field label="Anything else you’d like to reflect on?" full>
                            <Text value={rf.notes} />
                        </Field>
                        {entry.addedNote?.trim() ? (
                            <Field label="Student added" full>
                                <Text value={entry.addedNote} />
                            </Field>
                        ) : null}
                    </dl>
                    <SectionSummary text={summaries.reflection} />
                    <h4>B · Evidence register</h4>
                    <dl className="cwp-fields">
                        <Field label="Supporting artifacts" full>
                            {evidence.length ? (
                                <DataTable headers={["ID", "Title", "Linked chapter", "Status"]} rows={evidence.map((e) => [e.id, e.title, e.chapter, e.status])} />
                            ) : (
                                <span className="cwp-muted">No evidence attached (optional)</span>
                            )}
                        </Field>
                        <Field label="Record history" full>
                            <OrderedList items={history} />
                        </Field>
                    </dl>
                    <p className="cwp-muted">See the Evidence tab for each file and the purpose it supports.</p>
                </>
            ),
        },
    ];

    const ladder: [string, string][] = [
        ["Output", mainOutput],
        ["Finding", findings[0] || ""],
        ["Measured result", mainResult],
        ["Impact", impact],
    ];

    const tabs: [Tab, string, string, string | null][] = [
        ["flashcard", "01", "Flashcard", null],
        ["report", "02", "Detailed report", "6 chapters"],
        ["evidence", "03", "Evidence", String(evidence.length)],
    ];

    return createPortal(
        <div
            ref={rootRef}
            className="cwp-root"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`cwp-${uid}-title`}
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div ref={shellRef} className="cwp-shell" tabIndex={-1} style={{ outline: "none" }}>
                <header className="cwp-mast">
                    <div className="cwp-brand">
                        <div className="cwp-brand-mark" aria-hidden="true">
                            C
                        </div>
                        <div>
                            <strong>CIEL PK</strong>
                            <small>Community Impact Education Lab Pakistan</small>
                        </div>
                    </div>
                    <div className="cwp-actions">
                        <button type="button" className="cwp-btn" onClick={() => openApprovedFile(files)}>
                            Download approved file
                        </button>
                        <button type="button" className="cwp-btn cwp-btn--primary" onClick={printPackage}>
                            Print / save PDF
                        </button>
                        <button type="button" className="cwp-btn" onClick={onClose} aria-label="Close">
                            ✕
                        </button>
                    </div>
                </header>

                <div className="cwp-crumb">
                    {isStaff ? `${STAFF_CRUMB[viewer]} / Coursework / ${studentName} / Portfolio package` : "My Paths / Coursework / Portfolio package"}
                </div>
                <div className="cwp-intro">
                    <div>
                        <h1>Coursework portfolio</h1>
                        <p>Academic work, sustainability connections and supporting evidence in one record.</p>
                    </div>
                    <div className={`cwp-status${approved ? " cwp-status--approved" : ""}`}>{statusText.toUpperCase()}</div>
                </div>

                <nav className="cwp-tabs" role="tablist" aria-label="Package views">
                    {tabs.map(([key, num, label, extra]) => (
                        <button
                            key={key}
                            type="button"
                            role="tab"
                            aria-selected={tab === key}
                            aria-controls={`cwp-${uid}-${key}`}
                            className={`cwp-tab${tab === key ? " cwp-tab--active" : ""}`}
                            onClick={() => showTab(key)}
                        >
                            {num}&nbsp;&nbsp; {label}
                            {extra ? <span>{extra}</span> : null}
                        </button>
                    ))}
                </nav>

                {/* 01 · Flashcard */}
                <section className="cwp-panel" id={`cwp-${uid}-flashcard`} role="tabpanel" hidden={tab !== "flashcard"}>
                    <article className="cwp-flash">
                        <div className="cwp-flash-top">
                            <div>
                                <span className="cwp-eyebrow">Academic portfolio / {code}</span>
                                <div className="cwp-flash-meta">
                                    <span className="cwp-pill">{courseName || NOT_PROVIDED}</span>
                                    <span className="cwp-pill">{completion || NOT_PROVIDED}</span>
                                    <span className="cwp-pill">{statusText}</span>
                                </div>
                                <h2 id={`cwp-${uid}-title`}>{entry.projectTitle?.trim() || "Untitled coursework"}</h2>
                                <p className="cwp-desc">{am.aimStatement?.trim() || NOT_PROVIDED}</p>
                                <div className="cwp-identity">
                                    <div className="cwp-avatar" aria-hidden="true">
                                        {initialsOf(studentName)}
                                    </div>
                                    <div>
                                        <strong>
                                            {studentName}
                                            {isTeam && members.length ? ` + ${members.length} teammate${members.length === 1 ? "" : "s"}` : ""}
                                        </strong>
                                        {si.programme?.trim() || NOT_PROVIDED} · {si.semester?.trim() || NOT_PROVIDED}
                                    </div>
                                    <span aria-hidden="true"> / </span>
                                    <div>
                                        {si.universityName?.trim() || NOT_PROVIDED}
                                        <br />
                                        {discipline || NOT_PROVIDED}
                                    </div>
                                </div>
                            </div>
                            <div className="cwp-art">
                                <ChapterArt gradientId={`cwp-g-${uid}`} />
                                <div className="cwp-art-note">Coursework · Evidence · Learning</div>
                            </div>
                        </div>
                        <div className="cwp-flash-bottom">
                            {flashMetrics.length ? (
                                flashMetrics.map((m, i) => {
                                    const unit = unitText(m);
                                    const pct = unit === "%";
                                    const sub = [pct ? "" : unit, clean(m.status).split(" — ")[0], m.sample?.trim()].filter(Boolean).join(" · ");
                                    return (
                                        <div key={m.id || i} className="cwp-metric">
                                            <strong>
                                                {String(m.value).trim()}
                                                {pct ? "%" : ""}
                                            </strong>
                                            <span>{m.name}</span>
                                            {sub ? <small>{sub}</small> : null}
                                        </div>
                                    );
                                })
                            ) : (
                                <div className="cwp-metric cwp-metric--full">
                                    <strong>Qualitative</strong>
                                    <span>{measured || "No quantitative results provided"}</span>
                                </div>
                            )}
                        </div>
                    </article>

                    <article className="cwp-card cwp-verify">
                        <span className="cwp-verify-icon" aria-hidden="true">
                            {approved ? "✓" : "…"}
                        </span>
                        <div className="cwp-verify-body">
                            <span className="cwp-eyebrow">Faculty verification</span>
                            {approved ? (
                                <>
                                    <p>
                                        <b>
                                            Approved by {si.teacherName?.trim() || "faculty"}
                                            {approvedOn ? ` on ${approvedOn}` : ""}.
                                        </b>
                                        {entry.facultyApprovalNote?.trim() ? ` “${entry.facultyApprovalNote.trim()}”` : ""}
                                    </p>
                                    <p className="cwp-muted">
                                        Published to: Student → My Coursework Impact · Faculty → Approved Coursework · University → Coursework Impact Wall · CIEL PK →
                                        Approved Coursework
                                    </p>
                                    {ribbons.length ? (
                                        <div className="cwp-badges">
                                            {ribbons.map(({ level, ribbon }) => {
                                                const kind = courseworkRibbonBadgeClass(level);
                                                const trend = courseworkRankTrend(ribbon);
                                                return (
                                                    <span
                                                        key={level}
                                                        title={COURSEWORK_RIBBON_LEVEL_LABEL[level]}
                                                        className={`cwp-badge${kind === "uni" ? " cwp-badge--uni" : kind === "live" ? " cwp-badge--live" : ""}`}
                                                    >
                                                        <span>
                                                            {ribbon.badgeLevel || "Ranked"} #{ribbon.rank} of {ribbon.of}
                                                            {trend ? <b className={`cwp-trend--${trend.kind.toLowerCase()}`}> {trend.symbol}</b> : null}
                                                        </span>
                                                        <small>
                                                            {ribbon.scope}
                                                            {ribbon.at ? ` · ${formatFlashDate(ribbon.at)}` : ""}
                                                        </small>
                                                    </span>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <p className="cwp-muted">
                                            No ranking badge yet — badges arrive when {isStaff ? "faculty" : "your faculty"} or university publish a final
                                            ranking, and CIEL PK&apos;s live rank updates continuously.
                                        </p>
                                    )}
                                </>
                            ) : (
                                <p>
                                    <b>{status.label}.</b> This record is not yet an approved coursework credential.
                                </p>
                            )}
                        </div>
                    </article>

                    <div className="cwp-subgrid">
                        <article className="cwp-card">
                            <span className="cwp-eyebrow">01 / Results at a glance</span>
                            <h3>From academic work to evidence</h3>
                            <div className="cwp-ladder">
                                {ladder.map(([label, value], i) => (
                                    <div key={label} className={`cwp-step${i === 3 ? " cwp-step--last" : ""}`}>
                                        <span className="cwp-stepnum">0{i + 1}</span>
                                        <div>
                                            <b>{label}</b>
                                            <p>{value || NOT_PROVIDED}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </article>

                        <article className="cwp-card">
                            <span className="cwp-eyebrow">02 / Sustainability connection</span>
                            <h3>Global goals, local learning</h3>
                            <SdgTiles goals={sdgGoals} />
                            <p>
                                {sm.notApplicable ? (
                                    "No genuine SDG connection reported."
                                ) : summaries.sdg?.trim() ? (
                                    <RichSummaryText text={summaries.sdg} />
                                ) : (
                                    NOT_PROVIDED
                                )}
                            </p>
                            <div className="cwp-note">{integration || "Sustainability integration not stated"} · SDG alignment is not a verified SDG outcome.</div>
                            <h3 style={{ marginTop: 20 }}>Skills developed</h3>
                            <Chips items={skills} />
                        </article>

                        <article className="cwp-card">
                            <span className="cwp-eyebrow">03 / Academic approach</span>
                            <h3>How the work was conducted</h3>
                            <Chips items={methods} />
                            <p className="cwp-muted" style={{ marginTop: 12 }}>
                                {pr.sampleScale?.trim() || NOT_PROVIDED}
                            </p>
                            <p>{summaries.process?.trim() ? <RichSummaryText text={summaries.process} /> : NOT_PROVIDED}</p>
                        </article>

                        <article className="cwp-card">
                            <span className="cwp-eyebrow">04 / Forward pathway</span>
                            <h3>What happens next</h3>
                            <Chips items={nextSteps} />
                            <p style={{ marginTop: 12 }}>{rf.whatsNext?.trim() || NOT_PROVIDED}</p>
                            <div className="cwp-muted">
                                {evidence.length} supporting artifact{evidence.length === 1 ? "" : "s"} in this package · {statusText}
                            </div>
                        </article>

                        <article className="cwp-card cwp-wide">
                            <span className="cwp-eyebrow">Academic context</span>
                            <dl className="cwp-fields">
                                <Field label="Coursework format">
                                    <Chips items={formats} />
                                </Field>
                                <Field label="Instructor">
                                    <Text value={si.teacherName} />
                                </Field>
                                <Field label="Intended beneficiaries">
                                    <Chips items={beneficiaries} />
                                </Field>
                                <Field label="Key limitation">
                                    <Text value={keyLimitation} />
                                </Field>
                            </dl>
                            <div className="cwp-actions cwp-noprint" style={{ justifyContent: "flex-start", marginTop: 13 }}>
                                <button type="button" className="cwp-btn cwp-btn--primary" onClick={() => showTab("report")}>
                                    Explore full report
                                </button>
                                <button type="button" className="cwp-btn" onClick={() => showTab("evidence")}>
                                    View evidence
                                </button>
                            </div>
                        </article>
                    </div>
                </section>

                {/* 02 · Detailed report */}
                <section className="cwp-panel cwp-panel--report" id={`cwp-${uid}-report`} role="tabpanel" hidden={tab !== "report"}>
                    <div className="cwp-section-title">
                        <div>
                            <h2>Detailed coursework report</h2>
                            <p>Complete chapter-by-chapter record · student-reported information</p>
                        </div>
                    </div>
                    <div className="cwp-report">
                        <aside className="cwp-contents cwp-card">
                            <span className="cwp-eyebrow">Report chapters</span>
                            {chapters.map((ch, i) => (
                                <button key={ch.title} type="button" onClick={() => scrollToChapter(i + 1)}>
                                    <b>0{i + 1}</b>
                                    {ch.title}
                                </button>
                            ))}
                        </aside>
                        <div>
                            <div className="cwp-note" style={{ margin: "0 0 15px" }}>
                                Student and instructor contacts appear in this detailed record only — share printed copies with care.
                            </div>
                            {chapters.map((ch, i) => (
                                <article key={ch.title} className="cwp-chapter cwp-card" id={`cwp-${uid}-ch${i + 1}`}>
                                    <header className="cwp-chapter-head">
                                        <div className="cwp-chapter-num">0{i + 1}</div>
                                        <div>
                                            <span className="cwp-eyebrow">Chapter {i + 1} of 6</span>
                                            <h3>{ch.title}</h3>
                                        </div>
                                    </header>
                                    <div className="cwp-chapter-body">{ch.body}</div>
                                </article>
                            ))}
                        </div>
                    </div>
                </section>

                {/* 03 · Evidence */}
                <section className="cwp-panel cwp-panel--evidence" id={`cwp-${uid}-evidence`} role="tabpanel" hidden={tab !== "evidence"}>
                    <div className="cwp-section-title">
                        <div>
                            <h2>Evidence repository</h2>
                            <p>Supporting coursework artifacts, linked to the claims they substantiate.</p>
                        </div>
                    </div>
                    <div className="cwp-note" style={{ margin: "0 0 16px" }}>
                        These are the files attached to this coursework record{approved ? " and approved with it" : ""}. Attaching a file is not proof of community
                        impact.
                    </div>
                    <div className="cwp-evidence-toolbar">
                        <input
                            type="search"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search evidence, chapter or claim…"
                            aria-label="Search evidence"
                        />
                        <button type="button" className="cwp-btn" onClick={() => setQuery("")}>
                            Clear
                        </button>
                        <span className="cwp-muted">
                            {shownEvidence.length} of {evidence.length} artifact(s)
                        </span>
                    </div>
                    <div className="cwp-evidence-grid">
                        {shownEvidence.length ? (
                            shownEvidence.map((e) => (
                                <article key={e.id} className="cwp-card cwp-e-card">
                                    <div className="cwp-e-preview">
                                        {e.isImage ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img src={e.url} alt={e.title} loading="lazy" />
                                        ) : (
                                            <div className="cwp-file-icon">{e.ext}</div>
                                        )}
                                        <span className="cwp-e-tag">{e.id}</span>
                                    </div>
                                    <div className="cwp-e-body">
                                        <span className="cwp-eyebrow">{e.chapter}</span>
                                        <h3>{e.title}</h3>
                                        <p>{e.claim}</p>
                                        <div className="cwp-e-meta">
                                            <span>Source: {e.source}</span>
                                            <span>Review: {e.status}</span>
                                        </div>
                                        <div className="cwp-e-buttons">
                                            {e.isImage ? (
                                                <button type="button" className="cwp-btn cwp-btn--small" onClick={() => setPreview(e)}>
                                                    Preview
                                                </button>
                                            ) : null}
                                            <a href={e.url} target="_blank" rel="noopener noreferrer" className="cwp-btn cwp-btn--small">
                                                Open / download ↗
                                            </a>
                                        </div>
                                    </div>
                                </article>
                            ))
                        ) : (
                            <div className="cwp-empty cwp-wide">{evidence.length ? "No matching evidence artifacts." : "No files attached (optional)."}</div>
                        )}
                    </div>
                    <div className="cwp-card" style={{ marginTop: 20 }}>
                        <span className="cwp-eyebrow">Evidence traceability</span>
                        <h3>Claims and supporting artifacts</h3>
                        {evidence.length ? (
                            <DataTable
                                headers={["Evidence ID", "Linked chapter", "Claim / purpose", "Review status"]}
                                rows={evidence.map((e) => [e.id, e.chapter, e.claim, e.status])}
                            />
                        ) : (
                            <p className="cwp-muted">No evidence attached (optional).</p>
                        )}
                    </div>
                </section>

                <footer className="cwp-footer">
                    <span>CIEL PK · Coursework record · {code}</span>
                    <span>Academic outputs ≠ demonstrated community impact · cielpk.com</span>
                </footer>
            </div>

            {preview ? (
                <div
                    className="cwp-lightbox"
                    role="dialog"
                    aria-modal="true"
                    aria-label={`Preview: ${preview.title}`}
                    onClick={(e) => {
                        if (e.target === e.currentTarget) setPreview(null);
                    }}
                >
                    <div className="cwp-lightbox-panel">
                        <div className="cwp-section-title">
                            <h2>{preview.title}</h2>
                            <button type="button" className="cwp-btn cwp-btn--small" onClick={() => setPreview(null)}>
                                Close
                            </button>
                        </div>
                        <div className="cwp-lightbox-content">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={preview.url} alt={preview.title} />
                        </div>
                    </div>
                </div>
            ) : null}
        </div>,
        document.body,
    );
}
