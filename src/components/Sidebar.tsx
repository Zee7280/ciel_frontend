"use client";
import { QUICK_WORK_HREF } from "@/utils/quickWorkApi";
import { STUDENT_SUBSCRIPTION_PATH, studentNeedsSubscriptionPayment } from "@/utils/studentSubscription";

import Link from "next/link";
import { clearPathSessionCache } from "@/utils/student-path-session-cache";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useEffect, useLayoutEffect, useCallback, useMemo, type ComponentType } from "react";
import { LayoutDashboard, Users, Settings, PieChart, LogOut, FileText, Building2, CheckCircle, Briefcase, FileBarChart, ShieldAlert, BarChart3, History, Bell, User, MessageSquare, CreditCard, ClipboardList, CalendarClock, LifeBuoy, Link2, Globe2, PlayCircle, Mail, Archive, ChevronsLeft, ChevronsRight, Compass, HelpCircle, BookOpen, X, Tent, GraduationCap, Rocket, Leaf, Search, Gauge, type LucideProps } from "lucide-react";
import clsx from "clsx";
import { authenticatedFetch, isTokenValid } from "@/utils/api";
import {
    CIEL_STUDENT_DASHBOARD_CACHE_EVENT,
    clearStudentDashboardCache,
    fetchStudentDashboardData,
    readStudentDashboardCache,
} from "@/utils/student-dashboard-fetch";
import {
    dashboardNavRoleFromPathname,
    readDashboardNavRoleFromStorage,
    type DashboardNavRole,
} from "@/utils/dashboardNavRole";
import { clearFacultyScopeSession } from "@/utils/facultyScopeSession";
import { readPartnerOrgKind, readPartnerOrgLabel, type PartnerOrgKind } from "@/utils/partnerOrgKind";
import { CIEL_NOTIFICATIONS_UNREAD_EVENT, type CielNotificationsUnreadEventDetail } from "@/utils/cielNotificationsUnread";
import {
    CIEL_IMPACT_SUMMARY_CACHE_EVENT,
    clearImpactSummaryCache,
    fetchImpactSummary,
    readImpactSummaryCache,
    type CielImpactSummary,
} from "@/utils/cielImpactSummary";
import { CIEL_PATHS } from "@/utils/cielPaths";
import PathsBottomSheet from "@/components/ciel/PathsBottomSheet";
import {
    CIEL_ADMIN_MUTATED_EVENT,
    CIEL_ADMIN_PENDING_COUNTS_EVENT,
    clearAdminPendingCountsCache,
    fetchAdminPendingCounts,
    readAdminPendingCountsCache,
    type AdminPendingCounts,
} from "@/utils/adminPendingCounts";
import { prefetchStudentImpactPortfolio, prefetchStudentPathData } from "@/utils/student-path-prefetch";
import { QUICK_WORK_FACULTY_PENDING_EVENT, fetchFacultyQuickWorkPending } from "@/utils/quickWorkApi";
import { refreshStoredUserFromMeApi } from "@/utils/membershipPayment";

const SIDEBAR_COLLAPSED_KEY = "ciel_sidebar_collapsed";
const SIDEBAR_EXPANDED_WIDTH = "280px";
const SIDEBAR_COLLAPSED_WIDTH = "64px";

type NavItem = {
    label: string;
    href: string;
    icon: ComponentType<LucideProps>;
    countPill?: number;
};

function NavRow({
    href,
    label,
    icon: Icon,
    emoji,
    active,
    needsAction,
    countPill,
    collapsed,
    indent,
    impact,
    onPrefetch,
}: {
    href: string;
    label: string;
    icon?: ComponentType<LucideProps>;
    emoji?: string;
    active: boolean;
    needsAction?: boolean;
    countPill?: number;
    collapsed: boolean;
    indent?: boolean;
    impact?: boolean;
    onPrefetch?: () => void;
}) {
    return (
        <Link
            href={href}
            scroll
            onPointerEnter={onPrefetch}
            onFocus={onPrefetch}
            className={clsx(
                "ciel-transition relative mb-[5px] flex items-center gap-[13px] rounded-[14px] py-3.5 text-left text-[14px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#42ddb2]",
                collapsed ? "mx-1 w-[calc(100%-8px)] justify-center px-0" : "mx-[10px] w-[calc(100%-20px)] px-3.5",
                active ? "bg-[#22515b] text-white shadow-[inset_4px_0_0_#42ddb2]" : "text-[#c8d4da] hover:bg-white/[0.055] hover:text-white",
                impact && "mt-2",
                indent && !collapsed && "mb-1 ml-5 w-[calc(100%-40px)] py-2.5 text-[13px] font-bold",
            )}
            title={collapsed ? label : undefined}
            aria-label={collapsed ? (countPill && countPill > 0 ? `${label} (${countPill > 99 ? "99+" : countPill} pending)` : label) : undefined}
            aria-current={active ? "page" : undefined}
        >
            {emoji ? <span className="w-7 shrink-0 text-center text-lg leading-none" aria-hidden>{emoji}</span> : Icon ? <Icon className="h-[18px] w-[18px] shrink-0" /> : null}
            {!collapsed && <span className="flex-1 truncate">{label}</span>}
            {!collapsed && needsAction && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-ciel-amber" aria-label="Needs action" />}
            {collapsed && !!countPill && countPill > 0 && (
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-ciel-amber ring-2 ring-[#133747]" aria-hidden />
            )}
            {!collapsed && !!countPill && countPill > 0 && (
                <span className="ml-auto grid h-6 min-w-6 shrink-0 place-items-center rounded-xl bg-[#355c6b] px-1.5 text-[11px] font-bold text-white">{countPill > 99 ? "99+" : countPill}</span>
            )}
        </Link>
    );
}

function NavSectionLabel({ collapsed, children }: { collapsed: boolean; children: string }) {
    if (collapsed) return <div className="pt-3" />;
    return <p className="px-2.5 pb-2 pt-[18px] text-[11px] font-black uppercase tracking-[0.08em] text-[#6e92a5]">{children}</p>;
}

type MenuSection = { heading: string; items: NavItem[] };

function RoleMenuSheet({
    open,
    onClose,
    title,
    items,
    sections,
    isActive,
    onSignOut,
}: {
    open: boolean;
    onClose: () => void;
    title: string;
    items: NavItem[];
    sections?: MenuSection[];
    isActive: (href: string) => boolean;
    onSignOut?: () => void;
}) {
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            window.removeEventListener("keydown", onKey);
            document.body.style.overflow = prevOverflow;
        };
    }, [open, onClose]);

    if (!open) return null;

    const renderItem = (item: NavItem) => {
        const active = isActive(item.href);
        return (
            <Link
                key={`${item.href}|${item.label}`}
                href={item.href}
                onClick={onClose}
                className={clsx(
                    "ciel-transition flex items-center gap-3 rounded-ciel-md border px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ciel-green",
                    active
                        ? "border-ciel-green/40 bg-ciel-green-soft text-ciel-green-deep"
                        : "border-ciel-border text-ciel-text hover:border-ciel-green/40",
                )}
            >
                <item.icon className="h-4 w-4 shrink-0" />
                <span className="min-w-0 flex-1 text-sm font-bold">{item.label}</span>
                {!!item.countPill && item.countPill > 0 && (
                    <span className="rounded-full bg-ciel-navy/10 px-2 py-0.5 text-[10px] font-bold">
                        {item.countPill > 99 ? "99+" : item.countPill}
                    </span>
                )}
            </Link>
        );
    };

    return (
        <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label={title}>
            <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-ciel-text/40" />
            <div className="ciel-crossfade-enter custom-scrollbar absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto overscroll-contain rounded-t-ciel-xl bg-white p-5 pb-[calc(2rem+env(safe-area-inset-bottom))] shadow-[0_-12px_30px_-20px_rgba(15,23,42,0.45)]">
                <div className="flex items-center justify-between">
                    <h2 className="text-base font-black text-ciel-text">{title}</h2>
                    <button
                        type="button"
                        onClick={onClose}
                        className="flex h-10 w-10 items-center justify-center rounded-full text-ciel-text-soft hover:bg-ciel-page focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ciel-green"
                        aria-label="Close"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
                {sections ? (
                    sections
                        .filter((sec) => sec.items.length > 0)
                        .map((sec) => (
                            <div key={sec.heading} className="mt-4">
                                <p className="px-1 pb-2 text-[11px] font-black uppercase tracking-[0.08em] text-ciel-text-soft">{sec.heading}</p>
                                <div className="space-y-1">{sec.items.map(renderItem)}</div>
                            </div>
                        ))
                ) : (
                    <div className="mt-4 space-y-1">{items.map(renderItem)}</div>
                )}
                {onSignOut ? (
                    <button
                        type="button"
                        onClick={() => {
                            onClose();
                            onSignOut();
                        }}
                        className="ciel-transition mt-5 flex w-full items-center gap-3 rounded-ciel-md border border-ciel-border px-4 py-3 text-left text-sm font-bold text-ciel-text hover:border-red-300 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ciel-green"
                    >
                        <LogOut className="h-4 w-4 shrink-0" />
                        Sign out
                    </button>
                ) : null}
            </div>
        </div>
    );
}

