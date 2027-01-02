"use client"

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useDeferredValue } from 'react';
import { hydrateSection8Visibility } from "../utils/mediaVisibility";
import { ValidationError, validateSection1, validateSection2, validateSection3, validateSection4, validateSection5, validateSection6, validateSection7, validateSection8, validateSection9, validateSection10, getIncompleteSectionsSummary, normalizeAcademicIntegration, type SectionIncompleteInfo, ValidationResult } from '../utils/validation';
import { canonicalReportStep, isMergedActivitiesStep, nextReportStep, prevReportStep, wizardStepToDataSections, FLASH_CARD_STEP } from '../utils/reportWizardNav';
import { calculateEngagementMetrics, buildIndividualRosterFromSection1, loggedHoursClearSubmitBar, resolveRequiredHoursPerStudent } from '../utils/engagementMetrics';
import type { ReportCIIauditMeta } from '@/lib/parseCIIauditSummary';
import { pickImpactVerifyUrlFromPayload } from '@/utils/reportVerificationUrl';
import { prepareReportEvidenceForSave } from '../utils/evidenceUpload';
import {
    isTeamLeadForReportSubmit,
    isTeamMemberAttendanceOnlyMode,
} from '@/utils/teamReportSubmitAccess';
import { isStudentReportAwaitingReview } from '@/utils/reviewQueue';

/** Section 5 proof file wrapper (see section6.evidence_files). */
export type ReportResourceProofFile = {
    file?: File;
    name?: string;
    size?: number;
    type?: string;
    url?: string;
    path?: string;
    lastModified?: number;
    /** Index of the 5.2 resource entry this proof supports; absent on files saved before entries were linked. */
    resource_index?: number;
    /** Optional note about this one proof ("What does it show?"), max 240 characters. */
    note?: string;
    [key: string]: unknown;
};

