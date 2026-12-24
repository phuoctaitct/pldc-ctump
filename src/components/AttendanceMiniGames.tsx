"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bomb,
  Dices,
  Egg,
  Gift,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { playGameSound } from "@/lib/game-audio";
import {
  HorseRace3DGame,
  SharkChase3DGame,
  UfoAbduction3DGame,
} from "./New3DAttendanceGames";
import type { PublicUser } from "@/lib/types";

export type MiniGameId =
  | "duck_catch"
  | "wheel"
  | "claw_machine"
  | "time_bomb"
  | "golden_eggs"
  | "horse_race"
  | "ufo_abduction"
  | "shark_chase";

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

const FUNNY_QUIPS = [
  "Chúc mừng bạn đã trúng gói phát biểu VIP hàng ghế đầu!",
  "Cán cân công lý đã gọi tên — mời chủ nhân lên sóng!",
  "Định mệnh Y Dược gọi tên bạn, tự tin trả lời rinh điểm cộng nhé!",
  "Không trốn được đâu! Sân chơi Pháp luật CTUMP đã gọi đúng tên bạn rồi!",
  "Chuyên cần hôm nay nở hoa — cơ hội vàng lấy điểm thưởng tại chỗ!",
  "Cả giảng đường đang hướng về bạn — Thượng tôn pháp luật, vững vàng y đức!",
];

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
// GAME 01: 🦆 BẮT VỊT GỌI TÊN (DUCK POND CATCH)
// =========================================================================
interface PondDuck {
  id: string;
  student: PublicUser;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingLeft: boolean;
  hat: string;
  labelNum: number;
}