function InvestorPlanCard() {
    const [label, setLabel] = useState("Explorer · Free");
    const [quotaTxt, setQuotaTxt] = useState("0 / 3 intro requests used");
    const [bar, setBar] = useState(0);

    useEffect(() => {
        const read = () => {
            try {
                const raw = localStorage.getItem("ciel_user") || localStorage.getItem("user");
                const u = raw ? (JSON.parse(raw) as { investor?: Record<string, unknown> }) : null;
                const inv = u?.investor && typeof u.investor === "object" ? u.investor : {};
                const planKey = String(inv.plan || "explorer").toLowerCase();
                const plans: Record<string, { name: string; price: string; quota: number | null }> = {
                    explorer: { name: "Explorer", price: "Free", quota: 3 },
                    angel: { name: "Angel", price: "PKR 60,000 / yr", quota: 10 },
                    fund: { name: "Fund", price: "PKR 250,000 / yr", quota: null },
                    institutional: { name: "Institutional Partner", price: "PKR 1,200,000 / yr", quota: null },
                };
                const p = plans[planKey] || plans.explorer;
                setLabel(`${p.name} · ${p.price}`);
                const hub = inv.hub && typeof inv.hub === "object" ? (inv.hub as { intros?: unknown[] }) : {};
                const used = Array.isArray(hub.intros) ? hub.intros.length : 0;
                if (p.quota) {
                    setBar(Math.min(100, (used / p.quota) * 100));
                    setQuotaTxt(`${used} / ${p.quota} intro requests used`);
                } else {
                    setBar(100);
                    setQuotaTxt(`${used} sent · unlimited`);
                }
            } catch {
                /* ignore */
            }
        };
        read();
        window.addEventListener("ciel_user_updated", read);
        return () => window.removeEventListener("ciel_user_updated", read);
    }, []);

    return (
        <div className="mx-3.5 mt-3 rounded-[14px] bg-white/[0.055] p-3.5 text-[11px] leading-[1.55] text-[#a9c2cc]">
            <b className="text-white">{label}</b>
            <div className="mt-1">Intro requests this quarter</div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                <span className="block h-full rounded-full bg-[#42ddb2]" style={{ width: `${bar}%` }} />
            </div>
            <div className="mt-1.5">{quotaTxt}</div>
        </div>
    );
}

