/**
 * Five-level guide for each R3 criterion: what Missing / Basic / Sound / Strong / Exceptional mean
 * for that criterion. Reference text for the Admin only. It never changes a mark: the points for a
 * level are always weight × the locked anchor factor, and the server recomputes every total.
 *
 * Wording for Dimensions 1–8 comes from the CIEL PK revised analyser rubric text, matched to the R3
 * criterion with the same purpose. R3 Dimension 9 has its own five criteria with no matching text
 * there, so it shows the guidance the AI scorer is given for that criterion instead.
 *
 * No imports, so the node:test suite loads it directly.
 */

export type LevelGuide = {
    /** Five descriptions in anchor order (Missing → Exceptional), or null when only the general ladder applies. */
    levels: readonly [string, string, string, string, string] | null;
    /** Extra marking note for the criterion, when there is one. */
    note?: string;
};

type GuideEntry = { levels: readonly string[]; note?: string };

const GUIDE: Record<string, Record<string, GuideEntry>> = {
    "1": {
        hoursRequirement: {
            levels: [
                "No reliable individual total is established.",
                "A team total or estimated figure is given with limited allocation.",
                "Individual hours are calculable, with unresolved entry details identified.",
                "Each member meets the configured minimum on eligible, dated entries.",
                "Each member meets the minimum on a fully reconciled ledger with overlaps and breaks accounted for.",
            ],
            note: "Hours above the configured minimum earn no volume bonus. A shortfall must be resolved before final approval.",
        },
        attendanceValidity: {
            levels: [
                "Session records are absent or conflict materially.",
                "Isolated entries have incomplete dates, times or ownership.",
                "Most sessions can be traced to a person, date, and activity.",
                "The individual ledger is coherent and linked to supporting material.",
                "Each session can be traced end to end, including corrections and shared-session links.",
            ],
            note: "Several members may attend the same session. Deduplicate a person's time, while retaining every member's participation.",
        },
        contributionAgency: {
            levels: [
                "No individual contribution is identifiable.",
                "A title is supplied with little account of the work.",
                "A member's task and output are identifiable.",
                "Specific decisions or contributions are attributable to individual members.",
                "The record shows who decided, who acted and how their distinct contributions affected delivery.",
            ],
            note: "A team member can demonstrate agency through a specific task or adjustment without a leadership title.",
        },
        participationAccount: {
            levels: [
                "The record does not describe the work.",
                "Entries repeat generic tasks.",
                "Several entries explain what the student actually did.",
                "Dated entries give specific work and its purpose.",
                "Concise, dated accounts explain choices, adjustments and resulting work across the project.",
            ],
        },
    },
    "2": {
        needAndVoice: {
            levels: [
                "The need is absent or materially contradicted.",
                "A broad concern is stated with no clear source.",
                "The group and problem are specific and one source is identified.",
                "The need is grounded in relevant observation or attributable community input.",
                "Relevant sources establish the priority, who identified it and how it shaped the design.",
            ],
            note: "A paraphrased consultation or suitable nonhuman site assessment can establish the need.",
        },
        startingPosition: {
            levels: [
                "No starting condition is established.",
                "A starting condition is asserted in broad terms.",
                "The population or site and initial condition are identifiable.",
                "A dated or attributable starting point defines the relevant group or site.",
                "The baseline, boundaries, method and limitations are documented and comparable to the intended result.",
            ],
        },
        objectivesPathway: {
            levels: [
                "An objective cannot be identified from the available records.",
                "An aspiration is given with little connection to the need.",
                "The intended change and proposed activity are connected.",
                "A specific objective plausibly connects the need, activity and expected result.",
                "The original objective, mechanism and assumptions give a checkable basis for reviewing attainment.",
            ],
            note: "If the report has no separate objective box, use the approved opportunity or another attributable original record.",
        },
        inclusionSafeguarding: {
            levels: [
                "Material risks are ignored or contradicted by the record.",
                "Risk or consent is asserted with little practical detail.",
                "Relevant risks or the basis for low risk and a response are described.",
                "A responsible person, proportionate controls and unresolved risks are documented.",
                "The controls, consent where relevant and response to actual risks can be checked against delivery.",
            ],
            note: "For low-risk work, assess the documented risk assessment and proportionate controls.",
        },
    },
    "3": {
        sdgConnection: {
            levels: [
                "The stated goal has no discernible connection to the work.",
                "A goal is named with a generic rationale.",
                "A plausible link is made to the goal or local target.",
                "The actual activity and local objective explain the selected alignment.",
                "The claim is precisely connected to the goal, local conditions and a supported contribution.",
            ],
            note: "Extra SDGs or an optional official indicator carry no automatic points.",
        },
        outcomeLinkedContribution: {
            levels: [
                "The SDG claim has no delivered work behind it.",
                "An intention is presented as the contribution.",
                "A delivered output is tied to the goal with its scope stated.",
                "A supported result, or a carefully bounded output contribution, explains who or what benefited.",
                "The contribution logic is explicit, traceable and makes the strength of outcome evidence clear.",
            ],
        },
        boundedClaims: {
            levels: [
                "The same outcome is inflated or a material SDG claim is contradicted.",
                "The scope or counting method is unclear.",
                "The local scope is stated and major overclaims are avoided.",
                "Overlapping classifications and material limitations are explicit.",
                "Each claim points to a unique underlying result and remains consistent wherever reused.",
            ],
        },
    },
    "4A": {
        completedDelivery: {
            levels: [
                "No delivery is established.",
                "Planned activities are listed with unclear status.",
                "Completed, partial or cancelled work is identified.",
                "Dated actions and documented adaptations support what was delivered.",
                "The delivery sequence, changes and limits reconcile to the records for every material activity.",
            ],
        },
        outputsUnits: {
            levels: [
                "No deliverable or scope is established.",
                "A product or service is named with unclear extent.",
                "The principal deliverable and a defensible unit or description are available.",
                "Outputs are specific, auditable and linked to activities.",
                "All material outputs reconcile to records, units and scope, including any qualitative deliverable.",
            ],
            note: "If a count is inappropriate, assess a directly inspectable qualitative deliverable and its scope.",
        },
        reachDeduplication: {
            levels: [
                "An unsupported count or scope is presented as established.",
                "Potential or repeat reach is reported with unclear boundaries.",
                "Unique reach, unconfirmed reach or physical scope is classified appropriately.",
                "The actual reach or physical scope is supported and repeat encounters are treated correctly.",
                "An independent reader can reproduce the count or physical coverage and its limitations.",
            ],
            note: "For environmental or systems work, use area, assets, service sites or another defensible measure. For uncertain reach, assess the honest boundary and method.",
        },
        equitableAccess: {
            levels: [
                "Material exclusion or incomplete delivery is concealed.",
                "Access or coverage is asserted without a clear population or site.",
                "The intended scope and some barriers or completion limits are identified.",
                "The team explains who or what was covered, barriers and a practical response.",
                "The record demonstrates accessible delivery or site coverage and transparently accounts for omissions.",
            ],
            note: "Use accessibility of a system, site or resulting service where there are no direct human beneficiaries.",
        },
    },
    "4B": {
        observedChange: {
            levels: [
                "No observed change is evidenced, or a delivered output is presented as proof of change.",
                "An anecdotal change is clearly attributed to its observer.",
                "A specific qualitative or quantitative change is reported with its starting context.",
                "Comparable observations support a bounded change in the same group or site.",
                "Dated, comparable records substantiate the change, scope and any missing observations.",
            ],
            note: "When no change is measured yet, credit delivered work in 4A and truthful uncertainty below. Reserve change marks for a supported observation.",
        },
        objectiveAttainment: {
            levels: [
                "The claimed achievement has no objective or result behind it.",
                "Success is asserted against a broad aim.",
                "The result is compared to an identifiable aim.",
                "The extent and limits of attainment are documented against the original aim.",
                "Attributable records substantiate full, partial or unmet attainment against a clear target.",
            ],
        },
        measurementQuality: {
            levels: [
                "The basis of the result is absent or contradictory.",
                "A source is named without method or coverage.",
                "The method, source and a material limitation are described.",
                "The group or site, dates, method, missing data and limits are traceable.",
                "Comparable records and a proportionate check substantiate the result and bound uncertainty.",
            ],
            note: "A documented qualitative method can earn every level. Missing outcome data can support an honest limitations judgement.",
        },
        credibleContribution: {
            levels: [
                "Sole causation is asserted without support.",
                "A possible link to the work is stated.",
                "A plausible contribution and relevant limits are described.",
                "Delivery, timing, partner contributions and other explanations are considered.",
                "Converging sources support the bounded contribution and explain remaining alternatives.",
            ],
        },
        communityConfirmation: {
            levels: [
                "A community view or effect is claimed without a source.",
                "A narrow observation is identified as such.",
                "Relevant observations and gaps in community feedback are documented.",
                "An appropriate perspective and any unexpected benefit, harm or uncertainty are examined.",
                "Material implications are corroborated and the response or remaining limits are traceable.",
            ],
            note: "Independent projects can use user observations, site checks or other proportionate perspectives. No signed partner letter is prescribed.",
        },
        evaluationImprovement: {
            levels: [
                "No learning or response is recorded.",
                "A generic improvement is suggested.",
                "A concrete limitation and possible response are linked.",
                "A recorded finding led to an adjustment or a specific feasible next step.",
                "The finding, decision, action and its result or verification plan are traceable.",
            ],
        },
    },
    "5": {
        resourceAccount: {
            levels: [
                "The inputs required for the reported work are unexplained.",
                "Some inputs are named without source or purpose.",
                "The main inputs, including team effort, are identified.",
                "Material inputs are linked to their source, use and quantity where relevant.",
                "The complete account reconciles team effort, external support and delivered work.",
            ],
            note: "A time-only project can earn full credit from a reconciled account of the effort and what it enabled.",
        },
        arithmeticTraceability: {
            levels: [
                "A material total cannot be reconciled.",
                "Quantities or units are ambiguous.",
                "The main totals and units can be followed.",
                "Cash, in-kind and time reconcile separately with a source.",
                "An independent reviewer can reproduce totals and valuation assumptions without duplication.",
            ],
            note: "For effort-only activity, check person-hours and the dated ledger. No receipt is expected for unpaid time.",
        },
        proportionateAllocation: {
            levels: [
                "Material resources or effort have no stated use.",
                "Use is named in general terms.",
                "Most resources link to a relevant activity.",
                "A specific allocation and accountable recipient or user are documented.",
                "Allocation, custody and use are reconciled to delivered work across all material inputs.",
            ],
        },
        resourceEfficiency: {
            levels: [
                "No link between inputs and delivery is established.",
                "The team asserts that the project was efficient.",
                "The record explains a plausible use of effort or materials.",
                "A specific choice or trade-off is justified against delivery.",
                "The resource choice is supported by proportionate comparisons, constraints or observed use.",
            ],
            note: "Spend, fundraising totals and donor count do not increase this mark by themselves.",
        },
        responsibleMaterials: {
            levels: [
                "Material waste or unexplained disposal is left unresolved.",
                "Responsible use is asserted generally.",
                "The team explains how materials or time were used responsibly.",
                "A concrete record shows care, reuse, handover or economical use of effort.",
                "Responsibility for the final use or closure is demonstrably accounted for.",
            ],
        },
    },
    "6": {
        activeRole: {
            levels: [
                "Named collaboration or independent delivery is contradicted.",
                "A name or label substitutes for a clear role.",
                "Roles or the independent route are identified.",
                "Actual responsibilities and resource-only support are distinguished.",
                "The reported contributions and boundaries of responsibility are fully traceable.",
            ],
            note: "For independent work, identify who carried out, authorized or received the work where relevant. Outside partners are optional.",
        },
        reciprocity: {
            levels: [
                "Shared influence is claimed with no supporting account.",
                "Cooperation is described generically.",
                "A concrete interaction or independent decision process is described.",
                "The record shows whose input affected a decision or how independent work respected local needs.",
                "An attributable example shows how feedback or local constraints changed the approach and why.",
            ],
        },
        feedbackLearning: {
            levels: [
                "Feedback or learning is claimed without any record, or no learning is demonstrated.",
                "An identifiable observation is reported with limited detail.",
                "A specific feedback point or proportionate independent review is documented.",
                "A specific response is linked to an attributable observation.",
                "The feedback, agreed action and resulting change can be traced to records.",
            ],
            note: "For independent work use a documented user response, team review or site check and action. A donor contact or automatic thank-you earns no feedback marks.",
        },
    },
    "7": {
        participation: {
            levels: [
                "No original supports the claimed participation.",
                "A record suggests presence with little date or member context.",
                "Originals support material participation with identified gaps.",
                "Dated originals align with the relevant participants and sessions.",
                "The reviewer can reconcile individual attendance to proportionate originals without double counting.",
            ],
        },
        activities: {
            levels: [
                "No original supports the claimed delivery.",
                "A file suggests activity but provides little context.",
                "Originals substantiate some delivery and its broad scope.",
                "Dated records substantiate the main outputs and their units.",
                "The reviewed originals allow all material delivery claims to be reconciled.",
            ],
        },
        reach: {
            levels: [
                "A scope or reach claim has no support.",
                "A record indicates some reach, with unclear coverage.",
                "An original supports the stated method with acknowledged gaps.",
                "Records substantiate the bounded count or physical coverage.",
                "The count, deduplication or physical scope is reproducible from the inspected records.",
            ],
            note: "If human reach is inapplicable, evaluate the file supporting the actual site, system or asset coverage at the same weight.",
        },
        outcomes: {
            levels: [
                "No original establishes an observed change.",
                "An identifiable original supports only a limited observation.",
                "A relevant record supports the direction of change with stated gaps.",
                "Comparable or corroborating originals support the main result.",
                "Reviewed originals establish a bounded change and its limitations with a reproducible method.",
            ],
            note: "If no outcome is claimed, use the alternative route to assess the documented observation window and limits. Record that no change has been verified; L6 requires actual post-exit retention.",
        },
        resourcesPartners: {
            levels: [
                "Material input or partner claims lack support.",
                "A record suggests a contribution with limited detail.",
                "Originals substantiate the main resource or role with gaps.",
                "Originals reconcile material contributions and active roles.",
                "Quantities, source, custody or use and responsibility are all traceable in the originals.",
            ],
            note: "For effort-only or independent work, inspect dated effort, delivery and responsibility records at the same weight.",
        },
        ethics: {
            levels: [
                "A material harm or unaddressed consent issue is present.",
                "Protection measures are asserted with unresolved detail.",
                "The handling is proportionate with stated limitations.",
                "Inspected originals and access choices are consistent with the recorded consent and purpose.",
                "Records demonstrate proportionate protection, responsible access and resolution of material concerns.",
            ],
            note: "Restricted and Private evidence is eligible for the same marks as Public evidence.",
        },
        coverage: {
            levels: [
                "The inventory or material claim linkage is unusable.",
                "The link between files and main claims is unclear.",
                "Most material claims have identifiable records, with gaps listed.",
                "Reconciled files cover the principal claims and exceptions are explicit.",
                "Every material claim is traceable to the appropriate original or clearly recorded as unsupported.",
            ],
        },
    },
    "8": {
        personalCivicLearning: {
            levels: [
                "No identifiable learning is presented.",
                "General positive feelings are described.",
                "A concrete learning example is given.",
                "The student connects a specific event, judgement and learning.",
                "The reflection demonstrates changed practice or perspective, grounded in the student's own work.",
            ],
        },
        academicApplication: {
            levels: [
                "No applied learning can be identified.",
                "A discipline or skill is merely named.",
                "A concept or skill is linked to an activity.",
                "A specific application explains how the student made a decision.",
                "The record shows how the concept informed practice and how experience refined the student's understanding.",
            ],
            note: "Voluntary, course or credit-bearing work has equal access to every level.",
        },
        competencyDevelopment: {
            levels: [
                "A competency claim lacks any example.",
                "Only ratings or a list of skills is supplied.",
                "A skill is illustrated by a real task.",
                "The student's actions and outcomes support the claimed growth.",
                "The record shows growth over time or a clear change in independent capability.",
            ],
            note: "The size or average of self-ratings earns no automatic marks.",
        },
        ethicalJudgement: {
            levels: [
                "No judgement or practical lesson is evident.",
                "An abstract lesson is offered.",
                "A specific lesson is linked to a project experience.",
                "A reasoned decision and practical next step follow from the experience.",
                "The reflection examines trade-offs, gives evidence and specifies a feasible change to future practice.",
            ],
        },
    },
};

