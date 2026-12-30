"use client";

import Link from "next/link";
import type { KeyboardEvent, MouseEvent } from "react";
import { sdgData } from "@/utils/sdgData";
import { sdgHref, sdgNumbersInOrder } from "@/utils/sdgContribution";

const GOALS = new Map(sdgData.map((g) => [g.number, g]));

export function sdgTitle(goal: number): string {
    return GOALS.get(goal)?.title ?? `Goal ${goal}`;
}

export function sdgColor(goal: number): string {
    return GOALS.get(goal)?.color ?? "#5d737c";
}

/**
 * Props that turn any custom goal tile (a span) into a link to the goal's page, opening in a new
 * tab, without changing how it looks. Safe inside another link or a clickable card.
 */
export function sdgLinkProps(goal: number) {
    const open = (e: MouseEvent | KeyboardEvent) => {
        e.preventDefault();
        e.stopPropagation();
        window.open(sdgHref(goal), "_blank", "noopener,noreferrer");
    };
    const label = `SDG ${goal}: ${sdgTitle(goal)} (opens the goal page)`;
    return {
        role: "link" as const,
        tabIndex: 0,
        title: label,
        "aria-label": label,
        onClick: open,
        onKeyDown: (e: KeyboardEvent) => {
            if (e.key === "Enter" || e.key === " ") open(e);
        },
    };
}

type BadgeSize = "xs" | "sm" | "md";

const SIZE: Record<BadgeSize, string> = {
    xs: "px-1.5 py-0.5 text-[10px]",
    sm: "px-2 py-0.5 text-[11px]",
    md: "px-2.5 py-1 text-[12px]",
};

/**
 * One goal as a coloured badge that opens the goal's page (/sdgs/4) in a new tab, so a dashboard,
 * a half-filled form or an open card keeps its state. Inside another link or button (a clickable
 * card) pass `nested`: the badge is then a span with a link role, since a link may not sit inside
 * another link, and the click does not reach the card.
 */
export function SdgBadge({
    goal,
    size = "sm",
    showTitle = false,
    nested = false,
    className = "",
}: {
    goal: number;
    size?: BadgeSize;
    showTitle?: boolean;
    nested?: boolean;
    className?: string;
}) {
    const href = sdgHref(goal);
    const title = sdgTitle(goal);
    const label = showTitle ? `SDG ${goal} · ${title}` : `SDG ${goal}`;
    const cls = `inline-flex max-w-full items-center whitespace-nowrap rounded-full font-bold leading-tight text-white no-underline shadow-[inset_0_-1px_0_rgba(0,0,0,0.12)] hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#143f3b] ${SIZE[size]} ${className}`;
    const style = { backgroundColor: sdgColor(goal) };
    const tooltip = `SDG ${goal}: ${title} (opens the goal page)`;

    if (nested) {
        const open = (e: MouseEvent | KeyboardEvent) => {
            e.preventDefault();
            e.stopPropagation();
            window.open(href, "_blank", "noopener,noreferrer");
        };
        return (
            <span
                role="link"
                tabIndex={0}
                title={tooltip}
                aria-label={tooltip}
                className={`${cls} cursor-pointer`}
                style={style}
                onClick={open}
                onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") open(e);
                }}
            >
                <span className="truncate">{label}</span>
            </span>
        );
    }
    return (
        <Link
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            title={tooltip}
            aria-label={tooltip}
            className={cls}
            style={style}
            onClick={(e) => e.stopPropagation()}
        >
            <span className="truncate">{label}</span>
        </Link>
    );
}

/** Every goal a record names, as badges in the order given (primary first); `empty` when it names none. Accepts numbers or labels ("SDG 4"). */
export function SdgBadges({
    sdgs,
    size = "sm",
    showTitle = false,
    nested = false,
    empty = "—",
    className = "",
}: {
    sdgs: ReadonlyArray<unknown> | null | undefined;
    size?: BadgeSize;
    showTitle?: boolean;
    nested?: boolean;
    empty?: string;
    className?: string;
}) {
    const goals = sdgNumbersInOrder(sdgs);
    if (!goals.length) return <span className={`text-slate-400 ${className}`}>{empty}</span>;
    return (
        <span className={`inline-flex flex-wrap items-center gap-1 ${className}`}>
            {goals.map((g) => (
                <SdgBadge key={g} goal={g} size={size} showTitle={showTitle} nested={nested} />
            ))}
        </span>
    );
}
