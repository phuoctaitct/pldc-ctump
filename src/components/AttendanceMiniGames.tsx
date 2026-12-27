"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Dices,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { playGameSound } from "@/lib/game-audio";

import type { PublicUser } from "@/lib/types";

export type MiniGameId = "wheel";

interface AttendanceMiniGamesProps {
  eligibleStudents: PublicUser[];
  pickCount: number; // 1..10
  effectDurationSec: number; // 5..20
  onStudentsPicked: (
    students: PublicUser[],
    funnyLine: string,
    bonusMultiplier?: number,
    gameLabel?: string
  ) => void;
}

const FUNNY_QUIPS = ["Mời bạn trình bày lựa chọn và giải thích căn cứ pháp lý.", "Mời bạn nêu dấu hiệu quan trọng nhất trong tình huống."];

function pickRandomQuip(): string {
  return FUNNY_QUIPS[Math.floor(Math.random() * FUNNY_QUIPS.length)];
}

function pickUniqueRandom(pool: PublicUser[], count: number, guaranteedFirst?: PublicUser): PublicUser[] {
  const result: PublicUser[] = [];
  const used = new Set<string>();
  if (guaranteedFirst) {
    result.push(guaranteedFirst);
    used.add(guaranteedFirst.id);
  }
  const rest = pool.filter((s) => !used.has(s.id)).sort(() => Math.random() - 0.5);
  for (const st of rest) {
    if (result.length >= count) break;
    result.push(st);
  }
  return result;
}

// =========================================================================

// =========================================================================
function WheelOfJusticeGame({
  students,
  pickCount,
  effectDurationSec,
  soundOn,
  onPick,
}: {
  students: PublicUser[];
  pickCount: number;
  effectDurationSec: number;
  soundOn: boolean;
  onPick: (picked: PublicUser[], quip: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [spinning, setSpinning] = useState(false);
  const angleRef = useRef(0);

  const slices = useMemo(() => {
    const shuffled = [...students].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.min(14, shuffled.length));
  }, [students]);

  const drawWheel = (rot: number) => {
    const canvas = canvasRef.current;
    if (!canvas || slices.length === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const size = canvas.width;
    const cx = size / 2;
    const cy = size / 2;
    const radius = cx - 14;
    const arc = (2 * Math.PI) / slices.length;
    const palette = ["#004389", "#C8102E", "#0B5ED7", "#E11D48", "#0284C7", "#D97706"];

    ctx.clearRect(0, 0, size, size);
    slices.forEach((st, i) => {
      const start = rot + i * arc;
      const end = start + arc;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, start, end);
      ctx.closePath();
      ctx.fillStyle = palette[i % palette.length];
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(start + arc / 2);
      ctx.textAlign = "right";
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 13px system-ui, sans-serif";
      const label = st.fullName.length > 16 ? st.fullName.slice(0, 15) + "…" : st.fullName;
      ctx.fillText(label, radius - 14, 5);
      ctx.restore();
    });

    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, 2 * Math.PI);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#004389";
    ctx.stroke();
    ctx.fillStyle = "#C8102E";
    ctx.font = "900 12px system-ui";
    ctx.textAlign = "center";
    ctx.fillText("CTUMP", cx, cy + 4);
  };

  useEffect(() => {
    drawWheel(angleRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slices]);

  const handleSpin = () => {
    if (spinning || slices.length === 0) return;
    setSpinning(true);
    const startAngle = angleRef.current;
    const durMs = Math.max(5, Math.min(20, effectDurationSec)) * 1000;
    const extraSpin = (Math.max(6, Math.round(effectDurationSec * 1.1)) + Math.random() * 3) * 2 * Math.PI;
    const startTime = performance.now();
    let lastSliceIdx = -1;

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durMs);
      const ease = 1 - Math.pow(1 - t, 3.2);
      const current = startAngle + extraSpin * ease;
      angleRef.current = current;
      drawWheel(current);

      const arc = (2 * Math.PI) / slices.length;
      const pointerAngle =
        ((3 * Math.PI) / 2 - (current % (2 * Math.PI)) + 4 * Math.PI) % (2 * Math.PI);
      const sliceIdx = Math.floor(pointerAngle / arc) % slices.length;
      if (sliceIdx !== lastSliceIdx) {
        lastSliceIdx = sliceIdx;
        playGameSound("wheel_tick", soundOn);
      }

      if (t < 1) {
        requestAnimationFrame(animate);
      } else {
        setSpinning(false);
        playGameSound("confetti_boom", soundOn);
        playGameSound("victory_fanfare", soundOn);
        const leadWinner = slices[sliceIdx];
        const chosen = pickUniqueRandom(students, Math.min(pickCount, students.length), leadWinner);
        onPick(
          chosen,
          chosen.length === 1
            ? `🎡 Vòng Quay Công Lý dừng ngay tên bạn! ${pickRandomQuip()}`
            : `🎡 Vòng Quay Công Lý đã chọn ${chosen.length} sinh viên may mắn nhất vòng này!`
        );
      }
    };
    requestAnimationFrame(animate);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative flex items-center justify-center">
        <div
          className="absolute -top-2 z-20 h-0 w-0"
          style={{
            borderLeft: "14px solid transparent",
            borderRight: "14px solid transparent",
            borderTop: "24px solid #C8102E",
            filter: "drop-shadow(0 2px 3px rgba(0,0,0,0.35))",
          }}
        />
        <canvas ref={canvasRef} width={330} height={330} className="max-w-full rounded-full shadow-lg" />
      </div>
      <button
        type="button"
        disabled={spinning || slices.length === 0}
        onClick={handleSpin}
        className="btn-crimson px-6 py-2.5 text-sm"
      >
        <Dices className={`h-4 w-4 ${spinning ? "animate-spin" : ""}`} />
        {spinning
          ? `Đang quay hồi hộp (${effectDurationSec}s)...`
          : `Quay Vòng Quay Công Lý (${pickCount} SV)`}
      </button>
    </div>
  );
}

