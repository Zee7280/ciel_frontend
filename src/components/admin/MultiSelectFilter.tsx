"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

/** Checkbox dropdown like the spec's "Opportunity category" filter; `allLabel` when nothing is ticked. */
export default function MultiSelectFilter<T extends string>({
    label,
    options,
    value,
    onChange,
    allLabel = "All",
    emptyText = "No options yet",
}: {
    label: string;
    options: { id: T; label: string }[];
    value: T[];
    onChange: (next: T[]) => void;
    allLabel?: string;
    emptyText?: string;
}) {
    const [open, setOpen] = useState(false);
    const [find, setFind] = useState("");
    const boxRef = useRef<HTMLDivElement | null>(null);
    // Long lists (institutions, departments, SDGs) get a search box.
    const searchable = options.length > 8;
    const needle = find.trim().toLowerCase();
    const shown = needle ? options.filter((o) => o.label.toLowerCase().includes(needle)) : options;
    useEffect(() => {
        if (!open) return;
        const close = (e: MouseEvent) => {
            if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") setOpen(false);
        };
        document.addEventListener("mousedown", close);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", close);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);
    const chosen = options.filter((o) => value.includes(o.id));
    const summary =
        value.length === 0 ? allLabel : chosen.length > 0 && value.length <= 2 ? chosen.map((o) => o.label).join(", ") : `${value.length} selected`;
    return (
        <div ref={boxRef} className="relative text-xs font-semibold text-slate-500" data-control-multiselect={label}>
            <span className="block">{label}</span>
            <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={open}
                onClick={() => {
                    setFind("");
                    setOpen((v) => !v);
                }}
                className="mt-1 flex h-10 w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3 text-left text-sm font-medium text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
            >
                <span className="truncate">{summary}</span>
                <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
            </button>
            {open ? (
                <div
                    role="listbox"
                    aria-multiselectable
                    className="absolute z-30 mt-1 max-h-72 w-full min-w-[14rem] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
                >
                    {value.length > 0 ? (
                        <button
                            type="button"
                            onClick={() => onChange([])}
                            className="w-full rounded-lg px-3 py-2 text-left text-xs font-semibold text-blue-600 hover:bg-blue-50"
                        >
                            Clear selection ({allLabel})
                        </button>
                    ) : null}
                    {searchable ? (
                        <input
                            type="search"
                            autoFocus
                            aria-label={`Search ${label}`}
                            placeholder="Type to search…"
                            value={find}
                            onChange={(e) => setFind(e.target.value)}
                            className="mb-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-blue-400"
                        />
                    ) : null}
                    {options.length === 0 ? <p className="px-3 py-2 text-sm font-medium text-slate-400">{emptyText}</p> : null}
                    {options.length > 0 && shown.length === 0 ? (
                        <p className="px-3 py-2 text-sm font-medium text-slate-400">No match</p>
                    ) : null}
                    {shown.map((o) => {
                        const checked = value.includes(o.id);
                        return (
                            <label
                                key={o.id}
                                className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-blue-50"
                            >
                                <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => onChange(checked ? value.filter((v) => v !== o.id) : [...value, o.id])}
                                    className="h-4 w-4"
                                />
                                {o.label}
                            </label>
                        );
                    })}
                </div>
            ) : null}
        </div>
    );
}
