import QciV6InLanding from "@/components/ciel/community-service/quick-work/qci-v6/student/QciV6InLanding";

/**
 * The changing check-in QR (QCI v6) holds `/qci/in#<joinCode>.<slot>.<sig>`. A phone's own camera opens
 * it: the scan is carried to the student's event page (/qci/join/<joinCode>) as the first read.
 */
export default function QciInPage() {
    return <QciV6InLanding />;
}
