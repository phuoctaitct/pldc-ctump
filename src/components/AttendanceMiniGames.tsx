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
import type { PublicUser } from "@/lib/types";

export type MiniGameId =
  | "duck_catch"
  | "wheel"
  | "claw_machine"
  | "time_bomb"
  | "golden_eggs";

interface AttendanceMiniGamesProps {
  eligibleStudents: PublicUser[];
  onStudentPicked: (
    student: PublicUser,
    funnyLine: string,
    bonusMultiplier?: number
  ) => void;
}

const FUNNY_QUIPS = [
  "Chúc mừng bạn đã trúng gói phát biểu VIP hàng ghế đầu!",
  "Cán cân công lý đã gọi tên — mời chủ nhân lên sóng!",
  "Định mệnh Y Dược gọi tên bạn, tự tin trả lời rinh điểm cộng nhé!",
  "Không trốn được đâu! Chú vịt công lý đã chỉ đúng bạn rồi!",
  "Chuyên cần hôm nay nở hoa — cơ hội vàng lấy điểm thưởng tại chỗ!",
  "Cả giảng đường đang hướng về bạn — Thượng tôn pháp luật, vững vàng tự tin!",
];

function pickRandomQuip(): string {
  return FUNNY_QUIPS[Math.floor(Math.random() * FUNNY_QUIPS.length)];
}

function playSound(
  type: "quack" | "tick" | "boom" | "fanfare" | "grab" | "crack",
  enabled: boolean
) {
  if (!enabled) return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (type === "quack") {
      // Comical two-note duck quack
      [0, 0.14].forEach((offset) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(520, now + offset);
        osc.frequency.exponentialRampToValueAtTime(240, now + offset + 0.11);
        gain.gain.setValueAtTime(0.14, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.12);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.13);
      });
    } else if (type === "tick") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(760, now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.05);
    } else if (type === "boom" || type === "crack") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(type === "boom" ? 180 : 420, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.25);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    } else if (type === "grab") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.linearRampToValueAtTime(620, now + 0.18);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.21);
    } else if (type === "fanfare") {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + i * 0.08);
        gain.gain.setValueAtTime(0.12, now + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.24);
      });
    }
  } catch {
    // ignore audio block
  }
}

// =========================================================================
// GAME 1: 🦆 BẮT VỊT GỌI TÊN (DUCK POND CATCH)
// =========================================================================
interface PondDuck {
  id: string;
  student: PublicUser;
  x: number; // % 8..88
  y: number; // % 18..82
  vx: number;
  vy: number;
  facingLeft: boolean;
  hat: string;
  labelNum: number;
}

