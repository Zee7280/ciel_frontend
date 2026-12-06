"use client";

import { Suspense, useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { AlertCircle, Bell, CheckCircle, Clock, GraduationCap, Info, Loader2, LogOut, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import {
    dashboardNavRoleFromPathname,
    readDashboardNavRoleFromStorage,
    type DashboardNavRole,
} from "@/utils/dashboardNavRole";
import { relatedLink } from "@/utils/notificationLink";
import { authenticatedFetch } from "@/utils/api";
import { CIEL_NOTIFICATIONS_UNREAD_EVENT, type CielNotificationsUnreadEventDetail } from "@/utils/cielNotificationsUnread";
import { clearStudentDashboardCache } from "@/utils/student-dashboard-cache";
import { clearPathSessionCache } from "@/utils/student-path-session-cache";
import { clearImpactSummaryCache } from "@/utils/cielImpactSummary";
import {
    CIEL_FACULTY_SCOPE_EVENT,
    clearFacultyScopeSession,
    readFacultyScopeSession,
    type FacultyScopeSessionPayload,
} from "@/utils/facultyScopeSession";
import { useHasDashboardPageChrome } from "@/components/ciel/dashboard/DashboardChromeContext";
import { readPartnerOrgKind, readPartnerOrgLabel, type PartnerOrgKind } from "@/utils/partnerOrgKind";
function facultyPageKicker(pathname: string): string {
    const p = pathname.replace(/\/+$/, "") || pathname;
    if (p === "/dashboard/faculty") return "Dashboard";
    if (p.startsWith("/dashboard/faculty/community-service")) return "Community Service";
    if (p.startsWith("/dashboard/faculty/coursework-projects")) return "Coursework Project";
    if (p.startsWith("/dashboard/faculty/fyp-thesis")) return "Final Year Project (FYP)";
    if (p.startsWith("/dashboard/faculty/startup-business")) return "Startup / Business";
    if (p.startsWith("/dashboard/faculty/impact")) return "My Impact Wall";
    if (p.startsWith("/dashboard/faculty/approvals")) return "Opportunity Approvals";
    if (p.startsWith("/dashboard/faculty/join-applications")) return "Applications";
    if (p.startsWith("/dashboard/faculty/reports")) return "Student Reports";
    if (p.startsWith("/dashboard/faculty/analytics")) return "Analytics";
    if (p.startsWith("/dashboard/faculty/my-opportunities")) return "My Opportunities";
    if (p.startsWith("/dashboard/faculty/create-opportunity")) return "Create Opportunity";
    if (p.startsWith("/dashboard/faculty/attendance-review")) return "Attendance";
    if (p.startsWith("/dashboard/faculty/browse")) return "Browse Opportunities";
    if (p.startsWith("/dashboard/faculty/messages")) return "Messages";
    if (p.startsWith("/dashboard/faculty/notifications")) return "Notifications";
    if (p.startsWith("/dashboard/faculty/tutorials")) return "Platform tutorial";
    if (p.startsWith("/dashboard/faculty/profile")) return "Profile";
    if (p.startsWith("/dashboard/faculty/settings")) return "Settings";
    if (p.startsWith("/dashboard/faculty/help")) return "Help";
    return "Faculty";
}

function partnerPageKicker(pathname: string): string {
    const p = pathname.replace(/\/+$/, "") || pathname;
    if (p === "/dashboard/partner") return "Dashboard";
    if (p.startsWith("/dashboard/partner/community-service")) return "Community Service";
    if (p.startsWith("/dashboard/partner/university-showcase")) return "Coursework / FYP";
    if (p.startsWith("/dashboard/partner/startup-business")) return "Startup / Venture";
    if (p.startsWith("/dashboard/partner/impact")) return "My Impact Wall";
    if (p.startsWith("/dashboard/partner/university-analytics")) return "Institution analytics";
    if (p.startsWith("/dashboard/partner/analytics")) return "Analytics";
    if (p.startsWith("/dashboard/partner/requests/new")) return "Create Opportunity";
    if (p.startsWith("/dashboard/partner/requests")) return "My Opportunities";
    if (p.startsWith("/dashboard/partner/organization")) return "My Organization";
    if (p.startsWith("/dashboard/partner/verification") || p.startsWith("/dashboard/partner/verify")) return "Verify Work";
    if (p.startsWith("/dashboard/partner/reports")) return "Reports";
    if (p.startsWith("/dashboard/partner/attendance-review")) return "Attendance";
    if (p.startsWith("/dashboard/partner/browse")) return "Browse Opportunities";
    if (p.startsWith("/dashboard/partner/messages")) return "Messages";
    if (p.startsWith("/dashboard/partner/notifications")) return "Notifications";
    if (p.startsWith("/dashboard/partner/funding")) return "Funding";
    if (p.startsWith("/dashboard/partner/membership-payment")) return "Membership fee";
    if (p.startsWith("/dashboard/partner/participants")) return "Participants";
    if (p.startsWith("/dashboard/partner/volunteers")) return "Volunteers";
    if (p.startsWith("/dashboard/partner/tutorials")) return "Platform tutorial";
    if (p.startsWith("/dashboard/partner/integrations")) return "External Records";
    if (p.startsWith("/dashboard/partner/profile")) return "Profile";
    if (p.startsWith("/dashboard/partner/settings")) return "Settings";
    if (p.startsWith("/dashboard/partner/help")) return "Help";
    return "Dashboard";
}

function studentPageKicker(pathname: string): string {
    const p = pathname.replace(/\/+$/, "") || pathname;
    if (p === "/dashboard/student") return "Dashboard";
    if (p.startsWith("/dashboard/student/browse")) return "Browse Opportunities";
    if (p.startsWith("/dashboard/student/impact")) return "My Impact Portfolio";
    if (p.startsWith("/dashboard/student/payments") || p.startsWith("/dashboard/student/payment")) return "Payments";
    if (p.startsWith("/dashboard/student/messages")) return "Messages";
    if (p.startsWith("/dashboard/student/notifications")) return "Notifications";
    if (p.startsWith("/dashboard/student/tutorials")) return "Platform tutorial";
    if (p.startsWith("/dashboard/student/help")) return "Help";
    if (p.startsWith("/dashboard/student/settings")) return "Settings";
    if (p.startsWith("/dashboard/student/profile")) return "Profile";
    if (p.startsWith("/dashboard/student/report")) return "Impact report";
    if (p.startsWith("/dashboard/student/create-opportunity")) return "Create opportunity";
    if (p.startsWith("/dashboard/student/paths/community-service")) return "Community Service";
    if (p.startsWith("/dashboard/student/paths/course-project")) return "Coursework";
    if (p.startsWith("/dashboard/student/paths/fyp-thesis")) return "Final Year Project (FYP)";
    if (p.startsWith("/dashboard/student/paths/startup-business")) return "Startup / Venture";
    if (p.startsWith("/dashboard/student/engagement")) return "Engagement";
    if (p.startsWith("/dashboard/student/projects")) return "Participation";
    return "Student";
}

function adminPageKicker(pathname: string, searchParams: { get(name: string): string | null }): string {
    const p = pathname.replace(/\/+$/, "") || pathname;
    if (p === "/dashboard/admin") return "Dashboard";
    if (p.startsWith("/dashboard/admin/community-service")) return "Community Service";
    if (p.startsWith("/dashboard/admin/startup-business")) return "Startup / Venture";
    if (p.startsWith("/dashboard/admin/path-submissions")) {
        const tab = searchParams.get("tab");
        if (tab === "fyp-thesis") return "Final Year Project (FYP)";
        if (tab === "course-project") return "Coursework";
        return "Path submissions";
    }
    if (p.startsWith("/dashboard/admin/analytics")) return "Impact Intelligence Hub";
    if (p.startsWith("/dashboard/admin/master-analytics")) return "CIEL Master";
    if (p.startsWith("/dashboard/admin/approvals")) return "Pending Approvals";
    if (p.startsWith("/dashboard/admin/join-applications")) return "Applications";
    if (p.startsWith("/dashboard/admin/users")) return "Users";
    if (p.startsWith("/dashboard/admin/organizations")) return "Organizations";
    if (p.startsWith("/dashboard/admin/reports/verify")) return "Student Reports";
    if (p.startsWith("/dashboard/admin/reports")) return "Reports & Moderation";
    if (p.startsWith("/dashboard/admin/payments")) return "Payments";
    if (p.startsWith("/dashboard/admin/org-membership")) return "Org membership fees";
    if (p.startsWith("/dashboard/admin/integrations")) return "Integration Hub";
    if (p.startsWith("/dashboard/admin/student-subscriptions")) return "Student subscriptions";
    if (p.startsWith("/dashboard/admin/projects")) return "All projects";
    if (p.startsWith("/dashboard/admin/issue-logs")) return "Issue Logs";
    if (p.startsWith("/dashboard/admin/support")) return "Support";
    if (p.startsWith("/dashboard/admin/audit-logs")) return "Audit Logs";
    if (p.startsWith("/dashboard/admin/notifications")) return "Notifications";
    if (p.startsWith("/dashboard/admin/messages")) return "Messages";
    if (p.startsWith("/dashboard/admin/settings")) return "Settings";
    if (p.startsWith("/dashboard/admin/faculty-university-scope")) return "Faculty ↔ University scope";
    if (p.startsWith("/dashboard/admin/project-evidence")) return "Project evidence export";
    if (p.startsWith("/dashboard/admin/impact-summary")) return "Impact summary";
    if (p.startsWith("/dashboard/admin/cs-reporting")) return "Community service reporting";
    if (p.startsWith("/dashboard/admin/report-supervision")) return "Report supervision";
    if (p.startsWith("/dashboard/admin/tutorials")) return "Platform tutorial";
    if (p.startsWith("/dashboard/admin/email")) return "Send email";
    if (p.startsWith("/dashboard/admin/cep-feedback")) return "CEP feedback";
    if (p.startsWith("/dashboard/admin/all-fields-console")) return "All-fields console";
    if (p.startsWith("/dashboard/admin/impact")) return "Impact";
    return "Dashboard";
}

function investorPageKicker(pathname: string): string {
    const p = pathname.replace(/\/+$/, "") || pathname;
    if (p.startsWith("/dashboard/investor/settings")) return "Settings";
    if (p.startsWith("/dashboard/investor/help")) return "Help & Deal Desk";
    if (p.startsWith("/dashboard/investor/profile")) return "Investor Profile";
    if (p.startsWith("/dashboard/investor/messages")) return "Inbox & Messages";
    return "Investor Hub";
}

type HeaderNotification = {
    id: number;
    type: "approval" | "reminder" | "update" | "alert";
    title: string;
    message: string;
    isRead: boolean;
    createdAt: string;
    /** Same-origin dashboard path the notice opens (e.g. the approved Impact Package). */
    link?: string | null;
};

function DashboardHeaderInner() {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const router = useRouter();
    const [navRole, setNavRole] = useState<DashboardNavRole>(() => dashboardNavRoleFromPathname(pathname));

    useLayoutEffect(() => {
        const fromUser = readDashboardNavRoleFromStorage();
        if (fromUser) setNavRole(fromUser);
        else setNavRole(dashboardNavRoleFromPathname(pathname));
    }, [pathname]);

    const handleLogout = () => {
        localStorage.removeItem("ciel_user");
        localStorage.removeItem("ciel_token");
        clearStudentDashboardCache();
        clearPathSessionCache();
        clearImpactSummaryCache();
        clearFacultyScopeSession();
        router.push("/login");
    };

    const [user, setUser] = useState<{ name: string; role: string; roleTitle?: string; email: string; image?: string; logoUrl?: string; notifications_count?: number } | null>(null);

    const [facultyDelegatedScope, setFacultyDelegatedScope] = useState<FacultyScopeSessionPayload | null>(null);

    useEffect(() => {
        if (navRole !== "faculty") {
            setFacultyDelegatedScope(null);
            return;
        }
        const sync = () => setFacultyDelegatedScope(readFacultyScopeSession());
        sync();
        window.addEventListener(CIEL_FACULTY_SCOPE_EVENT, sync);
        return () => window.removeEventListener(CIEL_FACULTY_SCOPE_EVENT, sync);
    }, [navRole, pathname]);

    const [partnerOrgKind, setPartnerOrgKind] = useState<PartnerOrgKind>("partner");
    const [partnerOrgLabel, setPartnerOrgLabel] = useState("Partner Organization");
    useEffect(() => {
        if (navRole !== "partner") {
            setPartnerOrgKind("partner");
            return;
        }
        try {
            const raw = localStorage.getItem("ciel_user") || localStorage.getItem("user");
            const u = raw
                ? (JSON.parse(raw) as { orgType?: string; organizationCategory?: string; organization_type?: string; type?: string; role?: string })
                : null;
            const kind = readPartnerOrgKind(u);
            setPartnerOrgKind(kind);
            setPartnerOrgLabel(readPartnerOrgLabel(u));
        } catch {
            setPartnerOrgKind("partner");
        }
    }, [navRole, pathname]);

    const roleCrumb =
        navRole === "student"
            ? "Student Dashboard"
            : navRole === "faculty"
              ? "Faculty Dashboard"
              : navRole === "partner" && partnerOrgKind === "university"
                ? "University Dashboard"
                : navRole === "partner"
                  ? partnerOrgLabel
                  : navRole === "admin"
                    ? "Super Admin"
                    : navRole === "investor"
                      ? "CIEL Investor Hub"
                    : "Dashboard";

    const pageCrumb =
        navRole === "student"
            ? studentPageKicker(pathname)
            : navRole === "faculty"
              ? facultyPageKicker(pathname)
              : navRole === "partner"
                ? partnerPageKicker(pathname)
                : navRole === "admin"
                  ? adminPageKicker(pathname, searchParams)
                  : navRole === "investor"
                    ? investorPageKicker(pathname)
                  : "Dashboard";

    const hasPageChrome = useHasDashboardPageChrome();

    const initials = (user?.name || "CIEL")
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() || "")
        .join("") || "CI";

    useEffect(() => {
        const loadUserFromStorage = () => {
            try {
                const storedUser = localStorage.getItem("ciel_user") || localStorage.getItem("user");
                if (storedUser) {
                    const parsedUser = JSON.parse(storedUser);
                    setUser(parsedUser);
                }
            } catch (e) {
                console.error("Failed to parse user from localStorage");
            }
        };

        loadUserFromStorage();
        window.addEventListener("ciel_user_updated", loadUserFromStorage);
        return () => window.removeEventListener("ciel_user_updated", loadUserFromStorage);
    }, []);

    // Prefer stored aliases — login payload carries `avatar` from API while header historically read `image` / partner `logoUrl`.
    const getProfileImage = () => {
        const raw = user as Record<string, unknown> | undefined;
        if (!raw) return undefined;
        const picks = ["image", "logoUrl", "avatar_url", "avatarUrl", "avatar"] as const;
        for (const k of picks) {
            const v = raw[k];
            if (typeof v === "string" && v.trim()) return v.trim();
        }
        return undefined;
    };

    const notificationHref =
        navRole === "student"
            ? "/dashboard/student/notifications"
            : navRole === "partner"
              ? "/dashboard/partner/notifications"
              : navRole === "faculty"
                ? "/dashboard/faculty/notifications"
                : navRole === "admin"
                  ? "/dashboard/admin/notifications"
                  : navRole === "investor"
                    ? "/dashboard/investor?view=inbox"
                    : null;

    const [notifOpen, setNotifOpen] = useState(false);
    const [notifLoading, setNotifLoading] = useState(false);
    const [notifPreview, setNotifPreview] = useState<HeaderNotification[]>([]);
    const notifWrapRef = useRef<HTMLDivElement>(null);

    const [headerUnreadBellCount, setHeaderUnreadBellCount] = useState(0);

    useEffect(() => {
        if (!notificationHref) {
            setHeaderUnreadBellCount(0);
            return;
        }
        const syncFromStorage = () => {
            try {
                const raw = localStorage.getItem("ciel_user") || localStorage.getItem("user");
                const u = raw ? JSON.parse(raw) : null;
                if (typeof u?.notifications_count === "number") {
                    setHeaderUnreadBellCount(u.notifications_count);
                }
            } catch {
                /* ignore */
            }
        };
        syncFromStorage();
        const onUnreadEvent = (e: Event) => {
            const ce = e as CustomEvent<CielNotificationsUnreadEventDetail>;
            if (typeof ce.detail?.count === "number") {
                setHeaderUnreadBellCount(ce.detail.count);
            }
        };
        window.addEventListener(CIEL_NOTIFICATIONS_UNREAD_EVENT, onUnreadEvent);
        window.addEventListener("ciel_user_updated", syncFromStorage);
        return () => {
            window.removeEventListener(CIEL_NOTIFICATIONS_UNREAD_EVENT, onUnreadEvent);
            window.removeEventListener("ciel_user_updated", syncFromStorage);
        };
    }, [notificationHref]);

    const loadHeaderNotifications = useCallback(async () => {
        if (!notificationHref) return;
        setNotifLoading(true);
        try {
            const res = await authenticatedFetch("/api/v1/notifications", {}, { redirectToLogin: false });
            if (res?.ok) {
                const data = (await res.json()) as { success?: boolean; data?: HeaderNotification[] };
                if (data.success && Array.isArray(data.data)) {
                    const sorted = [...data.data].sort(
                        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
                    );
                    setNotifPreview(sorted.slice(0, 3));
                } else {
                    setNotifPreview([]);
                }
            } else {
                setNotifPreview([]);
            }
        } catch {
            setNotifPreview([]);
        } finally {
            setNotifLoading(false);
        }
    }, [notificationHref]);

    useEffect(() => {
        if (notifOpen && notificationHref) {
            void loadHeaderNotifications();
        }
    }, [notifOpen, notificationHref, loadHeaderNotifications]);

    useEffect(() => {
        if (!notifOpen) return;
        const onDocMouseDown = (e: MouseEvent) => {
            if (!notifWrapRef.current?.contains(e.target as Node)) {
                setNotifOpen(false);
            }
        };
        document.addEventListener("mousedown", onDocMouseDown);
        return () => document.removeEventListener("mousedown", onDocMouseDown);
    }, [notifOpen]);

    useEffect(() => {
        setNotifOpen(false);
    }, [pathname]);

    const goNotifications = () => {
        if (!notificationHref) return;
        setNotifOpen(false);
        router.push(notificationHref);
    };

    /** A notice with a link opens its screen directly; others open the notifications list. */
    const openNotification = (notification: HeaderNotification) => {
        const target = relatedLink(notification);
        if (!target) {
            goNotifications();
            return;
        }
        setNotifOpen(false);
        router.push(target);
    };

    const formatNotifDate = (iso: string) => {
        try {
            return new Date(iso).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
                year: "numeric",
            });
        } catch {
            return "";
        }
    };

    const getTypeVisual = (type: HeaderNotification["type"]) => {
        switch (type) {
            case "approval":
                return {
                    bar: "bg-emerald-500",
                    iconWrap: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100/80",
                    icon: <CheckCircle className="h-4 w-4" strokeWidth={2} />,
                };
            case "reminder":
                return {
                    bar: "bg-sky-500",
                    iconWrap: "bg-sky-50 text-sky-700 ring-1 ring-sky-100/80",
                    icon: <Clock className="h-4 w-4" strokeWidth={2} />,
                };
            case "update":
                return {
                    bar: "bg-violet-500",
                    iconWrap: "bg-violet-50 text-violet-700 ring-1 ring-violet-100/80",
                    icon: <Info className="h-4 w-4" strokeWidth={2} />,
                };
            case "alert":
                return {
                    bar: "bg-amber-500",
                    iconWrap: "bg-amber-50 text-amber-700 ring-1 ring-amber-100/80",
                    icon: <AlertCircle className="h-4 w-4" strokeWidth={2} />,
                };
            default:
                return {
                    bar: "bg-slate-400",
                    iconWrap: "bg-slate-100 text-slate-600 ring-1 ring-slate-200/80",
                    icon: <Bell className="h-4 w-4" strokeWidth={2} />,
                };
        }
    };

    return (
        <header className={`ciel-transition sticky top-0 z-40 flex min-h-[56px] min-w-0 items-center justify-between gap-2 overflow-x-clip border-b border-[#dde5ea] bg-white px-3 py-2 font-sans sm:h-[72px] sm:gap-3 sm:px-7 sm:py-0 lg:ml-[var(--ciel-sidebar-width)] ${pathname.startsWith("/dashboard/student/report") ? "lg:hidden" : ""}`}>
            <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                    {hasPageChrome ? null : (
                    <p className="min-w-0 truncate text-[12px] text-[#70808a] sm:text-[13px]">
                        <span className="hidden sm:inline">CIEL PK / {roleCrumb} / </span>
                        <b className="font-semibold text-[#16313d]">{pageCrumb}</b>
                    </p>
                    )}
                    {navRole === "faculty" && facultyDelegatedScope?.organization_name ? (
                        <span
                            className="inline-flex max-w-[min(100%,14rem)] items-center gap-1 rounded-full border border-indigo-300 bg-indigo-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-indigo-900 shadow-sm sm:max-w-[20rem]"
                            title="Admin-assigned university-wide visibility for matching student profiles"
                        >
                            <GraduationCap className="h-3.5 w-3.5 shrink-0 text-indigo-600" aria-hidden />
                            <span className="truncate">Uni scope: {facultyDelegatedScope.organization_name}</span>
                        </span>
                    ) : null}
                </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
                <div className="relative hidden md:block">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#70808a]" />
                    <input
                        type="text"
                        placeholder="Search dashboard..."
                        className="w-56 rounded-[10px] border border-[#dde5ea] bg-white py-2 pl-10 pr-3 text-xs font-extrabold text-[#435660] transition-all focus:border-[#15988b] focus:outline-none"
                    />
                </div>

                {notificationHref ? (
                    <div className="relative" ref={notifWrapRef}>
                        <button
                            type="button"
                            onClick={() => setNotifOpen((o) => !o)}
                            className="group relative inline-flex items-center gap-1.5 rounded-[10px] border border-[#dde5ea] bg-white px-2.5 py-2 text-[12px] font-extrabold text-[#435660] transition-all hover:bg-[#f4f7fa] sm:px-3"
                            aria-expanded={notifOpen}
                            aria-haspopup="dialog"
                            aria-label="Notifications"
                        >
                            <Bell className="w-4 h-4" />
                            <span className="hidden sm:inline">{headerUnreadBellCount > 0 ? `${headerUnreadBellCount} Updates` : "Updates"}</span>
                            {headerUnreadBellCount > 0 ? (
                                <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#15988b]" />
                            ) : null}
                        </button>
                        {notifOpen ? (
                            <div
                                className="absolute right-0 top-full z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xl shadow-slate-900/10 ring-1 ring-slate-900/[0.04]"
                                role="dialog"
                                aria-label="Recent notifications"
                            >
                                <div className="border-b border-slate-100 bg-slate-50/80 px-4 py-3">
                                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Recent</p>
                                    <p className="text-sm font-semibold text-slate-900">Notifications</p>
                                </div>
                                <div className="max-h-[min(24rem,70vh)] overflow-y-auto p-2">
                                    {notifLoading ? (
                                        <div className="flex flex-col items-center justify-center gap-2 py-10">
                                            <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                                            <p className="text-xs font-medium text-slate-500">Loading…</p>
                                        </div>
                                    ) : notifPreview.length === 0 ? (
                                        <div className="px-3 py-8 text-center">
                                            <p className="text-sm font-medium text-slate-600">No notifications yet</p>
                                            <p className="mt-1 text-xs text-slate-500">You&apos;re all caught up.</p>
                                        </div>
                                    ) : (
                                        <ul className="space-y-2" role="list">
                                            {notifPreview.map((notification) => {
                                                const visual = getTypeVisual(notification.type);
                                                const unread = !notification.isRead;
                                                return (
                                                    <li key={notification.id}>
                                                        <button
                                                            type="button"
                                                            onClick={() => openNotification(notification)}
                                                            className={`flex w-full overflow-hidden rounded-xl border bg-white text-left shadow-sm transition hover:shadow-md ${
                                                                unread
                                                                    ? "border-slate-200/90 ring-1 ring-slate-900/[0.04]"
                                                                    : "border-slate-200/70 opacity-[0.97] hover:opacity-100"
                                                            }`}
                                                        >
                                                            <div
                                                                className={`w-1 shrink-0 self-stretch ${unread ? visual.bar : "bg-slate-200/80"}`}
                                                                aria-hidden
                                                            />
                                                            <div className="flex min-w-0 flex-1 gap-3 p-3">
                                                                <div
                                                                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${visual.iconWrap}`}
                                                                >
                                                                    {visual.icon}
                                                                </div>
                                                                <div className="min-w-0 flex-1">
                                                                    <div className="flex items-start justify-between gap-2">
                                                                        <div className="flex min-w-0 items-center gap-1.5">
                                                                            {unread ? (
                                                                                <span
                                                                                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500"
                                                                                    title="Unread"
                                                                                />
                                                                            ) : null}
                                                                            <span className="truncate text-sm font-semibold text-slate-900">
                                                                                {notification.title}
                                                                            </span>
                                                                        </div>
                                                                        <time
                                                                            className="shrink-0 text-[10px] font-medium tabular-nums text-slate-400"
                                                                            dateTime={notification.createdAt}
                                                                        >
                                                                            {formatNotifDate(notification.createdAt)}
                                                                        </time>
                                                                    </div>
                                                                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                                                                        {notification.message}
                                                                    </p>
                                                                </div>
                                                            </div>
                                                        </button>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    )}
                                </div>
                                <div className="border-t border-slate-100 bg-slate-50/50 p-2">
                                    <button
                                        type="button"
                                        onClick={goNotifications}
                                        className="w-full rounded-xl bg-blue-600 px-3 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-blue-700"
                                    >
                                        View all notifications
                                    </button>
                                </div>
                            </div>
                        ) : null}
                    </div>
                ) : (
                    <button type="button" className="group relative rounded-[10px] border border-[#dde5ea] bg-white px-3 py-2 text-[12px] font-extrabold text-[#435660]">
                        <Bell className="w-4 h-4" />
                        {(user?.notifications_count ?? 0) > 0 ? (
                            <span className="absolute top-2 right-2 w-2.5 h-2.5 bg-blue-600 rounded-full border-2 border-white"></span>
                        ) : null}
                    </button>
                )}

                <div className="flex items-center gap-2 border-l border-ciel-border pl-2 sm:gap-4 sm:pl-4 lg:pl-6">
                    <div className="text-right hidden md:block">
                        <div className="mb-1 text-sm font-black leading-none text-ciel-text">{user?.name || "Guest User"}</div>
                        <div className="text-[10px] font-bold uppercase leading-none tracking-widest text-ciel-text-soft">{user?.roleTitle || user?.role || "Visitor"}</div>
                    </div>
                    <div className="grid h-[38px] w-[38px] place-items-center overflow-hidden rounded-full bg-[#dff1ed] text-[13px] font-black text-[#145a4f]">
                        {getProfileImage() ? (
                            <img src={getProfileImage()} alt="Profile" className="h-full w-full object-cover" />
                        ) : (
                            initials
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={handleLogout}
                        className="rounded-xl p-2.5 text-slate-400 transition-all hover:bg-slate-50 hover:text-[#4285F4]"
                        aria-label="Log out"
                        title="Log out"
                    >
                        <LogOut className="h-5 w-5 shrink-0" aria-hidden />
                    </button>
                </div>
            </div>
        </header>
    );
}

export default function DashboardHeader() {
    return (
        <Suspense fallback={null}>
            <DashboardHeaderInner />
        </Suspense>
    );
}
