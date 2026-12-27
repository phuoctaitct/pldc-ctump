"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Crown,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import type { ClassGroupSummary, PublicUser } from "@/lib/types";

interface UnassignedStudent {
  id: string;
  fullName: string;
  studentCode: string;
  className?: string;
  email: string;
}

interface CohortOption {
  name: string;
  label: string;
  memberClasses: string[];
  studentCount: number;
}

interface GroupApiPayload {
  className: string;
  memberClasses?: string[];
  groupCount: number;
  locked: boolean;
  totalStudents: number;
  assignedCount: number;
  myClassName?: string;
  myGroupNumber?: number | null;
  myIsGroupLeader?: boolean;
  myLeaderNomineeId?: string | null;
  groups: ClassGroupSummary[];
  unassigned?: UnassignedStudent[];
  classes?: string[];
  cohortOptions?: CohortOption[];
  rawClasses?: string[];
}

interface StudentGroupPanelProps {
  role: "student" | "lecturer";
  currentUser: PublicUser;
  classes?: string[];
  onGroupUpdated?: (groupNumber: number | null, isLeader: boolean) => void;
}

const GROUP_ACCENTS = [
  "from-[#004389] to-[#0B5ED7]",
  "from-[#C8102E] to-rose-600",
  "from-emerald-600 to-teal-700",
  "from-amber-600 to-orange-600",
  "from-indigo-600 to-purple-700",
  "from-cyan-700 to-sky-700",
  "from-pink-600 to-rose-700",
  "from-slate-700 to-slate-900",
];