function DuckCatchGame({
  students,
  pickCount,
  soundOn,
  onPick,
}: {
  students: PublicUser[];
  pickCount: number;
  soundOn: boolean;
  onPick: (picked: PublicUser[], quip: string) => void;
}) {
  const [ducks, setDucks] = useState<PondDuck[]>([]);
  const [caughtIds, setCaughtIds] = useState<string[]>([]);
  const [splashPos, setSplashPos] = useState<{ x: number; y: number } | null>(null);

  const samplePool = useMemo(() => {
    const shuffled = [...students].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.min(16, Math.max(12, pickCount + 4), shuffled.length));
  }, [students, pickCount]);

  useEffect(() => {
    const hats = ["🩺", "⚖️", "🎓", "💊", "🕶️", "🎀", "👑", "🍀"];
    const init: PondDuck[] = samplePool.map((st, idx) => {
      const vx = (Math.random() > 0.5 ? 1 : -1) * (0.3 + Math.random() * 0.38);
      const vy = (Math.random() > 0.5 ? 1 : -1) * (0.18 + Math.random() * 0.26);
      return {
        id: st.id,
        student: st,
        x: 10 + ((idx * 17) % 80),
        y: 22 + ((idx * 23) % 58),
        vx,
        vy,
        facingLeft: vx < 0,
        hat: hats[idx % hats.length],
        labelNum: idx + 1,
      };
    });
    setDucks(init);
    setCaughtIds([]);
  }, [samplePool]);

  useEffect(() => {
    if (ducks.length === 0) return;
    let raf = 0;
    const step = () => {
      setDucks((prev) =>
        prev.map((d) => {
          if (caughtIds.includes(d.id)) return d;
          let nx = d.x + d.vx;
          let ny = d.y + d.vy;
          let nvx = d.vx;
          let nvy = d.vy;
          if (nx < 7 || nx > 91) {
            nvx = -nvx;
            nx = Math.max(7, Math.min(91, nx));
          }
          if (ny < 18 || ny > 84) {
            nvy = -nvy;
            ny = Math.max(18, Math.min(84, ny));
          }
          if (Math.random() < 0.015) {
            nvx = (Math.random() > 0.5 ? 1 : -1) * (0.3 + Math.random() * 0.4);
            nvy = (Math.random() > 0.5 ? 1 : -1) * (0.16 + Math.random() * 0.26);
          }
          return { ...d, x: nx, y: ny, vx: nvx, vy: nvy, facingLeft: nvx < 0 };
        })
      );
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [ducks.length, caughtIds]);

  const catchDuck = (duck: PondDuck) => {
    playGameSound("duck_quack", soundOn);
    playGameSound("victory_fanfare", soundOn);
    const chosen = pickUniqueRandom(students, Math.min(pickCount, students.length), duck.student);
    setCaughtIds(chosen.map((c) => c.id));
    setSplashPos({ x: duck.x, y: duck.y });
    setTimeout(() => setSplashPos(null), 900);
    onPick(
      chosen,
      chosen.length === 1
        ? `🦆 QUẠC QUẠC! Bạn đã bắt trúng chú vịt #${duck.labelNum} — ${pickRandomQuip()}`
        : `🦆 QUẠC QUẠC! Một mẻ lưới vợt trúng ${chosen.length} chú vịt CTUMP!`
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <p className="font-semibold">
          🎯 Click trực tiếp vào bất kỳ chú vịt nào đang bơi trong ao để bắt (gọi{" "}
          <strong className="text-[#C8102E]">{pickCount} SV</strong>/lượt)!
        </p>
        <button
          type="button"
          disabled={ducks.length === 0}
          onClick={() => {
            if (ducks.length > 0) {
              catchDuck(ducks[Math.floor(Math.random() * ducks.length)]);
            }
          }}
          className="btn-crimson py-1.5 text-xs"
        >
          🦆 Vợt ngẫu nhiên {pickCount} chú vịt!
        </button>
      </div>

      <div className="relative h-72 w-full overflow-hidden rounded-2xl border-2 border-sky-300 bg-gradient-to-b from-sky-200 via-cyan-300 to-blue-400 shadow-inner select-none sm:h-80">
        <div className="pointer-events-none absolute left-6 top-8 h-12 w-16 rounded-full bg-emerald-500/40 blur-[1px]" />
        <div className="pointer-events-none absolute right-10 bottom-8 h-14 w-20 rounded-full bg-emerald-500/40 blur-[1px]" />
        <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-white/40 to-transparent py-2 text-center text-[11px] font-extrabold uppercase tracking-widest text-[#004389]/80">
          Ao Vịt Điểm Danh CTUMP ({ducks.length} chú vịt đang bơi)
        </div>

        {splashPos && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full border-4 border-white/90"
            style={{
              left: `${splashPos.x}%`,
              top: `${splashPos.y}%`,
              width: 78,
              height: 78,
            }}
          />
        )}

        {ducks.map((d) => {
          const isCaught = caughtIds.includes(d.id);
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => catchDuck(d)}
              title="Click để bắt chú vịt này!"
              style={{ left: `${d.x}%`, top: `${d.y}%` }}
              className={`group absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-transform ${
                isCaught ? "z-30 scale-125" : "z-10 hover:scale-110"
              }`}
            >
              <div className="relative flex flex-col items-center">
                <span className="text-xs leading-none drop-shadow">{d.hat}</span>
                <span
                  className="text-4xl leading-none drop-shadow-md transition-transform sm:text-5xl"
                  style={{
                    display: "inline-block",
                    transform: d.facingLeft ? "scaleX(1)" : "scaleX(-1)",
                  }}
                >
                  🦆
                </span>
                <span
                  className={`-mt-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold shadow ${
                    isCaught
                      ? "bg-[#C8102E] text-white"
                      : "bg-white/95 text-[#004389] group-hover:bg-amber-300"
                  }`}
                >
                  {isCaught ? d.student.fullName : `#${d.labelNum} ?`}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// =========================================================================
// GAME 02: 🎡 VÒNG QUAY CÔNG LÝ (CANVAS WHEEL OF JUSTICE)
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
// GAME 03: 🕹️ MÁY GẮP THÚ NHỒI BÔNG (CLAW MACHINE)
// =========================================================================
function ClawMachineGame({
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
  const plushies = useMemo(() => {
    const emojis = ["🧸", "🐼", "🦊", "🐰", "🐨", "🐸", "🦁", "🐶"];
    const pool = [...students].sort(() => Math.random() - 0.5).slice(0, Math.min(8, students.length));
    return pool.map((st, idx) => ({
      student: st,
      emoji: emojis[idx % emojis.length],
      xPercent: 10 + (idx / Math.max(1, pool.length - 1)) * 80,
    }));
  }, [students]);

  const [clawX, setClawX] = useState(50);
  const [clawDrop, setClawDrop] = useState(false);
  const [grabbing, setGrabbing] = useState(false);
  const [grabbedIdx, setGrabbedIdx] = useState<number | null>(null);

  const handleGrab = () => {
    if (grabbing || plushies.length === 0) return;
    setGrabbing(true);
    setGrabbedIdx(null);
    const targetIdx = Math.floor(Math.random() * plushies.length);
    const target = plushies[targetIdx];
    const totalMs = Math.max(5000, Math.min(20000, effectDurationSec * 1000));
    const stepMs = totalMs / 5;

    setClawX(Math.min(88, Math.max(12, 100 - target.xPercent)));
    playGameSound("wheel_tick", soundOn);

    setTimeout(() => {
      setClawX(Math.min(86, Math.max(14, (target.xPercent + 50) / 2)));
      playGameSound("wheel_tick", soundOn);
    }, stepMs);

    setTimeout(() => {
      setClawX(target.xPercent);
      playGameSound("wheel_tick", soundOn);
    }, stepMs * 2);

    setTimeout(() => {
      setClawDrop(true);
      playGameSound("claw_grab", soundOn);
    }, stepMs * 3);

    setTimeout(() => {
      setGrabbedIdx(targetIdx);
      setClawDrop(false);
      playGameSound("claw_grab", soundOn);
    }, stepMs * 4);

    setTimeout(() => {
      setGrabbing(false);
      playGameSound("confetti_boom", soundOn);
      playGameSound("victory_fanfare", soundOn);
      const chosen = pickUniqueRandom(students, Math.min(pickCount, students.length), target.student);
      onPick(
        chosen,
        chosen.length === 1
          ? `🕹️ GẮP TRÚNG GẤU ${target.emoji}! Chú gấu Y khoa đã mang tên bạn ra ánh sáng!`
          : `🕹️ CÀNG GẮP SIÊU HẠNG! Gắp trọn ${chosen.length} chú gấu điểm danh CTUMP!`
      );
    }, totalMs);
  };

  return (
    <div className="space-y-3">
      <div className="relative h-72 overflow-hidden rounded-2xl border-4 border-[#004389] bg-gradient-to-b from-blue-50 via-white to-red-50 shadow-inner">
        <div className="bg-gradient-to-r from-[#004389] to-[#C8102E] py-1.5 text-center text-xs font-extrabold uppercase tracking-wider text-white">
          🕹️ Máy Gắp Thú Điểm Danh CTUMP
        </div>

        <div
          className="absolute top-7 z-20 flex -translate-x-1/2 flex-col items-center transition-all duration-700 ease-in-out"
          style={{ left: `${clawX}%` }}
        >
          <div
            className="w-1.5 bg-slate-500 transition-all duration-700"
            style={{ height: clawDrop ? 150 : 32 }}
          />
          <div className="flex flex-col items-center">
            <span className="rounded-md bg-slate-700 px-2 py-0.5 text-[10px] font-bold text-white">
              🪝
            </span>
            {grabbedIdx !== null && !clawDrop && plushies[grabbedIdx] && (
              <div className="mt-1 flex flex-col items-center animate-bounce">
                <span className="text-4xl">{plushies[grabbedIdx].emoji}</span>
                <span className="rounded-full bg-[#C8102E] px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow">
                  {plushies[grabbedIdx].student.fullName}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="absolute inset-x-4 bottom-4 flex items-end justify-around">
          {plushies.map((p, idx) => {
            const lifted = grabbedIdx === idx && !clawDrop;
            return (
              <div
                key={p.student.id}
                className={`flex flex-col items-center transition-opacity ${
                  lifted ? "opacity-20" : "opacity-100"
                }`}
              >
                <span className="text-4xl sm:text-5xl">{p.emoji}</span>
                <span className="mt-1 rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-bold text-[#004389] shadow-sm">
                  #{idx + 1}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex justify-center">
        <button
          type="button"
          disabled={grabbing || plushies.length === 0}
          onClick={handleGrab}
          className="btn-crimson px-6 py-2.5 text-sm"
        >
          <Gift className="h-4 w-4" />
          {grabbing ? "Càng gắp đang di chuyển..." : `Thả Càng Gắp ${pickCount} Sinh Viên!`}
        </button>
      </div>
    </div>
  );
}

// =========================================================================
// GAME 04: 💣 TRUYỀN BOM HẸN GIỜ (HOT POTATO TIME BOMB)
// =========================================================================
function TimeBombGame({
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
  const players = useMemo(() => {
    return [...students].sort(() => Math.random() - 0.5).slice(0, Math.min(12, students.length));
  }, [students]);

  const [running, setRunning] = useState(false);
  const [bombIdx, setBombIdx] = useState<number>(-1);
  const [explodedIdx, setExplodedIdx] = useState<number>(-1);

  const startBomb = () => {
    if (running || players.length === 0) return;
    setRunning(true);
    setExplodedIdx(-1);

    const endAt = performance.now() + Math.max(5, Math.min(20, effectDurationSec)) * 1000;
    let current = Math.floor(Math.random() * players.length);
    let stepCount = 0;

    const nextHop = () => {
      const remain = endAt - performance.now();
      stepCount += 1;
      current =
        (current + 1 + Math.floor(Math.random() * Math.max(1, players.length - 1))) %
        players.length;
      setBombIdx(current);
      playGameSound("bomb_tick", soundOn);

      if (remain <= 0) {
        setRunning(false);
        setExplodedIdx(current);
        playGameSound("confetti_boom", soundOn);
        playGameSound("victory_fanfare", soundOn);
        const lead = players[current];
        const chosen = pickUniqueRandom(students, Math.min(pickCount, students.length), lead);
        onPick(
          chosen,
          chosen.length === 1
            ? `💥 BÙM PHÁO GIẤY! Quả bom hẹn giờ dừng đúng trên tay bạn — Mời bạn tỏa sáng!`
            : `💥 BÙM PHÁO GIẤY! Cú nổ lan tỏa gọi tên ${chosen.length} sinh viên xuất sắc!`
        );
      } else {
        const delay = Math.max(65, Math.min(260, 250 - stepCount * 4));
        setTimeout(nextHop, delay);
      }
    };
    nextHop();
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
        {players.map((st, idx) => {
          const hasBomb = bombIdx === idx && running;
          const exploded = explodedIdx === idx;
          return (
            <div
              key={st.id}
              className={`relative rounded-xl border-2 p-3 text-center transition-all ${
                exploded
                  ? "scale-105 border-[#C8102E] bg-red-50 shadow-md"
                  : hasBomb
                    ? "scale-105 border-amber-500 bg-amber-50 shadow-md"
                    : "border-slate-200 bg-white"
              }`}
            >
              <div className="text-2xl leading-none">
                {exploded ? "🎉💥" : hasBomb ? "💣" : "🎓"}
              </div>
              <p className="mt-1.5 truncate text-xs font-extrabold text-[#004389]">
                {st.fullName}
              </p>
              <p className="font-mono text-[10px] text-slate-400">{st.studentCode}</p>
            </div>
          );
        })}
      </div>

      <div className="flex justify-center">
        <button
          type="button"
          disabled={running || players.length === 0}
          onClick={startBomb}
          className="btn-crimson px-6 py-2.5 text-sm"
        >
          <Bomb className={`h-4 w-4 ${running ? "animate-bounce" : ""}`} />
          {running
            ? `Tích tắc... Bom đang truyền (${effectDurationSec}s)!`
            : `Châm Ngòi Truyền Bom (${pickCount} SV)!`}
        </button>
      </div>
    </div>
  );
}

// =========================================================================
// GAME 05: 🥚 ĐẬP TRỨNG VÀNG / HỘP MÙ (GOLDEN EGGS + DIAMOND x2 BONUS!)
// =========================================================================
function GoldenEggsGame({
  students,
  pickCount,
  soundOn,
  onPick,
}: {
  students: PublicUser[];
  pickCount: number;
  soundOn: boolean;
  onPick: (picked: PublicUser[], quip: string, multiplier?: number) => void;
}) {
  const eggs = useMemo(() => {
    const pool = [...students].sort(() => Math.random() - 0.5).slice(0, Math.min(12, students.length));
    const diamondIndex = pool.length > 0 ? Math.floor(Math.random() * pool.length) : -1;
    return pool.map((st, idx) => ({
      num: idx + 1,
      student: st,
      isDiamond: idx === diamondIndex,
    }));
  }, [students]);

  const [crackedNums, setCrackedNums] = useState<number[]>([]);

  useEffect(() => {
    setCrackedNums([]);
  }, [eggs]);

  const crackEgg = (egg: (typeof eggs)[number]) => {
    if (crackedNums.includes(egg.num)) return;
    setCrackedNums((prev) => [...prev, egg.num]);
    playGameSound(egg.isDiamond ? "victory_fanfare" : "egg_crack", soundOn);
    const chosen = pickUniqueRandom(students, Math.min(pickCount, students.length), egg.student);
    onPick(
      chosen,
      egg.isDiamond
        ? `💎 TRỨNG KIM CƯƠNG x2 ĐIỂM CỘNG! Mời bạn trả lời để nhận GẤP ĐÔI điểm thưởng chuyên cần!`
        : `🥚 Đập trúng Trứng Vàng số #${egg.num}! ${pickRandomQuip()}`,
      egg.isDiamond ? 2 : 1
    );
  };

  return (
    <div className="space-y-3">
      <p className="text-center text-xs font-semibold text-slate-600">
        Mời cả lớp hô 1 con số từ <strong>1 đến {eggs.length}</strong> để đập trứng! Có ẩn 1{" "}
        <strong className="text-[#C8102E]">Trứng Kim Cương (x2 điểm cộng)</strong> bí mật!
      </p>

      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
        {eggs.map((egg) => {
          const isOpen = crackedNums.includes(egg.num);
          return (
            <button
              key={egg.num}
              type="button"
              onClick={() => crackEgg(egg)}
              className={`flex flex-col items-center justify-center rounded-2xl border-2 p-3 text-center transition ${
                isOpen
                  ? egg.isDiamond
                    ? "border-amber-400 bg-gradient-to-br from-amber-50 to-yellow-100 shadow-md"
                    : "border-[#004389] bg-blue-50"
                  : "border-amber-200 bg-gradient-to-b from-amber-50/70 to-white hover:-translate-y-1 hover:border-[#C8102E] hover:shadow-md"
              }`}
            >
              <span className="text-3xl leading-none">
                {isOpen ? (egg.isDiamond ? "💎🎉" : "🐣") : "🥚"}
              </span>
              {isOpen ? (
                <>
                  <span className="mt-1.5 line-clamp-1 text-xs font-extrabold text-[#004389]">
                    {egg.student.fullName}
                  </span>
                  <span className="font-mono text-[10px] font-bold text-[#C8102E]">
                    {egg.isDiamond ? "x2 ĐIỂM!" : egg.student.studentCode}
                  </span>
                </>
              ) : (
                <span className="mt-1.5 rounded-full bg-amber-400/90 px-2.5 py-0.5 text-xs font-extrabold text-slate-900">
                  Trứng #{egg.num}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// =========================================================================
// BỘ 8 TRÒ CHƠI HOÀN CHỈNH (ƯU TIÊN 🛸 UFO BẮT NGƯỜI CTUMP 3D)
// =========================================================================
const GAME_CATALOG: Array<{
  num: string;
  id: MiniGameId;
  label: string;
  emoji: string;
  mood: string;
  featured?: boolean;
}> = [
  { num: "07", id: "ufo_abduction", label: "UFO Bắt Người 3D", emoji: "🛸", mood: "Bất ngờ · Ưu tiên CTUMP", featured: true },
  { num: "06", id: "horse_race", label: "Đua Ngựa 3D", emoji: "🏇", mood: "Cạnh tranh" },
  { num: "08", id: "shark_chase", label: "Cá Mập Săn Mồi 3D", emoji: "🦈", mood: "Hồi hộp" },
  { num: "01", id: "duck_catch", label: "Bắt Vịt", emoji: "🦆", mood: "Vui nhộn" },
  { num: "02", id: "wheel", label: "Vòng Quay", emoji: "🎡", mood: "May mắn" },
  { num: "03", id: "claw_machine", label: "Gắp Thú", emoji: "🕹️", mood: "Mong chờ" },
  { num: "04", id: "time_bomb", label: "Truyền Bom", emoji: "💣", mood: "Kịch tính" },
  { num: "05", id: "golden_eggs", label: "Đập Trứng Vàng", emoji: "🥚", mood: "Bí ẩn" },
];

export function AttendanceMiniGames({
  eligibleStudents,
  pickCount,
  effectDurationSec,
  onStudentsPicked,
}: AttendanceMiniGamesProps) {
  // Prioritize 🛸 UFO Bắt Người CTUMP 3D as default showcase
  const [gameMode, setGameMode] = useState<MiniGameId>("ufo_abduction");
  const [soundOn, setSoundOn] = useState(true);

  const currentMeta = GAME_CATALOG.find((g) => g.id === gameMode) || GAME_CATALOG[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="grid w-full grid-cols-2 gap-1.5 sm:grid-cols-4">
          {GAME_CATALOG.map((t) => {
            const active = gameMode === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setGameMode(t.id)}
                className={`relative flex items-center gap-2 rounded-xl border px-3 py-2 text-left transition ${
                  active
                    ? t.featured
                      ? "border-[#C8102E] bg-gradient-to-r from-[#004389] to-[#C8102E] text-white shadow-md"
                      : "border-[#004389] bg-[#004389] text-white shadow-sm"
                    : t.featured
                      ? "border-[#C8102E]/40 bg-red-50/70 text-[#004389] hover:border-[#C8102E] hover:bg-red-50"
                      : "border-slate-200 bg-white text-slate-700 hover:border-[#004389]/40 hover:bg-blue-50"
                }`}
              >
                <span className="text-xl leading-none">{t.emoji}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-extrabold leading-tight">
                    <span className="opacity-70">{t.num}.</span> {t.label}
                  </p>
                  <p
                    className={`truncate text-[10px] font-semibold ${
                      active ? "text-blue-100" : t.featured ? "text-[#C8102E]" : "text-slate-400"
                    }`}
                  >
                    {t.mood}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex w-full items-center justify-between gap-2 pt-1">
          <span className="text-xs font-bold text-[#004389]">
            Đang chiếu: {currentMeta.emoji} {currentMeta.label}{" "}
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
          {gameMode === "ufo_abduction" && (
            <UfoAbduction3DGame
              students={eligibleStudents}
              pickCount={pickCount}
              effectDurationSec={effectDurationSec}
              soundOn={soundOn}
              onPickMultiple={(sts, q) => onStudentsPicked(sts, q, 1, "🛸 UFO Bắt Người 3D")}
            />
          )}
          {gameMode === "horse_race" && (
            <HorseRace3DGame
              students={eligibleStudents}
              pickCount={pickCount}
              effectDurationSec={effectDurationSec}
              soundOn={soundOn}
              onPickMultiple={(sts, q) => onStudentsPicked(sts, q, 1, "🏇 Đua Ngựa 3D")}
            />
          )}
          {gameMode === "shark_chase" && (
            <SharkChase3DGame
              students={eligibleStudents}
              pickCount={pickCount}
              effectDurationSec={effectDurationSec}
              soundOn={soundOn}
              onPickMultiple={(sts, q) => onStudentsPicked(sts, q, 1, "🦈 Cá Mập Săn Mồi 3D")}
            />
          )}
          {gameMode === "duck_catch" && (
            <DuckCatchGame
              students={eligibleStudents}
              pickCount={pickCount}
              soundOn={soundOn}
              onPick={(sts, q) => onStudentsPicked(sts, q, 1, "🦆 Bắt Vịt")}
            />
          )}
          {gameMode === "wheel" && (
            <WheelOfJusticeGame
              students={eligibleStudents}
              pickCount={pickCount}
              effectDurationSec={effectDurationSec}
              soundOn={soundOn}
              onPick={(sts, q) => onStudentsPicked(sts, q, 1, "🎡 Vòng Quay")}
            />
          )}
          {gameMode === "claw_machine" && (
            <ClawMachineGame
              students={eligibleStudents}
              pickCount={pickCount}
              effectDurationSec={effectDurationSec}
              soundOn={soundOn}
              onPick={(sts, q) => onStudentsPicked(sts, q, 1, "🕹️ Gắp Thú")}
            />
          )}
          {gameMode === "time_bomb" && (
            <TimeBombGame
              students={eligibleStudents}
              pickCount={pickCount}
              effectDurationSec={effectDurationSec}
              soundOn={soundOn}
              onPick={(sts, q) => onStudentsPicked(sts, q, 1, "💣 Truyền Bom")}
            />
          )}
          {gameMode === "golden_eggs" && (
            <GoldenEggsGame
              students={eligibleStudents}
              pickCount={pickCount}
              soundOn={soundOn}
              onPick={(sts, q, mult) => onStudentsPicked(sts, q, mult, "🥚 Đập Trứng Vàng")}
            />
          )}
        </div>
      )}

      <span className="hidden">
        <Egg />
      </span>
    </div>
  );
}