function DuckCatchGame({
  students,
  soundOn,
  onPick,
}: {
  students: PublicUser[];
  soundOn: boolean;
  onPick: (s: PublicUser, quip: string) => void;
}) {
  const [ducks, setDucks] = useState<PondDuck[]>([]);
  const [caughtDuck, setCaughtDuck] = useState<PondDuck | null>(null);
  const [splashPos, setSplashPos] = useState<{ x: number; y: number } | null>(null);

  const samplePool = useMemo(() => {
    const shuffled = [...students].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.min(12, shuffled.length));
  }, [students]);

  useEffect(() => {
    const hats = ["🩺", "⚖️", "🎓", "💊", "🕶️", "🎀", "👑", "🍀"];
    const init: PondDuck[] = samplePool.map((st, idx) => {
      const vx = (Math.random() > 0.5 ? 1 : -1) * (0.28 + Math.random() * 0.35);
      const vy = (Math.random() > 0.5 ? 1 : -1) * (0.16 + Math.random() * 0.25);
      return {
        id: st.id,
        student: st,
        x: 12 + ((idx * 17) % 76),
        y: 22 + ((idx * 23) % 58),
        vx,
        vy,
        facingLeft: vx < 0,
        hat: hats[idx % hats.length],
        labelNum: idx + 1,
      };
    });
    setDucks(init);
    setCaughtDuck(null);
  }, [samplePool]);

  useEffect(() => {
    if (ducks.length === 0) return;
    let raf = 0;
    const step = () => {
      setDucks((prev) =>
        prev.map((d) => {
          if (caughtDuck && caughtDuck.id === d.id) return d;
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
          // Random playful wiggle
          if (Math.random() < 0.015) {
            nvx = (Math.random() > 0.5 ? 1 : -1) * (0.28 + Math.random() * 0.38);
            nvy = (Math.random() > 0.5 ? 1 : -1) * (0.14 + Math.random() * 0.26);
          }
          return { ...d, x: nx, y: ny, vx: nvx, vy: nvy, facingLeft: nvx < 0 };
        })
      );
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [ducks.length, caughtDuck]);

  const catchDuck = (duck: PondDuck) => {
    playSound("quack", soundOn);
    setCaughtDuck(duck);
    setSplashPos({ x: duck.x, y: duck.y });
    setTimeout(() => setSplashPos(null), 900);
    onPick(
      duck.student,
      `🦆 QUẠC QUẠC! Bạn đã bắt trúng chú vịt số #${duck.labelNum} — ${pickRandomQuip()}`
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <p className="font-semibold">
          🎯 Click trực tiếp vào bất kỳ chú vịt nào đang bơi trong ao để bắt và hiện tên sinh viên!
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
          🦆 Vợt ngẫu nhiên 1 chú vịt!
        </button>
      </div>

      {/* Animated Pond Stage */}
      <div className="relative h-72 w-full overflow-hidden rounded-2xl border-2 border-sky-300 bg-gradient-to-b from-sky-200 via-cyan-300 to-blue-400 shadow-inner select-none sm:h-80">
        {/* Decorative Lily Pads & Ripples */}
        <div className="pointer-events-none absolute left-6 top-8 h-12 w-16 rounded-full bg-emerald-500/40 blur-[1px]" />
        <div className="pointer-events-none absolute right-10 bottom-8 h-14 w-20 rounded-full bg-emerald-500/40 blur-[1px]" />
        <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-white/40 to-transparent py-2 text-center text-[11px] font-extrabold uppercase tracking-widest text-[#004389]/80">
          Ao Vịt Điểm Danh CTUMP ({ducks.length} chú vịt đang bơi)
        </div>

        {/* Water Splash Effect */}
        {splashPos && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full border-4 border-white/90"
            style={{
              left: `${splashPos.x}%`,
              top: `${splashPos.y}%`,
              width: 72,
              height: 72,
            }}
          />
        )}

        {/* Swimming Ducks */}
        {ducks.map((d) => {
          const isCaught = caughtDuck?.id === d.id;
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => catchDuck(d)}
              title="Click để bắt chú vịt này!"
              style={{
                left: `${d.x}%`,
                top: `${d.y}%`,
              }}
              className={`group absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-transform ${
                isCaught ? "z-30 scale-125" : "z-10 hover:scale-115"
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

        {ducks.length === 0 && (
          <div className="flex h-full items-center justify-center text-sm font-bold text-[#004389]">
            Đã bắt hết vịt trong lớp! Bấm &quot;Làm mới danh sách gọi&quot; để thả đàn vịt mới.
          </div>
        )}
      </div>
    </div>
  );
}

// =========================================================================
// GAME 2: 🎡 VÒNG QUAY CÔNG LÝ (CANVAS WHEEL OF JUSTICE)
// =========================================================================
function WheelOfJusticeGame({
  students,
  soundOn,
  onPick,
}: {
  students: PublicUser[];
  soundOn: boolean;
  onPick: (s: PublicUser, quip: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [spinning, setSpinning] = useState(false);
  const angleRef = useRef(0);

  const slices = useMemo(() => {
    const shuffled = [...students].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.min(12, shuffled.length));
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
    const palette = [
      "#004389",
      "#C8102E",
      "#0B5ED7",
      "#E11D48",
      "#0284C7",
      "#D97706",
    ];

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
      ctx.font = "bold 14px system-ui, sans-serif";
      const label =
        st.fullName.length > 16 ? st.fullName.slice(0, 15) + "…" : st.fullName;
      ctx.fillText(label, radius - 16, 5);
      ctx.restore();
    });

    // Center hub
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, 2 * Math.PI);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#004389";
    ctx.stroke();
    ctx.fillStyle = "#C8102E";
    ctx.font = "bold 12px system-ui";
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
    const extraSpin = (5 + Math.random() * 4) * 2 * Math.PI;
    const duration = 3800;
    const startTime = performance.now();
    let lastSliceIdx = -1;

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      // Cubic ease-out
      const ease = 1 - Math.pow(1 - t, 3);
      const current = startAngle + extraSpin * ease;
      angleRef.current = current;
      drawWheel(current);

      const arc = (2 * Math.PI) / slices.length;
      const pointerAngle = ((3 * Math.PI) / 2 - (current % (2 * Math.PI)) + 4 * Math.PI) % (2 * Math.PI);
      const sliceIdx = Math.floor(pointerAngle / arc) % slices.length;
      if (sliceIdx !== lastSliceIdx) {
        lastSliceIdx = sliceIdx;
        playSound("tick", soundOn);
      }

      if (t < 1) {
        requestAnimationFrame(animate);
      } else {
        setSpinning(false);
        playSound("fanfare", soundOn);
        const winner = slices[sliceIdx];
        onPick(winner, `🎡 Vòng Quay Công Lý dừng ngay tên bạn! ${pickRandomQuip()}`);
      }
    };
    requestAnimationFrame(animate);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative flex items-center justify-center">
        {/* Top Crimson Pointer */}
        <div
          className="absolute -top-2 z-20 h-0 w-0"
          style={{
            borderLeft: "14px solid transparent",
            borderRight: "14px solid transparent",
            borderTop: "24px solid #C8102E",
            filter: "drop-shadow(0 2px 3px rgba(0,0,0,0.35))",
          }}
        />
        <canvas
          ref={canvasRef}
          width={310}
          height={310}
          className="max-w-full rounded-full shadow-lg"
        />
      </div>
      <button
        type="button"
        disabled={spinning || slices.length === 0}
        onClick={handleSpin}
        className="btn-crimson px-6 py-2.5 text-sm"
      >
        <Dices className={`h-4 w-4 ${spinning ? "animate-spin" : ""}`} />
        {spinning ? "Đang quay hồi hộp..." : "Quay Vòng Quay Công Lý"}
      </button>
    </div>
  );
}

// =========================================================================
// GAME 3: 🕹️ MÁY GẮP THÚ NHỒI BÔNG (CLAW MACHINE)
// =========================================================================
function ClawMachineGame({
  students,
  soundOn,
  onPick,
}: {
  students: PublicUser[];
  soundOn: boolean;
  onPick: (s: PublicUser, quip: string) => void;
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

    // Step 1: playful fakeout swing then move to target
    setClawX(Math.min(88, Math.max(12, 100 - target.xPercent)));
    playSound("tick", soundOn);

    setTimeout(() => {
      setClawX(target.xPercent);
      playSound("tick", soundOn);
    }, 450);

    // Step 2: drop claw
    setTimeout(() => {
      setClawDrop(true);
      playSound("grab", soundOn);
    }, 1050);

    // Step 3: grab plushie and lift up
    setTimeout(() => {
      setGrabbedIdx(targetIdx);
      setClawDrop(false);
    }, 1750);

    // Step 4: announce winner!
    setTimeout(() => {
      setGrabbing(false);
      playSound("fanfare", soundOn);
      onPick(
        target.student,
        `🕹️ GẮP TRÚNG GẤU ${target.emoji}! Chú gấu Y khoa đã mang tên bạn ra ánh sáng!`
      );
    }, 2400);
  };

  return (
    <div className="space-y-3">
      <div className="relative h-72 overflow-hidden rounded-2xl border-4 border-[#004389] bg-gradient-to-b from-blue-50 via-white to-red-50 shadow-inner">
        <div className="bg-gradient-to-r from-[#004389] to-[#C8102E] py-1.5 text-center text-xs font-extrabold uppercase tracking-wider text-white">
          🕹️ Máy Gắp Thú Điểm Danh CTUMP
        </div>

        {/* Moving Mechanical Claw */}
        <div
          className="absolute top-7 z-20 flex -translate-x-1/2 flex-col items-center transition-all duration-500 ease-in-out"
          style={{ left: `${clawX}%` }}
        >
          <div
            className="w-1.5 bg-slate-500 transition-all duration-500"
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

        {/* Plushies Pile at Bottom */}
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
          {grabbing ? "Càng gắp đang hạ xuống..." : "Thả Càng Gắp Sinh Viên!"}
        </button>
      </div>
    </div>
  );
}

// =========================================================================
// GAME 4: 💣 TRUYỀN BOM HẸN GIỜ (HOT POTATO TIME BOMB)
// =========================================================================
function TimeBombGame({
  students,
  soundOn,
  onPick,
}: {
  students: PublicUser[];
  soundOn: boolean;
  onPick: (s: PublicUser, quip: string) => void;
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

    const totalHops = 18 + Math.floor(Math.random() * 14);
    let hop = 0;
    let current = Math.floor(Math.random() * players.length);

    const nextHop = () => {
      hop += 1;
      current = (current + 1 + Math.floor(Math.random() * Math.max(1, players.length - 1))) % players.length;
      setBombIdx(current);
      playSound("tick", soundOn);

      if (hop >= totalHops) {
        setRunning(false);
        setExplodedIdx(current);
        playSound("boom", soundOn);
        const target = players[current];
        onPick(
          target,
          `💥 BÙM PHÁO GIẤY! Quả bom hẹn giờ dừng đúng trên tay bạn — Mời bạn tỏa sáng!`
        );
      } else {
        const delay = Math.max(75, 220 - hop * 5);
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
          {running ? "Tích tắc... Bom đang truyền!" : "Châm Ngòi Truyền Bom!"}
        </button>
      </div>
    </div>
  );
}

// =========================================================================
// GAME 5: 🥚 ĐẬP TRỨNG VÀNG / HỘP MÙ (GOLDEN EGGS + DIAMOND x2 BONUS!)
// =========================================================================
function GoldenEggsGame({
  students,
  soundOn,
  onPick,
}: {
  students: PublicUser[];
  soundOn: boolean;
  onPick: (s: PublicUser, quip: string, multiplier?: number) => void;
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
    playSound(egg.isDiamond ? "fanfare" : "crack", soundOn);
    onPick(
      egg.student,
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
// MAIN 5-GAME ARCADE SWITCHER
// =========================================================================
export function AttendanceMiniGames({
  eligibleStudents,
  onStudentPicked,
}: AttendanceMiniGamesProps) {
  const [gameMode, setGameMode] = useState<MiniGameId>("duck_catch");
  const [soundOn, setSoundOn] = useState(true);

  const tabs: Array<{ id: MiniGameId; label: string; emoji: string }> = [
    { id: "duck_catch", label: "Bắt Vịt", emoji: "🦆" },
    { id: "wheel", label: "Vòng Quay", emoji: "🎡" },
    { id: "claw_machine", label: "Gắp Thú", emoji: "🕹️" },
    { id: "time_bomb", label: "Truyền Bom", emoji: "💣" },
    { id: "golden_eggs", label: "Đập Trứng Vàng", emoji: "🥚" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setGameMode(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                gameMode === t.id
                  ? "border-[#004389] bg-[#004389] text-white shadow-sm"
                  : "border-slate-200 bg-white text-slate-700 hover:border-[#004389]/40 hover:bg-blue-50"
              }`}
            >
              <span>{t.emoji}</span>
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setSoundOn((v) => !v)}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
          title={soundOn ? "Tắt âm thanh hiệu ứng" : "Bật âm thanh hiệu ứng"}
        >
          {soundOn ? (
            <Volume2 className="h-4 w-4 text-[#004389]" />
          ) : (
            <VolumeX className="h-4 w-4 text-slate-400" />
          )}
          {soundOn ? "Âm thanh: Bật" : "Âm thanh: Tắt"}
        </button>
      </div>

      {eligibleStudents.length === 0 ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center text-sm font-bold text-amber-900">
          <Sparkles className="mx-auto mb-2 h-6 w-6 text-[#C8102E]" />
          Tất cả sinh viên trong lớp đã được gọi tên! Nhấn &quot;Làm mới vòng gọi&quot; để chơi vòng
          mới.
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
          {gameMode === "duck_catch" && (
            <DuckCatchGame
              students={eligibleStudents}
              soundOn={soundOn}
              onPick={(st, q) => onStudentPicked(st, q, 1)}
            />
          )}
          {gameMode === "wheel" && (
            <WheelOfJusticeGame
              students={eligibleStudents}
              soundOn={soundOn}
              onPick={(st, q) => onStudentPicked(st, q, 1)}
            />
          )}
          {gameMode === "claw_machine" && (
            <ClawMachineGame
              students={eligibleStudents}
              soundOn={soundOn}
              onPick={(st, q) => onStudentPicked(st, q, 1)}
            />
          )}
          {gameMode === "time_bomb" && (
            <TimeBombGame
              students={eligibleStudents}
              soundOn={soundOn}
              onPick={(st, q) => onStudentPicked(st, q, 1)}
            />
          )}
          {gameMode === "golden_eggs" && (
            <GoldenEggsGame
              students={eligibleStudents}
              soundOn={soundOn}
              onPick={(st, q, mult) => onStudentPicked(st, q, mult)}
            />
          )}
        </div>
      )}

      {/* Hidden icon reference for tree-shaking clarity */}
      <span className="hidden">
        <Egg />
      </span>
    </div>
  );
}