// Define the shape of the report data matches the 11 sections (plus summary)
export interface ReportData {
    project_id: string;
    /** Public verify page URL from backend (absolute or path); sole source for QR encoding. */
    impact_verify_url?: string | null;
    /** Some API responses use camelCase; merged into `impact_verify_url` in `setFullData`. */
    impactVerifyUrl?: string | null;
    /** DB `verification_public_slug` — used with backend to build certificate verification code. */
    verification_public_slug?: string | null;
    verificationPublicSlug?: string | null;
    /** Display code on printed certificate (from backend). */
    certificate_verification_code?: string | null;
    certificateVerificationCode?: string | null;
    /** Public record id (CIEL-BNU-2026-0421) once the report has been submitted. */
    public_id?: string | null;
    publicId?: string | null;
    /** Backend impact report row id when distinct from `project_id`. */
    report_id?: string;
    /** Report document id from API when present. */
    id?: string;
    /** Short official name from opportunity / API; preferred over long problem statements on certificates. */
    project_title?: string;
    status?: string;
    admin_status?: string;
    admin_approval_status?: string;
    partner_status?: string;
    faculty_status?: string;
    faculty_remarks?: string | null;
    last_edited_by?: string | null;
    last_edited_at?: string | null;
    last_saved?: string | null;
    report_access?: {
        participation_mode?: string;
        is_team_lead?: boolean;
        can_edit_report_body?: boolean;
        can_submit_report?: boolean;
    };
    /** Admin/partner notes when the report was returned for revision. */
    admin_feedback?: string | null;
    feedback?: string | null;
    /** Every CIEL PK send-back / reopen / approval with its full note, and every resubmit. */
    review_history?: unknown;
    is_editable?: boolean;
    evidence_urls?: string[];
    private_candidate?: boolean | null;
    review_route?: "ciel_pk" | "faculty" | string | null;
    /** When backend sends project/report payment state separately from `status`. */
    report_status?: string;
    payment_status?: string;
    payment_verified?: boolean;
    /** Persisted CII snapshot generated at submit time; admin/review screens should display this instead of recalculating stale payloads. */
    cii_index?: {
        totalScore: number;
        level: string;
        breakdown?: Record<string, number>;
        suggestions?: string[];
    };
    /** Community Service's dedicated CII v4.5 score (see ciel_backend cii-v4-5.constants.ts) —
     * only present once an Admin has locked it (no pre-lock provisional release in v4.5); takes
     * priority over the legacy `calculateCII` used by other path types (FYP/Coursework/Venture),
     * which never populate this field. */
    ciiV45?: { finalCII?: number | null; finalBadge?: { name?: string; level?: number } | null } | null;
    ciiV45Lock?: { locked?: boolean | string } | null;
    // Section 1: Participation (Was Section 2)
    section1: {
        participation_type: 'individual' | 'team';
        team_lead: {
            id?: string;
            name: string;
            fullName?: string;
            cnic: string;
            mobile: string;
            email: string;
            university: string;
            degree: string;
            year: string;
            role: string;
            hours: string;
            consent?: boolean;
            verified?: boolean;
        };
        team_members: Array<{
            id?: string;
            participantId?: string;
            email?: string;
            name: string;
            fullName?: string;
            cnic: string;
            mobile: string;
            university: string;
            program: string;
            role: string;
            hours: string;
            verified?: boolean;
        }>;
        attendance_logs: Array<{
            id: string;
            date: string;
            start_time: string;
            end_time: string;
            location: string;
            activity_type: string;
            description: string;
            /** Local File before upload, or the uploaded URL string once normalised. */
            evidence_file?: File | string;
            /** Uploaded evidence URL as the API returns it (V19 item 08 validation reads either key). */
            evidence_url?: string | null;
            entryStatus?: "pending" | "verified" | "flagged";
            hours: number;
            participantId?: string;
            /** Backend / report payload (snake_case). Null = legacy row (counts toward verified hours). */
            approval_status?: string | null;
            /** Shown when approval_status is rejected (from partner/faculty/admin APIs). */
            approval_remark?: string | null;
            /** Raw persisted reject/flag text from backend when report JSON is not re-normalized. */
            approvalActionReason?: string | null;
            assigned_approver_type?: string | null;
            assigned_approver_user_id?: string | null;
            opportunity_creator_kind?: string | null;
        }>;
        metrics: {
            total_verified_hours: number;
            verified_session_count?: number;
            total_active_days: number;
            engagement_span: number;
            attendance_frequency: number;
            weekly_continuity: number;
            eis_score: number;
            engagement_category: string;
            hec_compliance: 'below' | 'recognized' | 'advanced' | 'full' | 'non-compliant';
            individual_metrics?: any[];
            redFlags?: string[];
            isNonCompliant?: boolean;
        };
        privacy_consent: boolean;
        review_checked?: boolean[];
        verified_summary?: string; // System-generated narrative
        faculty_supervisor_email?: string;
        attendance_verification_requested_at?: string;
        attendance_verification_status?: string;
        attendance_verification_locked?: boolean;
        attendance_verification_email_notified?: boolean;
    };
    // Section 2: Project Context (Was Section 1)
    section2: {
        problem_statement: string;
        discipline: string;
        /** Custom text when "Other…" is selected as discipline. */
        discipline_other?: string;
        discipline_contribution: string;
        baseline_evidence: string[];
        baseline_evidence_other?: string;
        /** Parallel text for each `__o_n` token in `baseline_evidence` (Section 2.4 multiple "Other" sources). */
        baseline_other_entries?: string[];
        problem_category?: string;
        primary_beneficiary?: string;
        summary_text?: string;
        /** Short free-text answer to "who was affected?" — feeds the composed baseline statement. */
        affected_group?: string;
        /** Approximate number affected (mockup “≈ How many?”). */
        affected_count?: string;
        /** Longer one-paragraph draft from “Generate smart draft summary”. */
        baseline_smart_draft?: string;
        /** Tapped chips answering "what was missing?" (Skills/Access/Resources/Systems/Awareness/Other) — feeds the composed baseline statement. */
        system_gaps?: string[];
        /** Custom text when "Other" is tapped in system_gaps (legacy single string; prefer system_gaps_other_entries). */
        system_gaps_other?: string;
        /** Multiple custom "Other" gap texts when Add another is used. */
        system_gaps_other_entries?: string[];
        /** 2.3 Risk, safeguarding & consent — chip ids from utils/riskSafeguarding.ts. Absent on reports saved before 2.3 existed. */
        risk_factors?: string[];
        /** What the student did about the risks selected. */
        risk_mitigation?: string;
        /** 'written' | 'verbal' | 'not_obtained' | 'not_applicable' ('' = not answered). */
        risk_consent?: string;
        /** "Name and role" of the person responsible for safeguarding on site. */
        risk_safeguarding_lead?: string;
        /** Risks flagged but not fully mitigated (optional, blank if none). */
        risk_unresolved?: string;
    };
    // Section 3: SDG Contribution Mapping
    section3: {
        primary_sdg: {
            goal_number: number | string | null;
            goal_title?: string;
            target_id: string;
            indicator_id: string;
            /** Optional local metric after the UN indicator (V10). */
            sub_indicator?: string;
        };
        contribution_intent_statement: string;
        student_contribution_intent_statement: string;
        /**
         * V19 item 17 — one "actual contribution" statement per SDG registered as *secondary* on the
         * opportunity, keyed by goal number ("5"). The wizard seeds an empty key for every registered
         * secondary SDG, so validation can require each one. Older reports simply lack the map.
         */
        registered_secondary_contributions?: Record<string, string>;
        /**
         * The opportunity's registered primary goal, seeded by Section 3 so the submit gates can tell
         * whether the student's own primary mapping is an *additional* goal (V19 3.2 cap of two).
         * null = the opportunity has no registered primary.
         */
        registered_primary_goal?: number | null;
        secondary_sdgs: Array<{
            goal_number: number | string | null;
            target_id?: string;
            indicator_id?: string;
            sub_indicator?: string;
            justification_text: string;
            status: 'provisional' | 'validated' | 'rejected';
        }>;
        validation_status: 'pending' | 'validated' | 'weak';
        summary_stage: 'preliminary' | 'validated';
        summary_text?: string;
        /** Fingerprint of the answers the statement was written from (see utils/sectionSummarySync). */
        summary_source?: string;
    };
    section4: {
        activity_blocks: Array<{
            id: string;
            title: string;
            primary_category: string;
            sub_category: string;
            other_category_text?: string;
            other_sub_category_text?: string;
            activity_period?: string;
            partner_host?: string;
            description: string;
            status: string; // Completed, Partially Completed, Ongoing, Cancelled / Not Delivered
            
            // 4.2 Delivery
            delivery_mode: string;
            implementation_models: string[];
            sessions_count: string;
            delivery_explanation: string;
            
            // 4.3 Outputs
            outputs: Array<{
                title: string;
                type: string;
                type_other?: string;
                quantity: string;
                unit: string;
                unit_other?: string;
                verification_note: string;
                is_shared: boolean;
            }>;
            
            // 4.4 Beneficiaries
            serves_beneficiaries: boolean;
            beneficiaries_reached: string;
            unique_beneficiaries?: string;
            beneficiary_categories: string[];
            other_beneficiary_text?: string;
            relevance_types: string[];
            overlap_status: string;
            overlap_note?: string;
            reach_counting_method?: string;
            reach_counting_method_other?: string;
            beneficiary_description: string;
            
            // 4.5 Location
            geographic_reach: string;
            geographic_sub_category: string;
            site_note: string;
            /** Silent SDG links inferred from family/sub — display only. */
            sdgs?: number[];
            /** V13 ladder UI: which step is open. Completeness is computed from fields. */
            ladder_ui?: { open?: number; allBen?: boolean };
            /** V19: "No countable output is applicable to this activity" + why. */
            no_output?: boolean;
            no_output_reason?: string;
            /** V19: label of evidence already attached elsewhere in the report (no re-upload). */
            evidence_ref?: string;
            /** V19 streamlined card (per-activity reach / delivery steps not collected). */
            v19?: boolean;
        }>;
        project_summary: {
            distinct_total_beneficiaries: string;
            counting_method: string;
            /** V19 4.2: one project-level answer — counted / unconfirmed / none. */
            reach_mode?: "counted" | "unconfirmed" | "none" | "";
            /** When 2+ activities: same people (count once) or different people (sum activity counts). */
            activity_overlap?: "same" | "diff" | "";
            overall_overlap: string;
            overall_delivery_mode: string;
            overall_implementation_model: string[];
            overall_geographic_reach: string;
            project_implementation_explanation: string;
        };
        summary_text?: string;
        /** Set once the student taps "Finalise Section 4" — auto-cleared if they edit an activity afterward. */
        finalized?: boolean;
    };
    // Section 5: Outcomes (Detailed Metrics)
    section5: {
        observed_change: string;
        measurable_outcomes: Array<{
            id: string;
            outcome_area: string;
            outcome_area_other?: string;
            metric: string;
            metric_other?: string;
            metric_category: string;
            outcome_sub_category: string;
            baseline: string;
            endline: string;
            unit: string;
            unit_other?: string;
            confidence_level: string[];
            measurement_explanation?: string;
            /** Set when the result is created from a Section 4 ladder card. */
            activity_id?: string | null;
            /** 1–4 sure scale from the ladder (maps onto confidence_level). */
            sure?: number;
            /** V19: the single optional before / after result (metric, unit, baseline, endline, source). */
            simple?: boolean;
        }>;
        challenges: string;
        summary_text?: string;
        /** Guided 3-blank inputs that compose `observed_change` — kept alongside it so the blanks survive navigation. */
        story_before?: string;
        story_now?: string;
        story_because?: string;
        /** Tapped chips answering "what was hard?" — compose a starting sentence into `challenges`. */
        challenge_tags?: string[];
        /** V19 4.3 "How do you know?" chips (evidence basis); the free text stays in `story_because`. */
        evidence_basis_tags?: string[];
        /** Set once the student taps "Finalise Section 5" — auto-cleared if they edit an outcome afterward. */
        finalized?: boolean;
    };

