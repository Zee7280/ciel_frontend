"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReportData } from "../context/ReportContext";
import ImpactPackageCertificate from "./ImpactPackageCertificate";
import { ImpactAnalysisPanel } from "./ImpactAnalysisPanel";
import { downloadExhibitionFlashcard, printExhibitionFlashcard } from "../utils/flashcardExport";
import {
    IMPACT_PACKAGE_TAB_EVENT,
    IMPACT_PACKAGE_TABS,
    IMPACT_PACKAGE_TABS_WITH_ANALYSIS,
    clampImpactPackageTab,
    isImpactPackageTab,
    tabFromPackageQuery,
    type ImpactPackageTab,
} from "./impactPackageTabs";
import {
    buildImpactPackageModel,
    impactPackageAccessText,
    impactPackageCanDownload,
    impactPackageCanViewEvidence,
    impactPackageLockLine,
    shouldShowImpactPackageAnalysis,
    shouldShowImpactPackageCertificate,
    shouldShowImpactPackageDetailedReport,
    type ImpactPackageAudience,
    type ImpactPackageEvidenceFile,
} from "./buildImpactPackageModel";
import OpenPackageViewerButton from "./OpenPackageViewerButton";
import { readImpactPackagePacketIntegrity } from "./impactPackagePacket";
import { toast } from "sonner";
import { authenticatedFetch } from "@/utils/api";
import { PackageDetailedReportV9, PackageFlashcardV9 } from "./v9/StudentImpactPackageV9";
import "./impact-package.css";
import { openSafeUrl } from "@/utils/safeUrl";

/** Where an evidence file was attached (report data section) → the label the student saw in the wizard. */
const EVIDENCE_SECTION_LABELS: Record<string, string> = {
    section1: "Participation · sessions",
    section2: "Project context",
    section3: "SDG mapping",
    section4: "Activities & outputs",
    section5: "Outcomes",
    section6: "Resources",
    section7: "Partnerships",
    section8: "Evidence",
    section9: "Reflection",
    section10: "Sustainability",
    report: "Report attachments",
    package: "Added to package",
};

const TAB_LABEL: Record<ImpactPackageTab, { num: string; label: string; crumb: string }> = {
    flash: { num: "01", label: "Impact flashcard", crumb: "01 / Impact flashcard" },
    report: { num: "02", label: "Detailed report", crumb: "02 / Complete detailed report" },
    evidence: { num: "03", label: "Evidence gallery", crumb: "03 / Evidence gallery" },
    analysis: { num: "04", label: "Analysis report", crumb: "04 / Analysis report" },
    certificate: { num: "05", label: "Certificate", crumb: "05 / Certificate" },
};

function Icon({ name }: { name: "file" | "image" | "lock" | "download" | "arrow" | "video" | "audio" | "archive" | "eye" | "print" }) {
    const paths: Record<string, string> = {
        file: 'M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6 M9 16h6',
        image: 'M3 4h18v16H3z M16 9a2 2 0 1 1-4 0 2 2 0 0 1 4 0 M3 17l6-6 5 5 3-3 4 4',
        lock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
        download: 'M12 3v12 m-5-5 5 5 5-5 M5 16v5h14v-5',
        arrow: 'M4 12h16 m-6-6 6 6-6 6',
        video: 'M3 5h18v14H3z M10 9l5 3-5 3z',
        audio: 'M9 18V6l10-2v12 M9 8l10-2 M6 18a3 3 0 1 1 0-.01 M16 16a3 3 0 1 1 0-.01',
        archive: 'M4 3h16v18H4z M11 3v12 M9 15h4v3H9z',
        eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12 M12 12a3 3 0 1 1 0-.01',
        print: 'M7 8V3h10v5 M7 17H3V9h18v8h-4 M7 14h10v7H7z',
    };
    return (
        <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={paths[name] || paths.file} />
        </svg>
    );
}

