/**
 * CIEL PK 40-question evidence map (revised CII analyser, "40-question bank"), and which questions
 * each R3 criterion answers ("Question-bank links"). Reference only: a question earns no marks and
 * nothing here changes a score. Dimensions 1–8 follow the revised rubric's criterion links; R3
 * Dimension 9 has its own five criteria, linked to the sustainability questions by purpose.
 *
 * No imports, so the node:test suite loads it directly.
 */

export type CiiBankQuestion = {
    id: string;
    /** Report section / CII dimension: "1" … "9", "4A", "4B". */
    dim: string;
    q: string;
    /** Project records, Supporting detail, If applicable, Approval needed, System check. */
    condition: string;
    source: string;
    rule: string;
};

/** Short dimension names used by the revised analyser's "Report dimension" filter. */
export const CII_BANK_DIMENSION_NAMES: Readonly<Record<string, string>> = {
    "1": "Participation",
    "2": "Community need",
    "3": "SDG contribution",
    "4A": "Activities & reach",
    "4B": "Measured change",
    "5": "Resources",
    "6": "Partnerships",
    "7": "Manual evidence",
    "8": "Reflection",
    "9": "Sustainability",
};

export const CII_QUESTION_BANK: readonly CiiBankQuestion[] = [
    { id: "M04-Q01", dim: "1", q: "How many students participate in community engagement?", condition: "Project records", source: "S1 verified team identities and dated participation entries.", rule: "Count distinct participating students in this project. A university-wide count requires deduplication across projects." },
    { id: "M04-Q04", dim: "1", q: "How much verified service time is contributed?", condition: "Approval needed", source: "S1 individual session times, overlaps, hours target and Admin decision.", rule: "Sum approved nonoverlapping time per student. Where breaks affect the total, use the underlying attendance record." },
    { id: "M25-Q07", dim: "1", q: "How has student leadership shaped the case?", condition: "Supporting detail", source: "S1 member-specific accomplishment notes and S4 delivery examples.", rule: "Credit a documented decision or contribution. A team-lead title alone does not establish agency." },
    { id: "M03-Q01", dim: "2", q: "What community problem does each initiative address?", condition: "Project records", source: "S2 problem, affected population and location from the opportunity.", rule: "Define the issue as it stood before delivery and identify the group or place affected." },
    { id: "M03-Q02", dim: "2", q: "What evidence establishes the need?", condition: "Supporting detail", source: "S2 source types and baseline description, linked to a dated source if available.", rule: "A source type identifies the method. The underlying observation, record or consultation establishes its strength." },
    { id: "M03-Q03", dim: "2", q: "Who identified and prioritized the problem?", condition: "Supporting detail", source: "S2 need-identification source and any dated consultation in the project records.", rule: "Name who helped identify the need when supported. A tick for community interviews alone does not establish who set priorities." },
    { id: "M03-Q06", dim: "2", q: "What change is the initiative intended to produce?", condition: "Supporting detail", source: "Approved opportunity objective, S2 starting point and S4 intended result.", rule: "Use the recorded objective and mechanism. If the objective is absent, flag the gap before assessing attainment." },
    { id: "M03-Q13", dim: "2", q: "What delivery risks and safeguards have been assessed?", condition: "If applicable", source: "S2 risks, mitigation, consent declaration, responsible person and unresolved issues.", rule: "Assess safeguards in proportion to the activity. Distinguish a student's declaration from independently confirmed consent." },
    { id: "M03-Q08", dim: "3", q: "Which SDG targets are substantively relevant?", condition: "Project records", source: "S3 registered targets, contribution text and the supported S4 result.", rule: "Reward the quality of the connection. Additional goals and optional UN indicator references earn no automatic bonus." },
    { id: "M26-Q07", dim: "3", q: "Are multi-SDG results being double-counted?", condition: "System check", source: "S3 target links and the ID of the S4 output or result behind each claim.", rule: "Reuse one result under each relevant goal. Count it once in project and university totals." },
    { id: "M25-Q03", dim: "4A", q: "How was the initiative implemented?", condition: "Project records", source: "S4 activity status, output lines and units, alongside S1 dates.", rule: "Assess completed, partial and cancelled work accurately. Keep undelivered plans out of delivered totals." },
    { id: "M05-Q01", dim: "4A", q: "How many unique community members receive services?", condition: "If applicable", source: "S4 project-wide unique reach and method, with an approved attendance record if available.", rule: "Use a supported count. Unconfirmed unique reach and projects with no direct human beneficiaries have explicit reporting routes." },
    { id: "M05-Q02", dim: "4A", q: "How many service encounters are delivered?", condition: "Supporting detail", source: "S4 activity engagements and supporting attendance or service registers.", rule: "Separate encounters from unique people. Six group sessions establish six sessions, not six person-level encounters." },
    { id: "M25-Q04", dim: "4A", q: "What barriers arose and how were they addressed?", condition: "Project records", source: "S4 challenges, delivery status, limitations and any documented response.", rule: "Identify a specific barrier, what the team changed and how it affected delivery." },
    { id: "M06-Q01", dim: "4B", q: "What changed from baseline for participants?", condition: "If applicable", source: "S4 change narrative, source and optional before/after result. S2 supplies context.", rule: "Check comparability, units and dates for numerical changes. A documented qualitative observation can support a narrower claim." },
    { id: "M06-Q02", dim: "4B", q: "How many participants achieve a meaningful outcome?", condition: "Supporting detail", source: "S4 result, evaluated group and achievement threshold from the original plan, if available.", rule: "Only report an attainment rate when both the threshold and denominator are known." },
    { id: "M06-Q06", dim: "4B", q: "How much change can reasonably be attributed to the university?", condition: "Supporting detail", source: "S4 work, results, alternative explanations and limitations, with S6 partner roles.", rule: "State the team's contribution. Credit causal attribution only when the evaluation design supports it." },
    { id: "M06-Q10", dim: "4B", q: "What unintended negative effects occurred?", condition: "If applicable", source: "S2 unresolved risks and S4 limitations or adverse observations.", rule: "Record an observed effect and response when present. An empty field cannot establish that nobody was harmed." },
    { id: "M06-Q12", dim: "4B", q: "How uncertain are outcome estimates?", condition: "Supporting detail", source: "S4 sources, outcome limitations, coverage and missing baseline or follow-up information.", rule: "Explain uncertainty in terms the evidence supports. A numerical confidence interval requires suitable data." },
    { id: "M23-Q07", dim: "4B", q: "SDG 4: Have literacy, numeracy or other learning outcomes improved?", condition: "SDG-specific", source: "For literacy projects, S3 target and S4 reading measure with its underlying assessment.", rule: "Illustrative SDG 4 question. Select a relevant M23 question for other topics. Score the result once under 4B." },
    { id: "M03-Q11", dim: "5", q: "What project resources are committed?", condition: "Supporting detail", source: "Approved resource plan, S1 student hours and S5 resources actually contributed.", rule: "Separate promised and delivered inputs. Time-only projects can document what student effort made possible." },
    { id: "M21-Q03", dim: "5", q: "What expenditure is actually incurred on sustainability and engagement?", condition: "Wider data needed", source: "S5 eligible cash lines, purpose and receipts for this project.", rule: "Project costs contribute to a university return. An institution-wide amount requires finance-ledger reconciliation." },
    { id: "M21-Q06", dim: "5", q: "What in-kind support is contributed?", condition: "If applicable", source: "S5 contributor, type, quantity, unit, valuation basis and proof.", rule: "Retain the physical quantity. Report an estimated in-kind value separately from cash." },
    { id: "M07-Q11", dim: "5", q: "What resources do external partners contribute?", condition: "If applicable", source: "S5 external or shared support and the associated S6 contributor record.", rule: "Record each resource once. Carrying a donor into S6 does not create another contribution or a co-delivery role." },
    { id: "M07-Q01", dim: "6", q: "Which partnerships are active and delivering work?", condition: "If applicable", source: "S6 active role and concrete contribution during S4 delivery.", rule: "Differentiate host, co-delivery, resource-only and independent work. The number of partners earns no automatic marks." },
    { id: "M07-Q04", dim: "6", q: "How do partners share decisions and resources?", condition: "Supporting detail", source: "S6 roles and contribution, plus a decision example or partner record if available.", rule: "Record a genuine shared decision when claimed. The standard one-line contribution may answer only part of the question." },
    { id: "M07-Q10", dim: "6", q: "What changes result from partner feedback?", condition: "Supporting detail", source: "S6 partner record and any attributable feedback, action and completion evidence.", rule: "Give credit for a feedback-led change only when supported. A feedback or action line can fill the current form gap." },
    { id: "M26-Q01", dim: "7", q: "Can every reported value be traced to source records?", condition: "System check", source: "Linked claim, source section, original file ID, version and Admin review record.", rule: "The Admin must be able to open the referenced original. Retain every claim link when a file is reused." },
    { id: "M26-Q02", dim: "7", q: "Does every claim have relevant dated evidence?", condition: "Approval needed", source: "S7 dated originals from attendance, resources and additional uploads.", rule: "Reconcile the full evidence inventory with the Admin packet. Assess support for the claim and reporting period." },
    { id: "M26-Q04", dim: "7", q: "Does evidence demonstrate implementation rather than only intent?", condition: "Approval needed", source: "S7 originals linked to S4 activities or results and S9 handover or follow-up.", rule: "Distinguish evidence of a plan, completed work, observed change and retained benefit." },
    { id: "M26-Q09", dim: "7", q: "Are missing, zero and not-applicable values distinct?", condition: "System check", source: "Explicit answer state from S4, S5 or S9 and the Admin's review reason.", rule: "Treat missing evidence, a supported zero and a justified inapplicable question as distinct states." },
    { id: "M26-Q17", dim: "7", q: "Are personal and sensitive data appropriately protected?", condition: "Approval needed", source: "S2 consent, S7 project-level privacy and the permissions applied to each original.", rule: "Review restricted and private files through authorized access. Safer sharing choices carry no mark deduction." },
    { id: "M08-Q09", dim: "8", q: "What student learning follows community engagement?", condition: "Project records", source: "S8 learning example, discipline-specific application and supporting work.", rule: "Grade the demonstrated learning and reasoning. The numerical self-rating is descriptive." },
    { id: "M25-Q11", dim: "8", q: "What lessons would be shared with other universities?", condition: "Supporting detail", source: "S8 reflection and S4 limitations or adjustments.", rule: "Identify a lesson another team could act on. Label any transfer recommendation as such." },
    { id: "M03-Q14", dim: "9", q: "How will benefits continue after the project ends?", condition: "Project records", source: "S9 continuation choice, what stops, what transfers and who takes responsibility.", rule: "Assess the handover or reasoned ending. A continuation claim needs a credible mechanism and owner." },
    { id: "M25-Q09", dim: "9", q: "What evidence demonstrates community ownership?", condition: "Supporting detail", source: "S9 handover together with S6 owner role and a host acknowledgment when available.", rule: "Evidence of local decision-making or acceptance supports ownership. A name alone establishes a proposed owner." },
    { id: "M21-Q07", dim: "9", q: "How financially sustainable are programmes?", condition: "Wider data needed", source: "S9 continuing costs, resources, capacity and funding gaps. Check S5 for actual commitments.", rule: "A project can justify its own feasibility. A programme-wide conclusion needs confirmed funding and wider financial records." },
    { id: "M25-Q13", dim: "9", q: "What future development is planned?", condition: "Project records", source: "S9 planned next steps, responsible person, timing, resources and risks.", rule: "Keep planned actions separate from delivered or independently confirmed results." },
    { id: "M06-Q03", dim: "9", q: "Are improvements sustained after support ends?", condition: "After follow-up", source: "A dated post-exit check of the original outcome, linked to the project and evidence.", rule: "A future appointment supports a plan only. Record retention after a repeat observation, and preserve the original approved CII." },
    { id: "M25-Q10", dim: "9", q: "Can another institution replicate or scale the approach?", condition: "If applicable", source: "S9 scale choice, constraints, relevant costs and any record of actual replication.", rule: "Assess realistic transfer conditions when relevant. One-time and site-specific projects can document a sound close-out." },
];

