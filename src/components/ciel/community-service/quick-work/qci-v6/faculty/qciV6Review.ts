/**
 * QCI Open Event v6: the wording and lists the faculty, organisation and CIEL PK screens derive from
 * a backend view (client prototype v6: approvalChain, creditChain, renderFacultyReview, renderCielReview,
 * renderOrg, renderAfter). Pure functions with type-only imports, so node tests can load this file.
 */
import type {
    QciOrgRole,
    QciV6CielView,
    QciV6DeskBase,
    QciV6OrgRow,
    QciV6OrgView,
    QciV6RosterRow,
    QciV6Stage,
    QciV6Stats,
} from "@/utils/qciV6Types";

export type ChainStep = { who: string; what: string; state: "done" | "now" | "wait" | "skip" };

const STAGES: QciV6Stage[] = ["draft", "endorse", "open", "live", "close", "faculty", "host", "ciel", "approved"];

/** "How are you hosting / taking part?" (the backend's QCI_ORG_HOW; CIEL PK's phone record uses it too). */
export const QCI_V6_ORG_HOW: Record<QciOrgRole, readonly string[]> = {
    host: ["We provide the venue", "We run the activity with the students", "Both"],
    partner: ["Our team will attend", "We are giving resources or funding", "Both"],
};

const ORG_TAKE: Record<QciOrgRole, string> = { host: "is hosting the event", partner: "is taking part" };

/** The most a student can earn in one day (9 hours), as the CIEL PK rule check states it. */
export const QCI_V6_DAILY_HOURS = 9;

/** Highest headcount an organisation can give. */
export const QCI_V6_MAX_HEADCOUNT = 5000;

