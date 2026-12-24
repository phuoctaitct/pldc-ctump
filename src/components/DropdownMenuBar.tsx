"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

export interface DropdownItem {
  id: string;
  label: string;
  description?: string;
  icon: React.ReactNode;
  badge?: string | number;
  danger?: boolean;
  onSelect: () => void;
}

export interface DropdownGroup {
  id: string;
  label: string;
  icon: React.ReactNode;
  accent?: "blue" | "red";
  badge?: string | number;
  items: DropdownItem[];
}

interface DropdownMenuBarProps {
  groups: DropdownGroup[];
  activeItemId: string;
  helperText?: string;
}

/**
 * Hệ thống Menu sổ tương tác:
 * Mỗi nhóm chức năng chỉ hiển thị danh sách tác vụ khi người dùng click mở menu sổ.
 */
export function DropdownMenuBar({
  groups,
  activeItemId,
  helperText,
}: DropdownMenuBarProps) {
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenGroupId(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenGroupId(null);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  return (
    <nav
      ref={containerRef}
      aria-label="Menu chức năng chính"
      className="border-b border-slate-200 bg-gradient-to-b from-white to-slate-50/90 shadow-sm"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {groups.map((group) => {
            const isOpen = openGroupId === group.id;
            const hasActiveChild = group.items.some((item) => item.id === activeItemId);
            const isRed = group.accent === "red";

            return (
              <div key={group.id} className="relative">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-haspopup="menu"
                  onClick={() => setOpenGroupId(isOpen ? null : group.id)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition-all duration-150 ${
                    isOpen || hasActiveChild
                      ? isRed
                        ? "border-[#C8102E] bg-[#C8102E] text-white shadow-sm shadow-[#C8102E]/25"
                        : "border-[#004389] bg-[#004389] text-white shadow-sm shadow-[#004389]/25"
                      : "border-slate-200 bg-white text-slate-700 hover:border-[#004389]/40 hover:bg-blue-50/60 hover:text-[#004389]"
                  }`}
                >
                  {group.icon}
                  <span>{group.label}</span>
                  {group.badge !== undefined && Number(group.badge) > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                        isOpen || hasActiveChild
                          ? "bg-white text-[#C8102E]"
                          : "bg-[#C8102E] text-white"
                      }`}
                    >
                      {group.badge}
                    </span>
                  )}
                  <ChevronDown
                    className={`h-4 w-4 transition-transform duration-150 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {isOpen && (
                  <div
                    role="menu"
                    className="animate-dropdown absolute left-0 top-full z-50 mt-2 w-72 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10 sm:w-80"
                  >
                    <div className="mb-1 border-b border-slate-100 px-3 py-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        {group.label}
                      </p>
                    </div>
                    <div className="space-y-1">
                      {group.items.map((item) => {
                        const isActive = item.id === activeItemId;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenGroupId(null);
                              item.onSelect();
                            }}
                            className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                              item.danger
                                ? "text-[#C8102E] hover:bg-red-50"
                                : isActive
                                  ? "bg-blue-50 text-[#004389] ring-1 ring-[#004389]/20"
                                  : "text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <div
                              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                                item.danger
                                  ? "bg-red-100 text-[#C8102E]"
                                  : isActive
                                    ? "bg-[#004389] text-white"
                                    : "bg-slate-100 text-[#004389]"
                              }`}
                            >
                              {item.icon}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-bold leading-snug">
                                  {item.label}
                                </span>
                                {item.badge !== undefined && Number(item.badge) > 0 && (
                                  <span className="rounded-full bg-[#C8102E] px-1.5 py-0.5 text-[10px] font-bold text-white">
                                    {item.badge}
                                  </span>
                                )}
                              </div>
                              {item.description && (
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {item.description}
                                </p>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {helperText && (
          <p className="hidden text-xs font-medium text-slate-500 lg:block">
            {helperText}
          </p>
        )}
      </div>
    </nav>
  );
}