const CRITERION_QUESTIONS: Record<string, readonly string[]> = {
    "1.hoursRequirement": ["M04-Q04"],
    "1.attendanceValidity": ["M04-Q01", "M04-Q04"],
    "1.contributionAgency": ["M25-Q07"],
    "1.participationAccount": ["M04-Q01", "M25-Q07"],
    "2.needAndVoice": ["M03-Q01", "M03-Q02", "M03-Q03"],
    "2.startingPosition": ["M03-Q01", "M03-Q02"],
    "2.objectivesPathway": ["M03-Q06"],
    "2.inclusionSafeguarding": ["M03-Q13"],
    "3.sdgConnection": ["M03-Q08"],
    "3.outcomeLinkedContribution": ["M03-Q08", "M23-Q07"],
    "3.boundedClaims": ["M26-Q07"],
    "4A.completedDelivery": ["M25-Q03", "M25-Q04"],
    "4A.outputsUnits": ["M25-Q03"],
    "4A.reachDeduplication": ["M05-Q01", "M05-Q02"],
    "4A.equitableAccess": ["M05-Q01", "M25-Q04"],
    "4B.observedChange": ["M06-Q01", "M23-Q07"],
    "4B.objectiveAttainment": ["M03-Q06", "M06-Q02"],
    "4B.measurementQuality": ["M06-Q01", "M06-Q12"],
    "4B.credibleContribution": ["M06-Q06"],
    "4B.communityConfirmation": ["M06-Q10"],
    "4B.evaluationImprovement": ["M25-Q04", "M06-Q12"],
    "5.resourceAccount": ["M03-Q11"],
    "5.arithmeticTraceability": ["M21-Q03", "M21-Q06"],
    "5.proportionateAllocation": ["M03-Q11", "M07-Q11"],
    "5.resourceEfficiency": ["M03-Q11", "M21-Q03"],
    "5.responsibleMaterials": ["M21-Q06", "M07-Q11"],
    "6.activeRole": ["M07-Q01"],
    "6.reciprocity": ["M07-Q04"],
    "6.feedbackLearning": ["M07-Q10"],
    "7.participation": ["M26-Q01", "M26-Q02"],
    "7.activities": ["M26-Q02", "M26-Q04"],
    "7.reach": ["M05-Q01", "M26-Q01"],
    "7.outcomes": ["M26-Q04", "M26-Q02"],
    "7.resourcesPartners": ["M07-Q11", "M26-Q01"],
    "7.ethics": ["M26-Q17"],
    "7.coverage": ["M26-Q01", "M26-Q09"],
    "8.personalCivicLearning": ["M08-Q09"],
    "8.academicApplication": ["M08-Q09"],
    "8.competencyDevelopment": ["M08-Q09"],
    "8.ethicalJudgement": ["M25-Q11"],
    "9.retainedBenefits": ["M03-Q14"],
    "9.ownershipHandover": ["M25-Q09"],
    "9.maintenanceFeasibility": ["M21-Q07"],
    "9.followUpRetention": ["M06-Q03", "M25-Q13"],
    "9.adaptationReplication": ["M25-Q10"],
};

/** Question ids linked to one criterion (dimension + R3 criterion key), in bank order. */
export function questionsForCriterion(dimension: string, criterion: string): CiiBankQuestion[] {
    const ids = CRITERION_QUESTIONS[`${dimension}.${criterion}`] ?? [];
    return ids.map((id) => CII_QUESTION_BANK.find((q) => q.id === id)).filter((q): q is CiiBankQuestion => Boolean(q));
}

/** Section filter order used by the bank. */
export const CII_BANK_SECTIONS = ["1", "2", "3", "4A", "4B", "5", "6", "7", "8", "9"] as const;

/** Bank search: id, section, question, source and interpretation, case-insensitive. */
export function filterQuestionBank(query: string, section: string): CiiBankQuestion[] {
    const f = query.trim().toLowerCase();
    return CII_QUESTION_BANK.filter(
        (q) => (!section || q.dim === section) && (!f || [q.id, `section ${q.dim}`, q.q, q.condition, q.source, q.rule].join(" ").toLowerCase().includes(f)),
    );
}