// =========================================================================

// =========================================================================
export function AttendanceMiniGames({
  eligibleStudents,
  pickCount,
  effectDurationSec,
  onStudentsPicked,
}: AttendanceMiniGamesProps) {
  const [soundOn, setSoundOn] = useState(true);

  return (<div><div><div className="flex w-full items-center justify-between gap-2 pt-1">
          <span className="text-xs font-bold text-[#004389]">
            Đang chiếu: Vòng quay gọi tên{" "}
            <span className="font-normal text-slate-500">
              (Gọi {pickCount} SV · Hiệu ứng {effectDurationSec}s)
            </span>
          </span>
          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            title={soundOn ? "Tắt âm thanh hiệu ứng" : "Bật âm thanh hiệu ứng"}
          >
            {soundOn ? (
              <Volume2 className="h-4 w-4 text-[#004389]" />
            ) : (
              <VolumeX className="h-4 w-4 text-slate-400" />
            )}
            {soundOn ? "Âm thanh sống động: Bật" : "Âm thanh: Tắt"}
          </button>
        </div>
      </div>

      {eligibleStudents.length === 0 ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center text-sm font-bold text-amber-900">
          <Sparkles className="mx-auto mb-2 h-6 w-6 text-[#C8102E]" />
          Tất cả sinh viên trong lớp đã được gọi tên (không trùng lặp)! Nhấn{" "}
          &quot;Làm mới vòng gọi&quot; để bắt đầu lượt mới.
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 sm:p-4">
            <WheelOfJusticeGame
              students={eligibleStudents}
              pickCount={pickCount}
              effectDurationSec={effectDurationSec}
              soundOn={soundOn}
              onPick={(sts, q) => onStudentsPicked(sts, q, 1, "🎡 Vòng Quay")}
            />
        </div>
      )}


    </div>
  );
}
