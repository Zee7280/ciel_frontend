/**
 * QCI Open Event v6: the built-in SDG analyser (the client's prototype "SDG ANALYSER", offline keyword engine).
 * It reads the title and description, suggests up to four goals with a strength, an SDG target and the
 * student's own words, and writes a starting sentence for "How does this event contribute?".
 * It only suggests: the lead chooses, and faculty sees both. No imports, so `npm test` loads it directly.
 */

export const SDG_NAMES = [
    "No Poverty",
    "Zero Hunger",
    "Good Health and Well-being",
    "Quality Education",
    "Gender Equality",
    "Clean Water and Sanitation",
    "Affordable and Clean Energy",
    "Decent Work and Economic Growth",
    "Industry, Innovation and Infrastructure",
    "Reduced Inequalities",
    "Sustainable Cities and Communities",
    "Responsible Consumption and Production",
    "Climate Action",
    "Life Below Water",
    "Life on Land",
    "Peace, Justice and Strong Institutions",
    "Partnerships for the Goals",
] as const;

export const SDG_DESCRIPTION_MIN = 40;
export const SDG_WHY_MAX = 400;
export const SDG_MAX_GOALS = 5;

export type SdgStrength = "strong" | "likely" | "possible";
export const SDG_STRENGTH_LABEL: Record<SdgStrength, string> = { strong: "Strong match", likely: "Good match", possible: "Possible" };

export type SdgSuggestion = {
    sdg: number;
    target: string;
    aim: string;
    quote: string;
    words: string[];
    strength: SdgStrength;
    line: string;
    note?: string;
};

export type SdgAnalyserInput = {
    title: string;
    description: string;
    activityType: string;
    orgs: ReadonlyArray<{ name: string }>;
};

/** goal | target | weight | words to look for | what that target is about | words that must not come just before */
type LexEntry = [number, string, number, RegExp, string, RegExp?];