export default function Sidebar() {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const [unreadCount, setUnreadCount] = useState(0);
    const [impactHistoryBadge, setImpactHistoryBadge] = useState(0);
    const [notificationUnreadCount, setNotificationUnreadCount] = useState(0);
    const router = useRouter();

    const handleLogout = () => {
        // Revoke server-side (bumps tokenVersion) so the token dies now, not when it expires. Best
        // effort: the local sign-out below happens regardless.
        const token = localStorage.getItem("ciel_token");
        if (token) {
            void fetch("/api/v1/auth/logout", {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
                keepalive: true,
            }).catch(() => undefined);
        }
        localStorage.removeItem("ciel_user");
        localStorage.removeItem("ciel_token");
        clearStudentDashboardCache();
        clearImpactSummaryCache();
        clearPathSessionCache();
        clearFacultyScopeSession();
        clearAdminPendingCountsCache();
        router.push("/login");
    };

    const [navRole, setNavRole] = useState<DashboardNavRole>(() => dashboardNavRoleFromPathname(pathname));

    useLayoutEffect(() => {
        const fromUser = readDashboardNavRoleFromStorage();
        if (fromUser) setNavRole(fromUser);
        else setNavRole(dashboardNavRoleFromPathname(pathname));
    }, [pathname]);

    const isStudent = navRole === "student";
    const isPartner = navRole === "partner";
    const isFaculty = navRole === "faculty";
    const isAdmin = navRole === "admin";
    const isInvestor = navRole === "investor";

    // Admins see the Messages badge on every page; other roles only poll while on their Messages page.
    const isMessagesPage =
        /^\/dashboard\/(student|partner|faculty|admin)\/messages$/.test(pathname);
    const shouldPollUnread = isMessagesPage || isAdmin;

    useEffect(() => {
        if (!shouldPollUnread) return;

        const fetchUnreadCount = async () => {
            if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
            if (!isTokenValid(localStorage.getItem("ciel_token"))) return;
            try {
                const res = await authenticatedFetch("/api/v1/chat/unread-count", {}, { redirectToLogin: false });
                if (res && res.ok) {
                    const data = await res.json();
                    if (data.success) {
                        setUnreadCount(Number(data.data?.count) || 0);
                    }
                }
            } catch (error) {
                console.error("Failed to fetch unread count", error);
            }
        };

        fetchUnreadCount();
        const interval = setInterval(fetchUnreadCount, 30000);
        return () => clearInterval(interval);
    }, [shouldPollUnread, pathname]);

    // Admin pending-work badges: on mount, route change, every 60s while visible, and after admin writes.
    const [adminCounts, setAdminCounts] = useState<AdminPendingCounts | null>(null);
    useEffect(() => {
        if (!isAdmin) {
            setAdminCounts(null);
            return;
        }
        setAdminCounts(readAdminPendingCountsCache());
        let cancelled = false;
        const load = (force: boolean) => {
            if (document.visibilityState === "hidden") return;
            void fetchAdminPendingCounts({ force }).then((c) => {
                if (!cancelled && c) setAdminCounts(c);
            });
        };
        load(false);
        const onMutated = () => load(true);
        const onCounts = (e: Event) => {
            const d = (e as CustomEvent<AdminPendingCounts>).detail;
            if (d && !cancelled) setAdminCounts(d);
        };
        const onVisible = () => load(false);
        window.addEventListener(CIEL_ADMIN_MUTATED_EVENT, onMutated);
        window.addEventListener(CIEL_ADMIN_PENDING_COUNTS_EVENT, onCounts);
        document.addEventListener("visibilitychange", onVisible);
        const interval = setInterval(() => load(true), 60_000);
        return () => {
            cancelled = true;
            clearInterval(interval);
            window.removeEventListener(CIEL_ADMIN_MUTATED_EVENT, onMutated);
            window.removeEventListener(CIEL_ADMIN_PENDING_COUNTS_EVENT, onCounts);
            document.removeEventListener("visibilitychange", onVisible);
        };
    }, [isAdmin, pathname]);

    // Faculty approval queues (join applications this faculty member can decide; report supervision
    // requests): one count per page load, so a waiting student is visible from any page.
    const [facultyQueueCounts, setFacultyQueueCounts] = useState({ joinApplications: 0, reportSupervision: 0 });
    useEffect(() => {
        if (!isFaculty) return;
        let cancelled = false;
        const count = async (path: string, pick: (data: unknown) => number): Promise<number> => {
            try {
                const res = await authenticatedFetch(path, {}, { redirectToLogin: false });
                if (!res?.ok) return 0;
                const body = (await res.json().catch(() => null)) as { data?: unknown } | null;
                return pick(body?.data);
            } catch {
                return 0;
            }
        };
        void Promise.all([
            count("/api/v1/faculty/applications?status=pending", (d) =>
                Array.isArray(d) ? d.filter((r) => (r as { can_decide?: boolean } | null)?.can_decide !== false).length : 0,
            ),
            count("/api/v1/faculty/report-supervision", (d) => {
                const pending = (d as { pending?: unknown } | null)?.pending;
                return Array.isArray(pending) ? pending.length : 0;
            }),
        ]).then(([joinApplications, reportSupervision]) => {
            if (!cancelled) setFacultyQueueCounts({ joinApplications, reportSupervision });
        });
        return () => {
            cancelled = true;
        };
    }, [isFaculty, pathname]);

    // Faculty Quick Community Work badge: one count per page load, and again after a review on that page.
    const [facultyQuickWorkPending, setFacultyQuickWorkPending] = useState(0);
    useEffect(() => {
        if (!isFaculty) return; // the badge is shown to faculty only
        let cancelled = false;
        const load = () =>
            void fetchFacultyQuickWorkPending().then((n) => {
                if (!cancelled && n !== null) setFacultyQuickWorkPending(n);
            });
        load();
        window.addEventListener(QUICK_WORK_FACULTY_PENDING_EVENT, load);
        return () => {
            cancelled = true;
            window.removeEventListener(QUICK_WORK_FACULTY_PENDING_EVENT, load);
        };
    }, [isFaculty, pathname]);

    const [partnerMembershipNav, setPartnerMembershipNav] = useState(false);
    useEffect(() => {
        if (!isPartner) {
            setPartnerMembershipNav(false);
            return;
        }
        const read = () => {
            try {
                const raw = localStorage.getItem("ciel_user") || localStorage.getItem("user");
                const u = raw ? (JSON.parse(raw) as { requires_membership_payment?: boolean; account_status?: string }) : null;
                const pending =
                    u?.requires_membership_payment === true ||
                    String(u?.account_status || "").toLowerCase() === "pending_membership_payment";
                setPartnerMembershipNav(Boolean(pending));
            } catch {
                setPartnerMembershipNav(false);
            }
        };
        read();
        window.addEventListener("ciel_user_updated", read);
        return () => window.removeEventListener("ciel_user_updated", read);
    }, [isPartner, pathname]);
    // The cached flag can outlive the admin turning the partner fee off: re-read `/users/me` once per
    // partner session so a "Membership fee" entry never shows for a fee that no longer applies.
    useEffect(() => {
        if (!isPartner) return;
        void refreshStoredUserFromMeApi();
    }, [isPartner]);

    const [studentSubscriptionNav, setStudentSubscriptionNav] = useState(false);
    useEffect(() => {
        if (!isStudent) {
            setStudentSubscriptionNav(false);
            return;
        }
        const read = () => {
            try {
                const raw = localStorage.getItem("ciel_user") || localStorage.getItem("user");
                const u = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
                setStudentSubscriptionNav(studentNeedsSubscriptionPayment(u));
            } catch {
                setStudentSubscriptionNav(false);
            }
        };
        read();
        window.addEventListener("ciel_user_updated", read);
        return () => window.removeEventListener("ciel_user_updated", read);
    }, [isStudent, pathname]);

    const [isUniversityPartnerOrg, setIsUniversityPartnerOrg] = useState(false);
    const [partnerOrgKind, setPartnerOrgKind] = useState<PartnerOrgKind>("partner");
    const [partnerOrgLabel, setPartnerOrgLabel] = useState("Partner Organization");
    useEffect(() => {
        if (!isPartner) {
            setIsUniversityPartnerOrg(false);
            setPartnerOrgKind("partner");
            return;
        }
        const read = () => {
            try {
                const raw = localStorage.getItem("ciel_user") || localStorage.getItem("user");
                const u = raw
                    ? (JSON.parse(raw) as { orgType?: string; organizationCategory?: string; organization_type?: string; type?: string; role?: string })
                    : null;
                const kind = readPartnerOrgKind(u);
                setPartnerOrgKind(kind);
                setPartnerOrgLabel(readPartnerOrgLabel(u));
                setIsUniversityPartnerOrg(kind === "university");
            } catch {
                setIsUniversityPartnerOrg(false);
                setPartnerOrgKind("partner");
            }
        };
        read();
        window.addEventListener("ciel_user_updated", read);
        return () => window.removeEventListener("ciel_user_updated", read);
    }, [isPartner]);

    const hasInboxNotificationsNav = isStudent || isPartner || isFaculty || isAdmin || isInvestor;

    useEffect(() => {
        if (!hasInboxNotificationsNav) {
            setNotificationUnreadCount(0);
            return;
        }
        const syncFromLs = () => {
            try {
                const raw = localStorage.getItem("ciel_user") || localStorage.getItem("user");
                const u = raw ? JSON.parse(raw) : null;
                if (typeof u?.notifications_count === "number") {
                    setNotificationUnreadCount(u.notifications_count);
                }
            } catch {
                /* ignore */
            }
        };
        syncFromLs();
        const handler = (e: Event) => {
            const ce = e as CustomEvent<CielNotificationsUnreadEventDetail>;
            if (typeof ce.detail?.count === "number") {
                setNotificationUnreadCount(ce.detail.count);
            }
        };
        window.addEventListener(CIEL_NOTIFICATIONS_UNREAD_EVENT, handler);
        window.addEventListener("ciel_user_updated", syncFromLs);
        return () => {
            window.removeEventListener(CIEL_NOTIFICATIONS_UNREAD_EVENT, handler);
            window.removeEventListener("ciel_user_updated", syncFromLs);
        };
    }, [hasInboxNotificationsNav]);

    useEffect(() => {
        if (!isStudent) {
            setImpactHistoryBadge(0);
            return;
        }
        const syncBadge = () => {
            try {
                const data = readStudentDashboardCache();
                const n = data?.overview?.impactHistoryBadgeCount;
                if (typeof n === "number" && n >= 0) setImpactHistoryBadge(n);
                else setImpactHistoryBadge(0);
            } catch {
                setImpactHistoryBadge(0);
            }
        };
        syncBadge();
        window.addEventListener(CIEL_STUDENT_DASHBOARD_CACHE_EVENT, syncBadge);
        return () => window.removeEventListener(CIEL_STUDENT_DASHBOARD_CACHE_EVENT, syncBadge);
    }, [isStudent]);

    const [collapsed, setCollapsed] = useState(false);
    useEffect(() => {
        try {
            setCollapsed(localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1");
        } catch {
            /* ignore */
        }
    }, []);

    const toggleCollapsed = useCallback(() => {
        setCollapsed((prev) => {
            const next = !prev;
            try {
                localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
            } catch {
                /* ignore */
            }
            return next;
        });
    }, []);

    useEffect(() => {
        document.documentElement.style.setProperty("--ciel-sidebar-width", collapsed ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_EXPANDED_WIDTH);
        return () => {
            document.documentElement.style.setProperty("--ciel-sidebar-width", SIDEBAR_EXPANDED_WIDTH);
        };
    }, [collapsed]);

    // Starts null (matching the server render) rather than reading the cache synchronously —
    // localStorage isn't available during SSR, so seeding this from the lazy-initializer caused a
    // hydration mismatch (and the resulting thrown error killed interactivity for the whole page)
    // for any returning visitor who already had a cached summary. Read it in the effect below
    // instead, which only runs client-side after hydration completes.
    const [impactSummary, setImpactSummary] = useState<CielImpactSummary | null>(null);
    useEffect(() => {
        setImpactSummary(readImpactSummaryCache());
        if (!isStudent) return;
        fetchImpactSummary({ redirectToLogin: false }).then((data) => {
            if (data) setImpactSummary(data);
        });
        const syncFromCache = () => setImpactSummary(readImpactSummaryCache());
        window.addEventListener(CIEL_IMPACT_SUMMARY_CACHE_EVENT, syncFromCache);
        return () => window.removeEventListener(CIEL_IMPACT_SUMMARY_CACHE_EVENT, syncFromCache);
    }, [isStudent]);

    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [mobilePathsSheetOpen, setMobilePathsSheetOpen] = useState(false);

    const roleSlug = isStudent ? "student" : isPartner ? "partner" : isFaculty ? "faculty" : isInvestor ? "investor" : "admin";
    const dashboardHref = `/dashboard/${roleSlug}`;
    const settingsHref = `/dashboard/${roleSlug}/settings`;
    const helpHref = isAdmin ? "/dashboard/admin/support" : `/dashboard/${roleSlug}/help`;

    const adminHrefCount = useCallback(
        (href: string): number | undefined => {
            if (!isAdmin || !adminCounts) return undefined;
            const path = href.split("?")[0];
            switch (path) {
                case "/dashboard/admin/approvals":
                    return adminCounts.opportunityApprovals + adminCounts.userApprovals;
                case "/dashboard/admin/join-applications":
                    return adminCounts.joinApplications;
                case "/dashboard/admin/payments":
                    return adminCounts.payments;
                case "/dashboard/admin/org-membership":
                    return adminCounts.orgMembership;
                case "/dashboard/admin/reports/verify":
                    return adminCounts.reportsAwaitingAdmin;
                case "/dashboard/admin/issue-logs":
                    return adminCounts.issueLogsOpen;
                case "/dashboard/admin/support":
                    return adminCounts.supportOpen;
                case "/dashboard/admin/quick-work":
                    return adminCounts.quickWork;
                default:
                    return undefined;
            }
        },
        [isAdmin, adminCounts],
    );

    const withCounts = useCallback(
        (items: Omit<NavItem, "countPill">[]): NavItem[] =>
            items.map((item) => ({
                ...item,
                countPill:
                    adminHrefCount(item.href) ??
                    (item.label === "Messages"
                        ? unreadCount
                        : item.label === "Notifications"
                          ? notificationUnreadCount
                          : item.label === "Impact" && isStudent
                            ? impactHistoryBadge
                            : isFaculty && item.href === "/dashboard/faculty/quick-work"
                              ? facultyQuickWorkPending
                              : isFaculty && item.href === "/dashboard/faculty/join-applications"
                                ? facultyQueueCounts.joinApplications
                                : isFaculty && item.href === "/dashboard/faculty/report-supervision"
                                  ? facultyQueueCounts.reportSupervision
                                  : undefined),
            })),
        [unreadCount, notificationUnreadCount, impactHistoryBadge, isStudent, isFaculty, facultyQuickWorkPending, facultyQueueCounts, adminHrefCount],
    );

    const partnerWorkspace = useMemo(
        () =>
            withCounts([
                { label: "My Organization", href: "/dashboard/partner/organization", icon: Building2 },
                { label: "Browse Opportunities", href: "/dashboard/partner/browse", icon: Search },
                ...(partnerMembershipNav
                    ? [{ label: "Membership fee", href: "/dashboard/partner/membership-payment", icon: CreditCard }]
                    : []),
                ...(!isUniversityPartnerOrg
                    ? [{ label: "Participants", href: "/dashboard/partner/participants", icon: Users }]
                    : []),
                { label: "Verify Work", href: "/dashboard/partner/verify", icon: CheckCircle },
                { label: "Reports", href: "/dashboard/partner/reports", icon: FileText },
                { label: "External Records", href: "/dashboard/partner/integrations", icon: Link2 },
                ...(!isUniversityPartnerOrg ? [{ label: "Impact", href: "/dashboard/partner/community-service?view=impact", icon: FileBarChart }] : []),
                ...(!isUniversityPartnerOrg
                    ? [{ label: "Analytics", href: "/dashboard/partner/analytics", icon: BarChart3 }]
                    : []),
            ]),
        [withCounts, partnerMembershipNav, isUniversityPartnerOrg],
    );

    const partnerMore = useMemo(
        () =>
            withCounts([
                { label: "Messages", href: "/dashboard/partner/messages", icon: MessageSquare },
                { label: "Funding", href: "/dashboard/partner/funding", icon: PieChart },
                { label: "Notifications", href: "/dashboard/partner/notifications", icon: Bell },
                { label: "Platform tutorial", href: "/dashboard/partner/tutorials", icon: PlayCircle },
            ]),
        [withCounts],
    );

    const facultyPaths = useMemo(
        () => [
            { label: "Community Service", href: "/dashboard/faculty/community-service", emoji: "⛺" },
            { label: "Coursework Project", href: "/dashboard/faculty/coursework-projects", emoji: "📚" },
            { label: "Final Year Project (FYP)", href: "/dashboard/faculty/fyp-thesis", emoji: "🎓" },
            { label: "Startup / Business", href: "/dashboard/faculty/startup-business", emoji: "💼" },
        ],
        [],
    );

    const facultyWorkspace = useMemo(
        () =>
            withCounts([
                // { label: "Opportunity Request Approvals", href: "/dashboard/faculty/approvals", icon: CheckCircle },
                { label: "Browse Opportunities", href: "/dashboard/faculty/browse", icon: Search },
                { label: "Join Application Approvals", href: "/dashboard/faculty/join-applications", icon: ClipboardList },
                { label: "Quick Community Impact", href: "/dashboard/faculty/quick-work", icon: Leaf },
                { label: "Report Supervision", href: "/dashboard/faculty/report-supervision", icon: CheckCircle },
                // { label: "Student impact reports", href: "/dashboard/faculty/reports", icon: FileText },
                // { label: "My Opportunities", href: "/dashboard/faculty/my-opportunities", icon: Briefcase },
            ]),
        [withCounts],
    );

    const facultyMore = useMemo(
        () =>
            withCounts([
                { label: "Analytics", href: "/dashboard/faculty/analytics", icon: BarChart3 },
                { label: "Messages", href: "/dashboard/faculty/messages", icon: MessageSquare },
                { label: "Notifications", href: "/dashboard/faculty/notifications", icon: Bell },
                { label: "Platform tutorial", href: "/dashboard/faculty/tutorials", icon: PlayCircle },
            ]),
        [withCounts],
    );

    const universityPaths = useMemo(
        () => [
            { label: "Community Service", href: "/dashboard/partner/community-service", emoji: "🏕️" },
            { label: "Coursework", href: "/dashboard/partner/university-showcase?mode=course-project", emoji: "📚" },
            { label: "Final Year Project (FYP)", href: "/dashboard/partner/university-showcase?mode=fyp-thesis", emoji: "🎓" },
            { label: "Startup / Venture", href: "/dashboard/partner/startup-business", emoji: "🚀" },
        ],
        [],
    );

    const ngoPaths = useMemo(
        () => [{ label: "Community Service", href: "/dashboard/partner/community-service", emoji: "🌱" }],
        [],
    );

    const adminPaths = useMemo(
        () => [
            { label: "Community Service", href: "/dashboard/admin/community-service", emoji: "🏕️" },
            { label: "Coursework", href: "/dashboard/admin/path-submissions?tab=course-project", emoji: "📚" },
            { label: "Final Year Project (FYP)", href: "/dashboard/admin/path-submissions?tab=fyp-thesis", emoji: "🎓" },
            { label: "Startup / Venture", href: "/dashboard/admin/startup-business", emoji: "🚀" },
        ],
        [],
    );

    /**
     * Admin navigation in the order the work actually happens: approve accounts and organisations,
     * then the opportunity / application / report queues, then money, then the links that make
     * universities and vendors work, then records and exports, then communication, then the
     * admin-only logs. Each group is a labelled section so the sidebar reads as a flow.
     */
    const adminGroups = useMemo<MenuSection[]>(
        () => [
            {
                heading: "1 · Accounts & organisations",
                items: withCounts([
                    { label: "Users & account approvals", href: "/dashboard/admin/users", icon: Users },
                    { label: "Organizations", href: "/dashboard/admin/organizations", icon: Building2 },
                    { label: "Faculty ↔ University scope", href: "/dashboard/admin/faculty-university-scope", icon: Link2 },
                ]),
            },
            {
                heading: "2 · Approval queues",
                items: withCounts([
                    { label: "Opportunity approvals", href: "/dashboard/admin/approvals", icon: CheckCircle },
                    { label: "Applications & report approvals", href: "/dashboard/admin/join-applications", icon: ClipboardList },
                    { label: "Student reports to verify", href: "/dashboard/admin/reports/verify", icon: FileText },
                    { label: "Report supervision", href: "/dashboard/admin/report-supervision", icon: CheckCircle },
                    { label: "Quick Community Impact", href: "/dashboard/admin/quick-work", icon: Leaf },
                ]),
            },
            {
                heading: "3 · Payments",
                items: withCounts([
                    { label: "Payments", href: "/dashboard/admin/payments", icon: CreditCard },
                    { label: "Student subscriptions", href: "/dashboard/admin/student-subscriptions", icon: CreditCard },
                    { label: "Org membership fees", href: "/dashboard/admin/org-membership", icon: CreditCard },
                ]),
            },
            {
                heading: "4 · Records & exports",
                items: withCounts([
                    { label: "All projects", href: "/dashboard/admin/projects", icon: Briefcase },
                    { label: "Path submissions", href: "/dashboard/admin/path-submissions", icon: BookOpen },
                    { label: "Impact summary", href: "/dashboard/admin/impact-summary", icon: Gauge },
                    { label: "Community service reporting", href: "/dashboard/admin/cs-reporting", icon: FileBarChart },
                    { label: "Project evidence export", href: "/dashboard/admin/project-evidence", icon: Archive },
                    { label: "Reports & moderation", href: "/dashboard/admin/reports", icon: ShieldAlert },
                    { label: "Follow-up tracker", href: "/dashboard/admin/followups", icon: FileBarChart },
                    { label: "Integration Hub · university export", href: "/dashboard/admin/integrations", icon: Link2 },
                ]),
            },
            {
                heading: "5 · Communication",
                items: withCounts([
                    { label: "Messages", href: "/dashboard/admin/messages", icon: MessageSquare },
                    { label: "Notifications", href: "/dashboard/admin/notifications", icon: Bell },
                    { label: "Send email", href: "/dashboard/admin/email", icon: Mail },
                    { label: "CEP feedback", href: "/dashboard/admin/cep-feedback", icon: MessageSquare },
                    { label: "Platform tutorial", href: "/dashboard/admin/tutorials", icon: PlayCircle },
                ]),
            },
            {
                heading: "6 · Logs & system",
                items: withCounts([
                    { label: "Issue Logs", href: "/dashboard/admin/issue-logs", icon: ShieldAlert },
                    { label: "Audit Logs", href: "/dashboard/admin/audit-logs", icon: History },
                    { label: "CIEL Master", href: "/dashboard/admin/master-analytics", icon: Globe2 },
                ]),
            },
        ],
        [withCounts],
    );
    const adminWorkspace = useMemo(() => adminGroups.flatMap((g) => g.items), [adminGroups]);
    const adminMore = useMemo<NavItem[]>(() => [], []);

    const investorPaths = useMemo(
        () => [
            { label: "Dashboard", href: "/dashboard/investor?view=overview", emoji: "🏠" },
            { label: "Inbox & Messages", href: "/dashboard/investor?view=inbox", emoji: "✉" },
            { label: "Discover Ventures", href: "/dashboard/investor?view=discover", emoji: "🚀" },
            { label: "AI Deal Match", href: "/dashboard/investor?view=match", emoji: "✦" },
            { label: "My Pipeline", href: "/dashboard/investor?view=pipeline", emoji: "⭐" },
            { label: "Diligence Rooms", href: "/dashboard/investor?view=diligence", emoji: "🔐" },
            { label: "Deal Outcomes", href: "/dashboard/investor?view=outcomes", emoji: "🏁" },
            { label: "Reports, Seats & API", href: "/dashboard/investor?view=reports", emoji: "📑" },
            { label: "Membership & Billing", href: "/dashboard/investor?view=membership", emoji: "◈" },
            { label: "Agreements & Protection", href: "/dashboard/investor?view=agreements", emoji: "🛡" },
            { label: "My Activity Log", href: "/dashboard/investor?view=activity", emoji: "≡" },
            { label: "Pipeline Impact", href: "/dashboard/investor?view=impact", emoji: "◎" },
            { label: "Investor Profile", href: "/dashboard/investor?view=profile", emoji: "🏢" },
        ],
        [],
    );

    const investorDash = investorPaths.slice(0, 2);
    const investorDealFlow = investorPaths.slice(2, 8);
    const investorCielYou = investorPaths.slice(8);

    const investorWorkspace = useMemo(() => withCounts([]), [withCounts]);

    const workspaceLinks = isPartner ? partnerWorkspace : isFaculty ? facultyWorkspace : isAdmin ? adminWorkspace : isInvestor ? investorWorkspace : [];
    const moreLinksRole = isPartner ? partnerMore : isFaculty ? facultyMore : isAdmin ? adminMore : [];
    const rolePaths = isFaculty
        ? facultyPaths
        : isPartner && isUniversityPartnerOrg
          ? universityPaths
          : isPartner
            ? ngoPaths
          : isAdmin
            ? adminPaths
            : isInvestor
              ? investorPaths
              : [];
    const impactHref = isFaculty
        ? "/dashboard/faculty/impact"
        : isPartner && isUniversityPartnerOrg
          ? "/dashboard/partner/community-service?view=wall"
          : isAdmin
            ? "/dashboard/admin/community-service?view=wall"
            : null;
    const impactLabel = "My Impact Wall";
    const impactEmoji = isAdmin ? "🏆" : isPartner && isUniversityPartnerOrg ? "🏆" : "🏅";

    const footerLinks = useMemo(() => {
        const items: NavItem[] = [];
        if (isFaculty) items.push({ label: "My Profile", href: "/dashboard/faculty/profile", icon: User });
        items.push({ label: "Settings", href: settingsHref, icon: Settings });
        items.push({
            label: isInvestor ? "Help & Deal Desk" : "Help",
            href: isInvestor ? "/dashboard/investor?view=agreements" : helpHref,
            icon: HelpCircle,
            countPill: isAdmin ? adminHrefCount(helpHref) : undefined,
        });
        return items;
    }, [isFaculty, isInvestor, isAdmin, settingsHref, helpHref, adminHrefCount]);

    const allRoleHrefs = useMemo(
        () => [
            dashboardHref,
            ...rolePaths.map((l) => l.href),
            ...(impactHref ? [impactHref] : []),
            ...workspaceLinks.map((l) => l.href),
            ...moreLinksRole.map((l) => l.href),
            ...footerLinks.map((l) => l.href),
        ],
        [dashboardHref, rolePaths, impactHref, workspaceLinks, moreLinksRole, footerLinks],
    );

    const isNavActive = (href: string) => {
        const [hrefPath, hrefQuery] = href.split("?");
        const hrefParams = hrefQuery ? new URLSearchParams(hrefQuery) : null;
        const hrefTab = hrefParams?.get("tab");
        const hrefMode = hrefParams?.get("mode");
        const hrefArea = hrefParams?.get("area");
        const hrefView = hrefParams?.get("view");
        if (hrefArea) {
            return pathname === hrefPath && searchParams.get("area") === hrefArea;
        }
        if (hrefView) {
            if (isInvestor) {
                const v = searchParams.get("view") || "";
                const aliases: Record<string, string[]> = {
                    overview: ["overview", "home", ""],
                    discover: ["discover", "showcase"],
                    match: ["match", "rankings", "rank"],
                    pipeline: ["pipeline", "saved"],
                };
                const list = aliases[hrefView];
                if (list) return pathname === hrefPath && list.includes(v);
            }
            return pathname === hrefPath && (!hrefTab || searchParams.get("tab") === hrefTab) && searchParams.get("view") === hrefView;
        }
        if (hrefTab) {
            if (hrefTab === "fyp-thesis" && searchParams.get("view") === "faculty-work") return false;
            return pathname === hrefPath && searchParams.get("tab") === hrefTab;
        }
        if (hrefMode) {
            return pathname === hrefPath && searchParams.get("mode") === hrefMode;
        }
        if (hrefPath === "/dashboard/admin/path-submissions") {
            // Bare "Path submissions" link: only active when no tab/view query selects a specific path.
            if (pathname === hrefPath) return !searchParams.get("tab") && !searchParams.get("view");
            return pathname.startsWith(`${hrefPath}/`);
        }
        if (hrefPath === dashboardHref) return pathname === hrefPath;
        if (hrefPath === "/dashboard/student/payments" && pathname === "/dashboard/student/payment") return true;
        if (hrefPath === "/dashboard/student/impact" && pathname.startsWith("/dashboard/student/analytics")) return true;
        if (hrefPath === "/dashboard/student/paths/community-service" && pathname.startsWith("/dashboard/student/create-opportunity")) return true;
        if (hrefPath === "/dashboard/student/paths/community-service" && pathname.startsWith("/dashboard/student/browse")) return true;
        if (
            hrefPath === "/dashboard/faculty/community-service" &&
            (pathname.startsWith("/dashboard/faculty/create-opportunity") ||
                pathname.startsWith("/dashboard/faculty/my-opportunities") ||
                pathname.startsWith("/dashboard/faculty/approvals") ||
                pathname.startsWith("/dashboard/faculty/join-applications") ||
                pathname.startsWith("/dashboard/faculty/reports") ||
                pathname.startsWith("/dashboard/faculty/attendance-review"))
        ) {
            return true;
        }
        if (
            hrefPath === "/dashboard/partner/community-service" &&
            !isUniversityPartnerOrg &&
            (pathname.startsWith("/dashboard/partner/requests") ||
                pathname.startsWith("/dashboard/partner/verify") ||
                pathname.startsWith("/dashboard/partner/verification") ||
                pathname.startsWith("/dashboard/partner/reports") ||
                pathname.startsWith("/dashboard/partner/attendance-review"))
        ) {
            return true;
        }
        if (pathname === hrefPath) {
            const currentView = searchParams.get("view");
            if (currentView && !hrefView) {
                const siblingOwnsView = allRoleHrefs.some((other) => {
                    if (other === href) return false;
                    const [otherPath, otherQuery] = other.split("?");
                    if (otherPath !== hrefPath || !otherQuery) return false;
                    return new URLSearchParams(otherQuery).get("view") === currentView;
                });
                if (siblingOwnsView) return false;
            }
            return true;
        }
        const longerChild = allRoleHrefs.some(
            (other) => other !== hrefPath && other.startsWith(`${hrefPath}/`) && (pathname === other || pathname.startsWith(`${other}/`)),
        );
        if (longerChild) return false;
        return pathname.startsWith(`${hrefPath}/`);
    };

    const studentMoreLinks = withCounts([
        { label: "Impact", href: "/dashboard/student/impact", icon: PieChart },
        { label: "Payments", href: "/dashboard/student/payments", icon: CreditCard },
        { label: "Messages", href: "/dashboard/student/messages", icon: MessageSquare },
        { label: "Notifications", href: "/dashboard/student/notifications", icon: Bell },
        { label: "Platform tutorial", href: "/dashboard/student/tutorials", icon: PlayCircle },
    ]);

    const mobilePrimary =
        isFaculty
            ? { label: "Profile", href: "/dashboard/faculty/profile", icon: User }
            : isPartner
              ? { label: "Organization", href: "/dashboard/partner/organization", icon: Building2 }
              : isInvestor
                ? { label: "Profile", href: "/dashboard/investor?view=profile", icon: Building2 }
              : { label: "Settings", href: settingsHref, icon: Settings };

    const adminPathIcons: ComponentType<LucideProps>[] = [Tent, BookOpen, GraduationCap, Rocket];
    const adminMenuSections: MenuSection[] | undefined = isAdmin
        ? [
              { heading: "My Dashboard", items: [{ label: "Dashboard", href: dashboardHref, icon: LayoutDashboard }] },
              {
                  heading: "Impact Areas",
                  items: adminPaths.map((p, i) => ({ label: p.label, href: p.href, icon: adminPathIcons[i] ?? BookOpen })),
              },
              {
                  heading: "Intelligence",
                  items: [
                      { label: impactLabel, href: impactHref!, icon: FileBarChart },
                      { label: "Impact Intelligence Hub", href: "/dashboard/admin/analytics", icon: BarChart3 },
                      { label: "Faculty Work · All Universities", href: "/dashboard/admin/path-submissions?tab=fyp-thesis&view=faculty-work", icon: Users },
                  ],
              },
              ...adminGroups,
              { heading: "Account", items: footerLinks },
          ]
        : undefined;

    const mobileMenuItems = [
        ...rolePaths.map((p) => ({ label: p.label, href: p.href, icon: BookOpen })),
        ...(impactHref ? [{ label: impactLabel, href: impactHref, icon: FileBarChart }] : []),
        ...(isAdmin
            ? [{ label: "Faculty Work · All Universities", href: "/dashboard/admin/path-submissions?tab=fyp-thesis&view=faculty-work", icon: BookOpen }]
            : []),
        ...workspaceLinks,
        ...moreLinksRole,
        ...footerLinks,
    ];

    return (
        <>
        <aside
            className={clsx(
                "fixed left-0 top-0 z-40 hidden h-screen max-h-[100dvh] flex-col overflow-hidden text-white [color-scheme:dark] lg:flex ciel-transition",
                collapsed ? "w-[64px]" : "w-[280px]",
            )}
            style={{ background: "linear-gradient(180deg,#133747,#0f2d3a)" }}
        >
            <div className={clsx(
                "flex shrink-0 border-b border-white/10",
                collapsed ? "flex-col items-center gap-2 px-1.5 py-3" : "flex-row items-center justify-between gap-3 px-[18px] py-5",
            )}>
                <Link href="/" className="flex min-w-0 items-center gap-3.5">
                    <div className={clsx(
                        "relative grid shrink-0 place-items-center overflow-hidden border border-white/5 bg-white/[0.06]",
                        collapsed ? "h-10 w-10 rounded-xl p-0.5" : "h-[62px] w-[62px] rounded-2xl p-1",
                    )}>
                        <img src="/iel-pk-logo-192.webp" alt="IEL PK" className={clsx("object-contain", collapsed ? "h-8 w-8" : "h-11 w-11")} width={44} height={44} />
                    </div>
                    {!collapsed && (
                        <div className="flex min-w-0 flex-col">
                            <span className="text-[15px] font-bold leading-[1.25] text-white">
                                Community Impact <br /> Education Lab
                            </span>
                            <span className="mt-1 text-[11px] tracking-wide text-[#7ed0e4]">
                                {isFaculty
                                    ? "Faculty Impact Dashboard"
                                    : isUniversityPartnerOrg
                                      ? "University Dashboard"
                                      : isStudent
                                        ? "Student Impact Dashboard"
                                        : isInvestor
                                          ? "CIEL Investor Hub"
                                          : isAdmin
                                            ? "Super Admin Dashboard"
                                            : isPartner
                                              ? partnerOrgLabel === "HEC / Government"
                                                ? "HEC / Govt Dashboard"
                                                : partnerOrgLabel === "Corporate Partner"
                                                  ? "Corporate Dashboard"
                                                  : partnerOrgKind === "ngo"
                                                    ? "NGO Dashboard"
                                                    : "Partner Dashboard"
                                            : "Dashboard"}
                            </span>
                        </div>
                    )}
                </Link>
                <button
                    type="button"
                    onClick={toggleCollapsed}
                    aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                    className={clsx(
                        "ciel-transition flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ciel-green",
                        collapsed ? "bg-white/15 text-white" : "text-white/50",
                    )}
                >
                    {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
                </button>
            </div>

            <div className="sidebar-scroll custom-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain py-2 pr-1">
                {isInvestor ? (
                    <>
                        <NavSectionLabel collapsed={collapsed}>My Dashboard</NavSectionLabel>
                        {investorDash.map((link) => (
                            <NavRow
                                key={link.href}
                                href={link.href}
                                label={link.label}
                                emoji={link.emoji}
                                active={isNavActive(link.href)}
                                collapsed={collapsed}
                            />
                        ))}
                        <NavSectionLabel collapsed={collapsed}>Deal Flow</NavSectionLabel>
                        {investorDealFlow.map((link) => (
                            <NavRow
                                key={link.href}
                                href={link.href}
                                label={link.label}
                                emoji={link.emoji}
                                active={isNavActive(link.href)}
                                collapsed={collapsed}
                            />
                        ))}
                        <NavSectionLabel collapsed={collapsed}>CIEL & You</NavSectionLabel>
                        {investorCielYou.map((link) => (
                            <NavRow
                                key={link.href}
                                href={link.href}
                                label={link.label}
                                emoji={link.emoji}
                                active={isNavActive(link.href)}
                                collapsed={collapsed}
                            />
                        ))}
                        {!collapsed && <InvestorPlanCard />}
                    </>
                ) : isStudent ? (
                    <>
                        <NavSectionLabel collapsed={collapsed}>My Dashboard</NavSectionLabel>
                        <NavRow
                            href={dashboardHref}
                            label="Dashboard"
                            emoji="🏠"
                            active={pathname === dashboardHref}
                            collapsed={collapsed}
                            onPrefetch={() => {
                                void fetchStudentDashboardData({ redirectToLogin: false });
                                void fetchImpactSummary({ redirectToLogin: false });
                            }}
                        />
                        {studentSubscriptionNav ? (
                            <NavRow
                                href={STUDENT_SUBSCRIPTION_PATH}
                                label="Subscription fee"
                                emoji="💳"
                                active={isNavActive(STUDENT_SUBSCRIPTION_PATH)}
                                collapsed={collapsed}
                            />
                        ) : null}
                        <NavSectionLabel collapsed={collapsed}>My Impact Areas</NavSectionLabel>
                        {CIEL_PATHS.map((path) => (
                            <NavRow
                                key={path.key}
                                href={path.href}
                                label={path.label}
                                emoji={path.emoji}
                                active={isNavActive(path.href) && !pathname.startsWith(QUICK_WORK_HREF)}
                                needsAction={impactSummary?.pathsStatus?.[path.key]?.needsAction}
                                countPill={path.key === "communityService" ? impactSummary?.activeEngagements : undefined}
                                collapsed={collapsed}
                                onPrefetch={() => {
                                    prefetchStudentPathData(path.key);
                                }}
                            />
                        ))}
                        <NavSectionLabel collapsed={collapsed}>Quick Community Impact</NavSectionLabel>
                        <NavRow
                            href={QUICK_WORK_HREF}
                            label="Quick Impact Log"
                            emoji="⚡"
                            active={pathname.startsWith(QUICK_WORK_HREF)}
                            collapsed={collapsed}
                        />
                        {!collapsed && <div className="mx-0 my-4 border-t border-white/[0.09]" />}
                        <NavSectionLabel collapsed={collapsed}>My Portfolio</NavSectionLabel>
                        <NavRow
                            href="/dashboard/student/impact"
                            label="My Impact Portfolio"
                            emoji="🏆"
                            active={isNavActive("/dashboard/student/impact")}
                            countPill={impactHistoryBadge}
                            collapsed={collapsed}
                            onPrefetch={() => prefetchStudentImpactPortfolio()}
                        />
                        <NavSectionLabel collapsed={collapsed}>More</NavSectionLabel>
                        {studentMoreLinks.filter((link) => link.href !== "/dashboard/student/impact").map((link) => (
                            <NavRow
                                key={link.href}
                                href={link.href}
                                label={link.label}
                                icon={link.icon}
                                active={isNavActive(link.href)}
                                countPill={link.countPill}
                                collapsed={collapsed}
                            />
                        ))}
                        {!collapsed && (
                            <div className="mx-3.5 mt-[18px] rounded-[14px] bg-white/[0.055] p-3.5 text-[11px] leading-[1.55] text-[#a9c2cc]">
                                <b className="text-white">Tip</b>
                                <br />
                                Open the Guidance card in each area before starting. Your draft saves automatically as you work.
                            </div>
                        )}
                    </>
                ) : (
                    <>
                        <NavSectionLabel collapsed={collapsed}>My Dashboard</NavSectionLabel>
                        <NavRow href={dashboardHref} label="Dashboard" emoji="🏠" active={pathname === dashboardHref} collapsed={collapsed} />
                        {rolePaths.length > 0 ? (
                            <>
                                <NavSectionLabel collapsed={collapsed}>
                                    {isFaculty ? "Impact Areas" : isInvestor ? "Deal Flow" : "Impact Areas"}
                                </NavSectionLabel>
                                {rolePaths.map((link) => (
                                    <NavRow
                                        key={link.href}
                                        href={link.href}
                                        label={link.label}
                                        emoji={link.emoji}
                                        active={isNavActive(link.href)}
                                        collapsed={collapsed}
                                    />
                                ))}
                                {impactHref && isFaculty ? (
                                    <>
                                        <NavRow
                                            href={impactHref}
                                            label={impactLabel}
                                            emoji={impactEmoji}
                                            active={isNavActive(impactHref)}
                                            collapsed={collapsed}
                                            impact
                                        />
                                        {!collapsed && (
                                            <p className="mb-4 ml-14 mt-1 text-[10px] leading-snug text-[#7fa2b0]">
                                                One Faculty Impact Wall combining approved Community Service, Coursework, FYP / Thesis and Startup / Business impact.
                                            </p>
                                        )}
                                    </>
                                ) : null}
                                {impactHref && !isFaculty ? (
                                    <>
                                        {!collapsed && <div className="mx-0 my-4 border-t border-white/[0.09]" />}
                                        <NavSectionLabel collapsed={collapsed}>
                                            {isAdmin ? "Intelligence" : "Institutional Impact"}
                                        </NavSectionLabel>
                                        <NavRow
                                            href={impactHref}
                                            label={impactLabel}
                                            emoji={impactEmoji}
                                            active={isNavActive(impactHref)}
                                            collapsed={collapsed}
                                            impact
                                        />
                                        {isAdmin ? (
                                            <NavRow
                                                href="/dashboard/admin/analytics"
                                                label="Impact Intelligence Hub"
                                                emoji="📊"
                                                active={isNavActive("/dashboard/admin/analytics")}
                                                collapsed={collapsed}
                                            />
                                        ) : null}
                                        {isAdmin ? (
                                            <NavRow
                                                href="/dashboard/admin/path-submissions?tab=fyp-thesis&view=faculty-work"
                                                label="Faculty Work · All Universities"
                                                emoji="🧑‍🏫"
                                                active={isNavActive("/dashboard/admin/path-submissions?tab=fyp-thesis&view=faculty-work")}
                                                collapsed={collapsed}
                                            />
                                        ) : null}
                                        {isUniversityPartnerOrg ? (
                                            <NavRow
                                                href="/dashboard/partner/university-analytics"
                                                label="Overall Impact Analytics"
                                                emoji="📊"
                                                active={isNavActive("/dashboard/partner/university-analytics")}
                                                collapsed={collapsed}
                                            />
                                        ) : null}
                                        {!collapsed && isUniversityPartnerOrg && (
                                            <div className="mx-3.5 mt-2 rounded-[14px] bg-white/[0.055] p-3.5 text-[11px] leading-[1.55] text-[#a9c2cc]">
                                                <b className="text-white">University View</b>
                                                <br />
                                                Approved faculty work from all departments flows automatically into the relevant impact wall. Analytics access is controlled by CIEL PK subscription.
                                            </div>
                                        )}
                                    </>
                                ) : null}
                            </>
                        ) : null}
                        {isAdmin ? (
                            adminGroups.map((group) => (
                                <div key={group.heading}>
                                    <NavSectionLabel collapsed={collapsed}>{group.heading}</NavSectionLabel>
                                    {group.items.map((link) => (
                                        <NavRow
                                            key={link.href}
                                            href={link.href}
                                            label={link.label}
                                            icon={link.icon}
                                            active={isNavActive(link.href)}
                                            countPill={link.countPill}
                                            collapsed={collapsed}
                                        />
                                    ))}
                                </div>
                            ))
                        ) : (
                            <>
                                <NavSectionLabel collapsed={collapsed}>{isInvestor ? "Organisation" : "Workspace"}</NavSectionLabel>
                                {workspaceLinks.map((link) => (
                                    <NavRow
                                        key={link.href}
                                        href={link.href}
                                        label={link.label}
                                        icon={link.icon}
                                        active={isNavActive(link.href)}
                                        countPill={link.countPill}
                                        collapsed={collapsed}
                                    />
                                ))}
                                <NavSectionLabel collapsed={collapsed}>More</NavSectionLabel>
                                {moreLinksRole.map((link) => (
                                    <NavRow
                                        key={link.href}
                                        href={link.href}
                                        label={link.label}
                                        icon={link.icon}
                                        active={isNavActive(link.href)}
                                        countPill={link.countPill}
                                        collapsed={collapsed}
                                    />
                                ))}
                            </>
                        )}
                    </>
                )}
                {/* Overlay scrollbars stay hidden until you scroll, so fade the bottom edge to show
                    there are more items below the fold. It takes its own space, so it never covers the last item. */}
                <div aria-hidden className="pointer-events-none sticky -bottom-2 h-8 bg-gradient-to-t from-[#0f2d3a] to-transparent" />
            </div>

            <div className="shrink-0 space-y-1 border-t border-white/10 p-3">
                {isStudent ? (
                    <>
                        <NavRow href="/dashboard/student/profile" label="My Profile" icon={User} active={isNavActive("/dashboard/student/profile")} collapsed={collapsed} />
                        <NavRow href="/dashboard/student/settings" label="Settings" icon={Settings} active={isNavActive("/dashboard/student/settings")} collapsed={collapsed} />
                        <NavRow href="/dashboard/student/help" label="Help" icon={HelpCircle} active={isNavActive("/dashboard/student/help")} collapsed={collapsed} />
                    </>
                ) : (
                    footerLinks.map((link) => (
                        <NavRow
                            key={link.href}
                            href={link.href}
                            label={link.label}
                            icon={link.icon}
                            active={isNavActive(link.href)}
                            collapsed={collapsed}
                        />
                    ))
                )}
                <button
                    type="button"
                    onClick={handleLogout}
                    className={clsx(
                        "flex w-full items-center gap-3 rounded-ciel-sm px-3 py-2.5 text-sm font-semibold text-white/60 hover:bg-white/5 hover:text-white ciel-transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ciel-green",
                        collapsed && "justify-center px-0",
                    )}
                >
                    <LogOut className="h-4 w-4 shrink-0" />
                    {!collapsed && "Sign out"}
                </button>
            </div>
        </aside>

        {isStudent ? (
            <>
                <nav
                    className="fixed inset-x-0 bottom-0 z-50 border-t border-ciel-border bg-white/95 px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-12px_30px_-20px_rgba(15,23,42,0.45)] backdrop-blur lg:hidden"
                    aria-label="Dashboard navigation"
                >
                    <div className="flex items-stretch justify-between gap-1">
                        {[
                            { label: "Dashboard", href: "/dashboard/student", icon: LayoutDashboard },
                            { label: "Paths", href: "#paths", icon: Compass, isPathsTrigger: true },
                            { label: "Profile", href: "/dashboard/student/profile", icon: User },
                        ].map((item) => {
                            const active = !item.isPathsTrigger && isNavActive(item.href);
                            const commonClass = clsx(
                                "relative flex flex-1 flex-col items-center justify-center gap-1 rounded-ciel-md px-2 py-2 text-[10px] font-bold ciel-transition",
                                active ? "bg-ciel-green-soft text-ciel-green-deep" : "text-ciel-text-mid hover:bg-ciel-page",
                            );
                            if (item.isPathsTrigger) {
                                return (
                                    <button
                                        key={item.label}
                                        type="button"
                                        onClick={() => setMobilePathsSheetOpen(true)}
                                        className={commonClass}
                                    >
                                        <item.icon className="h-5 w-5" />
                                        <span>{item.label}</span>
                                    </button>
                                );
                            }
                            return (
                                <Link key={item.label} href={item.href} className={commonClass}>
                                    <item.icon className="h-5 w-5" />
                                    <span>{item.label}</span>
                                </Link>
                            );
                        })}
                    </div>
                </nav>
                <PathsBottomSheet
                    open={mobilePathsSheetOpen}
                    onClose={() => setMobilePathsSheetOpen(false)}
                    pathsStatus={impactSummary?.pathsStatus}
                />
            </>
        ) : (
            <>
                <nav
                    className="fixed inset-x-0 bottom-0 z-50 border-t border-ciel-border bg-white/95 px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-12px_30px_-20px_rgba(15,23,42,0.45)] backdrop-blur lg:hidden"
                    aria-label="Dashboard navigation"
                >
                    <div className="flex items-stretch justify-between gap-1">
                        <Link
                            href={dashboardHref}
                            className={clsx(
                                "relative flex flex-1 flex-col items-center justify-center gap-1 rounded-ciel-md px-2 py-2 text-[10px] font-bold ciel-transition",
                                pathname === dashboardHref ? "bg-ciel-green-soft text-ciel-green-deep" : "text-ciel-text-mid hover:bg-ciel-page",
                            )}
                        >
                            <LayoutDashboard className="h-5 w-5" />
                            <span>Dashboard</span>
                        </Link>
                        <button
                            type="button"
                            onClick={() => setMobileMenuOpen(true)}
                            className={clsx(
                                "relative flex flex-1 flex-col items-center justify-center gap-1 rounded-ciel-md px-2 py-2 text-[10px] font-bold ciel-transition",
                                mobileMenuOpen ? "bg-ciel-green-soft text-ciel-green-deep" : "text-ciel-text-mid hover:bg-ciel-page",
                            )}
                        >
                            <Compass className="h-5 w-5" />
                            <span>Menu</span>
                        </button>
                        <Link
                            href={mobilePrimary.href}
                            className={clsx(
                                "relative flex flex-1 flex-col items-center justify-center gap-1 rounded-ciel-md px-2 py-2 text-[10px] font-bold ciel-transition",
                                isNavActive(mobilePrimary.href) ? "bg-ciel-green-soft text-ciel-green-deep" : "text-ciel-text-mid hover:bg-ciel-page",
                            )}
                        >
                            <mobilePrimary.icon className="h-5 w-5" />
                            <span>{mobilePrimary.label}</span>
                        </Link>
                    </div>
                </nav>
                <RoleMenuSheet
                    open={mobileMenuOpen}
                    onClose={() => setMobileMenuOpen(false)}
                    title={isInvestor ? "Investor Hub" : isUniversityPartnerOrg ? "University menu" : isPartner ? "Partner menu" : isFaculty ? "Faculty menu" : "Admin menu"}
                    items={mobileMenuItems}
                    sections={adminMenuSections}
                    onSignOut={isAdmin ? handleLogout : undefined}
                    isActive={isNavActive}
                />
            </>
        )}
        </>
    );
}