/** "A", "A and B", "A, B and C". */
export function namesLine(names: readonly string[]): string {
    const list = names.filter(Boolean);
    if (list.length <= 1) return list[0] ?? "";
    return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

export function waitingOrgs<T extends Pick<QciV6OrgRow, "status">>(orgs: readonly T[]): T[] {
    return orgs.filter((o) => o.status !== "confirmed");
}

/** "1 student", "3 students". */
export function plural(n: number, word: string): string {
    return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** Before the event: who approves, in order (prototype approvalChain). */
export function approvalSteps(v: Pick<QciV6DeskBase, "stage" | "event" | "orgs" | "endorsedBy">): ChainStep[] {
    const past = STAGES.indexOf(v.stage) > 1;
    return [
        { who: v.event.leadName || "Team lead", what: "Event created", state: "done" },
        {
            who: past && v.endorsedBy === "ciel" ? "CIEL PK" : v.event.facultyName || "Faculty",
            what: past ? "Approved" : "Faculty, deciding now",
            state: past ? "done" : "now",
        },
        { who: "Registration", what: past ? "Open" : "Opens by itself", state: past ? "done" : "wait" },
        ...v.orgs.map<ChainStep>((o) => ({
            who: o.name,
            what: o.status === "confirmed" ? "Confirmed" : past ? "Asked. Needed to publish" : "Asked next. Needed to publish",
            state: o.status === "confirmed" ? "done" : past ? "now" : "wait",
        })),
    ];
}

/** After the report: who signs off before hours count and the record is published (prototype creditChain). */
export function creditSteps(
    v: Pick<QciV6DeskBase, "stage" | "event" | "orgs" | "timers" | "headcountStatus" | "published">,
): ChainStep[] {
    const at: Partial<Record<QciV6Stage, number>> = { faculty: 0, host: 1, ciel: 2, approved: 3 };
    const i = at[v.stage] ?? -1;
    const s = (k: number): ChainStep["state"] => (i > k ? "done" : i === k ? "now" : "wait");
    const hc = v.timers.headcount.orgName;
    const waiting = waitingOrgs(v.orgs).map((o) => o.name);
    const steps: ChainStep[] = [{ who: v.event.facultyName || "Faculty", what: i > 0 ? "Approved the record" : "Faculty, reviewing", state: s(0) }];
    if (hc) {
        const confirmed = v.headcountStatus === "confirmed";
        steps.push({
            who: hc,
            what: i > 1 ? (confirmed ? "Confirmed the headcount" : "Did not reply in 7 days") : "Confirms the headcount",
            state: i > 1 && !confirmed ? "skip" : s(1),
        });
    }
    steps.push(
        { who: "CIEL PK", what: i > 2 ? "Gave final approval" : "Final approval", state: s(2) },
        { who: "Hours", what: i > 2 ? "Credited" : "Added automatically", state: i > 2 ? "done" : "wait" },
        {
            who: "Published",
            what: v.published ? "On the Impact Wall" : waiting.length ? `Needs ${namesLine(waiting)}` : "By itself",
            state: v.published ? "done" : i > 2 ? "now" : "wait",
        },
    );
    return steps;
}

/** The faculty's review lists: the lead, the exceptions the lead resolved, and the system's random sample. */
export function reviewLists(v: Pick<QciV6DeskBase, "roster" | "sample">): {
    lead: QciV6RosterRow | null;
    exceptions: QciV6RosterRow[];
    sample: QciV6RosterRow[];
    autoVerified: number;
} {
    const live = v.roster.filter((r) => r.registration === "registered");
    const byId = new Map(live.map((r) => [r.id, r]));
    return {
        lead: live.find((r) => r.isLead) ?? null,
        exceptions: live.filter((r) => !r.isLead && r.checkInAt && r.flags.length > 0 && r.leadDecision !== ""),
        sample: v.sample.map((id) => byId.get(id)).filter((r): r is QciV6RosterRow => Boolean(r)),
        autoVerified: live.filter((r) => !r.isLead && (r.status === "verified" || r.inSample)).length,
    };
}

/** "5 auto-verified, 2 cleared by lead with a reason, 1 not credited, 0 no-show". */
export function verificationLine(s: Pick<QciV6Stats, "verified" | "cleared" | "rejected" | "noout" | "noshow">, comeAndGo: boolean): string {
    return `${s.verified} auto-verified, ${s.cleared} cleared by lead with a reason, ${s.rejected} not credited, ${comeAndGo ? `${s.noout} did not check out, ` : ""}${s.noshow} no-show`;
}

/** The crowd totals for the current stage (prototype crowdBlock), as [value, label] pairs. */
export function liveTotals(v: Pick<QciV6DeskBase, "stage" | "stats" | "event">): Array<[number, string]> {
    const s = v.stats;
    const own = v.event.timeMode === "own";
    if (v.stage === "draft" || v.stage === "endorse") return [];
    if (v.stage === "open") {
        return [
            [s.registered, `of ${s.capacity} registered`],
            [s.spotsLeft, "spots left"],
        ];
    }
    if (v.stage === "live") {
        return [
            [s.checkedIn, `of ${s.registered} checked in`],
            [s.onsite, own ? "here now" : "checked in"],
            [s.left, own ? "checked out" : "left early"],
            [Math.max(0, s.registered - s.checkedIn), "not arrived"],
        ];
    }
    const first: [number, string] = [s.credited, v.stage === "approved" ? "students credited" : `verified, of ${s.checkedIn} who checked in`];
    const rest: Array<[number, string]> = [
        [s.verified, "auto-verified"],
        [s.cleared, "cleared by lead"],
        [s.flagged, "need review"],
        [s.noout, "no check-out"],
        [s.noshow, "no-show"],
        [s.rejected, "not credited"],
    ];
    return [first, ...rest.filter(([n]) => n > 0)];
}

/** What the record screen says once the report is in (prototype renderAfter). */
export function afterText(v: Pick<QciV6DeskBase, "stage" | "event" | "orgs" | "timers" | "published">): { title: string; intro: string } {
    const waiting = namesLine(waitingOrgs(v.orgs).map((o) => o.name));
    if (v.stage === "approved") {
        return v.published
            ? { title: "Event published", intro: "It is on the Impact Wall, and hours are on each verified student’s Quick Impact Log." }
            : {
                  title: "Approved, not published yet",
                  intro: `Students have their hours. The event is published as soon as ${waiting || "every organisation"} confirms.`,
              };
    }
    const intro =
        v.stage === "faculty"
            ? `With ${v.event.facultyName || "faculty"} for review. Nothing for you to do now.`
            : v.stage === "host"
              ? `Faculty approved. ${v.timers.headcount.orgName || "The organisation"} has 7 days to confirm the headcount. If they do not reply, the record moves on with that noted.`
              : "Waiting for CIEL PK’s final approval.";
    return { title: "Report submitted", intro };
}

/** CIEL PK's "Approvals so far" (prototype renderCielReview). */
export function approvalsSoFar(
    v: Pick<QciV6CielView, "event" | "orgs" | "endorsedBy" | "roster" | "headcountCheck" | "headcountStatus" | "headcount" | "timers">,
): Array<{ ok: boolean; text: string }> {
    const faculty = v.event.facultyName || "Faculty";
    const rejected = v.roster.filter((r) => r.facultyRejected).length;
    const hcName = v.headcountCheck.orgName || v.timers.headcount.orgName || "The organisation";
    const out: Array<{ ok: boolean; text: string }> = [
        { ok: true, text: `${v.endorsedBy === "ciel" ? "CIEL PK" : faculty} approved the event before registration opened.` },
        ...v.orgs.map((o) =>
            o.status === "confirmed"
                ? { ok: true, text: `${o.name} confirmed it ${ORG_TAKE[o.role]}${o.answeredBy === "ciel" ? ", recorded by CIEL PK by phone" : ""}.` }
                : {
                      ok: false,
                      text: `${o.name} ${o.status === "no" ? "says it is not involved" : "has not confirmed"}. The record stays unpublished until this is settled.`,
                  },
        ),
        {
            ok: true,
            text: `${faculty} approved the record after the lead’s attendance, the exceptions and a random sample${rejected ? `, rejecting ${rejected}` : ""}.`,
        },
    ];
    if (v.headcountStatus === "confirmed") {
        out.push({ ok: true, text: `${hcName} confirmed the event and about ${v.headcount ?? v.headcountCheck.headcount ?? 0} students afterwards.` });
    } else if (v.headcountStatus === "noreply") {
        out.push({ ok: false, text: `${hcName} did not confirm the headcount within 7 days.` });
    } else if (!v.timers.headcount.orgName) {
        out.push({ ok: true, text: "No organisation was involved." });
    } else {
        out.push({ ok: false, text: `${hcName} has not confirmed the headcount yet.` });
    }
    return out;
}

/** CIEL PK's final button: publish at once when every organisation confirmed, otherwise credit and wait. */
export function finalButtonLabel(orgs: ReadonlyArray<Pick<QciV6OrgRow, "status">>): string {
    return waitingOrgs(orgs).length ? "Approve and credit hours" : "Approve and publish";
}

/** The organisation's decision screen wording (prototype renderOrgDecision). */
export function orgDecisionText(v: Pick<QciV6OrgView, "org" | "ended" | "canAskChange" | "event">): {
    title: string;
    intro: string;
    how: string;
    check: string;
    yes: string;
    more: string;
    answered: string;
} {
    const h = v.org.role === "host";
    const ended = v.ended;
    const name = v.org.name;
    return {
        title: ended ? (h ? "Did you host this event?" : "Did you take part in this event?") : h ? "Are you hosting this event?" : "Are you taking part in this event?",
        intro: `${name}, please check the details and confirm. The event is published only after you do.`,
        how: ended ? "What was your part?" : h ? "How are you hosting?" : "How are you taking part?",
        check: `The date, time and ${v.event.online ? "platform" : "venue"} ${ended ? "were" : "are"} right, and I can answer for ${name}.`,
        yes: ended ? (h ? "Yes, we hosted it" : "Yes, we took part") : h ? "Yes, we are hosting" : "Yes, we are taking part",
        more: v.canAskChange ? "Something is wrong, or we are not involved" : "We are not involved",
        answered:
            v.org.status === "no" || v.org.status === "change"
                ? `You answered: ${v.org.status === "no" ? "we are not involved" : "please change something"}. The team lead has been told. If that has changed, you can still confirm below.`
                : "",
    };
}

/** After the organisation confirmed: heading and the totals-only line (prototype renderOrg). */
export function orgConfirmedText(v: Pick<QciV6OrgView, "stage" | "published" | "org" | "totals" | "waitingNames">): { title: string; intro: string } {
    if (v.stage === "approved") {
        return v.published
            ? { title: "Your event is published", intro: `It is on the Impact Wall, with ${v.org.name} on the record.` }
            : { title: "Thank you, confirmed", intro: `It is published once ${namesLine(v.waitingNames) || "every organisation"} confirms too.` };
    }
    const t = v.totals ?? { registered: 0, checkedIn: 0 };
    const msg: Partial<Record<QciV6Stage, string>> = {
        open: `${t.registered} students registered so far.`,
        live: `${t.checkedIn} of ${t.registered} registered students have checked in.`,
        close: "The team lead is writing the report.",
        faculty: "Faculty is reviewing the record.",
        host: "The headcount is being confirmed.",
        ciel: "CIEL PK is giving the final approval.",
    };
    return { title: "You’re confirmed", intro: msg[v.stage] ?? "" };
}

/** The organisation's headcount: a whole number from 0 to 5000. */
export function readHeadcount(raw: string): { value: number } | { error: string } {
    const t = String(raw ?? "").trim();
    const n = Number(t);
    if (!t || !Number.isInteger(n) || n < 0 || n > QCI_V6_MAX_HEADCOUNT) return { error: "Enter a whole number." };
    return { value: n };
}

/** Manual marks per marshal against the cap, widest first, with the bar width in percent. */
export function markerRows(m: { cap: number; markers: ReadonlyArray<{ userId: string; name: string; count: number }> }): Array<{ key: string; name: string; count: number; pct: number; over: boolean }> {
    const cap = m.cap > 0 ? m.cap : 15;
    return [...m.markers]
        .sort((a, b) => b.count - a.count)
        .map((x) => ({ key: x.userId || x.name, name: x.name || "Someone", count: x.count, pct: Math.min(100, Math.round((x.count / cap) * 100)), over: x.count > cap }));
}