const SDG_LEX: ReadonlyArray<LexEntry> = [
  [1,"1.2",3.5,/\bpoverty\b|\b(low[- ]income|deserving|needy|underprivileged|destitute|poor)\s+(famil|people|household|communit|student|child|area|women|patient)\w*/i,"reducing poverty"],
  [1,"1.2",4,/\b(cloth(es|ing)?|blankets?|quilts?|sweaters?|jackets?|shoes)\b/i,"helping families in poverty meet basic needs"],
  [1,"1.2",2.5,/\bzakat\b|\beid gifts?\b/i,"helping families in poverty meet basic needs"],
  [1,"1.5",3,/\bflood[- ]?(relief|affected|victims?|hit)\b|\bearthquake\b|\bdisaster relief\b/i,"helping people in poverty recover from disasters"],
  [1,"1.2",1.5,/\bdonat(e|ion|ions|ing)\b/i,"helping families in poverty meet basic needs",/blood\s$/i],
  [2,"2.1",4,/\bhung(er|ry)\b|\bmeals?\b|\bfood (drive|packs?|banks?|parcels?|distribution|hampers?|bags?)\b|\biftar\b|\bration\b|\brashan\b|\bkhana\b|\bfeed(ing)?\b/i,"ending hunger and giving people access to food"],
  [2,"2.2",4,/\bmalnutrition\b|\bmalnourish\w*|\bstunt(ing|ed)\b|\bnutrition\w*/i,"ending malnutrition"],
  [2,"2.4",3.5,/\bfarm(er|ers|ing)\b|\bagricultur\w*|\bkitchen gardens?\b|\bcrops?\b/i,"sustainable farming and food production"],
  [3,"3.4",4.5,/\b(breast )?cancer\b|\bpinktober\b|\bdiabet\w*|\bheart disease\b|\bhypertension\b|\bblood pressure\b/i,"preventing non-communicable disease"],
  [3,"3.4",4.5,/\bmental health\b|\bdepression\b|\banxiety\b|\bstress management\b|\bwell-?being\b/i,"promoting mental health and well-being"],
  [3,"3.8",4.5,/\bblood (donat\w*|camp|drive|bank)\b|\b(medical|health|eye|dental) (camp|screening|check-?ups?)\b|\bfree (medicines?|check-?ups?)\b|\bkhoon\b|\bhospitals?\b|\bclinics?\b|\bpatients?\b/i,"access to essential health care"],
  [3,"3.3",4.5,/\bdengue\b|\bmalaria\b|\bpolio\b|\bhepatitis\b|\btuberculosis\b|\bhiv\b|\bvaccin\w*|\bimmuni[sz]\w*/i,"ending communicable diseases"],
  [3,"3.6",4.5,/\broad safety\b|\btraffic\b|\bhelmets?\b|\bseat ?belts?\b/i,"reducing road traffic deaths and injuries"],
  [3,"3.5",4.5,/\bdrug (abuse|addiction|use|awareness)\b|\bsubstance abuse\b|\bsmoking\b|\btobacco\b|\bvaping\b|\banti-?narcotics?\b/i,"preventing substance abuse"],
  [3,"3.7",3.5,/\bmaternal\b|\bpregnan\w*|\breproductive\b|\bmenstrua\w*/i,"reproductive health care and information"],
  [3,"3.8",2.5,/\bfirst aid\b|\bcpr\b|\bsehat\b|\bhealth\b/i,"access to essential health care"],
  [4,"4.1",4,/\bout[- ]of[- ]school\b|\btutor\w*|\bteach(ing|es)?\b|\bschool (supplies|bags?|children|students|kids)\b|\bstationery\b|\bnotebooks?\b|\bbook (drive|donation|bank)\b|\bbooks\b/i,"good-quality primary and secondary schooling"],
  [4,"4.6",4,/\bliteracy\b|\breading (circles?|clubs?|sessions?)\b|\bread and write\b|\bstorytelling\b/i,"literacy and numeracy",/(digital|financial|legal|media)\s$/i],
  [4,"4.3",4.5,/\bscholarships?\b|\badmissions?\b|\bhigher education\b|\bvocational\b|\bcareer (counsel\w*|guidance)\b/i,"access to university and vocational education"],
  [4,"4.4",4,/\bdigital (skills?|literacy|safety)\b|\bcomputer (skills?|class\w*|training)\b|\bcoding\b|\bAI tools?\b|\bartificial intelligence\b|\bfreelanc\w*|\bemployab\w*|\bcv writing\b|\bskills? (workshops?|training|development|sessions?)\b/i,"skills young people need for work"],
  [4,"4.5",4,/\bspecial (needs|education|children)\b|\bdisabilit\w*|\bdisabled\b|\bdeaf\b|\bvisually impaired\b|\bautis\w*/i,"equal access to education for vulnerable learners"],
  [4,"4.2",3.5,/\bearly childhood\b|\bpre-?school\w*/i,"early childhood education"],
  [4,"4.7",2.2,/\beducation\b|\btaleem\b|\bglobal citizen\w*/i,"education for sustainable development"],
  [5,"5.1",3.8,/\bgender\b|\bwomen['’]?s (rights|empowerment|day)\b|\bempower\w* (of )?(women|girls)\b|\bwomen empowerment\b|\bgirls['’]? (education|rights)\b|\bkhawateen\b/i,"ending discrimination against women and girls"],
  [5,"5.2",4.5,/\bharass\w*|\bdomestic violence\b|\bgender-based violence\b|\bviolence against women\b/i,"ending violence and harassment of women and girls"],
  [5,"5.5",3.5,/\bwomen (leaders?|entrepreneurs?|in (business|tech\w*|leadership|stem))\b/i,"women’s leadership and participation"],
  [5,"5.6",3.2,/\bmenstrua\w*|\bperiod poverty\b|\bsanitary (pads?|napkins?)\b/i,"women’s reproductive health and rights"],
  [5,"5.1",1.2,/\bwomen\b|\bgirls\b/i,"ending discrimination against women and girls"],
  [6,"6.1",4.5,/\b(clean|safe|drinking) (drinking )?water\b|\bwater filters?\b|\bhand ?pumps?\b|\bfiltration\b|\bpaani\b/i,"safe drinking water"],
  [6,"6.2",4.2,/\bsanitation\b|\bhygiene\b|\bhand ?wash\w*|\btoilets?\b|\blatrines?\b|\bsanitary (pads?|napkins?)\b/i,"sanitation and hygiene"],
  [6,"6.4",4.2,/\bwater (conservation|saving|scarcity|wastage)\b|\b(save|saving|conserve|conserving) water\b/i,"using water efficiently"],
  [6,"6.3",3.5,/\bwater (quality|pollution|testing)\b|\bwastewater\b|\bsewage\b/i,"improving water quality"],
  [6,"6.6",1.6,/\brivers?\b|\bwetlands?\b|\blakes?\b|\bcanals?\b/i,"protecting rivers, lakes and other water ecosystems"],
  [7,"7.2",4.5,/\bsolar\b|\brenewable\b|\bwind energy\b|\bbiogas\b/i,"renewable energy"],
  [7,"7.3",4.2,/\benergy (saving|conservation|efficien\w*)\b|\bsav(e|ing) (electricity|energy)\b|\bled bulbs?\b/i,"energy efficiency"],
  [8,"8.6",4.2,/\bjob fairs?\b|\byouth employment\b|\binternships?\b|\bunemploy\w*/i,"getting young people into work or training"],
  [8,"8.3",3.8,/\bentrepreneur\w*|\bstart-?ups?\b|\bsmall business\w*|\bmicrofinance\b/i,"entrepreneurship and small business"],
  [8,"8.8",3.8,/\blabou?r rights\b|\bworkers['’]? (rights|safety)\b/i,"labour rights and safe work"],
  [8,"8.7",4,/\bchild labou?r\b/i,"ending child labour"],
  [8,"8.5",2.4,/\blivelihoods?\b|\bjobs?\b|\bincome[- ]generat\w*|\bfreelanc\w*/i,"decent work for all"],
  [9,"9.5",3.8,/\binnovation\b|\bhackathon\b|\bscience (fair|exhibition)\b|\brobotics\b|\bresearch (expo|projects?)\b/i,"research and innovation"],
  [9,"9.c",3.8,/\binternet access\b|\bconnectivity\b|\bdigital divide\b/i,"access to the internet"],
  [10,"10.2",3.6,/\bdisabilit\w*|\bdisabled\b|\btransgender\b|\bminorit(y|ies)\b|\brefugees?\b|\binclusi(on|ve)\b|\bmarginali[sz]ed\b|\belderly\b|\bold[- ]age homes?\b|\bsenior citizens?\b|\borphan\w*/i,"including people who are left out"],
  [10,"10.3",3.6,/\bequal opportunit\w*|\bdiscriminat\w*/i,"equal opportunity"],
  [10,"10.2",2,/\bunderprivileged\b|\bunder-?served\b/i,"including people who are left out"],
  [11,"11.6",4.3,/\bclean(ing)?[- ]?ups?\b|\bcleanliness\b|\blitter\w*|\bgarbage\b|\btrash\b|\bsafai\b|\bsmog\b|\bair (quality|pollution)\b/i,"cleaner air and waste management in cities"],
  [11,"11.7",2.8,/\bpublic parks?\b|\bparks?\b|\bgreen (spaces?|belts?)\b|\bpublic spaces?\b|\bbeautif\w*|\bplaygrounds?\b|\burban forests?\b/i,"green and public spaces"],
  [11,"11.4",4.3,/\bheritage\b|\bmonuments?\b|\bmuseums?\b|\bwalled city\b/i,"protecting cultural and natural heritage"],
  [11,"11.5",3.4,/\bfloods?\b|\bearthquakes?\b|\bdisasters?\b|\brescue\b|\bevacuat\w*/i,"reducing the harm from disasters"],
  [11,"11.2",3.4,/\bpublic transport\b|\bcycling\b|\bcar ?pool\w*/i,"sustainable transport"],
  [12,"12.5",4.3,/\brecycl\w*|\breus(e|ing|able)\b|\bupcycl\w*|\bsingle-use\b|\bplastics?\b|\be-?waste\b|\bsegregat\w*|\bcompost\w*|\bzero[- ]waste\b/i,"reducing, reusing and recycling waste"],
  [12,"12.3",4.3,/\bfood waste\b|\b(leftover|surplus) food\b/i,"reducing food waste"],
  [12,"12.8",3.4,/\bsustainable (living|lifestyles?|consumption)\b|\beco-?friendly\b|\bthrift\b|\bsecond-?hand\b/i,"awareness of sustainable living"],
  [13,"13.3",4.4,/\bclimate\b|\bglobal warming\b|\bcarbon\b|\bgreenhouse\b|\bemissions?\b/i,"climate awareness and education"],
  [13,"13.1",3,/\bheat ?waves?\b|\bdroughts?\b|\bresilien\w*|\bfloods?\b/i,"resilience to climate-related hazards"],
  [13,"",2.3,/\btrees?\b|\bsaplings?\b|\bafforestation\b|\bplantation\b|\bsmog\b/i,"taking action on climate change"],
  [14,"14.1",4.8,/\bbeach(es)?\b|\bmarine\b|\boceans?\b|\bsea(side|shore)?\b|\bcoast\w*/i,"reducing marine pollution"],
  [14,"14.2",3.8,/\bmangroves?\b|\bcoral\b/i,"protecting coastal ecosystems"],
  [14,"14.b",3.4,/\bfisher(man|men|folk|ies|s)\b/i,"support for small-scale fishers"],
  [15,"15.2",4.8,/\btrees?\b|\bsaplings?\b|\bafforestation\b|\bplantation\b|\bforests?\b|\bdarakht\b|\bshajar\w*|\bmiyawaki\b|\bmangroves?\b/i,"planting trees and restoring forests"],
  [15,"15.5",4.2,/\bwildlife\b|\bbiodivers\w*|\bendangered\b|\bhabitats?\b|\bbirds?\b/i,"protecting biodiversity and habitats"],
  [15,"15.1",2.4,/\becosystems?\b|\bnature (walk|reserve|trail)\b|\bcanal banks?\b/i,"conserving land ecosystems"],
  [15,"15.3",3.2,/\bsoil\b|\bdesertification\b/i,"restoring degraded land and soil"],
  [16,"16.3",4.3,/\blegal (aid|awareness|rights|literacy)\b|\brule of law\b|\bhuman rights\b/i,"access to justice and the rule of law"],
  [16,"16.5",4.3,/\bcorruption\b|\bbriber?y?\b/i,"reducing corruption"],
  [16,"16.2",4.3,/\bchild (abuse|protection)\b|\bbullying\b/i,"protecting children from abuse"],
  [16,"16.1",3.4,/\bpeace\b|\bconflict resolution\b|\btolerance\b|\bextremis\w*/i,"reducing violence and building peace"],
  [16,"16.7",3.4,/\bcivic\b|\bvoters?\b|\bgovernance\b|\bcitizenship\b/i,"participation in decision-making"],
  [16,"16.10",3.4,/\bmisinformation\b|\bfake news\b|\bcyber\w*|\bdigital safety\b|\bonline (scams?|safety|fraud)\b|\bdata privacy\b/i,"access to information and protection of basic freedoms"],
];

/* The words around a match, cut at natural breaks, so the lead sees their own sentence */
function phraseAt(text: string, i: number, len: number): string {
    const stop = (k: number) => /[.;!?\n,]/.test(text[k]) && !(/\d/.test(text[k - 1] || "") && /\d/.test(text[k + 1] || "")); /* keeps 2,000 and 2.5 whole */
    let a = i;
    let b = i + len;
    while (a > 0 && !stop(a - 1)) a--;
    while (b < text.length && !stop(b)) b++;
    let s = text.slice(a, b).trim().replace(/^(and|then|we will|we'll|students will|we)\s+/i, "");
    if (s.length > 95) {
        const r = i - a;
        const from = Math.max(0, r - 40);
        const to = Math.min(b - a, r + len + 45);
        s = text
            .slice(a + from, a + to)
            .replace(from > 0 ? /^\S*\s/ : /^/, "")
            .replace(a + to < b ? /\s\S*$/ : /$/, "")
            .trim();
    }
    return s;
}

const aimVerb = (a: string) => (/^(\w+ing|using|helping)\b/i.test(a) ? a : `contributing to ${a}`);

/** The starting sentence for "How does this event contribute?". */
export function sdgWhyLine(n: number, aim: string, quote: string): string {
    const q = quote
        ? ` Our plan: ${quote.charAt(0).toLowerCase() === quote.charAt(0) || /^[A-Z]{2}/.test(quote) ? quote : quote.charAt(0).toLowerCase() + quote.slice(1)}.`
        : "";
    return `This event supports SDG ${n} (${SDG_NAMES[n - 1]})${aim ? ` by ${aimVerb(aim)}` : ""}.${q}`;
}

/** Up to four goals (SDG 17 only as a supporting goal when an organisation is named), strongest first. */
export function readDescription(v: SdgAnalyserInput): SdgSuggestion[] {
    const title = v.title.trim();
    const desc = v.description.trim();
    type G = { sdg: number; score: number; best: number; target: string; aim: string; quote: string; words: string[] };
    const by: Record<number, G> = {};
    const find = (rx: RegExp, text: string, not?: RegExp) => {
        const m = rx.exec(text);
        return m && !(not && not.test(text.slice(Math.max(0, m.index - 14), m.index))) ? m : null;
    };
    for (const [n, target, w, rx, aim, not] of SDG_LEX) {
        const d = find(rx, desc, not);
        const t = find(rx, title, not);
        if (!d && !t) continue;
        const g = by[n] || (by[n] = { sdg: n, score: 0, best: 0, target: "", aim: "", quote: "", words: [] });
        g.score += w + (d && t && w >= 3 ? 1.5 : 0);
        const word = (d || t)![0];
        if (!g.words.some((x) => x.toLowerCase() === word.toLowerCase())) g.words.push(word);
        if (w + (d ? 0.5 : 0) > g.best) {
            g.best = w + (d ? 0.5 : 0);
            g.target = target;
            g.aim = aim;
            g.quote = d ? phraseAt(desc, d.index, d[0].length) : title;
        }
    }
    const typeGoal = ({ "Tree plantation drive": 15, "Pinktober event": 3, "Community clean-up": 11 } as Record<string, number>)[v.activityType];
    if (typeGoal && by[typeGoal]) by[typeGoal].score += 1.5;
    const list: SdgSuggestion[] = Object.values(by)
        .filter((g) => g.score >= 2.2)
        .sort((a, b) => b.score - a.score || b.best - a.best)
        .slice(0, 4)
        .map((g) => ({
            sdg: g.sdg,
            target: g.target,
            aim: g.aim,
            quote: g.quote,
            words: g.words.slice(0, 4),
            strength: (g.score >= 5.5 ? "strong" : g.score >= 3.5 ? "likely" : "possible") as SdgStrength,
            line: sdgWhyLine(g.sdg, g.aim, g.quote),
        }));
    const orgs = v.orgs.filter((o) => o.name.trim());
    if (orgs.length && list.length && list.length < 4) {
        const names = orgs.map((o) => o.name.trim()).join(" and ");
        list.push({
            sdg: 17,
            target: "17.17",
            aim: "working in partnership with other organisations",
            quote: "",
            words: [],
            strength: "possible",
            note: `Only as a supporting goal: you named ${names}.`,
            line: `This event supports SDG 17 (Partnerships for the Goals) because students are working with ${names}.`,
        });
    }
    return list;
}

/** What the description is missing for a stronger link. */
export function descriptionTips(description: string): string[] {
    const d = description;
    const t: string[] = [];
    if (!/\d/.test(d)) t.push("how many (trees, people, packs)");
    if (!/\b(famil\w*|child\w*|students?|communit\w*|people|women|girls|residents?|schools?|patients?|villag\w*|households?|youth|public|farmers?|workers?|neighbourhood\w*|visitors?|elderly|orphan\w*)\b/i.test(d)) {
        t.push("who benefits");
    }
    if (d.trim().split(/\s+/).length < 15) t.push("what students will actually do");
    return t;
}

/** Identifies the text the analyser read, so a stale reading can be spotted. */
export function descriptionKey(v: Pick<SdgAnalyserInput, "title" | "description" | "activityType">): string {
    const s = [v.title.trim(), v.description.trim(), v.activityType].join("|");
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return String(h >>> 0);
}

/** What faculty sees next to each chosen goal. */
export function analyserOpinion(n: number, items: ReadonlyArray<Pick<SdgSuggestion, "sdg" | "strength" | "target">> | null | undefined): { agree: boolean; text: string } {
    const g = items?.find((x) => x.sdg === n);
    if (!g) return { agree: false, text: "Chosen by the lead. The analyser did not find it in the description." };
    return { agree: g.strength !== "possible", text: `Analyser: ${SDG_STRENGTH_LABEL[g.strength].toLowerCase()}${g.target ? `, target ${g.target}` : ""}` };
}