    // Section 6: Resources (Structured Table)
    section6: {
        use_resources: 'yes' | 'no' | '';
        resources: Array<{
            type: string;
            type_other?: string;
            amount: string;
            unit: string;
            unit_other?: string;
            sources: string[];       // multi-select
            source_other?: string;
            purpose: string;
            verification: string[];  // 6.2.5 multi-select
            verification_other?: string;
            /** V19 5.2 mixed source (student team + outside): the team's share, same unit as `amount`. */
            student_team_share?: string;
            /** V21 "Who contributed it?" — team | outside | both; derived from `sources` when missing. */
            contributed_by?: 'team' | 'outside' | 'both' | '';
            /** Who contributed it — required when the source is outside the student team. */
            contributor_name?: string;
            /** Organisation the contributor gave on behalf of (required for organisation types). */
            contributor_org?: string;
            contributor_email?: string;
            contributor_phone_code?: string;
            contributor_phone?: string;
            /** They agreed to be named publicly; WhatsApp number and email always stay private. */
            contributor_public_recognition?: boolean;
            /** Optional estimated PKR value of a non-cash outside contribution, with how it was valued. */
            contributor_value_pkr?: string;
            contributor_value_basis?: string;
            /** Where it came from, how it was used, who received it — the accountability trail. */
            evidence_trail?: string;
        }>;
        /**
         * Proof files. A native File before upload (legacy), or a wrapper record
         * `{ file?, name, size, type, url?, resource_index? }` — `resource_index` links the proof
         * to the 5.2 entry it supports (Section 5 "Upload proof of this contribution").
         */
        evidence_files: Array<File | ReportResourceProofFile>;
        summary_text?: string;
    };
    // Section 7: Partnerships (Structured Table)
    section7: {
        has_partners: 'yes' | 'no' | '';
        partners: Array<{
            name: string;
            pakistan_contact_name?: string;
            pakistan_contact_number?: string;
            pakistan_contact_email?: string;
            type: string;
            type_other?: string;
            designation?: string;
            website?: string;
            role: string[]; // Multi-select — role in project
            contribution: string[]; // One-line contribution is stored as a single entry
            contribution_line?: string;
            verification: string;
            /** True only for the program partner auto-added from project setup — drives the "added for you" badge. */
            _seeded?: boolean;
        }>;
        formalization_status: string[]; // MOU, Letter, etc.
        formalization_files: File[];
        summary_text?: string;
    };
    // Section 8: Evidence (Expanded)
    section8: {
        has_evidence: 'yes' | 'no' | '';
        evidence_types: string[];
        evidence_type_other?: string;
        evidence_files: File[];
        description: string;
        linked_items?: string[]; // optional tags linking evidence to activities / outcomes
        ethical_compliance: {
            authentic: boolean;
            informed_consent: boolean;
            no_harm: boolean;
            privacy_respected: boolean;
        };
        media_visible: 'public' | 'restricted' | 'private' | 'limited' | 'internal' | '';
        public_share_permission?: boolean;
        partner_verification: boolean;
        partner_verification_type?: string;
        partner_verification_files: File[];
        summary_text?: string;
    };
    // Section 9: Reflection (New)
    section9: {
        academic_integration: string;
        personal_learning: string;
        academic_application: string;
        sustainability_reflection: string;
        competency_scores: {
            cognitive_systemic: number;
            cognitive_critical: number;
            cognitive_evaluate: number;
            practical_design: number;
            practical_evidence: number;
            practical_engagement: number;
            social_empathy: number;
            social_diversity: number;
            social_collaboration: number;
            transformative_longterm: number;
            transformative_benefits: number;
            transformative_sustainability: number;
        };
        summary_text?: string;
        /** Tapped chips answering "skills I grew" — feeds the composed personal_learning draft. */
        skills_grown?: string[];
        /** Free-text value when "✏️ Other" is tapped in skills_grown. */
        skills_grown_other?: string;
        /** Guided one-line inputs that compose personal_learning / academic_application — kept alongside them so the blanks survive navigation. */
        reflection_biggest_learning?: string;
        reflection_moment?: string;
        reflection_discipline_help?: string;
    };
    // Section 10: Sustainability (Renamed from Section 10 Reflection)
    section10: {
        continuation_status: 'yes' | 'partially' | 'no' | '';
        continuation_details: string; // Explanation based on status
        mechanisms: string[];
        scaling_potential: string;
        policy_influence: string;
        mechanism_other?: string;
        summary_text?: string;
        /** Guided two-line inputs that compose continuation_details — kept alongside it so the blanks survive navigation. */
        continuation_keep_going?: string;
        continuation_risk?: string;
        /** 9.5 Follow-up check (all optional; absent on reports saved before 9.5 existed) — see utils/sustainabilityFollowup.ts. */
        followup_plan?: 'yes' | 'no' | 'later' | '';
        followup_no_reason?: string;
        followup_no_reason_other?: string;
        followup_decision_owner?: string;
        followup_owner_role?: string;
        followup_owner_name?: string;
        followup_owner_email?: string;
        /** Months after project end ('1' | '3' | '6' | '12') or 'custom'. */
        followup_interval?: string;
        followup_custom_date?: string;
        /** yyyy-mm-dd, computed from the opportunity end date + interval (or the custom date). */
        followup_due_date?: string;
        followup_check?: string;
        followup_check_notes?: string;
        /** Questions reviewed / edited by the student on 9.5 (optional; empty = use the suggested set). */
        followup_questions?: Array<{
            id: string;
            activityId?: string | null;
            activityTitle: string;
            questionText: string;
            countLabel?: string | null;
            include: boolean;
            source: 'suggested' | 'student';
        }>;
    };
    // Section 11: Summary (Intelligence Layer - mostly read-only/calculated, strictly strictly read-only so maybe empty here or just status)
    section11: {
        summary_text?: string;
        is_ai_generated?: boolean;
        /** Structured fields parsed from Section 11 AI final audit (cross-section red flags). */
        audit_meta?: ReportCIIauditMeta | null;
        /** Submit-time CII snapshot nested for backend persistence / reload. */
        cii_index?: {
            totalScore: number;
            level: string;
            breakdown?: Record<string, number>;
            suggestions?: string[];
        };
        /** Final report declaration — 5 checkboxes gating submission, replacing a per-section sign-off. */
        final_declaration?: boolean[];
        /** Typed full-name electronic signature accompanying the final declaration. */
        signature_name?: string;
        /** Auto-recorded timestamp the moment the declaration + signature were completed. */
        signed_at?: string;
    };
    required_hours?: number;
    /** Universities the opportunity is open to (from participation_scope / restricted_universities). Empty = any. */
    university_allowlist?: string[];
    /** Report owner from API — used to align dossier with the filing student (may be a team member, not the lead). */
    student?: { id?: string; name?: string; email?: string };
}


