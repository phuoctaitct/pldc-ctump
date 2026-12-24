"use client";

import React, { useEffect, useState } from "react";
import { AuthGate } from "@/components/AuthGate";
import { StudentPortal } from "@/components/StudentPortal";
import { LecturerPortal } from "@/components/LecturerPortal";
import { GlowingCtumpLogo } from "@/components/GlowingCtumpLogo";
import type { PublicUser } from "@/lib/types";

export default function HomePage() {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data) => {
        setUser(data.user || null);
      })
      .catch(() => setUser(null))
      .finally(() => setCheckingSession(false));
  }, []);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
  };

  if (checkingSession) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-[#002B5C] via-[#004389] to-[#7D0A21] p-6 text-white">
        <GlowingCtumpLogo size="lg" />
        <p className="mt-5 text-sm font-bold tracking-wide">
          Đang khởi tạo Cổng Tự Học Pháp Luật Đại Cương CTUMP...
        </p>
        <p className="mt-1 text-xs text-blue-200">
          Thượng tôn pháp luật – Vững vàng y đức.
        </p>
      </div>
    );
  }

  if (!user || user.mustChangePassword) {
    return (
      <AuthGate
        user={user}
        onAuthenticated={(authenticatedUser) => setUser(authenticatedUser)}
        onLogout={handleLogout}
      />
    );
  }

  if (user.role === "lecturer") {
    return (
      <LecturerPortal
        user={user}
        onUserUpdated={(u) => setUser(u)}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <StudentPortal
      user={user}
      onUserUpdated={(u) => setUser(u)}
      onLogout={handleLogout}
    />
  );
}
