/**
 * QCI v6 student pages: who is signed in, and storing the session the email-code sign-in returns.
 * The code sign-in answers exactly like POST /auth/login, so it is stored the way src/app/login/page.tsx
 * stores it: `ciel_token`, and the user under `ciel_user` and `user`.
 */
import { isTokenValid } from "@/utils/api";
import { clearFacultyScopeSession } from "@/utils/facultyScopeSession";
import { notifyCielUserUpdated } from "@/utils/membershipPayment";
import { clearPathSessionCache } from "@/utils/student-path-session-cache";
import { clearStudentDashboardCache } from "@/utils/student-dashboard-fetch";
import { QCI_V6_DEVICE_KEY } from "./qciV6StudentUtil";

export type QciV6Who = { kind: "anon" } | { kind: "student"; name: string } | { kind: "other"; role: string; name: string };

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** The signed-in person as the browser knows them (no network call). */
export function currentWho(): QciV6Who {
    if (typeof window === "undefined") return { kind: "anon" };
    try {
        if (!isTokenValid(localStorage.getItem("ciel_token"))) return { kind: "anon" };
        const u = rec(JSON.parse(localStorage.getItem("ciel_user") || localStorage.getItem("user") || "null")) ?? {};
        const role = str(u.role).toLowerCase().replace(/\s+/g, "_");
        const name = str(u.name) || str(u.fullName) || str(u.full_name);
        if (role === "student") return { kind: "student", name };
        return { kind: "other", role: role || "user", name };
    } catch {
        return { kind: "anon" };
    }
}

function storedUser(payload: Rec, role: string): Rec {
    const inner = rec(payload.user) ?? {};
    const merged: Rec = { ...payload };
    for (const [k, v] of Object.entries(inner)) {
        if (v == null || (typeof v === "string" && !v.trim())) continue;
        merged[k] = v;
    }
    delete merged.access_token;
    delete merged.token;
    delete merged.refresh_token;
    delete merged.user;
    const id = payload.id ?? payload.userId ?? inner.id ?? inner.userId;
    if (id != null && id !== "") {
        if (merged.id == null || merged.id === "") merged.id = id;
        if (merged.userId == null || merged.userId === "") merged.userId = id;
    }
    merged.role = role;
    const photo = str(merged.image) || str(merged.avatar_url) || str(merged.avatarUrl) || str(merged.avatar);
    if (photo) {
        for (const k of ["image", "avatar_url", "avatarUrl", "avatar"]) if (!str(merged[k])) merged[k] = photo;
    }
    return merged;
}

function syncUser(u: Rec) {
    const s = JSON.stringify(u);
    localStorage.setItem("ciel_user", s);
    localStorage.setItem("user", s);
    notifyCielUserUpdated();
}

/**
 * Stores the session from `verifyEmailCode` (same shape as the normal login) and returns who signed in.
 * The full profile is fetched in the background, as the login page does.
 */
export function storeQciSession(payloadValue: unknown): QciV6Who {
    const payload = rec(payloadValue) ?? {};
    const role = str(payload.role) || str(rec(payload.user)?.role);
    const token = str(payload.access_token) || str(payload.token);
    if (!role || !token) throw new Error("Sign-in failed. Try again.");
    const user = storedUser(payload, role);
    clearFacultyScopeSession();
    clearStudentDashboardCache();
    clearPathSessionCache();
    localStorage.setItem("ciel_token", token);
    syncUser(user);
    void fetch("/api/v1/users/me", { headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` } })
        .then(async (res) => {
            if (!res.ok) return;
            const body = rec(await res.json().catch(() => null));
            const data = rec(body?.data);
            if (!body?.success || !data) return;
            const profile = rec(data.user) ?? data;
            const nested = rec(profile.profile) ?? {};
            const full: Rec = { ...user };
            for (const [k, v] of Object.entries({ ...nested, ...profile })) {
                if (v == null || (typeof v === "string" && !v.trim()) || k === "profile") continue;
                full[k] = v;
            }
            full.role = role;
            syncUser(full);
        })
        .catch(() => {
            /* the profile prefetch is optional */
        });
    return currentWho();
}

/** A stable random id for this phone (kept in this browser only). */
export function deviceId(): string {
    try {
        const have = localStorage.getItem(QCI_V6_DEVICE_KEY);
        if (have && have.length >= 16) return have;
        const id =
            typeof crypto.randomUUID === "function"
                ? crypto.randomUUID()
                : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b: number) => b.toString(16).padStart(2, "0")).join("");
        localStorage.setItem(QCI_V6_DEVICE_KEY, id);
        return id;
    } catch {
        return `tmp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    }
}