export const defaultReportData: ReportData = {
    project_id: '',
    project_title: '',
    section1: {
        participation_type: 'individual',
        team_lead: { name: '', cnic: '', mobile: '', email: '', university: '', degree: '', year: '', role: '', hours: '' },
        team_members: [],
        attendance_logs: [],
        metrics: {
            total_verified_hours: 0,
            verified_session_count: 0,
            total_active_days: 0,
            engagement_span: 0,
            attendance_frequency: 0,
            weekly_continuity: 0,
            eis_score: 0,
            engagement_category: 'Introductory Engagement',
            hec_compliance: 'below'
        },
        privacy_consent: false,
        review_checked: [false, false, false],
        verified_summary: '',
        faculty_supervisor_email: '',
        attendance_verification_requested_at: '',
        attendance_verification_status: '',
        attendance_verification_locked: false,
        attendance_verification_email_notified: false,
    },
    section2: {
        problem_statement: '',
        discipline: '',
        discipline_other: '',
        discipline_contribution: '',
        baseline_evidence: [],
        baseline_evidence_other: '',
        baseline_other_entries: [],
        problem_category: '',
        primary_beneficiary: '',
        summary_text: '',
        affected_group: '',
        affected_count: '',
        baseline_smart_draft: '',
        system_gaps: [],
        system_gaps_other: '',
        system_gaps_other_entries: [],
        risk_factors: [],
        risk_mitigation: '',
        risk_consent: '',
        risk_safeguarding_lead: '',
        risk_unresolved: '',
    },
    section3: {
        primary_sdg: {
            goal_number: null,
            target_id: '',
            indicator_id: '',
            sub_indicator: ''
        },
        contribution_intent_statement: '',
        student_contribution_intent_statement: '',
        secondary_sdgs: [],
        validation_status: 'pending',
        summary_stage: 'preliminary',
        summary_text: ''
    },
    section4: {
        activity_blocks: [],
        project_summary: {
            distinct_total_beneficiaries: '',
            counting_method: '',
            overall_overlap: '',
            overall_delivery_mode: '',
            overall_implementation_model: [],
            overall_geographic_reach: '',
            project_implementation_explanation: ''
        },
        summary_text: '',
        finalized: false
    },

    section5: {
        observed_change: '',
        measurable_outcomes: [{
            id: 'outcome-0',
            outcome_area: '',
            outcome_sub_category: '',
            metric_category: '',
            metric: '',
            baseline: '',
            endline: '',
            unit: '',
            confidence_level: [],
            measurement_explanation: ''
        }],
        challenges: '',
        summary_text: '',
        story_before: '',
        story_now: '',
        story_because: '',
        challenge_tags: [],
        finalized: false
    },

    section6: {
        use_resources: '',
        resources: [],
        evidence_files: [],
        summary_text: ''
    },

    section7: {
        has_partners: 'no',
        partners: [],
        formalization_status: [],
        formalization_files: []
    },
    section8: {
        has_evidence: '',
        evidence_types: [],
        evidence_files: [],
        description: '',
        linked_items: [],
        ethical_compliance: {
            authentic: false,
            informed_consent: false,
            no_harm: false,
            privacy_respected: false
        },
        media_visible: 'restricted',
        public_share_permission: false,
        partner_verification: false,
        partner_verification_type: '',
        partner_verification_files: [],
        summary_text: ''
    },
    section9: {
        academic_integration: '',
        personal_learning: '',
        academic_application: '',
        sustainability_reflection: '',
        competency_scores: {
            cognitive_systemic: 0,
            cognitive_critical: 0,
            cognitive_evaluate: 0,
            practical_design: 0,
            practical_evidence: 0,
            practical_engagement: 0,
            social_empathy: 0,
            social_diversity: 0,
            social_collaboration: 0,
            transformative_longterm: 0,
            transformative_benefits: 0,
            transformative_sustainability: 0
        },
        summary_text: '',
        skills_grown: [],
        skills_grown_other: '',
        reflection_biggest_learning: '',
        reflection_moment: '',
        reflection_discipline_help: ''
    },
    section10: {
        continuation_status: '',
        continuation_details: '',
        mechanisms: [],
        scaling_potential: '',
        policy_influence: '',
        summary_text: '',
        continuation_keep_going: '',
        continuation_risk: '',
        followup_plan: '',
        followup_no_reason: '',
        followup_no_reason_other: '',
        followup_decision_owner: '',
        followup_owner_role: '',
        followup_owner_name: '',
        followup_owner_email: '',
        followup_interval: '',
        followup_custom_date: '',
        followup_due_date: '',
        followup_check: '',
        followup_check_notes: ''
    },
    section11: {
        summary_text: '',
        final_declaration: [false, false, false, false, false],
        signature_name: '',
        signed_at: ''
    },
    required_hours: 16
};

