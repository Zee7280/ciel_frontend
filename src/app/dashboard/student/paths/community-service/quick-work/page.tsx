"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import QuickWorkDashboard from "./QuickWorkDashboard";
import QuickWorkLogForm from "./QuickWorkLogForm";
import QciOpenEventLead from "@/components/ciel/community-service/quick-work/open-event/QciOpenEventLead";
import QciOpenEventJoin from "@/components/ciel/community-service/quick-work/open-event/QciOpenEventJoin";
import QciV6Lead from "@/components/ciel/community-service/quick-work/qci-v6/lead/QciV6Lead";

/**
 * Quick Community Work: `?log=new|<id>` opens the four-step log; `?qci=new|<id>` the QCI Open Event v6 team lead
 * workspace; `?event=` / `?join=` the older (V11) QCI open event; otherwise Quick Impact Log.
 */
function QuickWorkRoute() {
    const params = useSearchParams();
    const log = params.get("log");
    // QCI open event: `?event=new|<id>` (team lead) and `?join=<code>` (students from the join link;
    // `&c=<live code>` when opened from the live check-in QR).
    const event = params.get("event");
    const join = params.get("join");
    // QCI Open Event v6: `?qci=new|<id>` (team lead). Students join v6 events at /qci/join/<code>.
    const qci = params.get("qci");
    if (log) return <QuickWorkLogForm logId={log} />;
    if (qci) return <QciV6Lead eventId={qci} />;
    if (event) return <QciOpenEventLead eventId={event} />;
    if (join) return <QciOpenEventJoin key={join} code={join} liveCode={(params.get("c") || "").replace(/\D/g, "").slice(0, 6)} />;
    return <QuickWorkDashboard />;
}

export default function QuickWorkPage() {
    return (
        <Suspense
            fallback={
                <div className="flex justify-center py-20">
                    <Loader2 className="h-6 w-6 animate-spin text-[#57706e]" />
                </div>
            }
        >
            <QuickWorkRoute />
        </Suspense>
    );
}