export function StudentGroupPanel({
  role,
  currentUser,
  classes = [],
  onGroupUpdated,
}: StudentGroupPanelProps) {
  const [selectedClass, setSelectedClass] = useState<string>(
    role === "student" ? currentUser.className : ""
  );
  const [data, setData] = useState<GroupApiPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [unassignedSearch, setUnassignedSearch] = useState("");
  const [draftGroupCount, setDraftGroupCount] = useState(6);
  const [showMergeEditor, setShowMergeEditor] = useState(false);
  const [mergeCohortName, setMergeCohortName] = useState("245311A");
  const [mergeSelectedSubs, setMergeSelectedSubs] = useState<string[]>([]);

  const loadGroups = useCallback(
    async (cls?: string) => {
      setLoading(true);
      try {
        const target = role === "student" ? currentUser.className : cls || selectedClass;
        const qs = role === "lecturer" && target ? `?className=${encodeURIComponent(target)}` : "";
        const res = await fetch(`/api/groups${qs}`);
        const json = await res.json();
        if (res.ok) {
          setData(json);
          setDraftGroupCount(Number(json.groupCount || 6));
          if (role === "lecturer" && json.className && !selectedClass) {
            setSelectedClass(json.className);
          }
          if (role === "student" && onGroupUpdated) {
            onGroupUpdated(json.myGroupNumber ?? null, Boolean(json.myIsGroupLeader));
          }
        } else {
          setNotice({ type: "err", text: json.error || "Không thể tải danh sách nhóm." });
        }
      } catch {
        setNotice({ type: "err", text: "Lỗi kết nối khi tải danh sách nhóm." });
      } finally {
        setLoading(false);
      }
    },
    [role, currentUser.className, selectedClass, onGroupUpdated]
  );

  useEffect(() => {
    void loadGroups(selectedClass);
  }, [selectedClass, loadGroups]);

  const handleStudentJoin = async (groupNumber: number) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "join", groupNumber }),
      });
      const json = await res.json();
      if (res.ok) {
        setData(json.data);
        setNotice({ type: "ok", text: json.message });
        onGroupUpdated?.(json.data.myGroupNumber ?? null, Boolean(json.data.myIsGroupLeader));
      } else {
        setNotice({ type: "err", text: json.error || "Không thể chọn nhóm." });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleNominateLeader = async (nomineeId: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "nominate_leader", nomineeId }),
      });
      const json = await res.json();
      if (res.ok) {
        setData(json.data);
        setNotice({ type: "ok", text: json.message });
      } else {
        setNotice({ type: "err", text: json.error || "Không thể gửi đề xuất Nhóm trưởng." });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleLecturerAction = async (payload: Record<string, unknown>) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/groups", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ className: data?.className || selectedClass, ...payload }),
      });
      const json = await res.json();
      if (res.ok) {
        setData(json.data);
        setDraftGroupCount(Number(json.data.groupCount || 6));
        setNotice({ type: "ok", text: json.message });
      } else {
        setNotice({ type: "err", text: json.error || "Không thể cập nhật nhóm." });
      }
    } finally {
      setBusy(false);
    }
  };

  const myJoinedGroup = useMemo(() => {
    if (role !== "student" || !data?.myGroupNumber) return null;
    return data.groups.find((g) => g.groupNumber === data.myGroupNumber) || null;
  }, [role, data]);

  const filteredUnassigned = useMemo(() => {
    const list = data?.unassigned || [];
    const q = unassignedSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q) ||
        (s.className || "").toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q)
    );
  }, [data?.unassigned, unassignedSearch]);

  const cohortOptions = useMemo<CohortOption[]>(() => {
    if (data?.cohortOptions && data.cohortOptions.length > 0) {
      return data.cohortOptions;
    }
    return classes
      .filter((c) => c && c !== "all")
      .map((c) => ({ name: c, label: c, memberClasses: [c], studentCount: 0 }));
  }, [data?.cohortOptions, classes]);

  const rawClassList = useMemo(() => {
    return Array.from(
      new Set([...(data?.rawClasses || []), ...classes].filter((c) => c && c !== "all"))
    ).sort((a, b) => a.localeCompare(b, "vi"));
  }, [data?.rawClasses, classes]);

  const isMergedCohort = Boolean(data?.memberClasses && data.memberClasses.length > 1);

  return (
    <div className="space-y-5">
      {/* HERO HEADER */}
      <div className="card-surface overflow-hidden">
        <div className="bg-gradient-to-r from-[#002B5C] via-[#004389] to-[#C8102E] p-5 text-white sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider">
                  <Users className="h-3.5 w-3.5 text-amber-300" />
                  {role === "student"
                    ? isMergedCohort
                      ? `Lớp học phần ${data?.className} (Bạn: ${currentUser.className})`
                      : `Lớp ${currentUser.className}`
                    : "Quản trị Nhóm học tập"}
                </span>
                {isMergedCohort && (
                  <span className="rounded-full bg-sky-400/20 px-2.5 py-0.5 text-[11px] font-bold text-sky-100">
                    Gộp chung: {data?.memberClasses?.join(" · ")}
                  </span>
                )}
                {data?.locked && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-extrabold text-slate-950">
                    <Lock className="h-3 w-3" />
                    Đã khóa danh sách nhóm
                  </span>
                )}
              </div>
              <h2 className="mt-2 text-xl font-extrabold sm:text-2xl">
                {role === "student"
                  ? `Chọn Nhóm Học Tập & Đề Xuất Nhóm Trưởng — ${data?.className || currentUser.className}`
                  : `Quản lý Nhóm học tập — ${data?.className || selectedClass || "245311A"}`}
              </h2>
              <p className="mt-1 text-xs text-blue-100 sm:text-sm">
                {role === "student"
                  ? isMergedCohort
                    ? `Sinh viên các lớp ${data?.memberClasses?.join(", ")} học chung lớp lớn ${data?.className} và chọn chung 1 nhóm (Nhóm 1–${data?.groupCount || 6}). Thành viên cùng nhóm có thể đề xuất Nhóm trưởng!`
                    : "Mỗi sinh viên chỉ chọn duy nhất 1 nhóm trong lớp mình để thi đấu Ai Là Triệu Phú & cộng điểm nhóm. Thành viên trong nhóm có thể đề xuất Nhóm trưởng!"
                  : "Cấu hình số nhóm theo lớp học phần lớn (gộp nhiều lớp nhỏ vào chung 1 lớp lớn), duyệt Nhóm trưởng chính thức và liên kết trực tiếp với Đấu Nhóm Ai Là Triệu Phú."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {role === "student" && (
                <div className="rounded-2xl border border-white/20 bg-white/10 px-4 py-2.5 text-right backdrop-blur-sm">
                  <p className="text-[11px] font-semibold text-blue-100">Trạng thái của bạn</p>
                  <p className="text-base font-extrabold text-amber-300">
                    {data?.myGroupNumber ? `Nhóm ${data.myGroupNumber}` : "Chưa chọn nhóm"}
                    {data?.myIsGroupLeader ? " · 👑 Nhóm trưởng" : ""}
                  </p>
                </div>
              )}
              <button
                type="button"
                onClick={() => void loadGroups(selectedClass)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-white/25"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                Làm mới
              </button>
            </div>
          </div>
        </div>

        {/* LECTURER CONTROLS BAR */}
        {role === "lecturer" && (
          <div className="border-b border-slate-100 bg-slate-50/90 p-4 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Chọn lớp học phần
                  </label>
                  <select
                    value={data?.className || selectedClass}
                    onChange={(e) => setSelectedClass(e.target.value)}
                    className="input-field py-2 text-xs font-bold"
                  >
                    {cohortOptions.map((opt) => (
                      <option key={opt.name} value={opt.name}>
                        {opt.label}
                        {opt.studentCount > 0 ? ` · ${opt.studentCount} SV` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Số lượng nhóm
                  </label>
                  <div className="flex items-center gap-2">
                    <select
                      value={draftGroupCount}
                      onChange={(e) => setDraftGroupCount(Number(e.target.value))}
                      className="input-field w-28 py-2 text-xs font-bold"
                    >
                      {[2, 3, 4, 5, 6, 7, 8, 9, 10, 12].map((n) => (
                        <option key={n} value={n}>
                          {n} nhóm
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleLecturerAction({
                          action: "config",
                          groupCount: draftGroupCount,
                          locked: Boolean(data?.locked),
                        })
                      }
                      className="btn-primary py-2 text-xs"
                    >
                      Lưu số nhóm
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-2 text-xs font-bold text-[#004389]">
                  Đã chọn nhóm: <strong>{data?.assignedCount || 0}</strong> /{" "}
                  {data?.totalStudents || 0} SV
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setMergeCohortName(data?.className || "245311A");
                    setMergeSelectedSubs(data?.memberClasses || rawClassList);
                    setShowMergeEditor((v) => !v);
                  }}
                  className="btn-outline py-2 text-xs"
                >
                  <Users className="h-3.5 w-3.5 text-[#004389]" />
                  {showMergeEditor ? "Đóng gộp lớp" : "Gộp / Sửa lớp lớn"}
                </button>

                <button
                  type="button"
                  disabled={busy || !data}
                  onClick={() =>
                    void handleLecturerAction({
                      action: "config",
                      groupCount: data?.groupCount || 6,
                      locked: !data?.locked,
                    })
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold shadow-sm transition ${
                    data?.locked
                      ? "bg-emerald-600 text-white hover:bg-emerald-700"
                      : "bg-[#C8102E] text-white hover:bg-red-700"
                  }`}
                >
                  {data?.locked ? (
                    <>
                      <Unlock className="h-3.5 w-3.5" />
                      Mở lại cho SV đổi nhóm
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5" />
                      Khóa danh sách nhóm
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* OPTIONAL COHORT MERGE EDITOR (FOR FUTURE COMBINED CLASSES) */}
            {showMergeEditor && (
              <div className="mt-4 rounded-2xl border border-blue-200 bg-white p-4">
                <p className="text-xs font-extrabold text-[#004389]">
                  Gộp nhiều lớp nhỏ thành 1 lớp lớn dùng chung nhóm (VD: 245311A gồm KTYS K50 +
                  PHCN K52 + TL K52)
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-12 sm:items-end">
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-[11px] font-bold text-slate-600">
                      Mã / Tên lớp lớn
                    </label>
                    <input
                      type="text"
                      value={mergeCohortName}
                      onChange={(e) => setMergeCohortName(e.target.value)}
                      placeholder="VD: 245311A"
                      className="input-field py-2 text-xs font-bold"
                    />
                  </div>
                  <div className="sm:col-span-6">
                    <label className="mb-1 block text-[11px] font-bold text-slate-600">
                      Chọn các lớp nhỏ gộp chung nhóm
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {rawClassList.map((sub) => {
                        const checked = mergeSelectedSubs.includes(sub);
                        return (
                          <label
                            key={sub}
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
                              checked
                                ? "border-[#004389] bg-blue-50 text-[#004389]"
                                : "border-slate-200 bg-slate-50 text-slate-600"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                setMergeSelectedSubs((prev) =>
                                  e.target.checked ? [...prev, sub] : prev.filter((x) => x !== sub)
                                );
                              }}
                              className="accent-[#004389]"
                            />
                            {sub}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      disabled={busy || !mergeCohortName.trim() || mergeSelectedSubs.length === 0}
                      onClick={async () => {
                        const target = mergeCohortName.trim();
                        await handleLecturerAction({
                          action: "config",
                          className: target,
                          groupCount: draftGroupCount,
                          locked: Boolean(data?.locked),
                          memberClasses: mergeSelectedSubs,
                        });
                        setSelectedClass(target);
                        setShowMergeEditor(false);
                      }}
                      className="btn-primary w-full py-2 text-xs"
                    >
                      Lưu lớp lớn
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {notice && (
          <div
            className={`mx-5 mt-4 rounded-xl border px-4 py-3 text-xs font-bold sm:mx-6 ${
              notice.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-[#C8102E]"
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* STUDENT VIEW: MY JOINED GROUP + TEAM LEADER NOMINATION CARD */}
        {role === "student" && myJoinedGroup && (
          <div className="m-5 rounded-2xl border-2 border-[#004389]/25 bg-gradient-to-br from-blue-50/80 via-white to-amber-50/40 p-5 sm:mx-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-100 pb-3.5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-[#004389] px-3 py-1 text-xs font-extrabold text-white">
                    NHÓM CỦA BẠN: NHÓM {myJoinedGroup.groupNumber}
                  </span>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                    {myJoinedGroup.memberCount} thành viên
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600">
                  Bấm <strong>&ldquo;Đề xuất Nhóm trưởng&rdquo;</strong> bên cạnh thành viên bạn
                  tín nhiệm (có thể tự ứng cử). Người có nhiều đề xuất nhất sẽ được hiển thị để
                  Giảng viên xác nhận!
                </p>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs">
                {myJoinedGroup.officialLeaderName ? (
                  <p className="font-extrabold text-amber-900">
                    👑 Nhóm trưởng chính thức: {myJoinedGroup.officialLeaderName}
                  </p>
                ) : myJoinedGroup.proposedLeaderName ? (
                  <p className="font-extrabold text-amber-900">
                    ⭐ Đề xuất dẫn đầu: {myJoinedGroup.proposedLeaderName} (
                    {myJoinedGroup.proposedVotes} phiếu)
                  </p>
                ) : (
                  <p className="font-semibold text-amber-800">
                    Chưa có đề xuất Nhóm trưởng — Hãy bình chọn ngay!
                  </p>
                )}
              </div>
            </div>

            <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {(myJoinedGroup.members || []).map((m) => {
                const isMe = m.id === currentUser.id;
                const isMyNominee = data?.myLeaderNomineeId === m.id;
                const isProposedTop = myJoinedGroup.proposedLeaderId === m.id && m.nominationVotes > 0;
                return (
                  <div
                    key={m.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-3 transition ${
                      m.isGroupLeader
                        ? "border-amber-300 bg-amber-50/70"
                        : isMe
                          ? "border-[#004389]/40 bg-blue-50/50"
                          : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-extrabold text-[#004389]">
                        {m.isGroupLeader ? "👑 " : ""}
                        {m.fullName} {isMe ? "(Bạn)" : ""}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-slate-500">
                        <span>{m.studentCode}</span>
                        {m.className && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-sans text-[10px] font-bold text-slate-600">
                            {m.className}
                          </span>
                        )}
                        {m.nominationVotes > 0 && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 font-sans text-[10px] font-bold text-amber-800">
                            {m.nominationVotes} phiếu đề xuất
                          </span>
                        )}
                        {isProposedTop && !m.isGroupLeader && (
                          <span className="rounded-full bg-blue-100 px-2 py-0.5 font-sans text-[10px] font-bold text-[#004389]">
                            Ứng viên #1
                          </span>
                        )}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleNominateLeader(m.id)}
                      className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold transition ${
                        isMyNominee
                          ? "bg-emerald-600 text-white"
                          : "border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-400 hover:text-slate-950"
                      }`}
                    >
                      {isMyNominee ? "✓ Đã đề xuất" : "👑 Đề xuất"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* GROUPS GRID (FOR BOTH STUDENT & LECTURER) */}
        <div className="p-5 sm:p-6">
          {loading && !data ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Đang tải danh sách nhóm học tập...
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {(data?.groups || []).map((grp) => {
                const accent = GROUP_ACCENTS[(grp.groupNumber - 1) % GROUP_ACCENTS.length];
                const isMyGroup = role === "student" && data?.myGroupNumber === grp.groupNumber;

                return (
                  <div
                    key={grp.groupNumber}
                    className={`flex flex-col justify-between overflow-hidden rounded-2xl border-2 bg-white shadow-sm transition ${
                      isMyGroup
                        ? "border-[#004389] ring-4 ring-blue-100"
                        : "border-slate-200 hover:border-blue-300"
                    }`}
                  >
                    <div>
                      <div
                        className={`flex items-center justify-between bg-gradient-to-r px-4 py-3 text-white ${accent}`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black">Nhóm {grp.groupNumber}</span>
                          {isMyGroup && (
                            <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                              Nhóm của bạn
                            </span>
                          )}
                        </div>
                        <span className="rounded-full bg-black/25 px-2.5 py-0.5 text-xs font-bold">
                          {grp.memberCount} sinh viên
                        </span>
                      </div>

                      <div className="space-y-2.5 p-4">
                        {/* Leader Status Banner */}
                        <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
                          {grp.officialLeaderName ? (
                            <p className="font-extrabold text-[#004389]">
                              👑 Nhóm trưởng: {grp.officialLeaderName}
                            </p>
                          ) : grp.proposedLeaderName ? (
                            <p className="font-bold text-amber-800">
                              ⭐ Đề xuất Nhóm trưởng: {grp.proposedLeaderName} ({grp.proposedVotes}{" "}
                              phiếu)
                            </p>
                          ) : (
                            <p className="text-slate-400">Chưa có đề xuất Nhóm trưởng</p>
                          )}
                        </div>

                        {/* Lecturer sees full roster with 1-click approve leader & reassign */}
                        {role === "lecturer" && (
                          <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
                            {(grp.members || []).length === 0 ? (
                              <p className="py-4 text-center text-xs text-slate-400">
                                Chưa có sinh viên nào trong Nhóm {grp.groupNumber}.
                              </p>
                            ) : (
                              (grp.members || []).map((m) => (
                                <div
                                  key={m.id}
                                  className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs ${
                                    m.isGroupLeader
                                      ? "border-amber-300 bg-amber-50/70"
                                      : "border-slate-100 bg-slate-50/60"
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <p className="truncate font-bold text-slate-800">
                                      {m.isGroupLeader ? "👑 " : ""}
                                      {m.fullName}
                                    </p>
                                    <p className="font-mono text-[10px] text-slate-500">
                                      {m.studentCode}
                                      {m.className && (
                                        <span className="ml-1.5 rounded bg-blue-50 px-1.5 py-0.5 font-sans font-bold text-[#004389]">
                                          {m.className}
                                        </span>
                                      )}
                                      {m.nominationVotes > 0 && (
                                        <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 font-sans font-bold text-amber-800">
                                          {m.nominationVotes} phiếu
                                        </span>
                                      )}
                                    </p>
                                  </div>

                                  <div className="flex shrink-0 items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        void handleLecturerAction({
                                          action: "set_leader",
                                          groupNumber: grp.groupNumber,
                                          studentId: m.isGroupLeader ? null : m.id,
                                        })
                                      }
                                      title={
                                        m.isGroupLeader
                                          ? "Bỏ chức Nhóm trưởng"
                                          : "Xác nhận làm Nhóm trưởng chính thức"
                                      }
                                      className={`rounded-lg px-2 py-1 text-[10px] font-extrabold transition ${
                                        m.isGroupLeader
                                          ? "bg-amber-400 text-slate-950"
                                          : "border border-slate-200 bg-white text-slate-600 hover:border-amber-400 hover:bg-amber-50"
                                      }`}
                                    >
                                      <Crown className="inline h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        void handleLecturerAction({
                                          action: "assign_student",
                                          studentId: m.id,
                                          groupNumber: null,
                                        })
                                      }
                                      title="Gỡ khỏi nhóm"
                                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-400 hover:border-red-300 hover:text-[#C8102E]"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Student Join Button */}
                    {role === "student" && (
                      <div className="border-t border-slate-100 p-3.5">
                        {isMyGroup ? (
                          <div className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-50 py-2 text-xs font-extrabold text-emerald-700">
                            <CheckCircle2 className="h-4 w-4" />
                            Bạn đang ở Nhóm {grp.groupNumber}
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={busy || Boolean(data?.locked)}
                            onClick={() => void handleStudentJoin(grp.groupNumber)}
                            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#004389] py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            {data?.locked
                              ? "Đã khóa đổi nhóm"
                              : data?.myGroupNumber
                                ? `Chuyển sang Nhóm ${grp.groupNumber}`
                                : `Chọn Nhóm ${grp.groupNumber}`}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {role === "student" && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-xs text-[#004389]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>
                <strong>Quy định:</strong> Mỗi sinh viên chỉ thuộc <strong>01 nhóm duy nhất</strong>{" "}
                trong lớp học phần{" "}
                <strong>
                  {data?.className || currentUser.className}
                  {isMergedCohort ? ` (${data?.memberClasses?.join(" · ")})` : ""}
                </strong>
                . Thông tin điểm số cá nhân vẫn được giữ riêng tư tuyệt đối; hệ thống chỉ hiển thị
                danh sách thành viên trong đúng nhóm bạn đã chọn để đề xuất Nhóm trưởng.
              </span>
            </div>
          )}
        </div>
      </div>

      {/* LECTURER UNASSIGNED STUDENTS PANEL */}
      {role === "lecturer" && data && (
        <div className="card-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h4 className="flex items-center gap-2 text-base font-extrabold text-[#004389]">
                <Sparkles className="h-4 w-4 text-[#C8102E]" />
                Sinh viên chưa chọn nhóm ({data.unassigned?.length || 0} SV · {data.className})
              </h4>
              <p className="text-xs text-slate-500">
                Giảng viên có thể xếp nhanh sinh viên vào bất kỳ nhóm nào nếu cần hỗ trợ.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={unassignedSearch}
                onChange={(e) => setUnassignedSearch(e.target.value)}
                placeholder="Tìm MSSV hoặc họ tên..."
                className="input-field py-2 pl-9 text-xs"
              />
            </div>
          </div>

          {filteredUnassigned.length === 0 ? (
            <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-emerald-50 py-6 text-xs font-bold text-emerald-700">
              <UserCheck className="h-4 w-4" />
              {data.unassigned?.length === 0
                ? `Tuyệt vời! 100% sinh viên lớp ${data.className} đã được xếp nhóm!`
                : "Không tìm thấy sinh viên phù hợp từ khóa."}
            </div>
          ) : (
            <div className="mt-4 grid max-h-80 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
              {filteredUnassigned.map((st) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-slate-800">{st.fullName}</p>
                    <p className="flex items-center gap-1.5 font-mono text-[11px] text-slate-500">
                      <span>{st.studentCode}</span>
                      {st.className && (
                        <span className="rounded bg-blue-50 px-1.5 py-0.5 font-sans text-[10px] font-bold text-[#004389]">
                          {st.className}
                        </span>
                      )}
                    </p>
                  </div>
                  <select
                    defaultValue=""
                    disabled={busy}
                    onChange={(e) => {
                      const gNum = Number(e.target.value);
                      if (gNum >= 1) {
                        void handleLecturerAction({
                          action: "assign_student",
                          studentId: st.id,
                          groupNumber: gNum,
                        });
                      }
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-[#004389]"
                  >
                    <option value="">+ Xếp nhóm</option>
                    {Array.from({ length: data.groupCount }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        Nhóm {n}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