function firstSdgCode(...values: unknown[]): string {
    for (const value of values) {
        const text = value == null ? "" : String(value).trim();
        if (text) return text;
    }
    return "";
}

/** Backend stores `target_code` / `indicator_code`; the form reads `target_id` / `indicator_id`. */
function normalizeLoadedSection3(
    incoming?: ReportData["section3"] | null,
): ReportData["section3"] {
    const merged = { ...defaultReportData.section3, ...(incoming || {}) };
    const primaryIn = {
        ...defaultReportData.section3.primary_sdg,
        ...incoming?.primary_sdg,
    } as ReportData["section3"]["primary_sdg"] & {
        target_code?: string;
        indicator_code?: string;
    };
    merged.primary_sdg = {
        ...primaryIn,
        target_id: firstSdgCode(primaryIn.target_id, primaryIn.target_code),
        indicator_id: firstSdgCode(primaryIn.indicator_id, primaryIn.indicator_code),
        sub_indicator: firstSdgCode(primaryIn.sub_indicator),
    };
    merged.secondary_sdgs = (merged.secondary_sdgs || []).map((row) => {
        const r = row as typeof row & { target_code?: string; indicator_code?: string };
        return {
            ...r,
            target_id: firstSdgCode(r.target_id, r.target_code),
            indicator_id: firstSdgCode(r.indicator_id, r.indicator_code),
            sub_indicator: firstSdgCode(r.sub_indicator),
        };
    });
    return merged;
}

interface ReportContextType {
    data: ReportData;
    /** `keepErrors`: a system seed (not a student edit) must not wipe the submit errors just revealed for the section. */
    updateSection: (section: Exclude<keyof ReportData, 'project_id'>, payload: any, options?: { keepErrors?: boolean }) => void;
    setProjectId: (id: string) => void;
    activeStep: number;
    nextStep: () => void;
    prevStep: () => void;
    setStep: (step: number) => void;
    validationErrors: Record<string, ValidationError[]>;
    validateCurrentSection: () => boolean;
    /** Runs the validator for one data section and shows its field errors inline (used when the
     * "Cannot submit yet" dialog opens that section, so the student lands on the marked fields). */
    revealSectionErrors: (dataSection: number) => void;
    clearValidationErrors: (section: string) => void;
    getFieldError: (fieldPath: string) => string | undefined;
    setFullData: (data: ReportData) => void;
    isReadOnly: boolean;
    setReadOnly: (readonly: boolean) => void;
    saveReport: (silent?: boolean) => Promise<boolean>;
    isParticipationUnlocked: boolean;
    setParticipationUnlocked: (unlocked: boolean) => void;
    setRequiredHours: (hours: number) => void;
    isEligibleForSubmission: boolean;
    /** Sections 1–10 pass validation (summary step excluded). */
    areAllSectionsComplete: boolean;
    /** Final report declaration + electronic signature complete. */
    finalDeclarationComplete: boolean;
    /** Hours + all sections valid + final declaration signed — final submit allowed. */
    canSubmitReport: boolean;
    /** Team projects: signed-in student matches roster team lead email. */
    isTeamLeadForSubmit: boolean;
    /** Team member (not lead): Section 1 attendance only; no draft save / submit. */
    isTeamMemberAttendanceOnly: boolean;
    /** Sections 2–10 locked (submitted report or team member). */
    isReportSectionsReadOnly: boolean;
    /** From engagement row: `isTeamLead` for this project (set on report load). */
    myParticipationIsTeamLead: boolean | null;
    setMyParticipationIsTeamLead: (value: boolean | null) => void;
    /** Final submit: sections + hours + team lead (when team mode). */
    canFinalizeSubmit: boolean;
    /** Sections 1–10 that fail validation, with messages (for summary / submit UX). */
    incompleteSectionsSummary: SectionIncompleteInfo[];
    /**
     * Intelligence strip (CII / hours / beneficiaries / SDG) may be shown only after
     * payment is recorded and an admin has verified (or legacy `status` indicates full clearance).
     */
    showVerifiedImpactScores: boolean;
}


function coerceReportArrays(report: ReportData) {
    const lists: Array<[Record<string, unknown> | null | undefined, string]> = [
        [report.section1 as unknown as Record<string, unknown>, "team_members"],
        [report.section1 as unknown as Record<string, unknown>, "attendance_logs"],
        [report.section1 as unknown as Record<string, unknown>, "review_checked"],
        [report.section4 as unknown as Record<string, unknown>, "activity_blocks"],
        [report.section5 as unknown as Record<string, unknown>, "measurable_outcomes"],
        [report.section6 as unknown as Record<string, unknown>, "resources"],
        [report.section7 as unknown as Record<string, unknown>, "partners"],
        [report.section8 as unknown as Record<string, unknown>, "evidence_files"],
        [report.section8 as unknown as Record<string, unknown>, "evidence_types"],
        [report.section9 as unknown as Record<string, unknown>, "skills_grown"],
        [report.section10 as unknown as Record<string, unknown>, "mechanisms"],
    ];
    for (const [section, key] of lists) {
        if (!section || Array.isArray(section[key])) continue;
        section[key] = key === "review_checked" ? [false, false, false] : [];
    }
    // Saved / bootstrap payloads sometimes store null for nested objects. Spreading them
    // over defaults would leave team_lead/metrics null and blank the report wizard.
    const s1 = report.section1 as unknown as Record<string, unknown> | null | undefined;
    if (s1) {
        if (!s1.team_lead || typeof s1.team_lead !== "object") {
            s1.team_lead = { ...defaultReportData.section1.team_lead };
        }
        if (!s1.metrics || typeof s1.metrics !== "object") {
            s1.metrics = { ...defaultReportData.section1.metrics };
        } else {
            s1.metrics = {
                ...defaultReportData.section1.metrics,
                ...(s1.metrics as Record<string, unknown>),
            };
        }
    }
}

const ReportContext = createContext<ReportContextType | undefined>(undefined);

