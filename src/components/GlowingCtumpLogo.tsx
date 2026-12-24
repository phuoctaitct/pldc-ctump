"use client";

import React from "react";

interface GlowingCtumpLogoProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

/**
 * Logo chính thức Trường Đại học Y Dược Cần Thơ
 * kèm hiệu ứng vòng sáng hào quang xoay quanh 360° mượt mà.
 */
export function GlowingCtumpLogo({
  size = "md",
  className = "",
}: GlowingCtumpLogoProps) {
  const dimensions =
    size === "lg"
      ? "h-36 w-36 sm:h-40 sm:w-40 p-[5px]"
      : size === "sm"
        ? "h-11 w-11 p-[2.5px]"
        : "h-16 w-16 sm:h-[74px] sm:w-[74px] p-[3.5px]";

  return (
    <div className={`relative inline-flex shrink-0 items-center justify-center ${className}`}>
      {/* Soft rotating ambient outer glow */}
      <span
        aria-hidden="true"
        className="logo-halo-glow pointer-events-none absolute -inset-1 rounded-full opacity-75 blur-[6px]"
      />
      {/* Crisp rotating luminous light ring */}
      <div
        className={`relative flex items-center justify-center overflow-hidden rounded-full shadow-lg ${dimensions}`}
      >
        <span
          aria-hidden="true"
          className="logo-halo-ring pointer-events-none absolute inset-0 rounded-full"
        />
        <div className="relative z-10 flex h-full w-full items-center justify-center rounded-full bg-white p-1.5 shadow-inner">
          <img
            src="/images/logo-ctump.png"
            alt="Logo Trường Đại học Y Dược Cần Thơ"
            className="h-full w-full object-contain"
          />
        </div>
      </div>
    </div>
  );
}