/** R3 Dimension 9: the guidance the AI scorer receives for each criterion (cii-v4-5 prompt). */
const DIM9_SCORER_GUIDANCE: Record<string, string> = {
    retainedBenefits:
        "The report explains what continues and what stops, and separates achieved continuation from an expectation or a dependency on others.",
    ownershipHandover:
        "Appropriate people can use and maintain what remains. Handover, local capacity and acceptance are supported where relevant; a named continuity owner is strong evidence.",
    maintenanceFeasibility:
        "Recurring resources, maintenance or a responsible completion route are realistic and proportionate, with no unsupported funding assumption.",
    followUpRetention:
        "A suitable later check (timing, method, who confirms) establishes whether benefits or use persisted. A specific, dated plan with a named responsible person earns planning credit (Sound/Strong); observed retention with corroboration is required for Exceptional. No plan at all is Missing.",
    adaptationReplication:
        "Scaling or replication judgements fit the context and constraints, with practical lessons and appropriate action. Scalability is not mandatory; an honest \"not replicable, because…\" can be Strong.",
};

export const LEVEL_PERCENT = [0, 50, 70, 85, 100] as const;

/** The level guide for one criterion, or null when the criterion is not part of the R3 table. */
export function levelGuideFor(dimension: string, criterion: string): LevelGuide | null {
    const entry = GUIDE[dimension]?.[criterion];
    if (entry && entry.levels.length === 5) {
        return { levels: entry.levels as unknown as LevelGuide["levels"], ...(entry.note ? { note: entry.note } : {}) };
    }
    if (dimension === "9" && DIM9_SCORER_GUIDANCE[criterion]) {
        return { levels: null, note: DIM9_SCORER_GUIDANCE[criterion] };
    }
    return null;
}
