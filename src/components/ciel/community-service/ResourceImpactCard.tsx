"use client";

import { ImpactModal, fmtDay, primaryActionClass } from "@/components/ciel/community-service/StudentImpactWallParts";
import { resourceCardRows, type ResourceImpactCardData } from "@/utils/resourceImpactCard";

const RIC = { navy: "#082851", orange: "#E66B16", muted: "#526171", line: "#dce3e9", soft: "#f4f6f8", green: "#23734d" };
const RIC_SERIF = "'EB Garamond', Georgia, serif";

/**
 * CIEL PK · Resource Impact Card (CIEL_PK_Resource_Card design): the contributor, what they gave and the
 * project, university and community it served, with the record's reference ID.
 */
export function ResourceImpactCard({ data }: { data: ResourceImpactCardData }) {
    return (
        <div
            className="mx-auto w-full max-w-[540px] overflow-hidden rounded-[14px] border bg-white"
            style={{ borderColor: RIC.line, color: RIC.navy, fontFamily: "Inter, Arial, sans-serif" }}
            data-ciel-resource-impact-card
        >
            <div className="p-6 text-white" style={{ background: RIC.navy }}>
                <div className="text-[32px] leading-none" style={{ fontFamily: RIC_SERIF }}>
                    CIEL PK
                </div>
                <div className="mt-1.5 text-[10px] tracking-[2px]">COMMUNITY IMPACT EDUCATION LAB</div>
            </div>
            <div className="px-[26px] py-[30px] text-center">
                <div className="text-[30px] leading-none" style={{ color: RIC.orange }} aria-hidden>
                    ♡
                </div>
                <div className="mt-1 text-[30px] leading-tight sm:text-[32px]" style={{ fontFamily: RIC_SERIF }}>
                    Resource Impact Card
                </div>
                <div className="mb-[18px] mt-2.5 text-[10px] tracking-[2px]" style={{ color: RIC.muted }}>
                    RECOGNISING YOUR CONTRIBUTION
                </div>
                <div className="break-words text-[27px] leading-tight [overflow-wrap:anywhere]" style={{ fontFamily: RIC_SERIF }}>
                    {data.contributor}
                </div>
                <div className="mt-6 rounded-[10px] p-[22px]" style={{ background: RIC.soft }}>
                    <div className="text-[10px] tracking-[1.5px]" style={{ color: RIC.muted }}>
                        RESOURCE CONTRIBUTED
                    </div>
                    <div className="my-2.5 break-words text-[30px] font-semibold leading-tight" style={{ color: RIC.orange }}>
                        {data.amount}
                    </div>
                    <div className="break-words text-[17px] font-semibold">{data.description}</div>
                    {data.typeLine ? (
                        <div className="mt-2 text-[12px]" style={{ color: RIC.muted }}>
                            {data.typeLine}
                        </div>
                    ) : null}
                </div>
                <table role="presentation" className="mt-[18px] w-full text-left text-[13px]">
                    <tbody>
                        {resourceCardRows(data, fmtDay).map(([label, value]) => (
                            <tr key={label}>
                                <td className="w-[42%] p-2 align-top" style={{ color: RIC.muted }}>
                                    {label}
                                </td>
                                <td className="break-words p-2 align-top [overflow-wrap:anywhere]">{value}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                <div className="mt-[18px] border-t pt-[18px] text-[12px]" style={{ borderColor: RIC.line, color: RIC.green }}>
                    ✓ Verified contribution
                </div>
            </div>
            <div className="p-5 text-center text-white" style={{ background: RIC.navy }}>
                <div className="text-[18px] italic" style={{ fontFamily: RIC_SERIF }}>
                    Youth Empowered Community Impact
                </div>
                <div className="mt-[7px] text-[11px]">www.cielpk.com</div>
            </div>
        </div>
    );
}

/**
 * "View contribution" on any My Impact Wall: the resource's Resource Impact Card, then the way to the
 * project it went to (its package on this wall, else its public verified page).
 */
export function ResourceCardModal({
    title,
    data,
    note,
    onOpenLinked,
    projectUrl,
    onClose,
}: {
    title: string;
    data: ResourceImpactCardData;
    note: string;
    /** Shows the linked SCI package on this wall. */
    onOpenLinked?: () => void;
    /** Public verified-report page, for a project that is not on this wall. */
    projectUrl?: string;
    onClose: () => void;
}) {
    return (
        <ImpactModal title={title} onClose={onClose}>
            <p className="-mt-1 mb-3 text-[13px] text-[#657b81]">
                {data.reference} · Resource deployed · Verified {fmtDay(data.date)}
            </p>
            <ResourceImpactCard data={data} />
            <p className="mt-3 text-[12px] text-[#657b81]">{note}</p>
            <div className="mt-4 flex flex-wrap gap-2">
                {onOpenLinked ? (
                    <button type="button" className={primaryActionClass("resources")} onClick={onOpenLinked}>
                        Show linked package
                    </button>
                ) : projectUrl ? (
                    <a href={projectUrl} target="_blank" rel="noopener noreferrer" className={primaryActionClass("resources")}>
                        View verified project ↗
                    </a>
                ) : null}
            </div>
        </ImpactModal>
    );
}