function evidenceZipFilename(header: string | null): string | null {
    if (!header) return null;
    const match = /filename\*?=(?:UTF-8''|")?([^";]+)/i.exec(header);
    if (!match?.[1]) return null;
    const raw = match[1].replace(/"/g, "").trim();
    try {
        return decodeURIComponent(raw);
    } catch {
        return raw;
    }
}

export default function ImpactPackage({
    data,
    projectData,
    audience = "student",
    initialTab,
    extraFiles,
    analyserHref,
    reportId,
}: {
    data: ReportData;
    projectData?: unknown;
    audience?: ImpactPackageAudience;
    initialTab?: ImpactPackageTab;
    extraFiles?: Array<{ url?: string; name?: string; source?: string }>;
    analyserHref?: string;
    /** Report id for the Super Admin evidence ZIP (falls back to `data.id` / `data.report_id`). */
    reportId?: string;
}) {
    const model = useMemo(() => buildImpactPackageModel(data, projectData, extraFiles), [data, projectData, extraFiles]);
    const showAnalysis = shouldShowImpactPackageAnalysis(audience, data);
    const showDetailedReport = shouldShowImpactPackageDetailedReport(audience, model.adminApproved);
    const showCertificate = shouldShowImpactPackageCertificate(audience, model.adminApproved);
    const tabs = useMemo(
        () =>
            (showAnalysis ? IMPACT_PACKAGE_TABS_WITH_ANALYSIS : IMPACT_PACKAGE_TABS)
                .filter((id) => id !== "report" || showDetailedReport)
                // The student's own package shows no evidence gallery tab.
                .filter((id) => id !== "evidence" || audience !== "student")
                .concat(showCertificate ? ["certificate" as const] : []),
        [showAnalysis, showDetailedReport, showCertificate, audience],
    );
    const [tab, setTab] = useState<ImpactPackageTab>(() => {
        const requested = initialTab
            || (typeof window === "undefined"
                ? "flash"
                : tabFromPackageQuery(new URLSearchParams(window.location.search).get("view"), window.location.hash));
        return clampImpactPackageTab(requested, tabs);
    });
    const [evQuery, setEvQuery] = useState("");
    const [evKind, setEvKind] = useState("all");
    const [evSection, setEvSection] = useState("all");
    const [preview, setPreview] = useState<ImpactPackageEvidenceFile | null>(null);
    const [previewStage, setPreviewStage] = useState<"pending" | "approved">(model.adminApproved ? "approved" : "pending");

    const visibility = model.effectiveVisibility;
    const evidenceUnlocked = previewStage === "approved" || model.adminApproved;
    const canView = impactPackageCanViewEvidence(audience, visibility, evidenceUnlocked);
    const partnerLocked = audience === "partner" && visibility !== "public";
    const publicLocked = audience === "public" && visibility !== "public";
    const filesVisible = partnerLocked || publicLocked ? false : canView;
    const canDownload = impactPackageCanDownload(audience, visibility, model.publicConsent);
    // Without an evidence tab (student) the ribbon thumbnails and "Download all evidence" have nowhere to go.
    const evidenceTabOn = tabs.includes("evidence");
    const [zipBusy, setZipBusy] = useState(false);
    const downloadReportId = String(reportId || data.id || data.report_id || "").trim();
    /** Super Admin: every evidence original in one ZIP. Other viewers keep opening the first original. */
    const downloadAllEvidence = async () => {
        if (!canDownload || zipBusy || model.files.length === 0) return;
        if (audience !== "admin" || !downloadReportId) {
            if (!openSafeUrl(model.files[0]?.url, { allowBlob: true })) toast.error("This file link cannot be opened.");
            return;
        }
        setZipBusy(true);
        try {
            const res = await authenticatedFetch(
                `/api/v1/admin/reports/${encodeURIComponent(downloadReportId)}/evidence/download`,
                { method: "POST", body: JSON.stringify({ urls: model.files.map((file) => file.url) }) },
                { redirectToLogin: true },
            );
            if (!res) return;
            if (!res.ok) {
                const body = (await res.json().catch(() => ({}))) as { message?: unknown; error?: unknown };
                toast.error(
                    (typeof body.message === "string" && body.message) || (typeof body.error === "string" && body.error) || "Download failed",
                );
                return;
            }
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.download =
                evidenceZipFilename(res.headers.get("Content-Disposition")) ||
                `${model.title.replace(/[/\\?%*:|"<>]/g, "-").slice(0, 40) || "report"}-evidence.zip`;
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            const missing =
                (Number(res.headers.get("X-Evidence-Skipped")) || 0) + (Number(res.headers.get("X-Evidence-Not-In-Record")) || 0);
            if (missing > 0) {
                toast.warning("Evidence ZIP downloaded", { description: `${missing} file(s) could not be included.` });
            } else {
                toast.success("Evidence ZIP downloaded", { description: `${model.files.length} file(s)` });
            }
        } catch {
            toast.error("Could not download the evidence ZIP");
        } finally {
            setZipBusy(false);
        }
    };
    const lockLine = impactPackageLockLine(previewStage === "approved" || model.adminApproved);
    const accessText = impactPackageAccessText(audience, visibility, previewStage === "approved" || model.adminApproved);
    const packetIntegrity = readImpactPackagePacketIntegrity(data);

    const go = useCallback((next: ImpactPackageTab) => {
        const resolved = clampImpactPackageTab(next, tabs);
        setTab(resolved);
        try {
            history.replaceState(null, "", `#${resolved}`);
        } catch {
            /* ignore */
        }
    }, [tabs]);

    useEffect(() => {
        const onTab = (event: Event) => {
            const detail = (event as CustomEvent).detail;
            if (isImpactPackageTab(detail)) go(detail);
        };
        const onHash = () => {
            go(tabFromPackageQuery(null, window.location.hash));
        };
        window.addEventListener(IMPACT_PACKAGE_TAB_EVENT, onTab);
        window.addEventListener("hashchange", onHash);
        return () => {
            window.removeEventListener(IMPACT_PACKAGE_TAB_EVENT, onTab);
            window.removeEventListener("hashchange", onHash);
        };
    }, [go]);

    useEffect(() => {
        if (initialTab) go(initialTab);
    }, [initialTab, go]);

    useEffect(() => {
        const requested =
            initialTab ||
            (typeof window === "undefined"
                ? "flash"
                : tabFromPackageQuery(new URLSearchParams(window.location.search).get("view"), window.location.hash));
        const next = clampImpactPackageTab(requested, tabs);
        setTab((current) => (current === next ? current : next));
    }, [tabs, initialTab]);

    const printPackage = () => {
        // The flashcard (v9) prints from its own isolated clone (utils/flashcardExport); the
        // `ipkg-printing` rules would hide it, since it sits outside the .ipkg root.
        if (tab === "flash") {
            void printExhibitionFlashcard(model.title);
            return;
        }
        // The v9 detailed report also sits outside .ipkg: it prints alone with the v9 print rules.
        const printClass = tab === "report" ? "spv9-printing" : "ipkg-printing";
        document.body.classList.add(printClass);
        const finish = () => {
            document.body.classList.remove(printClass);
            window.removeEventListener("afterprint", finish);
        };
        window.addEventListener("afterprint", finish);
        window.setTimeout(() => window.print(), 30);
    };

    const filteredFiles = model.files.filter((file) => {
        const q = evQuery.trim().toLowerCase();
        const kindOk = evKind === "all" || file.kind === evKind || (evKind === "file" && file.kind !== "image" && file.kind !== "video" && file.kind !== "audio" && file.kind !== "archive");
        const textOk = !q || `${file.name} ${file.claim} ${file.section}`.toLowerCase().includes(q);
        const sectionOk = evSection === "all" || file.section === evSection;
        return kindOk && textOk && sectionOk;
    });
    const evidenceSections = [...new Set(model.files.map((file) => file.section).filter(Boolean))].sort(
        (a, b) => Number(a.replace(/\D/g, "")) - Number(b.replace(/\D/g, "")),
    );

    // Evidence slideshow: previous / next over the files currently listed (search and format filter).
    const slideFiles = preview && filteredFiles.some((file) => file.id === preview.id) ? filteredFiles : model.files;
    const slideIndex = preview ? slideFiles.findIndex((file) => file.id === preview.id) : -1;
    const stepSlide = (delta: number) => {
        if (slideIndex < 0 || !slideFiles.length) return;
        setPreview(slideFiles[(slideIndex + delta + slideFiles.length) % slideFiles.length]);
    };
    useEffect(() => {
        if (!preview) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") setPreview(null);
            else if (event.key === "ArrowLeft") stepSlide(-1);
            else if (event.key === "ArrowRight") stepSlide(1);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });

    const whoLabel = visibility === "public" ? "Public" : "Internal";
    const publicDisplay = visibility === "public" ? "Allowed" : "Hidden";
    const studentExportsLocked = audience === "student" && !model.adminApproved;
    // Student: no package viewer, and the PNG / PDF exports appear only once they work (after approval).
    const showPackageViewerButton = audience !== "student";
    const showExportButtons = !studentExportsLocked;

    return (
        <>
        <div className="ipkg" id="ciel-impact-package">
            <div className="mast">
                <div className="brand">
                    <div className="brandmark">
                        <img src="/iel-pk-logo-192.webp" alt="CIEL PK" width={44} height={44} />
                    </div>
                    CIEL<span>PK</span>
                    <small>THE IMPACT PACKAGE</small>
                </div>
                <div className="mast-project">
                    <div className="eyebrow">Opportunity</div>
                    <strong>{model.title}</strong>
                </div>
                <div className="viewer">
                    <span>
                        {audience === "admin" ? "CIEL PK Super Admin" : audience === "faculty" ? "Faculty review" : audience === "partner" ? "Partner / NGO" : audience === "university" ? "University" : "Student record"}
                    </span>
                </div>
            </div>
            <div className="navwrap">
                <div className="nav" role="tablist">
                    {tabs.map((id) => (
                        <button
                            key={id}
                            type="button"
                            role="tab"
                            aria-selected={tab === id}
                            className={tab === id ? "active" : ""}
                            onClick={() => go(id)}
                        >
                            <span className="tabnum">{TAB_LABEL[id].num}</span>
                            {TAB_LABEL[id].label}
                        </button>
                    ))}
                </div>
            </div>
            <div className="tools">
                <div className="left">
                    <span>{TAB_LABEL[tab].crumb}</span>
                    {model.submitted ? (
                        <>
                            <span className="dot" />
                            <span>
                                {model.adminApproved
                                    ? "Published record"
                                    : model.returnedForRevision
                                      ? "Sent back for changes · resubmit to continue review"
                                      : "Awaiting CIEL PK approval · downloads locked"}
                            </span>
                        </>
                    ) : (
                        <span>Draft package · not submitted · downloads after Super Admin approval</span>
                    )}
                </div>
                <div className="right">
                    {showPackageViewerButton ? (
                        <OpenPackageViewerButton data={data} projectData={projectData} audience={audience} model={model} />
                    ) : null}
                    {showExportButtons ? (
                        <>
                            <button type="button" onClick={() => void downloadExhibitionFlashcard(model.title)}>
                                <span className="button-content">
                                    <Icon name="image" /> Save flashcard PNG
                                </span>
                            </button>
                            <button type="button" onClick={printPackage}>
                                <span className="button-content">
                                    <Icon name="print" /> Print / Save PDF
                                </span>
                            </button>
                        </>
                    ) : null}
                    {analyserHref ? (
                        <a href={analyserHref} className="primary" style={{ textDecoration: "none" }}>
                            <span className="button-content">
                                {audience === "admin" && !(data as { ciiV45?: unknown }).ciiV45
                                    ? "Run AI analyser"
                                    : "Open AI analyser"}
                            </span>
                        </a>
                    ) : null}
                </div>
            </div>
            {packetIntegrity && !packetIntegrity.ok ? (
                <div className="banner" role="alert" style={{ margin: "0 24px 16px" }}>
                    <strong>Student packet integrity HOLD.</strong> The AI Analyser must not score this package until the missing content is restored.{" "}
                    {packetIntegrity.issues.join(" ")}
                </div>
            ) : audience === "admin" && packetIntegrity?.ok ? (
                <div className="banner" style={{ margin: "0 24px 16px" }}>
                    <strong>Packet complete.</strong> {packetIntegrity.content_sections}/9 content sections · {packetIntegrity.answer_fields} answer fields · {packetIntegrity.evidence_files} evidence files. Final authority: CIEL PK Super Admin. Scoring: AI /85 + Admin evidence /15. No Faculty or Partner verification in this approval chain.
                </div>
            ) : null}

            <main className="ipkg-main">
                {/* 01 Impact flashcard: the v9 design, rendered below, outside the .ipkg root. */}

                {/* 02 Detailed report: the v9 design, rendered below, outside the .ipkg root. */}

                {tab === "evidence" ? (
                    <div id="evidence" className="view">
                        <header className="page-head">
                            <div className="page-head-top">
                                <div className="eyebrow">03 / The evidence behind the claims</div>
                                <button
                                    type="button"
                                    className="primary"
                                    disabled={!canDownload || zipBusy || model.files.length === 0}
                                    aria-busy={zipBusy}
                                    onClick={() => void downloadAllEvidence()}
                                >
                                    <span className="button-content">
                                        <Icon name="download" /> {zipBusy ? "Preparing ZIP…" : "Download all evidence"}
                                    </span>
                                </button>
                            </div>
                            <h1>{model.title}</h1>
                            <p>One evidence-sharing choice for this opportunity. All pictures, videos, documents, audio and archives use the same setting: Public, Restricted or Private. Restricted is the default.</p>
                        </header>
                        {audience === "admin" ? (
                            <div className="approval-preview no-print">
                                <div>
                                    <strong>Access preview only</strong>
                                    <span>Simulate the approval gate. This does not approve or publish the report.</span>
                                </div>
                                <label>
                                    Review stage
                                    <select value={previewStage} onChange={(e) => setPreviewStage(e.target.value === "approved" ? "approved" : "pending")}>
                                        <option value="pending">Before approval</option>
                                        <option value="approved">After super-admin approval</option>
                                    </select>
                                </label>
                            </div>
                        ) : null}
                        <div className="banner">
                            <strong>All evidence: {model.visibilityLabel}.</strong> {accessText}
                        </div>
                        <div className="evidence-stats">
                            <div className="evidence-stat">
                                <b>{model.files.length}</b>
                                <span>entries · all {model.visibilityLabel}</span>
                            </div>
                            <div className="evidence-stat">
                                <b>{filesVisible ? model.files.length : 0}</b>
                                <span>originals available here</span>
                            </div>
                            <div className="evidence-stat">
                                <b>{whoLabel}</b>
                                <span>who can see this package</span>
                            </div>
                            <div className="evidence-stat">
                                <b>{publicDisplay}</b>
                                <span>public display: {visibility === "public" ? "confirmed" : "not allowed"}</span>
                            </div>
                        </div>
                        <div className="evidence-controls no-print">
                            <input className="search" value={evQuery} onChange={(e) => setEvQuery(e.target.value)} placeholder="Search visible evidence…" aria-label="Search visible evidence" />
                            <select value={evKind} onChange={(e) => setEvKind(e.target.value)} aria-label="Filter evidence type">
                                <option value="all">All formats</option>
                                <option value="image">Images</option>
                                <option value="video">Video</option>
                                <option value="audio">Audio</option>
                                <option value="file">Documents / other</option>
                                <option value="archive">Archives</option>
                            </select>
                            {evidenceSections.length > 1 ? (
                                <select value={evSection} onChange={(e) => setEvSection(e.target.value)} aria-label="Filter evidence by report section">
                                    <option value="all">All report sections</option>
                                    {evidenceSections.map((section) => (
                                        <option key={section} value={section}>
                                            {EVIDENCE_SECTION_LABELS[section] || `Section ${section.replace("section", "")}`}
                                        </option>
                                    ))}
                                </select>
                            ) : null}
                            <button
                                type="button"
                                className="primary"
                                disabled={!filesVisible || filteredFiles.length === 0}
                                onClick={() => setPreview(filteredFiles[0] ?? null)}
                            >
                                <span className="button-content">
                                    <Icon name="eye" /> Open slideshow
                                </span>
                            </button>
                        </div>
                        {filteredFiles.length === 0 ? (
                            <p className="banner">No matching visible evidence.</p>
                        ) : (
                            <div className="evidence-grid">
                                {filteredFiles.map((file) => {
                                    const locked = !filesVisible;
                                    return (
                                        <article className="evidence-card" key={file.id} data-kind={file.kind}>
                                            <div className={`ev-preview ${locked ? "locked" : ""}`}>
                                                {locked ? (
                                                    <Icon name="lock" />
                                                ) : file.kind === "image" ? (
                                                    <img src={file.url} alt={file.claim || file.name} />
                                                ) : file.kind === "video" ? (
                                                    <video src={file.url} preload="metadata" muted playsInline />
                                                ) : (
                                                    <Icon name={file.kind} />
                                                )}
                                                {!locked && file.kind !== "image" ? <span className="preview-label">{file.kind.toUpperCase()}</span> : null}
                                                {locked ? <span className="preview-label">{visibility === "private" ? "PRIVATE · STUDENT & CIEL PK ONLY" : "NOT PUBLICLY AVAILABLE"}</span> : null}
                                                <span className={`pill ${visibility === "public" ? "public" : "confidential"}`}>
                                                    <Icon name={visibility === "public" ? "eye" : "lock"} />
                                                    {model.visibilityLabel}
                                                </span>
                                            </div>
                                            <div className="ev-body">
                                                <div className="ev-name">{locked ? `${model.visibilityLabel} evidence` : file.name}</div>
                                                <div className="ev-meta">
                                                    <span>{locked ? "Protected" : file.kind.toUpperCase()}</span>
                                                    {locked ? null : <span>{EVIDENCE_SECTION_LABELS[file.section] || `Section ${file.section.replace("section", "")}`}</span>}
                                                </div>
                                                <div className="ev-claim">{locked ? lockLine : file.claim}</div>
                                                <div className="ev-link">{accessText}</div>
                                                <div className="empty-note">{locked ? "No original, filename, claim or thumbnail is exposed here." : "Original attached · claim verification pending"}</div>
                                                <div className="ev-actions">
                                                    <button type="button" disabled={locked} onClick={() => setPreview(file)}>
                                                        <span className="button-content">
                                                            <Icon name={locked ? "lock" : "eye"} />
                                                            {locked ? "Locked" : "Open file"}
                                                        </span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={!canDownload}
                                                        onClick={() => {
                                                            if (!canDownload) return;
                                                            if (!openSafeUrl(file.url, { allowBlob: true })) toast.error("This file link cannot be opened.");
                                                        }}
                                                    >
                                                        <span className="button-content">
                                                            <Icon name="download" />
                                                            {canDownload ? "Download" : "Download blocked"}
                                                        </span>
                                                    </button>
                                                </div>
                                            </div>
                                        </article>
                                    );
                                })}
                            </div>
                        )}
                        <details className="permission-matrix no-print">
                            <summary>
                                <strong>Sharing rules · reference</strong>
                            </summary>
                            <div className="tablewrap">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>One setting for all evidence</th>
                                            <th>Who may view?</th>
                                            <th>Public display</th>
                                            <th>Download</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr>
                                            <td>Public</td>
                                            <td>Anyone viewing the published project</td>
                                            <td>With the one public-permission confirmation</td>
                                            <td>Available originals</td>
                                        </tr>
                                        <tr>
                                            <td>Restricted · Default</td>
                                            <td>Student, Super Admin, Faculty, University can view. Partner / NGO never.</td>
                                            <td>Not allowed</td>
                                            <td className="block">Super Admin only · blocked for every other role</td>
                                        </tr>
                                        <tr>
                                            <td>Private</td>
                                            <td>Student and CIEL PK Super Admin open the files. Faculty and University see the privacy status, not the files. Partner / NGO never.</td>
                                            <td>Never</td>
                                            <td className="block">Super Admin only · blocked for every other role</td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </details>
                    </div>
                ) : null}

                {tab === "analysis" && showAnalysis ? (
                    <div id="analysis" className="view">
                        <header className="page-head">
                            <div className="page-head-top">
                                <div className="eyebrow">04 / Analysis report</div>
                                <span className="pill">CIEL PK CII analysis</span>
                            </div>
                            <h1>{model.title}</h1>
                            <p>The analysis behind this published package. Faculty, the student and the university receive this report after Super Admin approval. Partner / NGO copies of the package do not include it.</p>
                        </header>
                        <ImpactAnalysisPanel
                            data={data}
                            analyserHref={audience === "admin" ? analyserHref : undefined}
                            title={model.title}
                            reportId={model.reportId}
                            audience={audience}
                        />
                    </div>
                ) : null}

                {tab === "certificate" && showCertificate ? (
                    <div id="certificate" className="view ipkg-cert-wrap">
                        <ImpactPackageCertificate data={data} projectData={projectData} />
                    </div>
                ) : null}
            </main>

            {preview && filesVisible ? (
                <div className="ipkg-modal" role="dialog" aria-modal="true" aria-label={preview.name} onClick={() => setPreview(null)}>
                    <div className="modal-head" onClick={(event) => event.stopPropagation()}>
                        <div className="ipkg-slide-title">
                            <h2>{preview.name}</h2>
                            <div className="small">
                                {slideIndex >= 0 ? `${slideIndex + 1} of ${slideFiles.length} · ` : ""}
                                {model.visibilityLabel} · {preview.kind}
                            </div>
                        </div>
                        <div className="ipkg-slide-nav">
                            {slideFiles.length > 1 ? (
                                <>
                                    <button type="button" onClick={() => stepSlide(-1)} aria-label="Previous file" title="Previous (←)">
                                        ‹ Prev
                                    </button>
                                    <button type="button" onClick={() => stepSlide(1)} aria-label="Next file" title="Next (→)">
                                        Next ›
                                    </button>
                                </>
                            ) : null}
                            <button type="button" onClick={() => setPreview(null)} title="Close (Esc)">
                                Close
                            </button>
                        </div>
                    </div>
                    <div className="modal-body" onClick={(event) => event.stopPropagation()}>
                        {preview.kind === "image" ? (
                            <img src={preview.url} alt={preview.claim || preview.name} />
                        ) : preview.kind === "video" ? (
                            <video src={preview.url} controls playsInline />
                        ) : preview.kind === "audio" ? (
                            <audio src={preview.url} controls />
                        ) : /\.pdf(\?|#|$)/i.test(preview.url) ? (
                            <iframe src={preview.url} title={preview.name} />
                        ) : (
                            <div className="banner">
                                <strong>{preview.name}</strong>
                                <p>This format is retained intact. Open it in a compatible application.</p>
                                <a href={preview.url} target="_blank" rel="noreferrer">
                                    Open original
                                </a>
                            </div>
                        )}
                    </div>
                </div>
            ) : null}
        </div>
        {tab === "report" && showDetailedReport ? (
            <div className="view" data-testid="ipkg-report-v9">
                <PackageDetailedReportV9
                    data={data}
                    projectData={projectData}
                    audience={audience}
                    onOpenEvidence={evidenceTabOn ? () => go("evidence") : undefined}
                />
            </div>
        ) : null}
        <div className="view" hidden={tab !== "flash"} data-testid="ipkg-flash-v9">
            <PackageFlashcardV9
                data={data}
                projectData={projectData}
                audience={audience}
                onOpenReport={tabs.includes("report") ? () => go("report") : undefined}
                onOpenEvidence={evidenceTabOn ? () => go("evidence") : undefined}
            />
        </div>
        </>
    );
}
