"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Hash,
  Lock,
  MessageCircle,
  Pin,
  Search,
  Send,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import type { ChatMessage, OnlineMember, PublicUser } from "@/lib/types";

interface ClassroomChatPanelProps {
  user: PublicUser;
  onOnlineCountChange?: (count: number) => void;
}

export function ClassroomChatPanel({
  user,
  onOnlineCountChange,
}: ClassroomChatPanelProps) {
  const defaultRoom = user.role === "lecturer" ? "all" : user.className;
  const [activeRoom, setActiveRoom] = useState<string>(defaultRoom);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [onlineMembers, setOnlineMembers] = useState<OnlineMember[]>([]);
  const [classes, setClasses] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [onlineSearch, setOnlineSearch] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);

  const loadRoom = useCallback(async () => {
    const res = await fetch(`/api/chat?room=${encodeURIComponent(activeRoom)}`);
    if (res.ok) {
      const data = await res.json();
      setMessages(data.messages || []);
      setOnlineMembers(data.onlineMembers || []);
      setClasses(data.classes || []);
      onOnlineCountChange?.(data.onlineCount ?? (data.onlineMembers || []).length);
    }
  }, [activeRoom, onOnlineCountChange]);

  useEffect(() => {
    void loadRoom();
    const timer = setInterval(() => {
      if (!document.hidden) void loadRoom();
    }, 8000);
    return () => clearInterval(timer);
  }, [loadRoom]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room: activeRoom, content: text }),
      });
      if (res.ok) {
        setDraft("");
        await loadRoom();
      }
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = async (id: string) => {
    await fetch(`/api/chat?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await loadRoom();
  };

  const handleTogglePin = async (messageId: string) => {
    await fetch("/api/chat", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messageId }),
    });
    await loadRoom();
  };

  const filteredOnline = useMemo(() => {
    const q = onlineSearch.trim().toLowerCase();
    return onlineMembers.filter((m) => {
      if (!q) return true;
      return `${m.fullName} ${m.studentCode} ${m.className}`.toLowerCase().includes(q);
    });
  }, [onlineMembers, onlineSearch]);

  const pinnedMessages = useMemo(() => messages.filter((m) => m.pinned), [messages]);

  const activeRoomLabel = (() => {
    if (activeRoom === "all") return "Thông báo chung Toàn khóa (Chỉ Giảng viên gửi tới mọi lớp)";
    if (activeRoom.startsWith("dm:")) {
      const sid = activeRoom.slice(3);
      if (user.role === "student") return "Nhắn tin riêng với Giảng viên";
      const member = onlineMembers.find((m) => m.id === sid);
      return member
        ? `Nhắn riêng: ${member.fullName} (${member.studentCode})`
        : "Hội thoại riêng 1-1 với Sinh viên";
    }
    return `Kênh riêng lớp ${activeRoom}`;
  })();

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* LEFT SIDEBAR: CHANNELS & LIVE ONLINE STUDENTS */}
      <aside className="flex flex-col gap-4 lg:col-span-4">
        {/* Channels Card */}
        <div className="card-surface p-4">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#004389]">
            <MessageCircle className="h-4 w-4 text-[#C8102E]" />
            Kênh trò chuyện lớp học
          </h3>

          <div className="mt-3 space-y-1.5">
            {user.role === "lecturer" && (
              <button
                type="button"
                onClick={() => setActiveRoom("all")}
                className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold transition ${
                  activeRoom === "all"
                    ? "bg-[#004389] text-white shadow-sm"
                    : "bg-slate-50 text-slate-700 hover:bg-blue-50"
                }`}
              >
                <Hash className="h-3.5 w-3.5" />
                Thông báo chung (Tất cả các lớp)
              </button>
            )}

            {classes.map((cls) => (
              <button
                key={cls}
                type="button"
                onClick={() => setActiveRoom(cls)}
                className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold transition ${
                  activeRoom === cls
                    ? "bg-[#004389] text-white shadow-sm"
                    : "bg-slate-50 text-slate-700 hover:bg-blue-50"
                }`}
              >
                <Hash className="h-3.5 w-3.5" />
                Lớp {cls}
              </button>
            ))}

            {user.role === "student" && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveRoom(`dm:${user.id}`)}
                  className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold transition ${
                    activeRoom === `dm:${user.id}`
                      ? "bg-[#C8102E] text-white shadow-sm"
                      : "bg-red-50/70 text-[#C8102E] hover:bg-red-100/70"
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                  Nhắn tin riêng Giảng viên
                </button>
                <p className="rounded-xl bg-blue-50/70 px-3 py-2 text-[11px] font-medium text-[#004389]">
                  🔒 Bảo mật theo lớp: Bạn chỉ xem được tin nhắn và thành viên online của riêng lớp{" "}
                  <strong>{user.className}</strong>.
                </p>
              </>
            )}
          </div>
        </div>

        {/* Live Online Presence Card */}
        <div className="card-surface flex flex-1 flex-col p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#004389]">
              <Users className="h-4 w-4 text-emerald-600" />
              Đang trực tuyến
            </h3>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-extrabold text-emerald-700">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              {onlineMembers.length} Online
            </span>
          </div>

          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={onlineSearch}
              onChange={(e) => setOnlineSearch(e.target.value)}
              placeholder="Tìm người đang online..."
              className="input-field py-2 pl-8 text-xs"
            />
          </div>

          <div className="mt-3 max-h-72 space-y-1.5 overflow-y-auto pr-1">
            {filteredOnline.map((m) => {
              const isMe = m.id === user.id;
              const isLec = m.role === "lecturer";
              return (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="relative flex h-2.5 w-2.5 shrink-0">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-800">
                        {m.fullName} {isMe ? "(Bạn)" : ""}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {isLec ? (
                          <span className="font-bold text-[#C8102E]">Giảng viên</span>
                        ) : (
                          `${m.studentCode} · ${m.className}`
                        )}
                      </p>
                    </div>
                  </div>

                  {user.role === "lecturer" && !isLec && (
                    <button
                      type="button"
                      onClick={() => setActiveRoom(`dm:${m.id}`)}
                      className="shrink-0 rounded-lg bg-white px-2 py-1 text-[11px] font-bold text-[#004389] shadow-sm ring-1 ring-slate-200 hover:bg-blue-50"
                    >
                      Nhắn riêng
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </aside>

      {/* RIGHT MAIN CHAT WINDOW */}
      <section className="card-surface flex h-[580px] flex-col overflow-hidden lg:col-span-8">
        {/* Room Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-[#002B5C] via-[#004389] to-[#0B5ED7] px-5 py-3.5 text-white">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-extrabold sm:text-base">{activeRoomLabel}</h3>
            <p className="text-[11px] text-blue-100">
              Trao đổi nhanh bài giảng, tình huống pháp lý &amp; thông báo lớp học
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
            <span className="h-2 w-2 rounded-full bg-emerald-300 animate-pulse" />
            {onlineMembers.length} đang hoạt động
          </span>
        </div>

        {/* Pinned Announcements */}
        {pinnedMessages.length > 0 && (
          <div className="border-b border-amber-200 bg-amber-50/90 px-4 py-2 text-xs text-amber-950">
            {pinnedMessages.slice(-1).map((pm) => (
              <div key={pm.id} className="flex items-start gap-2">
                <Pin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C8102E]" />
                <p className="line-clamp-2">
                  <strong>Ghim từ {pm.senderName}:</strong> {pm.content}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Messages Stream */}
        <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 p-4 sm:p-5">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center text-slate-400">
              <MessageCircle className="h-10 w-10 opacity-40" />
              <p className="mt-2 text-sm font-semibold">
                Chưa có tin nhắn nào trong phòng này. Hãy bắt đầu cuộc trò chuyện!
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = msg.senderId === user.id;
              const isLecturerMsg = msg.senderRole === "lecturer";
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                >
                  <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold text-slate-500">
                    {isLecturerMsg && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#C8102E] px-2 py-0.5 text-[10px] font-extrabold text-white">
                        <UserCheck className="h-3 w-3" /> Giảng viên
                      </span>
                    )}
                    <span className="font-bold text-slate-700">{msg.senderName}</span>
                    {!isLecturerMsg && msg.senderClass && (
                      <span className="text-slate-400">({msg.senderClass})</span>
                    )}
                    <span className="text-[10px] text-slate-400">
                      {new Date(msg.createdAt).toLocaleTimeString("vi-VN", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>

                  <div className="group flex items-end gap-1.5 max-w-[85%]">
                    <div
                      className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm ${
                        isMine
                          ? "rounded-tr-sm bg-[#004389] text-white"
                          : isLecturerMsg
                            ? "rounded-tl-sm border border-red-200 bg-red-50 text-slate-900"
                            : "rounded-tl-sm border border-slate-200 bg-white text-slate-800"
                      }`}
                    >
                      {msg.content}
                    </div>

                    {user.role === "lecturer" && (
                      <div className="flex flex-col gap-1 opacity-0 transition group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={() => handleTogglePin(msg.id)}
                          title="Ghim / Bỏ ghim"
                          className="rounded p-1 text-slate-400 hover:bg-amber-50 hover:text-amber-600"
                        >
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMessage(msg.id)}
                          title="Xóa tin nhắn"
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-[#C8102E]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {/* Message Composer */}
        <form
          onSubmit={handleSend}
          className="flex items-center gap-2 border-t border-slate-200 bg-white p-3.5"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Nhập tin nhắn trao đổi bài học..."
            className="input-field flex-1"
            maxLength={1000}
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="btn-primary shrink-0 px-5"
          >
            <Send className="h-4 w-4" />
            Gửi
          </button>
        </form>
      </section>
    </div>
  );
}