export function ReportProvider({ children }: { children: React.ReactNode }) {
    const [data, setData] = useState<ReportData>(defaultReportData);
    const [activeStep, setActiveStep] = useState(1);
    const [validationErrors, setValidationErrors] = useState<Record<string, ValidationError[]>>({});
    const [isReadOnly, setReadOnly] = useState(false);
    const [myParticipationIsTeamLead, setMyParticipationIsTeamLead] = useState<boolean | null>(null);
    const [isParticipationUnlocked, setParticipationUnlocked] = useState(false);

    const participationIntegration = (data.section1?.team_lead as { academicIntegrationType?: string } | undefined)
        ?.academicIntegrationType;

    // Hour bar for submission uses logged sessions, including ones faculty has not reviewed yet.
    // Each member must log their own hours. Faculty approves the flash card after submit.
    const isEligibleForSubmission = useMemo(() => {
        const s1 = data.section1;
        if (!s1) return false;
        const rosterIds = buildIndividualRosterFromSection1(
            s1,
            s1.team_lead?.id,
        );
        return loggedHoursClearSubmitBar({
            logs: s1.attendance_logs || [],
            requiredHours: resolveRequiredHoursPerStudent(data),
            rosterIds,
        });
    }, [
        data.section1,
        data.required_hours,
    ]);

    // Full 1–10 validation walks every section. Defer it so a keystroke paints first.
    const deferredData = useDeferredValue(data);

    const areAllSectionsComplete = useMemo(() => {
        const checks = [
            validateSection1(deferredData.section1),
            validateSection2(deferredData.section2),
            validateSection3(deferredData.section3),
            validateSection4(deferredData.section4),
            validateSection5(deferredData.section5),
            validateSection6(deferredData.section6),
            validateSection7(deferredData.section7),
            validateSection8(deferredData.section8),
            validateSection9(deferredData.section9),
            validateSection10(deferredData.section10),
        ];
        return checks.every((r) => r.isValid);
    }, [deferredData]);

    /** Final report declaration & electronic sign-off — 5 checkboxes + typed name, completed once at the very end. */
    const finalDeclarationComplete = useMemo(() => {
        const decl = data.section11?.final_declaration;
        const signed = Array.isArray(decl) && decl.length >= 5 && decl.slice(0, 5).every(Boolean);
        return signed && !!String(data.section11?.signature_name || '').trim();
    }, [data.section11?.final_declaration, data.section11?.signature_name]);

    const canSubmitReport = useMemo(
        () => isEligibleForSubmission && areAllSectionsComplete && finalDeclarationComplete,
        [isEligibleForSubmission, areAllSectionsComplete, finalDeclarationComplete],
    );

    const [signedInEmail, setSignedInEmail] = useState('');
    useEffect(() => {
        try {
            const user = JSON.parse(localStorage.getItem('ciel_user') || '{}') as { email?: string };
            setSignedInEmail(String(user.email || '').trim());
        } catch {
            setSignedInEmail('');
        }
    }, []);

    const isTeamLeadForSubmit = useMemo(
        () => isTeamLeadForReportSubmit(data, signedInEmail, myParticipationIsTeamLead),
        [data.section1, signedInEmail, myParticipationIsTeamLead],
    );

    const isTeamMemberAttendanceOnly = useMemo(
        () => isTeamMemberAttendanceOnlyMode(data, signedInEmail, myParticipationIsTeamLead),
        [data.section1, signedInEmail, myParticipationIsTeamLead],
    );

    const isReportSectionsReadOnly = useMemo(
        () => isReadOnly || isTeamMemberAttendanceOnly,
        [isReadOnly, isTeamMemberAttendanceOnly],
    );

    useEffect(() => {
        if (isReportSectionsReadOnly) return;
        if (String(data.section9?.academic_integration || "").trim()) return;
        const mapped = normalizeAcademicIntegration(participationIntegration);
        if (!mapped) return;
        setData((prev) => {
            if (String(prev.section9?.academic_integration || "").trim()) return prev;
            return { ...prev, section9: { ...prev.section9, academic_integration: mapped } };
        });
    }, [isReportSectionsReadOnly, data.section9?.academic_integration, participationIntegration]);

    const canFinalizeSubmit = useMemo(
        () => canSubmitReport && isTeamLeadForSubmit,
        [canSubmitReport, isTeamLeadForSubmit],
    );

    const incompleteSectionsSummary = useMemo(
        () => getIncompleteSectionsSummary(deferredData),
        [deferredData],
    );

    const showVerifiedImpactScores = useMemo(() => {
        const st = String(data.status || '').toLowerCase();
        // A closed (retracted) report must never read as verified again, even though
        // admin_status/payment_status are deliberately left untouched by the close action so
        // they stay the historical record of what was once approved/paid.
        if (st === 'closed') return false;
        const rs = String(data.report_status || '').toLowerCase();
        const adm = String(data.admin_status || '').toLowerCase();
        const adminApproval = String(data.admin_approval_status || '').toLowerCase();
        const paymentStatus = String(data.payment_status || '').toLowerCase();
        const reportFullyVerified =
            st === 'verified' || st === 'finalized';
        const adminDone =
            adm === 'verified' ||
            adm === 'approved' ||
            adminApproval === 'verified' ||
            adminApproval === 'approved' ||
            // Strict legacy fallback: only terminal "verified/finalized" report states unlock
            // when explicit admin fields are absent in old payloads.
            reportFullyVerified;
        const paymentCleared =
            st === 'paid' ||
            rs === 'paid' ||
            paymentStatus === 'paid' ||
            paymentStatus === 'approved' ||
            data.payment_verified === true ||
            // End-state report implies fee + review completed in this product flow
            reportFullyVerified;
        return adminDone && paymentCleared;
    }, [data.status, data.report_status, data.admin_status, data.admin_approval_status, data.payment_status, data.payment_verified]);

    // Auto-calculate Section 1 metrics when logs, team size, or required hours change
    useEffect(() => {
        const s1 = data.section1;
        if (!s1) return;
        const members = Array.isArray(s1.team_members) ? s1.team_members : [];
        const logs = Array.isArray(s1.attendance_logs) ? s1.attendance_logs : [];
        const teamSize = (s1.participation_type === 'team' ? members.length : 0) + 1;
        const rosterIds = buildIndividualRosterFromSection1(s1, s1.team_lead?.id);
        const metrics = calculateEngagementMetrics(
            logs,
            data.required_hours,
            teamSize,
            undefined,
            rosterIds,
        );

        // Deep compare or just check if meaningful change occurred to avoid loop
        if (JSON.stringify(metrics) !== JSON.stringify(s1.metrics)) {
            setData(prev => ({
                ...prev,
                section1: {
                    ...prev.section1,
                    metrics
                }
            }));
        }
    }, [data.section1, data.required_hours]);


    const clearValidationErrors = useCallback((section: string) => {
        setValidationErrors(prev => ({
            ...prev,
            [section]: []
        }));
    }, []);

    const updateSection = useCallback((section: keyof Omit<ReportData, 'project_id'>, payload: any, options?: { keepErrors?: boolean }) => {
        // Intelligence layer (Section 11) is allowed to be updated even in read-only mode
        // to show/persist AI summaries generated after submission.
        if (isReadOnly && section !== 'section11') return;
        // Team members may only touch Section 1 (attendance via engagement APIs + local state).
        if (isTeamMemberAttendanceOnly && section !== 'section1' && section !== 'section11') return;

        setData(prev => {
            const next = {
                ...prev,
                [section]: { ...(prev[section] as object), ...payload }
            } as ReportData;
            if (section === 'section1') coerceReportArrays(next);
            return next;
        });

        // Clear validation errors for this section when the student changes data — a system seed
        // (e.g. Section 3 recording the opportunity's registered goals) keeps the errors on screen.
        if (!options?.keepErrors) clearValidationErrors(section);
    }, [isReadOnly, isTeamMemberAttendanceOnly, clearValidationErrors]);

    const setFullData = useCallback((newData: Partial<ReportData>) => {
        if (!newData || Object.keys(newData).length === 0) return;

        // Full document replace for section bodies — never keep previous reflection / CII /
        // summaries after admin delete or a fresh project bootstrap (status: none).
        setData(() => {
            const merged: ReportData = {
                ...defaultReportData,
                ...newData,
                section1: {
                    ...defaultReportData.section1,
                    ...(newData.section1 || {}),
                    team_lead: {
                        ...defaultReportData.section1.team_lead,
                        ...((newData.section1?.team_lead && typeof newData.section1.team_lead === "object")
                            ? newData.section1.team_lead
                            : {}),
                    },
                    metrics: {
                        ...defaultReportData.section1.metrics,
                        ...((newData.section1?.metrics && typeof newData.section1.metrics === "object")
                            ? newData.section1.metrics
                            : {}),
                    },
                    team_members: Array.isArray(newData.section1?.team_members)
                        ? newData.section1.team_members
                        : defaultReportData.section1.team_members,
                    attendance_logs: Array.isArray(newData.section1?.attendance_logs)
                        ? newData.section1.attendance_logs
                        : defaultReportData.section1.attendance_logs,
                    review_checked: Array.isArray(newData.section1?.review_checked)
                        ? newData.section1.review_checked
                        : defaultReportData.section1.review_checked,
                },
                section2: { ...defaultReportData.section2, ...(newData.section2 || {}) },
                section3: normalizeLoadedSection3(newData.section3),
                section4: { ...defaultReportData.section4, ...(newData.section4 || {}) },
                section5: { ...defaultReportData.section5, ...(newData.section5 || {}) },
                section6: { ...defaultReportData.section6, ...(newData.section6 || {}) },
                section7: { ...defaultReportData.section7, ...(newData.section7 || {}) },
                section8: hydrateSection8Visibility({ ...defaultReportData.section8, ...(newData.section8 || {}) } as Record<string, unknown>) as ReportData["section8"],
                section9: { ...defaultReportData.section9, ...(newData.section9 || {}) },
                section10: { ...defaultReportData.section10, ...(newData.section10 || {}) },
                section11: { ...defaultReportData.section11, ...(newData.section11 || {}) },
                cii_index: newData.cii_index,
                ciiV45: newData.ciiV45 ?? null,
                ciiV45Lock: newData.ciiV45Lock ?? null,
            };
            if (newData.section1?.metrics) {
                merged.section1 = {
                    ...merged.section1,
                    metrics: {
                        ...defaultReportData.section1.metrics,
                        ...newData.section1.metrics,
                    },
                };
            }
            if (newData.section9?.competency_scores) {
                merged.section9 = {
                    ...merged.section9,
                    competency_scores: {
                        ...defaultReportData.section9.competency_scores,
                        ...newData.section9.competency_scores,
                    },
                };
            }
            const verifyPick = pickImpactVerifyUrlFromPayload(merged);
            if (verifyPick) {
                merged.impact_verify_url = verifyPick;
            }
            // Resolve from the incoming payload only — merged already has the default 16,
            // which would hide timeline.expected_hours on a fresh load.
            merged.required_hours = resolveRequiredHoursPerStudent(newData);
            // Saved rows sometimes store null instead of [] . A later .map/.length would blank the report.
            coerceReportArrays(merged);
            // Section 6: resource verification is multi-select (string[]); normalize legacy string values
            if (merged.section6?.resources?.length) {
                merged.section6 = {
                    ...merged.section6,
                    resources: merged.section6.resources.map((r: any) => ({
                        ...r,
                        verification: Array.isArray(r.verification)
                            ? r.verification
                            : r.verification != null && String(r.verification).trim() !== ''
                                ? [String(r.verification)]
                                : [],
                    })),
                };
            }
            // Section 7: partner role is multi-select (string[]); normalize legacy string values
            if (merged.section7?.partners?.length) {
                merged.section7 = {
                    ...merged.section7,
                    partners: merged.section7.partners.map((p: any) => ({
                        ...p,
                        role: Array.isArray(p.role)
                            ? p.role
                            : p.role != null && String(p.role).trim() !== ''
                                ? [String(p.role)]
                                : [],
                    })),
                };
            }
            return merged;
        });
    }, []);

    const setProjectId = useCallback((id: string) => {
        setData(prev => ({ ...prev, project_id: id }));
    }, []);

    const setRequiredHours = useCallback((hours: number) => {
        setData(prev => ({ ...prev, required_hours: hours }));
    }, []);


    const validateCurrentSection = useCallback((): boolean => {
        // Validation implicitly passes in read-only mode to allow navigation without errors
        if (isReadOnly) return true;
        if (isTeamMemberAttendanceOnly && activeStep >= 2 && activeStep < FLASH_CARD_STEP) return true;

        let validationResult: { isValid: boolean; errors: ValidationError[] } = { isValid: true, errors: [] };
        const dataSections = wizardStepToDataSections(activeStep);
        if (!dataSections.length) return true;

        if (isMergedActivitiesStep(activeStep)) {
            const r4 = validateSection4(data.section4);
            const r5 = validateSection5(data.section5);
            setValidationErrors((prev) => ({
                ...prev,
                section4: r4.errors,
                section5: r5.errors,
            }));
            return r4.isValid && r5.isValid;
        }

        const dataSection = dataSections[0];
        const sectionKey = `section${dataSection}`;

        switch (dataSection) {
            case 1: validationResult = validateSection1(data.section1); break;
            case 2: validationResult = validateSection2(data.section2); break;
            case 3: validationResult = validateSection3(data.section3); break;
            case 6: validationResult = validateSection6(data.section6); break;
            case 7: validationResult = validateSection7(data.section7); break;
            case 8: validationResult = validateSection8(data.section8); break;
            case 9: validationResult = validateSection9(data.section9); break;
            case 10: validationResult = validateSection10(data.section10); break;
            default: return true;
        }

        if (!validationResult.isValid) {
            setValidationErrors(prev => ({
                ...prev,
                [sectionKey]: validationResult.errors
            }));
            return false;
        }

        clearValidationErrors(sectionKey);
        return true;
    }, [isReadOnly, isTeamMemberAttendanceOnly, activeStep, data, clearValidationErrors]);

    const revealSectionErrors = useCallback((dataSection: number) => {
        const validators: Record<number, (d: any) => ValidationResult> = {
            1: validateSection1, 2: validateSection2, 3: validateSection3, 4: validateSection4,
            5: validateSection5, 6: validateSection6, 7: validateSection7, 8: validateSection8,
            9: validateSection9, 10: validateSection10,
        };
        const run = validators[dataSection];
        if (!run) return;
        const key = `section${dataSection}` as keyof ReportData;
        const result = run((data as any)[key]);
        setValidationErrors((prev) => ({ ...prev, [key]: result.errors }));
    }, [data]);

    const getFieldError = useCallback((fieldPath: string): string | undefined => {
        const keys = wizardStepToDataSections(activeStep).map((n) => `section${n}`);
        for (const sectionKey of keys) {
            const errors = validationErrors[sectionKey] || [];
            const error = errors.find((e) =>
                e.field === fieldPath
                || e.field.endsWith(`.${fieldPath}`)
                || fieldPath.endsWith(`.${e.field}`)
            );
            if (error) return error.message;
        }
        return undefined;
    }, [activeStep, validationErrors]);

    const nextStep = useCallback(() => setActiveStep((prev) => nextReportStep(prev)), []);
    const prevStep = useCallback(() => setActiveStep((prev) => prevReportStep(prev)), []);
    const setStep = useCallback((step: number) => setActiveStep(canonicalReportStep(step)), []);

    const saveReport = useCallback(async (silent: boolean = false): Promise<boolean> => {
        if (isReadOnly) return false;
        if (isTeamMemberAttendanceOnly) {
            if (!silent) {
                const { toast } = await import('sonner');
                toast.info('Only your team lead can save report sections. Update your attendance in Section 1.');
            }
            return false;
        }

        try {
            const { authenticatedFetch } = await import('@/utils/api');
            const { toast } = await import('sonner');

            // Fallback: read project_id from URL if not yet set in state
            let projectId = data.project_id;
            if (!projectId && typeof window !== 'undefined') {
                const params = new URLSearchParams(window.location.search);
                projectId = params.get('projectId') || params.get('project') || '';
            }

            if (!projectId) {
                if (!silent) toast.error('Project ID missing — cannot save. Please reload the page.');
                return false;
            }
            if (isStudentReportAwaitingReview(data)) {
                return true;
            }

            const dataForSave = await prepareReportEvidenceForSave(
                {
                    ...data,
                    project_id: projectId,
                    status: 'continue'
                },
                projectId,
            );

            const res = await authenticatedFetch(`/api/v1/student/reports/draft`, {
                method: 'POST',
                body: JSON.stringify(dataForSave)
            }, {
                timeoutMs: 120000
            });

            if (res && res.status === 403) {
                // Faculty has not confirmed supervision yet: say so instead of a generic failure.
                const body = (await res.clone().json().catch(() => null)) as { code?: string; message?: string } | null;
                if (body?.code === 'faculty_supervision_pending') {
                    if (!silent) toast.error(body.message || 'Your faculty supervisor must confirm you before the report can start.');
                    return false;
                }
            }
            if (!res || !res.ok) throw new Error('Save failed');
            setData(dataForSave);
            if (!silent) toast.success('Progress saved!');
            return true;
        } catch (error) {
            console.error('Context Save Error:', error);
            const { toast } = await import('sonner');
            if (!silent) toast.error('Failed to save progress. Please try again.');
            return false;
        }
    }, [isReadOnly, isTeamMemberAttendanceOnly, data]);

    const contextValue = useMemo(() => ({
        data,
        updateSection,
        setProjectId,
        activeStep,
        nextStep,
        prevStep,
        setStep,
        validationErrors,
        validateCurrentSection,
        revealSectionErrors,
        clearValidationErrors,
        getFieldError,
        setFullData,
        isReadOnly,
        setReadOnly,
        saveReport,
        isParticipationUnlocked,
        setParticipationUnlocked,
        setRequiredHours,
        isEligibleForSubmission,
        areAllSectionsComplete,
        finalDeclarationComplete,
        canSubmitReport,
        isTeamLeadForSubmit,
        isTeamMemberAttendanceOnly,
        isReportSectionsReadOnly,
        myParticipationIsTeamLead,
        setMyParticipationIsTeamLead,
        canFinalizeSubmit,
        incompleteSectionsSummary,
        showVerifiedImpactScores
    }), [
        data,
        updateSection,
        setProjectId,
        activeStep,
        nextStep,
        prevStep,
        setStep,
        validationErrors,
        validateCurrentSection,
        revealSectionErrors,
        clearValidationErrors,
        getFieldError,
        setFullData,
        isReadOnly,
        saveReport,
        isParticipationUnlocked,
        setParticipationUnlocked,
        setRequiredHours,
        isEligibleForSubmission,
        areAllSectionsComplete,
        finalDeclarationComplete,
        canSubmitReport,
        isTeamLeadForSubmit,
        isTeamMemberAttendanceOnly,
        isReportSectionsReadOnly,
        myParticipationIsTeamLead,
        canFinalizeSubmit,
        incompleteSectionsSummary,
        showVerifiedImpactScores
    ]);


    return (
        <ReportContext.Provider value={contextValue}>
            {children}
        </ReportContext.Provider>
    );
}

export function useReportForm() {
    const context = useContext(ReportContext);
    if (context === undefined) {
        throw new Error('useReportForm must be used within a ReportProvider');
    }
    return context;
}
