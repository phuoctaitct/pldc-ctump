"use client";

import React from "react";
import { Sparkles } from "lucide-react";
import { GlowingCtumpLogo } from "./GlowingCtumpLogo";
import type { PublicUser } from "@/lib/types";

interface BrandHeaderProps {
  user?: PublicUser | null;
  onlineCount?: number;
  onOpenChat?: () => void;
  rightSlot?: React.ReactNode;
}

/**
 * Header thương hiệu chuẩn CTUMP:
 * - Màu sắc chủ đạo: Trắng, Xanh dương (#004389), Đỏ (#C8102E).
 * - Logo chính thức Trường Đại học Y Dược Cần Thơ kèm hiệu ứng vòng sáng xoay quanh.
 * - Thông điệp: "Thượng tôn pháp luật – Vững vàng y đức."
 */
export function BrandHeader({
  user,
  onlineCount,
  onOpenChat,
  rightSlot,
}: BrandHeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur-md">
      {/* Top official academic ribbon */}
      <div className="bg-gradient-to-r from-[#002B5C] via-[#004389] to-[#C8102E] px-4 py-1.5 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs font-medium">
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            <span className="tracking-wide font-semibold">
              Thượng tôn pháp luật – Vững vàng y đức.
            </span>
          </div>
          <div className="hidden items-center gap-3 sm:flex text-blue-100">
            <span>Trường Đại học Y Dược Cần Thơ · Học phần Pháp luật Đại cương</span>
          </div>
        </div>
      </div>

      {/* Main brand lockup row */}
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
        <div className="flex items-center gap-3.5 sm:gap-4">
          <GlowingCtumpLogo size="md" />

          <div className="min-w-0">
            <p className="truncate text-[11px] font-bold uppercase tracking-wider text-[#C8102E] sm:text-xs">
              Trường Đại học Y Dược Cần Thơ
            </p>
            <h1 className="truncate text-base font-extrabold tracking-tight text-[#004389] sm:text-xl">
              Cổng Tự Học Pháp Luật Đại Cương
            </h1>
            <p className="hidden text-xs font-medium text-slate-500 md:block">
              Bài giảng PPTX · Video Tương tác · Trò chơi 3D · Kiểm tra Tập trung · Trao đổi Trực tuyến
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {typeof onlineCount === "number" && onOpenChat && (
            <button
              type="button"
              onClick={onOpenChat}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
              title="Mở phòng Chat & Xem danh sách đang Online"
            >
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
              </span>
              <span className="hidden sm:inline">Đang Online:</span>
              <span>{onlineCount}</span>
            </button>
          )}

          {user && (
            <div className="hidden text-right md:block">
              <p className="text-sm font-bold text-slate-800">{user.fullName}</p>
              <p className="text-xs font-medium text-slate-500">
                {user.role === "lecturer" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#C8102E]/10 px-2 py-0.5 text-[11px] font-bold text-[#C8102E]">
                    Giảng viên · {user.email}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#004389]/10 px-2 py-0.5 text-[11px] font-bold text-[#004389]">
                    {user.studentCode} · {user.className}
                  </span>
                )}
              </p>
            </div>
          )}
          {rightSlot}
        </div>
      </div>
    </header>
  );
}
