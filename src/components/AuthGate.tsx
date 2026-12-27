"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Lock,
  Mail,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { GlowingCtumpLogo } from "./GlowingCtumpLogo";
import type { PublicUser } from "@/lib/types";

interface AuthGateProps {
  user: PublicUser | null;
  onAuthenticated: (user: PublicUser) => void;
  onLogout: () => void;
}

export function AuthGate({ user, onAuthenticated, onLogout }: AuthGateProps) {
  const [loginMode, setLoginMode] = useState<"student" | "lecturer">("student");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Mandatory first-time password change state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changeSuccess, setChangeSuccess] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = email.trim().toLowerCase();

    if (loginMode === "student" && !trimmed.endsWith("@student.ctump.edu.vn")) {
      setError("Sinh viên vui lòng sử dụng email có đuôi @student.ctump.edu.vn");
      return;
    }

    setLoading(true);
    try {
      let lastData: { user?: PublicUser; error?: string } | null = null;
      let lastStatus = 0;

      // Transparently auto-retry up to 2 times if the database pooler hits a brief cold-start or spike
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await fetch("/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: trimmed, password }),
          });
          lastStatus = res.status;
          lastData = await res.json().catch(() => ({}));
          if (res.ok && lastData?.user) {
            onAuthenticated(lastData.user);
            return;
          }
          // Only retry on transient 5xx server/pooler errors, never on 400/401/429
          if (res.status < 500 || attempt === 2) {
            break;
          }
        } catch {
          lastStatus = 0;
          if (attempt === 2) break;
        }
        await new Promise((r) => setTimeout(r, attempt === 0 ? 700 : 1500));
      }

      setError(
        lastData?.error ||
          (lastStatus === 0
            ? "Lỗi kết nối máy chủ. Vui lòng kiểm tra mạng và thử lại."
            : "Đăng nhập thất bại. Vui lòng thử lại.")
      );
    } finally {
      setLoading(false);
    }
  };

  const handleMandatoryChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setChangeSuccess(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể đổi mật khẩu.");
      } else {
        setChangeSuccess(data.message || "Đổi mật khẩu thành công!");
        setTimeout(() => {
          onAuthenticated(data.user);
        }, 700);
      }
    } catch {
      setError("Lỗi kết nối máy chủ.");
    } finally {
      setLoading(false);
    }
  };

  const passwordStrength = (() => {
    let score = 0;
    if (newPassword.length >= 8) score++;
    if (/[A-Za-z]/.test(newPassword) && /[0-9]/.test(newPassword)) score++;
    if (/[^A-Za-z0-9]/.test(newPassword) || newPassword.length >= 12) score++;
    return score;
  })();

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#002B5C] via-[#004389] to-[#7D0A21] p-4 sm:p-6 lg:p-10 flex items-center justify-center">
      <div className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-3xl bg-white shadow-2xl shadow-slate-950/35 lg:grid-cols-12">
        {/* Left Academic Brand Showcase Panel */}
        <div className="relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#00336E] via-[#004389] to-[#08244D] p-8 text-center text-white lg:col-span-6 lg:p-10">
          <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-[#C8102E]/25 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-sky-400/20 blur-3xl" />

          <div className="relative z-10 flex flex-col items-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs font-semibold tracking-wide backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              Thượng tôn pháp luật – Vững vàng y đức.
            </div>

            {/* Official CTUMP University Logo with Rotating Luminous Halo */}
            <div className="mt-8 flex flex-col items-center gap-4">
              <GlowingCtumpLogo size="lg" />
              <span className="text-xs font-bold uppercase tracking-[0.2em] text-blue-100">
                Trường Đại học Y Dược Cần Thơ
              </span>
            </div>

            <div className="mt-6 max-w-md">
              <h1 className="text-2xl font-extrabold leading-tight sm:text-3xl">
                Hệ thống Tự học &amp; Nghiên cứu{" "}
                <span className="text-sky-200">Pháp luật Đại cương</span>
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-blue-100/90">
                Bài giảng PPTX · Video tương tác chuyên cần · Trò chơi giả lập 3D · Kiểm tra trực
                tuyến · Trao đổi giảng viên &amp; lớp học.
              </p>
            </div>
          </div>
        </div>

        {/* Right Form Panel: Clean Login OR Mandatory Password Change */}
        <div className="flex flex-col justify-center bg-white p-7 lg:col-span-6 lg:p-10">
          {user && user.mustChangePassword ? (
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-red-50 px-3 py-1 text-xs font-bold text-[#C8102E] ring-1 ring-red-200">
                <KeyRound className="h-3.5 w-3.5" />
                Yêu cầu đổi mật khẩu lần đầu đăng nhập
              </div>
              <h2 className="mt-3 text-2xl font-extrabold text-[#004389]">
                Thiết lập mật khẩu mới
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Xin chào <strong className="text-slate-900">{user.fullName}</strong> (
                <span className="font-mono text-xs text-[#004389]">{user.className}</span>). Vui
                lòng đổi sang mật khẩu cá nhân của bạn trước khi vào không gian học tập.
              </p>

              <form onSubmit={handleMandatoryChangePassword} className="mt-6 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                    Mật khẩu hiện tại
                  </label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="input-field"
                    placeholder="Nhập mật khẩu hiện tại"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                    Mật khẩu mới (ít nhất 8 ký tự, gồm chữ và số)
                  </label>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="input-field"
                    placeholder="Nhập mật khẩu mới"
                  />
                  <div className="mt-2 flex items-center gap-1.5">
                    {[1, 2, 3].map((lvl) => (
                      <div
                        key={lvl}
                        className={`h-1.5 flex-1 rounded-full transition-colors ${
                          passwordStrength >= lvl
                            ? passwordStrength === 3
                              ? "bg-emerald-500"
                              : passwordStrength === 2
                                ? "bg-amber-500"
                                : "bg-red-500"
                            : "bg-slate-200"
                        }`}
                      />
                    ))}
                    <span className="ml-1 text-[11px] font-semibold text-slate-500">
                      {passwordStrength === 0
                        ? "Chưa đạt"
                        : passwordStrength === 1
                          ? "Yếu"
                          : passwordStrength === 2
                            ? "Khá"
                            : "Mạnh"}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                    Xác nhận mật khẩu mới
                  </label>
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="input-field"
                    placeholder="Nhập lại mật khẩu mới"
                  />
                </div>

                {error && (
                  <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-[#C8102E]">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {changeSuccess && (
                  <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{changeSuccess}</span>
                  </div>
                )}

                <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
                  <button type="submit" disabled={loading} className="btn-primary flex-1">
                    <KeyRound className="h-4 w-4" />
                    {loading ? "Đang cập nhật..." : "Xác nhận đổi mật khẩu"}
                  </button>
                  <button type="button" onClick={onLogout} className="btn-outline">
                    Đăng xuất
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-2xl font-extrabold text-[#004389]">Đăng nhập hệ thống</h2>
                <span className="rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-bold text-[#C8102E]">
                  CTUMP LMS
                </span>
              </div>
              <p className="mt-1.5 text-sm text-slate-500">
                Chọn vai trò và đăng nhập bằng email trường cấp.
              </p>

              {/* Role Switcher */}
              <div className="mt-6 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setLoginMode("student");
                    setError(null);
                  }}
                  className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition ${
                    loginMode === "student"
                      ? "bg-[#004389] text-white shadow-sm"
                      : "text-slate-600 hover:text-[#004389]"
                  }`}
                >
                  <GraduationCap className="h-4 w-4" />
                  Sinh viên
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginMode("lecturer");
                    setError(null);
                  }}
                  className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition ${
                    loginMode === "lecturer"
                      ? "bg-[#C8102E] text-white shadow-sm"
                      : "text-slate-600 hover:text-[#C8102E]"
                  }`}
                >
                  <UserCheck className="h-4 w-4" />
                  Giảng viên
                </button>
              </div>

              <form onSubmit={handleLogin} className="mt-6 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                    {loginMode === "student"
                      ? "Email sinh viên (@student.ctump.edu.vn)"
                      : "Email giảng viên (@ctump.edu.vn)"}
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={
                        loginMode === "student"
                          ? "Nhập email sinh viên (@student.ctump.edu.vn)"
                          : "Nhập email giảng viên (@ctump.edu.vn)"
                      }
                      className="input-field pl-10"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                    Mật khẩu
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Nhập mật khẩu"
                      className="input-field pl-10 pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-[#C8102E]">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className={`mt-2 w-full py-3 ${
                    loginMode === "lecturer" ? "btn-crimson" : "btn-primary"
                  }`}
                >
                  {loading ? "Đang xác thực..." : "Đăng nhập"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
