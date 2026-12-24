"use client";

import React, { useEffect, useRef, useState } from "react";
import { Play, RotateCcw, Sparkles } from "lucide-react";
import { playGameSound } from "@/lib/game-audio";
import type { PublicUser } from "@/lib/types";

export interface MultiPickGameProps {
  students: PublicUser[];
  pickCount: number; // 1..10
  effectDurationSec: number; // 5..20
  soundOn: boolean;
  onPickMultiple: (
    picked: PublicUser[],
    funnyLine: string,
    bonusMultiplier?: number
  ) => void;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function shortStudentName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 2) return fullName;
  return `${parts[parts.length - 2]} ${parts[parts.length - 1]}`;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  rot: number;
  vrot: number;
}

function spawnConfetti(cx: number, cy: number, count = 90): ConfettiPiece[] {
  const colors = ["#FFD700", "#C8102E", "#004389", "#22C55E", "#38BDF8", "#F97316", "#EC4899"];
  return Array.from({ length: count }, () => {
    const angle = Math.random() * Math.PI * 2;
    const speed = 2.5 + Math.random() * 8;
    return {
      x: cx,
      y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 3.5,
      color: colors[Math.floor(Math.random() * colors.length)],
      size: 5 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.25,
    };
  });
}

function updateAndDrawConfetti(ctx: CanvasRenderingContext2D, pieces: ConfettiPiece[]) {
  for (const p of pieces) {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.16;
    p.vx *= 0.99;
    p.rot += p.vrot;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    ctx.restore();
  }
}

// =========================================================================
// GAME 07 (ƯU TIÊN): 🛸 UFO BẮT NGƯỜI — KHUÔN VIÊN ÁO BLOUSE TRẮNG CTUMP 3D
// =========================================================================
interface CampusStudentActor {
  student: PublicUser;
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  hairColor: string;
  skinTone: string;
  isTarget: boolean;
  liftY: number;
  shout: string;
  shoutTimer: number;
}

const PANIC_SHOUTS = [
  "Chạy lẹ!",
  "Đừng hút em!",
  "Ơ kìa UFO!",
  "Cứu em thầy ơi!",
  "Em thuộc bài rồi!",
  "Áo blouse bay!",
];

export function UfoAbduction3DGame({
  students,
  pickCount,
  effectDurationSec,
  soundOn,
  onPickMultiple,
}: MultiPickGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<"idle" | "running" | "done">("idle");
  const [pickedResult, setPickedResult] = useState<PublicUser[]>([]);

  const animRef = useRef<number>(0);
  const actorsRef = useRef<CampusStudentActor[]>([]);
  const ufoRef = useRef({ x: 480, y: 110, tx: 480, ty: 120, tilt: 0, beamPower: 0 });
  const confettiRef = useRef<ConfettiPiece[]>([]);
  const soundOnRef = useRef(soundOn);
  const onPickRef = useRef(onPickMultiple);
  const phaseRef = useRef(phase);
  soundOnRef.current = soundOn;
  onPickRef.current = onPickMultiple;
  phaseRef.current = phase;
  const runStateRef = useRef<{
    active: boolean;
    startTime: number;
    durationMs: number;
    targets: PublicUser[];
    beamPlayed: boolean;
    finishPlayed: boolean;
    lastWarble: number;
    zoom: number;
  }>({
    active: false,
    startTime: 0,
    durationMs: 8000,
    targets: [],
    beamPlayed: false,
    finishPlayed: false,
    lastWarble: 0,
    zoom: 1,
  });

  // Initialize CTUMP white-blouse students on campus
  useEffect(() => {
    const hairColors = ["#1E293B", "#3B2F2F", "#0F172A", "#451A03", "#27272A"];
    const skinTones = ["#FDE68A", "#FED7AA", "#FCD34D", "#FDBA74"];
    const visiblePool = shuffleArray(students).slice(0, Math.min(56, students.length));
    actorsRef.current = visiblePool.map((st, idx) => ({
      student: st,
      x: 75 + ((idx * 137) % 810),
      y: 235 + ((idx * 73) % 245),
      vx: (Math.random() > 0.5 ? 1 : -1) * (0.6 + Math.random() * 1.1),
      vy: (Math.random() > 0.5 ? 1 : -1) * (0.3 + Math.random() * 0.6),
      phase: Math.random() * Math.PI * 2,
      hairColor: hairColors[idx % hairColors.length],
      skinTone: skinTones[idx % skinTones.length],
      isTarget: false,
      liftY: 0,
      shout: "",
      shoutTimer: 0,
    }));
    confettiRef.current = [];
    runStateRef.current.active = false;
    runStateRef.current.targets = [];
    runStateRef.current.zoom = 1;
    setPhase("idle");
    setPickedResult([]);
  }, [students]);

  const startAbduction = () => {
    if (students.length === 0) return;
    const count = Math.min(Math.max(1, pickCount), Math.min(10, students.length));
    const chosen = shuffleArray(students).slice(0, count);
    const chosenIds = new Set(chosen.map((c) => c.id));

    // Ensure all chosen students are on the courtyard canvas
    const existingIds = new Set(actorsRef.current.map((a) => a.student.id));
    chosen.forEach((st, i) => {
      if (!existingIds.has(st.id)) {
        const replaceIdx = i % Math.max(1, actorsRef.current.length);
        if (actorsRef.current[replaceIdx]) {
          actorsRef.current[replaceIdx].student = st;
        } else {
          actorsRef.current.push({
            student: st,
            x: 240 + i * 60,
            y: 330 + (i % 3) * 40,
            vx: 1.2,
            vy: 0.5,
            phase: i,
            hairColor: "#1E293B",
            skinTone: "#FED7AA",
            isTarget: true,
            liftY: 0,
            shout: "",
            shoutTimer: 0,
          });
        }
      }
    });

    actorsRef.current.forEach((a) => {
      a.isTarget = chosenIds.has(a.student.id);
      a.liftY = 0;
      a.shout = "";
      a.shoutTimer = 0;
      // Give energetic panic speed
      const ang = Math.random() * Math.PI * 2;
      a.vx = Math.cos(ang) * (1.8 + Math.random() * 1.4);
      a.vy = Math.sin(ang) * (0.9 + Math.random() * 0.8);
    });

    confettiRef.current = [];
    runStateRef.current = {
      active: true,
      startTime: performance.now(),
      durationMs: Math.max(5, Math.min(20, effectDurationSec)) * 1000,
      targets: chosen,
      beamPlayed: false,
      finishPlayed: false,
      lastWarble: 0,
      zoom: 1,
    };
    setPhase("running");
    setPickedResult([]);
    playGameSound("ufo_warble", soundOn);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 960;
    const H = 520;
    const stars = Array.from({ length: 58 }, (_, i) => ({
      x: ((i * 193) % W),
      y: ((i * 67) % 155),
      r: 0.8 + (i % 3) * 0.6,
      twinkle: i * 0.7,
    }));

    const drawCampusBackground = (t: number) => {
      // Twilight sci-fi sky over Can Tho University of Medicine and Pharmacy
      const sky = ctx.createLinearGradient(0, 0, 0, 210);
      sky.addColorStop(0, "#04112B");
      sky.addColorStop(0.65, "#0B295E");
      sky.addColorStop(1, "#1D4E89");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, 215);

      // Twinkling stars
      stars.forEach((s) => {
        const alpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 0.002 + s.twinkle));
        ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      });

      // Glowing Moon
      ctx.fillStyle = "#FEF3C7";
      ctx.beginPath();
      ctx.arc(865, 56, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#081C42";
      ctx.beginPath();
      ctx.arc(874, 50, 19, 0, Math.PI * 2);
      ctx.fill();

      // 3D CTUMP Main Building Complex (background skyline)
      // Left Wing
      ctx.fillStyle = "#E2E8F0";
      ctx.fillRect(85, 118, 200, 96);
      ctx.fillStyle = "#004389";
      ctx.fillRect(78, 108, 214, 14);
      // Right Wing
      ctx.fillStyle = "#E2E8F0";
      ctx.fillRect(675, 118, 200, 96);
      ctx.fillStyle = "#004389";
      ctx.fillRect(668, 108, 214, 14);

      // Center Iconic CTUMP Administration Hall (3D extruded facade)
      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(285, 78, 390, 136);
      ctx.fillStyle = "#CBD5E1";
      ctx.fillRect(285, 198, 390, 16);
      // Roof trim in CTUMP Blue + Crimson stripe
      ctx.fillStyle = "#004389";
      ctx.fillRect(272, 62, 416, 20);
      ctx.fillStyle = "#C8102E";
      ctx.fillRect(278, 82, 404, 6);

      // Building Signboard
      ctx.fillStyle = "#004389";
      ctx.fillRect(318, 94, 324, 24);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "800 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("TRƯỜNG ĐẠI HỌC Y DƯỢC CẦN THƠ — CTUMP", 480, 110);

      // Glowing classroom windows
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 8; col++) {
          ctx.fillStyle = (row + col) % 3 === 0 ? "#FDE68A" : "#93C5FD";
          ctx.fillRect(306 + col * 44, 128 + row * 28, 26, 17);
        }
        for (let col = 0; col < 4; col++) {
          ctx.fillStyle = (row + col) % 2 === 0 ? "#BAE6FD" : "#FDE68A";
          ctx.fillRect(102 + col * 44, 132 + row * 28, 24, 16);
          ctx.fillRect(692 + col * 44, 132 + row * 28, 24, 16);
        }
      }

      // Main Entrance Arch + Red Medical Cross Emblem
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(450, 172, 60, 42);
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(480, 148, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#C8102E";
      ctx.fillRect(477, 140, 6, 16);
      ctx.fillRect(472, 145, 16, 6);

      // Lush Green Lawn & Perspective Brick Courtyard
      const ground = ctx.createLinearGradient(0, 212, 0, H);
      ground.addColorStop(0, "#15803D");
      ground.addColorStop(1, "#166534");
      ctx.fillStyle = ground;
      ctx.fillRect(0, 212, W, H - 212);

      // Perspective Central Stone Courtyard Trapezoid
      ctx.fillStyle = "#E2E8F0";
      ctx.beginPath();
      ctx.moveTo(220, 214);
      ctx.lineTo(740, 214);
      ctx.lineTo(930, H);
      ctx.lineTo(30, H);
      ctx.closePath();
      ctx.fill();

      // Subtle Courtyard Grid Lines (3D depth perspective)
      ctx.strokeStyle = "rgba(148,163,184,0.35)";
      ctx.lineWidth = 1;
      for (let i = 1; i <= 7; i++) {
        const y = 214 + (i / 7) * (H - 214);
        ctx.beginPath();
        ctx.moveTo(220 - i * 27, y);
        ctx.lineTo(740 + i * 27, y);
        ctx.stroke();
      }
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.moveTo(480 + i * 75, 214);
        ctx.lineTo(480 + i * 135, H);
        ctx.stroke();
      }

      // Courtyard CTUMP emblem circle on floor
      ctx.save();
      ctx.translate(480, 360);
      ctx.scale(1, 0.42);
      ctx.beginPath();
      ctx.arc(0, 0, 110, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(0,67,137,0.22)";
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 86, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(200,16,46,0.2)";
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();

      // Campus Trees flanking courtyard
      const treeSpots = [
        [45, 238],
        [95, 275],
        [915, 238],
        [865, 275],
      ];
      treeSpots.forEach(([tx, ty]) => {
        ctx.fillStyle = "#78350F";
        ctx.fillRect(tx - 4, ty, 8, 22);
        ctx.fillStyle = "#22C55E";
        ctx.beginPath();
        ctx.arc(tx, ty - 6, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#16A34A";
        ctx.beginPath();
        ctx.arc(tx - 10, ty + 2, 13, 0, Math.PI * 2);
        ctx.arc(tx + 10, ty + 2, 13, 0, Math.PI * 2);
        ctx.fill();
      });
    };

    const drawBlouseStudent = (a: CampusStudentActor, t: number, scaleMult = 1) => {
      const depthScale = (0.72 + ((a.y - 210) / 310) * 0.48) * scaleMult;
      const sx = a.x;
      const sy = a.y - a.liftY;
      const legSwing = Math.sin(t * 0.018 + a.phase) * 5;
      const armWave = a.liftY > 4 ? Math.sin(t * 0.035 + a.phase) * 8 - 8 : Math.cos(t * 0.018 + a.phase) * 4;

      ctx.save();
      // Ground shadow shrinks as student floats upward
      const shadowScale = Math.max(0.2, 1 - a.liftY / 260);
      ctx.fillStyle = "rgba(15, 23, 42, 0.28)";
      ctx.beginPath();
      ctx.ellipse(a.x, a.y + 4, 11 * depthScale * shadowScale, 4.5 * depthScale * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(sx, sy);
      ctx.scale(depthScale, depthScale);

      // Glow aura if being abducted
      if (a.liftY > 2) {
        ctx.fillStyle = "rgba(52, 211, 153, 0.35)";
        ctx.beginPath();
        ctx.arc(0, -18, 26, 0, Math.PI * 2);
        ctx.fill();
      }

      // Legs (dark trousers)
      ctx.strokeStyle = "#1E293B";
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-4, -8);
      ctx.lineTo(-5 + legSwing, 3);
      ctx.moveTo(4, -8);
      ctx.lineTo(5 - legSwing, 3);
      ctx.stroke();

      // Crisp White Medical Blouse Coat (Áo Blouse Trắng CTUMP)
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = "#94A3B8";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-10, -28, 20, 22, 5);
      ctx.fill();
      ctx.stroke();

      // Blue shirt collar V + CTUMP stethoscope loop around neck
      ctx.fillStyle = "#004389";
      ctx.beginPath();
      ctx.moveTo(-4, -28);
      ctx.lineTo(0, -21);
      ctx.lineTo(4, -28);
      ctx.closePath();
      ctx.fill();

      // Red pocket badge
      ctx.fillStyle = "#C8102E";
      ctx.fillRect(3, -22, 4, 3);

      // Arms in white blouse sleeves
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-9, -25);
      ctx.lineTo(-15, -17 + armWave);
      ctx.moveTo(9, -25);
      ctx.lineTo(15, -17 - armWave);
      ctx.stroke();

      // Head + Hair
      ctx.fillStyle = a.skinTone;
      ctx.beginPath();
      ctx.arc(0, -35, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = a.hairColor;
      ctx.beginPath();
      ctx.arc(0, -37, 7.5, Math.PI, Math.PI * 2);
      ctx.fill();

      // Eyes
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(-3, -36, 1.8, 1.8);
      ctx.fillRect(1.5, -36, 1.8, 1.8);

      // Panic comic bubble
      if (a.shoutTimer > 0 && a.shout) {
        ctx.fillStyle = "rgba(255,255,255,0.95)";
        ctx.strokeStyle = "#004389";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(-34, -60, 68, 16, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#C8102E";
        ctx.font = "bold 8.5px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(a.shout, 0, -49);
      }

      // Highlight tag while being lifted
      if (a.liftY > 12) {
        ctx.fillStyle = "#C8102E";
        ctx.beginPath();
        ctx.roundRect(-56, -66, 112, 22, 8);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "800 10px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(shortStudentName(a.student.fullName), 0, -52);
      }

      ctx.restore();
    };

    const drawUfo = (x: number, y: number, tilt: number, beamPower: number, t: number, beamTargetY: number) => {
      // Volumetric Tractor / Scanner Beam Cone
      if (beamPower > 0.05) {
        ctx.save();
        const beamGrad = ctx.createLinearGradient(x, y + 18, x, beamTargetY);
        beamGrad.addColorStop(0, `rgba(52, 211, 153, ${(0.58 * beamPower).toFixed(2)})`);
        beamGrad.addColorStop(0.55, `rgba(34, 211, 238, ${(0.32 * beamPower).toFixed(2)})`);
        beamGrad.addColorStop(1, `rgba(52, 211, 153, ${(0.08 * beamPower).toFixed(2)})`);
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(x - 22, y + 16);
        ctx.lineTo(x + 22, y + 16);
        ctx.lineTo(x + 92 * beamPower + 34, beamTargetY + 24);
        ctx.lineTo(x - 92 * beamPower - 34, beamTargetY + 24);
        ctx.closePath();
        ctx.fill();

        // Rising tractor energy rings
        for (let i = 0; i < 4; i++) {
          const prog = ((t * 0.002 + i * 0.25) % 1);
          const ry = beamTargetY - prog * (beamTargetY - (y + 24));
          const rw = 20 + (1 - prog) * 65 * beamPower;
          ctx.strokeStyle = `rgba(167, 243, 208, ${(0.75 * (1 - prog) * beamPower).toFixed(2)})`;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(x, ry, rw, rw * 0.25, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3D Flying Saucer Body
      ctx.save();
      ctx.translate(x, y + Math.sin(t * 0.005) * 4);
      ctx.rotate(tilt);

      // Lower glowing thruster
      ctx.fillStyle = "#22D3EE";
      ctx.beginPath();
      ctx.ellipse(0, 15, 28, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      // Main Metallic Hull (3D shading)
      const hullGrad = ctx.createLinearGradient(0, -16, 0, 18);
      hullGrad.addColorStop(0, "#E2E8F0");
      hullGrad.addColorStop(0.45, "#94A3B8");
      hullGrad.addColorStop(1, "#334155");
      ctx.fillStyle = hullGrad;
      ctx.beginPath();
      ctx.ellipse(0, 4, 68, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Spinning Neon Lights around the rim
      const lightColors = ["#FACC15", "#38BDF8", "#F43F5E", "#4ADE80", "#A855F7"];
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + t * 0.007;
        const lx = Math.cos(ang) * 52;
        const ly = 5 + Math.sin(ang) * 9;
        if (Math.sin(ang) > -0.3) {
          ctx.fillStyle = lightColors[i % lightColors.length];
          ctx.beginPath();
          ctx.arc(lx, ly, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Glass Dome + Cute Alien Pilot
      const domeGrad = ctx.createRadialGradient(-8, -16, 4, 0, -8, 30);
      domeGrad.addColorStop(0, "rgba(224, 242, 254, 0.92)");
      domeGrad.addColorStop(1, "rgba(56, 189, 248, 0.35)");
      ctx.fillStyle = domeGrad;
      ctx.beginPath();
      ctx.ellipse(0, -5, 30, 22, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      // Green alien head inside dome
      ctx.fillStyle = "#4ADE80";
      ctx.beginPath();
      ctx.arc(0, -11, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0F172A";
      ctx.beginPath();
      ctx.ellipse(-3, -12, 2.2, 3, -0.3, 0, Math.PI * 2);
      ctx.ellipse(3, -12, 2.2, 3, 0.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const render = (now: number) => {
      const rs = runStateRef.current;
      const ufo = ufoRef.current;
      ctx.clearRect(0, 0, W, H);

      let progress = 0;
      if (rs.active) {
        progress = Math.min(1, (now - rs.startTime) / rs.durationMs);
      }

      // Compute primary target anchor for beam lock-on
      const targetActors = actorsRef.current.filter((a) => a.isTarget);
      const primaryTarget = targetActors[0];

      // Update UFO movement & actor motion
      if (rs.active) {
        if (progress < 0.62) {
          // Scanning phase: UFO sweeps dynamically around campus
          const sweepX = 480 + Math.sin(now * 0.0024) * 320;
          const sweepY = 98 + Math.cos(now * 0.0031) * 26;
          ufo.tx = sweepX;
          ufo.ty = sweepY;
          ufo.beamPower = 0.45 + 0.15 * Math.sin(now * 0.01);
          if (now - rs.lastWarble > 1400) {
            rs.lastWarble = now;
            playGameSound("ufo_warble", soundOnRef.current);
          }
        } else if (progress < 0.9) {
          // Lock-on & Tractor Beam Abduction phase!
          if (!rs.beamPlayed) {
            rs.beamPlayed = true;
            playGameSound("ufo_beam", soundOnRef.current);
          }
          const avgX =
            targetActors.length > 0
              ? targetActors.reduce((acc, a) => acc + a.x, 0) / targetActors.length
              : 480;
          ufo.tx = Math.max(140, Math.min(820, avgX));
          ufo.ty = 86;
          ufo.beamPower = 1.0;

          const liftProg = (progress - 0.62) / 0.28;
          targetActors.forEach((ta, idx) => {
            // Pull targets smoothly under UFO beam
            const spreadX = (idx - (targetActors.length - 1) / 2) * Math.min(54, 240 / Math.max(1, targetActors.length));
            ta.x += (ufo.x + spreadX - ta.x) * 0.08;
            ta.y += (370 - ta.y) * 0.06;
            ta.liftY = liftProg * 145;
            ta.shout = "Ááá trúng em rồi!";
            ta.shoutTimer = 30;
          });
        } else {
          // Zoom-in Reveal & Confetti Finale!
          ufo.beamPower = 0.85;
          rs.zoom += (1.16 - rs.zoom) * 0.08;
          if (!rs.finishPlayed) {
            rs.finishPlayed = true;
            rs.active = false;
            confettiRef.current = spawnConfetti(W / 2, H / 2 - 20, 120);
            playGameSound("confetti_boom", soundOnRef.current);
            playGameSound("victory_fanfare", soundOnRef.current);
            setPickedResult(rs.targets);
            setPhase("done");
            const names = rs.targets.map((s) => s.fullName).join(", ");
            onPickRef.current(
              rs.targets,
              rs.targets.length === 1
                ? `🛸 TIA HÚT UFO ĐÃ KHÓA ĐÚNG ${names}! Cả khuôn viên CTUMP đang vỗ tay chào đón bạn!`
                : `🛸 ĐĨA BAY UFO ĐÃ HÚT TRÚNG ${rs.targets.length} SINH VIÊN ÁO BLOUSE TRẮNG (${names})!`
            );
          }
        }
      } else {
        // Gentle idle hover
        ufo.tx = 480 + Math.sin(now * 0.001) * 180;
        ufo.ty = 96 + Math.cos(now * 0.0014) * 10;
        ufo.beamPower = phaseRef.current === "done" ? 0.75 : 0.25;
      }

      const dx = ufo.tx - ufo.x;
      ufo.x += dx * 0.09;
      ufo.y += (ufo.ty - ufo.y) * 0.09;
      ufo.tilt = Math.max(-0.22, Math.min(0.22, dx * 0.0028));

      // Update running white-blouse actors
      actorsRef.current.forEach((a) => {
        if (a.liftY > 0) return;
        const speedMult = rs.active ? 1.55 : 0.65;
        // Flee from UFO spotlight during scanning!
        const distX = a.x - ufo.x;
        const distY = a.y - 340;
        const dist = Math.hypot(distX, distY);
        if (rs.active && progress < 0.62 && dist < 130) {
          a.vx += (distX / (dist + 1)) * 0.35;
          a.vy += (distY / (dist + 1)) * 0.18;
          if (a.shoutTimer <= 0 && Math.random() < 0.04) {
            a.shout = PANIC_SHOUTS[Math.floor(Math.random() * PANIC_SHOUTS.length)];
            a.shoutTimer = 65;
          }
        }
        // Clamp velocity
        const maxV = rs.active ? 3.4 : 1.1;
        const vMag = Math.hypot(a.vx, a.vy);
        if (vMag > maxV) {
          a.vx = (a.vx / vMag) * maxV;
          a.vy = (a.vy / vMag) * maxV;
        }
        a.x += a.vx * speedMult;
        a.y += a.vy * speedMult;
        if (a.x < 55 || a.x > W - 55) {
          a.vx *= -1;
          a.x = Math.max(55, Math.min(W - 55, a.x));
        }
        if (a.y < 232 || a.y > H - 22) {
          a.vy *= -1;
          a.y = Math.max(232, Math.min(H - 22, a.y));
        }
        if (a.shoutTimer > 0) a.shoutTimer -= 1;
      });

      // Apply smooth camera zoom when revealing abducted student
      ctx.save();
      if (rs.zoom > 1.001 && primaryTarget) {
        ctx.translate(W / 2, H / 2);
        ctx.scale(rs.zoom, rs.zoom);
        ctx.translate(-W / 2, -H / 2);
      }

      drawCampusBackground(now);

      // Depth-sort students by Y so nearer students overlap farther ones cleanly (3D perspective)
      const sorted = [...actorsRef.current].sort((a, b) => a.y - b.y);
      sorted.forEach((a) => drawBlouseStudent(a, now));

      // Draw UFO + Tractor Beam over campus
      drawUfo(ufo.x, ufo.y, ufo.tilt, ufo.beamPower, now, 395);

      ctx.restore();

      // Top HUD pill inside canvas
      ctx.fillStyle = "rgba(4, 17, 43, 0.78)";
      ctx.beginPath();
      ctx.roundRect(16, 14, 340, 32, 16);
      ctx.fill();
      ctx.fillStyle = "#38BDF8";
      ctx.font = "800 12px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(
        `🛸 UFO SÂN TRƯỜNG CTUMP · ${students.length} SV áo blouse trắng`,
        30,
        34
      );

      // Countdown progress bar when running
      if (rs.active) {
        const remainSec = Math.max(0, (rs.durationMs - (now - rs.startTime)) / 1000);
        ctx.fillStyle = "rgba(4, 17, 43, 0.84)";
        ctx.beginPath();
        ctx.roundRect(W - 210, 14, 194, 32, 16);
        ctx.fill();
        ctx.fillStyle = progress >= 0.62 ? "#4ADE80" : "#FACC15";
        ctx.font = "800 12px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(
          progress >= 0.62
            ? "⚡ ĐANG HÚT SINH VIÊN!"
            : `🔍 Đang quét... ${remainSec.toFixed(1)}s`,
          W - 113,
          34
        );
      }

      // Spotlight Zoom Card Overlay when done!
      if (phaseRef.current === "done" && rs.targets.length > 0) {
        ctx.fillStyle = "rgba(4, 17, 43, 0.66)";
        ctx.fillRect(0, 0, W, H);

        const cardW = Math.min(760, W - 80);
        const cardH = rs.targets.length === 1 ? 220 : Math.min(370, 140 + Math.ceil(rs.targets.length / 2) * 52);
        const cx = (W - cardW) / 2;
        const cy = (H - cardH) / 2;

        ctx.fillStyle = "#FFFFFF";
        ctx.strokeStyle = "#38BDF8";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(cx, cy, cardW, cardH, 24);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#C8102E";
        ctx.font = "900 15px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(
          `🛸 UFO ĐÃ HÚT TRÚNG ${rs.targets.length} SINH VIÊN — XIN MỜI BẠN TRẢ LỜI!`,
          W / 2,
          cy + 38
        );

        if (rs.targets.length === 1) {
          const st = rs.targets[0];
          ctx.fillStyle = "#004389";
          ctx.font = "900 38px system-ui, sans-serif";
          ctx.fillText(st.fullName, W / 2, cy + 112);
          ctx.fillStyle = "#C8102E";
          ctx.font = "800 22px monospace";
          ctx.fillText(`MSSV: ${st.studentCode}  ·  Lớp ${st.className}`, W / 2, cy + 158);
          ctx.fillStyle = "#475569";
          ctx.font = "700 13px system-ui, sans-serif";
          ctx.fillText("🩺 Thượng tôn pháp luật – Vững vàng y đức", W / 2, cy + 194);
        } else {
          rs.targets.forEach((st, i) => {
            const col = i % 2;
            const row = Math.floor(i / 2);
            const bx = cx + 26 + col * ((cardW - 64) / 2 + 12);
            const by = cy + 62 + row * 48;
            const bw = (cardW - 64) / 2;
            ctx.fillStyle = "#F1F5F9";
            ctx.beginPath();
            ctx.roundRect(bx, by, bw, 40, 12);
            ctx.fill();
            ctx.fillStyle = "#004389";
            ctx.font = "800 15px system-ui, sans-serif";
            ctx.textAlign = "left";
            ctx.fillText(`${i + 1}. ${st.fullName}`, bx + 14, by + 20);
            ctx.fillStyle = "#C8102E";
            ctx.font = "700 11px monospace";
            ctx.fillText(`${st.studentCode} · ${st.className}`, bx + 14, by + 34);
          });
        }
      }

      if (confettiRef.current.length > 0) {
        updateAndDrawConfetti(ctx, confettiRef.current);
      }

      animRef.current = requestAnimationFrame(render);
    };

    animRef.current = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animRef.current);
  }, [students.length]);

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-2xl border-2 border-[#004389] bg-[#04112B] shadow-lg">
        <canvas
          ref={canvasRef}
          width={960}
          height={520}
          className="h-auto w-full block"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-600">
          🛸 <strong>UFO Bắt Người 3D (Đặc sản CTUMP):</strong> Đàn sinh viên áo blouse trắng chạy tán loạn trên sân trường, UFO quét tia sáng trong{" "}
          <strong>{effectDurationSec} giây</strong> rồi hút ngẫu nhiên{" "}
          <strong className="text-[#C8102E]">{pickCount} sinh viên</strong>!
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={phase === "running" || students.length === 0}
            onClick={startAbduction}
            className="btn-crimson px-5 py-2.5 text-sm shadow-md"
          >
            {phase === "done" ? <RotateCcw className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {phase === "running"
              ? "UFO đang quét khuôn viên CTUMP..."
              : phase === "done"
                ? `Phóng UFO đợt mới (${pickCount} SV)`
                : `Phóng UFO Bắt ${pickCount} Sinh Viên!`}
          </button>
        </div>
      </div>

      {pickedResult.length > 0 && (
        <div className="rounded-xl bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800">
          <Sparkles className="mr-1 inline h-3.5 w-3.5 text-[#C8102E]" />
          Đã bắt được {pickedResult.length} sinh viên — Kéo xuống khung chấm điểm cộng chuyên cần bên dưới!
        </div>
      )}
    </div>
  );
}

// =========================================================================
// GAME 06: 🏇 ĐUA NGỰA 3D — CTUMP DERBY (CAMERA BÁM ĐUỔI + SLOW-MO CÁN ĐÍCH)
// =========================================================================
interface RaceHorse {
  student: PublicUser;
  lane: number;
  x: number; // 0..FINISH_X
  color: string;
  silkColor: string;
  stridePhase: number;
  baseSpeed: number;
  wobbleFreq: number;
  wobbleAmp: number;
  surgeAt: number; // 0..1 race progress where dramatic overtake happens
  surgeBoost: number;
  finishedRank: number | null;
}

interface DustPuff {
  x: number;
  y: number;
  r: number;
  alpha: number;
}

export function HorseRace3DGame({
  students,
  pickCount,
  effectDurationSec,
  soundOn,
  onPickMultiple,
}: MultiPickGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<"idle" | "running" | "done">("idle");
  const animRef = useRef<number>(0);
  const horsesRef = useRef<RaceHorse[]>([]);
  const dustRef = useRef<DustPuff[]>([]);
  const confettiRef = useRef<ConfettiPiece[]>([]);
  const soundOnRef = useRef(soundOn);
  const onPickRef = useRef(onPickMultiple);
  const phaseRef = useRef(phase);
  const pickCountRef = useRef(pickCount);
  soundOnRef.current = soundOn;
  onPickRef.current = onPickMultiple;
  phaseRef.current = phase;
  pickCountRef.current = pickCount;
  const raceRef = useRef({
    active: false,
    camX: 0,
    finishX: 2100,
    startTime: 0,
    durationMs: 8000,
    slowMo: false,
    lastGallop: 0,
    finishOrder: [] as PublicUser[],
    doneTriggered: false,
  });

  const buildHorses = () => {
    const laneCount = Math.min(students.length, Math.max(8, Math.min(12, pickCount + 4)));
    const pool = shuffleArray(students).slice(0, laneCount);
    const horseCoats = ["#78350F", "#92400E", "#451A03", "#B45309", "#1E293B", "#57534E", "#854D0E", "#7C2D12"];
    const silkColors = ["#C8102E", "#004389", "#16A34A", "#D97706", "#7C3AED", "#0284C7", "#DB2777", "#EA580C", "#0D9488", "#4F46E5", "#DC2626", "#2563EB"];

    horsesRef.current = pool.map((st, idx) => ({
      student: st,
      lane: idx,
      x: 80,
      color: horseCoats[idx % horseCoats.length],
      silkColor: silkColors[idx % silkColors.length],
      stridePhase: Math.random() * Math.PI * 2,
      baseSpeed: 0.92 + Math.random() * 0.16,
      wobbleFreq: 1.5 + Math.random() * 2.5,
      wobbleAmp: 0.25 + Math.random() * 0.3,
      surgeAt: 0.45 + Math.random() * 0.4,
      surgeBoost: Math.random() * 0.48,
      finishedRank: null,
    }));
  };

  useEffect(() => {
    buildHorses();
    confettiRef.current = [];
    dustRef.current = [];
    raceRef.current.active = false;
    raceRef.current.camX = 0;
    setPhase("idle");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [students, pickCount]);

  const startRace = () => {
    if (students.length === 0) return;
    buildHorses();
    dustRef.current = [];
    confettiRef.current = [];
    const durMs = Math.max(5, Math.min(20, effectDurationSec)) * 1000;
    raceRef.current = {
      active: true,
      camX: 0,
      finishX: 2100,
      startTime: performance.now(),
      durationMs: durMs,
      slowMo: false,
      lastGallop: 0,
      finishOrder: [],
      doneTriggered: false,
    };
    setPhase("running");
    playGameSound("race_horn", soundOn);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const W = 960;
    const H = 520;
    let lastNow = performance.now();

    const drawHorse = (h: RaceHorse, screenX: number, y: number, now: number, running: boolean) => {
      const bob = running ? Math.sin(now * 0.022 + h.stridePhase) * 3.5 : 0;
      const leg = running ? Math.sin(now * 0.028 + h.stridePhase) * 10 : 0;

      ctx.save();
      ctx.translate(screenX, y + bob);

      // Shadow
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.beginPath();
      ctx.ellipse(0, 14 - bob, 20, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tail
      ctx.strokeStyle = "#1E293B";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-18, -3);
      ctx.quadraticCurveTo(-28, -6 + bob, -31, 4);
      ctx.stroke();

      // Legs
      ctx.strokeStyle = h.color;
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-11, 2);
      ctx.lineTo(-14 - leg * 0.8, 14);
      ctx.moveTo(-5, 2);
      ctx.lineTo(-2 + leg * 0.6, 14);
      ctx.moveTo(8, 2);
      ctx.lineTo(14 + leg, 14);
      ctx.moveTo(12, 2);
      ctx.lineTo(7 - leg * 0.7, 14);
      ctx.stroke();

      // Horse body
      ctx.fillStyle = h.color;
      ctx.beginPath();
      ctx.ellipse(0, -1, 19, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      // Neck & head
      ctx.beginPath();
      ctx.moveTo(12, -5);
      ctx.lineTo(22, -16);
      ctx.lineTo(29, -12);
      ctx.lineTo(25, -7);
      ctx.lineTo(16, 2);
      ctx.closePath();
      ctx.fill();

      // Jockey in colorful racing silk
      ctx.fillStyle = h.silkColor;
      ctx.beginPath();
      ctx.roundRect(-6, -16, 12, 11, 4);
      ctx.fill();
      ctx.fillStyle = "#FDE68A";
      ctx.beginPath();
      ctx.arc(2, -20, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = h.silkColor;
      ctx.beginPath();
      ctx.arc(2, -22, 4.8, Math.PI, Math.PI * 2);
      ctx.fill();

      // Student Nameplate Tag floating cleanly beside horse
      const label = `${shortStudentName(h.student.fullName)}`;
      ctx.font = "800 11px system-ui, sans-serif";
      const tw = ctx.measureText(label).width + 14;
      ctx.fillStyle = h.finishedRank === 1 ? "#C8102E" : "rgba(255,255,255,0.94)";
      ctx.strokeStyle = h.silkColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-tw - 24, -14, tw, 20, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = h.finishedRank === 1 ? "#FFFFFF" : "#004389";
      ctx.textAlign = "right";
      ctx.fillText(label, -31, 0);

      ctx.restore();
    };

    const render = (now: number) => {
      const dtSec = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      const rr = raceRef.current;
      const horses = horsesRef.current;

      ctx.clearRect(0, 0, W, H);

      // Update race physics
      if (rr.active && horses.length > 0) {
        const leaderX = Math.max(...horses.map((h) => h.x));
        const trackRatio = leaderX / rr.finishX;
        rr.slowMo = trackRatio >= 0.9 && trackRatio < 1.03;
        const timeScale = rr.slowMo ? 0.28 : 1.0;

        // Target speed calibrated to finish close to effectDurationSec
        const basePixelsPerSec = (rr.finishX - 80) / (rr.durationMs / 1000);
        const elapsedRatio = Math.min(1.4, (now - rr.startTime) / rr.durationMs);

        if (now - rr.lastGallop > (rr.slowMo ? 520 : 280)) {
          rr.lastGallop = now;
          playGameSound("horse_gallop", soundOnRef.current);
        }

        horses.forEach((h) => {
          const wave = Math.sin(elapsedRatio * Math.PI * 2 * h.wobbleFreq + h.stridePhase) * h.wobbleAmp;
          const surge =
            Math.abs(elapsedRatio - h.surgeAt) < 0.18
              ? h.surgeBoost * (1 - Math.abs(elapsedRatio - h.surgeAt) / 0.18)
              : 0;
          const speed = basePixelsPerSec * (h.baseSpeed + wave + surge) * timeScale;
          h.x += Math.max(40 * timeScale, speed) * dtSec;

          // Emit hoof dust clouds
          if (Math.random() < (rr.slowMo ? 0.18 : 0.45)) {
            const laneTop = 122;
            const laneH = (H - laneTop - 22) / Math.max(1, horses.length);
            dustRef.current.push({
              x: h.x - 16,
              y: laneTop + h.lane * laneH + laneH * 0.55 + 8,
              r: 4 + Math.random() * 6,
              alpha: 0.65,
            });
          }

          if (h.x >= rr.finishX && h.finishedRank === null) {
            rr.finishOrder.push(h.student);
            h.finishedRank = rr.finishOrder.length;
          }
        });

        // Smooth chasing camera tracking the leader!
        const desiredCam = Math.max(0, Math.min(rr.finishX - W + 210, leaderX - W * 0.68));
        rr.camX += (desiredCam - rr.camX) * 0.12;

        const targetPickCount = Math.min(Math.max(1, pickCountRef.current), horses.length);
        if (rr.finishOrder.length >= targetPickCount && !rr.doneTriggered) {
          rr.doneTriggered = true;
          rr.active = false;
          const winners = rr.finishOrder.slice(0, targetPickCount);
          confettiRef.current = spawnConfetti(W / 2, H / 2 - 40, 120);
          playGameSound("confetti_boom", soundOnRef.current);
          playGameSound("victory_fanfare", soundOnRef.current);
          setPhase("done");
          const names = winners.map((s) => s.fullName).join(", ");
          onPickRef.current(
            winners,
            winners.length === 1
              ? `🏇 VỀ ĐÍCH NGOẠN MỤC! Chú ngựa của ${names} bứt phá cán đích hạng #1!`
              : `🏇 CÁN ĐÍCH RỰC RỠ! Top ${winners.length} tay đua về đích đầu tiên: ${names}!`
          );
        }
      }

      // Draw Sky & Grandstand
      const sky = ctx.createLinearGradient(0, 0, 0, 108);
      sky.addColorStop(0, "#0284C7");
      sky.addColorStop(1, "#BAE6FD");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, 112);

      // Parallax stadium stands
      const standOffset = -(rr.camX * 0.35) % 160;
      ctx.fillStyle = "#1E3A8A";
      ctx.fillRect(0, 46, W, 64);
      ctx.fillStyle = "#C8102E";
      ctx.fillRect(0, 40, W, 10);
      for (let x = standOffset; x < W + 160; x += 160) {
        ctx.fillStyle = "rgba(255,255,255,0.12)";
        ctx.fillRect(x, 52, 120, 52);
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "800 11px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("CTUMP DERBY", x + 60, 74);
      }

      // White track upper rail
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 108, W, 10);

      // Mowed Green Turf Lanes
      const laneTop = 120;
      const trackHeight = H - laneTop - 20;
      const laneH = trackHeight / Math.max(1, horses.length);
      for (let i = 0; i < horses.length; i++) {
        ctx.fillStyle = i % 2 === 0 ? "#16A34A" : "#15803D";
        ctx.fillRect(0, laneTop + i * laneH, W, laneH);
        ctx.strokeStyle = "rgba(255,255,255,0.28)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, laneTop + i * laneH);
        ctx.lineTo(W, laneTop + i * laneH);
        ctx.stroke();
      }

      // Distance Markers (25%, 50%, 75%)
      [0.25, 0.5, 0.75].forEach((m) => {
        const mx = rr.finishX * m - rr.camX;
        if (mx > -40 && mx < W + 40) {
          ctx.strokeStyle = "rgba(255,255,255,0.35)";
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(mx, laneTop);
          ctx.lineTo(mx, H - 20);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = "rgba(255,255,255,0.85)";
          ctx.font = "800 11px system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(`${Math.round(m * 100)}%`, mx, laneTop + 14);
        }
      });

      // Checkered Finish Line
      const finScreenX = rr.finishX - rr.camX;
      if (finScreenX > -30 && finScreenX < W + 40) {
        const sq = 14;
        for (let r = 0; r < Math.ceil(trackHeight / sq); r++) {
          for (let c = 0; c < 2; c++) {
            ctx.fillStyle = (r + c) % 2 === 0 ? "#FFFFFF" : "#0F172A";
            ctx.fillRect(finScreenX + c * sq, laneTop + r * sq, sq, sq);
          }
        }
        ctx.fillStyle = "#C8102E";
        ctx.fillRect(finScreenX - 18, laneTop - 26, 64, 22);
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "900 11px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("ĐÍCH 🏁", finScreenX + 14, laneTop - 11);
      }

      // Bottom white rail
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, H - 20, W, 8);
      ctx.fillStyle = "#14532D";
      ctx.fillRect(0, H - 12, W, 12);

      // Update & draw dust clouds
      dustRef.current = dustRef.current.filter((d) => d.alpha > 0.03);
      dustRef.current.forEach((d) => {
        d.r += 0.25;
        d.alpha *= 0.93;
        ctx.fillStyle = `rgba(254, 243, 199, ${d.alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(d.x - rr.camX, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      });

      // Draw all competing horses
      horses.forEach((h) => {
        const hy = laneTop + h.lane * laneH + laneH * 0.56;
        drawHorse(h, h.x - rr.camX, hy, now, rr.active);
      });

      // Slow-motion photo finish indicator
      if (rr.active && rr.slowMo) {
        ctx.fillStyle = "rgba(200, 16, 46, 0.92)";
        ctx.beginPath();
        ctx.roundRect(W / 2 - 155, 14, 310, 32, 16);
        ctx.fill();
        ctx.fillStyle = "#FEF08A";
        ctx.font = "900 13px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("📸 QUAY CHẬM CÁN ĐÍCH (SLOW-MO)!", W / 2, 35);
      }

      // Winner Overlay
      if (phaseRef.current === "done" && rr.finishOrder.length > 0) {
        const winners = rr.finishOrder.slice(0, Math.min(pickCountRef.current, rr.finishOrder.length));
        ctx.fillStyle = "rgba(15, 23, 42, 0.58)";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#FFFFFF";
        ctx.strokeStyle = "#F59E0B";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(W / 2 - 330, H / 2 - 120, 660, 240, 22);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#C8102E";
        ctx.font = "900 16px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("🏆 QUÁN QUÂN ĐƯỜNG ĐUA — XIN MỜI TRẢ LỜI!", W / 2, H / 2 - 78);

        if (winners.length === 1) {
          ctx.fillStyle = "#004389";
          ctx.font = "900 36px system-ui, sans-serif";
          ctx.fillText(winners[0].fullName, W / 2, H / 2 - 12);
          ctx.fillStyle = "#C8102E";
          ctx.font = "800 20px monospace";
          ctx.fillText(`MSSV: ${winners[0].studentCode} · ${winners[0].className}`, W / 2, H / 2 + 34);
        } else {
          winners.slice(0, 10).forEach((w, i) => {
            const col = i % 2;
            const row = Math.floor(i / 2);
            ctx.fillStyle = "#004389";
            ctx.font = "800 15px system-ui, sans-serif";
            ctx.textAlign = "left";
            ctx.fillText(`#${i + 1} ${w.fullName} (${w.studentCode})`, W / 2 - 295 + col * 305, H / 2 - 36 + row * 32);
          });
        }
      }

      if (confettiRef.current.length > 0) {
        updateAndDrawConfetti(ctx, confettiRef.current);
      }

      animRef.current = requestAnimationFrame(render);
    };

    animRef.current = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animRef.current);
  }, []);

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-2xl border-2 border-[#004389] bg-sky-100 shadow-lg">
        <canvas ref={canvasRef} width={960} height={520} className="block h-auto w-full" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-600">
          🏇 <strong>Đua Ngựa 3D:</strong> Các chiến mã mang tên sinh viên bứt tốc vượt nhau ngẫu nhiên,
          camera bám đuổi, quay chậm slow-motion khi cán đích &amp; chọn top{" "}
          <strong className="text-[#C8102E]">{pickCount} sinh viên</strong> về đích đầu tiên!
        </p>
        <button
          type="button"
          disabled={phase === "running" || students.length === 0}
          onClick={startRace}
          className="btn-crimson px-5 py-2.5 text-sm shadow-md"
        >
          {phase === "done" ? <RotateCcw className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {phase === "running"
            ? "Đang đua kịch tính..."
            : phase === "done"
              ? "Xuất phát chặng đua mới!"
              : "🎺 Xuất Phát Đường Đua!"}
        </button>
      </div>
    </div>
  );
}

// =========================================================================
// GAME 08: 🦈 CÁ MẬP SĂN MỒI 3D — ĐẠI DƯƠNG & BONG BÓNG TRẢ LỜI
// =========================================================================
interface OceanFish {
  student: PublicUser;
  x: number;
  y: number;
  vx: number;
  vy: number;
  bodyColor: string;
  finColor: string;
  tailPhase: number;
  isTarget: boolean;
  caught: boolean;
}

interface OceanBubble {
  x: number;
  y: number;
  r: number;
  vy: number;
}

export function SharkChase3DGame({
  students,
  pickCount,
  effectDurationSec,
  soundOn,
  onPickMultiple,
}: MultiPickGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<"idle" | "running" | "done">("idle");
  const animRef = useRef<number>(0);
  const fishRef = useRef<OceanFish[]>([]);
  const bubblesRef = useRef<OceanBubble[]>([]);
  const sharkRef = useRef({ x: -160, y: 260, vx: 0, vy: 0, angle: 0, visible: false });
  const soundOnRef = useRef(soundOn);
  const onPickRef = useRef(onPickMultiple);
  const phaseRef = useRef(phase);
  soundOnRef.current = soundOn;
  onPickRef.current = onPickMultiple;
  phaseRef.current = phase;
  const chaseRef = useRef({
    active: false,
    startTime: 0,
    durationMs: 8000,
    targets: [] as PublicUser[],
    lastPulse: 0,
    finished: false,
  });

  useEffect(() => {
    const palettes = [
      ["#FB923C", "#EA580C"],
      ["#38BDF8", "#0284C7"],
      ["#FACC15", "#CA8A04"],
      ["#F472B6", "#DB2777"],
      ["#4ADE80", "#16A34A"],
      ["#A78BFA", "#7C3AED"],
      ["#F87171", "#DC2626"],
    ];
    const pool = shuffleArray(students).slice(0, Math.min(28, students.length));
    fishRef.current = pool.map((st, idx) => {
      const [body, fin] = palettes[idx % palettes.length];
      return {
        student: st,
        x: 90 + ((idx * 151) % 780),
        y: 95 + ((idx * 89) % 330),
        vx: (Math.random() > 0.5 ? 1 : -1) * (0.9 + Math.random() * 1.1),
        vy: (Math.random() - 0.5) * 0.7,
        bodyColor: body,
        finColor: fin,
        tailPhase: Math.random() * Math.PI * 2,
        isTarget: false,
        caught: false,
      };
    });
    bubblesRef.current = Array.from({ length: 34 }, () => ({
      x: Math.random() * 960,
      y: Math.random() * 520,
      r: 2 + Math.random() * 6,
      vy: 0.4 + Math.random() * 1.1,
    }));
    sharkRef.current = { x: -160, y: 260, vx: 0, vy: 0, angle: 0, visible: false };
    chaseRef.current.active = false;
    setPhase("idle");
  }, [students]);

  const startHunt = () => {
    if (students.length === 0) return;
    const count = Math.min(Math.max(1, pickCount), Math.min(10, students.length));
    const chosen = shuffleArray(students).slice(0, count);
    const chosenIds = new Set(chosen.map((c) => c.id));

    // Ensure chosen students exist in the school of fish
    const existingIds = new Set(fishRef.current.map((f) => f.student.id));
    chosen.forEach((st, i) => {
      if (!existingIds.has(st.id) && fishRef.current[i % fishRef.current.length]) {
        fishRef.current[i % fishRef.current.length].student = st;
      }
    });

    fishRef.current.forEach((f) => {
      f.isTarget = chosenIds.has(f.student.id);
      f.caught = false;
    });

    sharkRef.current = { x: -120, y: 250, vx: 4, vy: 0, angle: 0, visible: true };
    chaseRef.current = {
      active: true,
      startTime: performance.now(),
      durationMs: Math.max(5, Math.min(20, effectDurationSec)) * 1000,
      targets: chosen,
      lastPulse: 0,
      finished: false,
    };
    setPhase("running");
    playGameSound("shark_pulse", soundOn);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const W = 960;
    const H = 520;

    const drawFish = (f: OceanFish, now: number) => {
      const wag = Math.sin(now * 0.018 + f.tailPhase) * 5;
      const facingLeft = f.vx < 0;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.scale(facingLeft ? -1 : 1, 1);

      // Tail fin
      ctx.fillStyle = f.finColor;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(-27, -10 + wag);
      ctx.lineTo(-27, 10 + wag);
      ctx.closePath();
      ctx.fill();

      // Fish body
      ctx.fillStyle = f.bodyColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, 18, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      // Top fin
      ctx.fillStyle = f.finColor;
      ctx.beginPath();
      ctx.moveTo(-5, -10);
      ctx.lineTo(3, -17);
      ctx.lineTo(8, -9);
      ctx.closePath();
      ctx.fill();

      // Eye
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(9, -3, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0F172A";
      ctx.beginPath();
      ctx.arc(10, -3, 1.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Floating Nameplate above fish
      const tag = shortStudentName(f.student.fullName);
      ctx.font = "800 10px system-ui, sans-serif";
      const tw = ctx.measureText(tag).width + 10;
      ctx.fillStyle = "rgba(15, 23, 42, 0.62)";
      ctx.beginPath();
      ctx.roundRect(f.x - tw / 2, f.y - 29, tw, 15, 6);
      ctx.fill();
      ctx.fillStyle = "#F8FAFC";
      ctx.textAlign = "center";
      ctx.fillText(tag, f.x, f.y - 18);
    };

    const drawShark = (x: number, y: number, angle: number, now: number) => {
      const wag = Math.sin(now * 0.015) * 9;
      ctx.save();
      ctx.translate(x, y);
      const flipY = Math.cos(angle) < 0 ? -1 : 1;
      ctx.rotate(angle);
      ctx.scale(1, flipY);

      // Tail fin
      ctx.fillStyle = "#475569";
      ctx.beginPath();
      ctx.moveTo(-56, 0);
      ctx.lineTo(-92, -26 + wag);
      ctx.lineTo(-78, 0);
      ctx.lineTo(-90, 22 + wag);
      ctx.closePath();
      ctx.fill();

      // Dorsal fin
      ctx.fillStyle = "#334155";
      ctx.beginPath();
      ctx.moveTo(-12, -22);
      ctx.lineTo(8, -50);
      ctx.lineTo(20, -18);
      ctx.closePath();
      ctx.fill();

      // Main shark body
      const bodyGrad = ctx.createLinearGradient(0, -24, 0, 24);
      bodyGrad.addColorStop(0, "#334155");
      bodyGrad.addColorStop(0.55, "#64748B");
      bodyGrad.addColorStop(0.65, "#E2E8F0");
      bodyGrad.addColorStop(1, "#F8FAFC");
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, 62, 23, 0, 0, Math.PI * 2);
      ctx.fill();

      // Jaw & white teeth
      ctx.fillStyle = "#991B1B";
      ctx.beginPath();
      ctx.ellipse(34, 8, 16, 7, 0.15, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(22 + i * 5, 8);
        ctx.lineTo(24.5 + i * 5, 13);
        ctx.lineTo(27 + i * 5, 8);
        ctx.fill();
      }

      // Gills
      ctx.strokeStyle = "#1E293B";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(10 + i * 5, -5);
        ctx.lineTo(8 + i * 5, 7);
        ctx.stroke();
      }

      // Fierce eye
      ctx.fillStyle = "#0F172A";
      ctx.beginPath();
      ctx.arc(38, -7, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(39, -8, 1.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const render = (now: number) => {
      const ch = chaseRef.current;
      const shark = sharkRef.current;
      ctx.clearRect(0, 0, W, H);

      // Deep Ocean Gradient
      const ocean = ctx.createLinearGradient(0, 0, 0, H);
      ocean.addColorStop(0, "#0284C7");
      ocean.addColorStop(0.45, "#0369A1");
      ocean.addColorStop(1, "#0C2D48");
      ctx.fillStyle = ocean;
      ctx.fillRect(0, 0, W, H);

      // Volumetric Underwater Sunbeams
      for (let i = 0; i < 5; i++) {
        const bx = 90 + i * 200 + Math.sin(now * 0.001 + i) * 28;
        const grad = ctx.createLinearGradient(bx, 0, bx + 60, H * 0.85);
        grad.addColorStop(0, "rgba(186, 230, 253, 0.22)");
        grad.addColorStop(1, "rgba(186, 230, 253, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx + 75, 0);
        ctx.lineTo(bx + 165, H * 0.88);
        ctx.lineTo(bx + 25, H * 0.88);
        ctx.closePath();
        ctx.fill();
      }

      // Sandy Seabed & Swaying Seaweed
      ctx.fillStyle = "#0F3D5E";
      ctx.beginPath();
      ctx.moveTo(0, H);
      ctx.lineTo(0, H - 48);
      ctx.quadraticCurveTo(260, H - 72, 500, H - 45);
      ctx.quadraticCurveTo(750, H - 22, W, H - 56);
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();

      for (let i = 0; i < 11; i++) {
        const sx = 45 + i * 92;
        const sway = Math.sin(now * 0.002 + i) * 14;
        ctx.strokeStyle = i % 2 === 0 ? "#10B981" : "#14B8A6";
        ctx.lineWidth = 6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(sx, H - 30);
        ctx.quadraticCurveTo(sx + sway, H - 75, sx + sway * 1.4, H - 115);
        ctx.stroke();
      }

      // Rising ambient bubbles
      bubblesRef.current.forEach((b) => {
        b.y -= b.vy;
        b.x += Math.sin(now * 0.003 + b.y * 0.04) * 0.35;
        if (b.y < -10) {
          b.y = H + 10;
          b.x = Math.random() * W;
        }
        ctx.strokeStyle = "rgba(224, 242, 254, 0.55)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.stroke();
      });

      // Update Shark & Fish AI
      if (ch.active) {
        const progress = Math.min(1, (now - ch.startTime) / ch.durationMs);
        const pulseInterval = Math.max(420, 1200 - progress * 750);
        if (now - ch.lastPulse > pulseInterval) {
          ch.lastPulse = now;
          playGameSound("shark_pulse", soundOnRef.current);
        }

        const primaryFish = fishRef.current.find((f) => f.isTarget) || fishRef.current[0];
        let destX = 480 + Math.cos(now * 0.0021) * 320;
        let destY = 250 + Math.sin(now * 0.0029) * 140;
        if (progress > 0.65 && primaryFish) {
          destX = primaryFish.x;
          destY = primaryFish.y;
        }

        const dx = destX - shark.x;
        const dy = destY - shark.y;
        const dist = Math.hypot(dx, dy) + 0.001;
        const sharkSpeed = progress > 0.65 ? 7.2 : 4.6;
        shark.vx += ((dx / dist) * sharkSpeed - shark.vx) * 0.09;
        shark.vy += ((dy / dist) * sharkSpeed - shark.vy) * 0.09;
        shark.x += shark.vx;
        shark.y += shark.vy;
        shark.angle = Math.atan2(shark.vy, shark.vx);

        if (progress >= 1 && !ch.finished) {
          ch.finished = true;
          ch.active = false;
          playGameSound("bubble_pop", soundOnRef.current);
          playGameSound("victory_fanfare", soundOnRef.current);
          setPhase("done");
          const names = ch.targets.map((s) => s.fullName).join(", ");
          onPickRef.current(
            ch.targets,
            ch.targets.length === 1
              ? `🦈 BONG BÓNG ĐẠI DƯƠNG! Cá mập đã chọn trúng ${names} — Xin mời bạn trả lời!`
              : `🦈 CÁ MẬP SĂN MỒI ĐÃ CHỌN TRÚNG ${ch.targets.length} CHÚ CÁ (${names})!`
          );
        }
      }

      // Fish scatter away from shark
      fishRef.current.forEach((f) => {
        if (shark.visible && ch.active) {
          const dx = f.x - shark.x;
          const dy = f.y - shark.y;
          const d = Math.hypot(dx, dy);
          if (d < 170) {
            f.vx += (dx / (d + 1)) * 0.55;
            f.vy += (dy / (d + 1)) * 0.45;
          }
        }
        const maxSpeed = ch.active ? 4.2 : 1.5;
        const mag = Math.hypot(f.vx, f.vy);
        if (mag > maxSpeed) {
          f.vx = (f.vx / mag) * maxSpeed;
          f.vy = (f.vy / mag) * maxSpeed;
        }
        f.x += f.vx;
        f.y += f.vy;
        if (f.x < 45 || f.x > W - 45) {
          f.vx *= -1;
          f.x = Math.max(45, Math.min(W - 45, f.x));
        }
        if (f.y < 60 || f.y > H - 85) {
          f.vy *= -1;
          f.y = Math.max(60, Math.min(H - 85, f.y));
        }
        drawFish(f, now);
      });

      if (shark.visible) {
        drawShark(shark.x, shark.y, shark.angle, now);
      }

      // Giant Iridescent Bubble Reveal when done!
      if (phaseRef.current === "done" && ch.targets.length > 0) {
        ctx.fillStyle = "rgba(12, 45, 72, 0.52)";
        ctx.fillRect(0, 0, W, H);

        // Giant glowing bubble
        const bubbleR = ch.targets.length === 1 ? 185 : 215;
        const bx = W / 2;
        const by = H / 2 + Math.sin(now * 0.004) * 6;
        const bGrad = ctx.createRadialGradient(bx - 55, by - 55, 25, bx, by, bubbleR);
        bGrad.addColorStop(0, "rgba(255, 255, 255, 0.94)");
        bGrad.addColorStop(0.7, "rgba(186, 230, 253, 0.88)");
        bGrad.addColorStop(1, "rgba(56, 189, 248, 0.95)");
        ctx.fillStyle = bGrad;
        ctx.beginPath();
        ctx.arc(bx, by, bubbleR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 5;
        ctx.stroke();

        // Glossy specular crescent on bubble
        ctx.fillStyle = "rgba(255,255,255,0.65)";
        ctx.beginPath();
        ctx.ellipse(bx - 70, by - 80, 42, 18, -0.6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#C8102E";
        ctx.font = "900 17px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("🫧 XIN MỜI BẠN TRẢ LỜI!", bx, by - (ch.targets.length === 1 ? 45 : 118));

        if (ch.targets.length === 1) {
          const st = ch.targets[0];
          ctx.fillStyle = "#004389";
          ctx.font = "900 32px system-ui, sans-serif";
          ctx.fillText(st.fullName, bx, by + 12);
          ctx.fillStyle = "#0F172A";
          ctx.font = "800 18px monospace";
          ctx.fillText(`MSSV: ${st.studentCode}`, bx, by + 52);
          ctx.fillStyle = "#0369A1";
          ctx.font = "700 14px system-ui, sans-serif";
          ctx.fillText(`Lớp ${st.className} 🐠`, bx, by + 84);
        } else {
          ch.targets.slice(0, 10).forEach((st, i) => {
            ctx.fillStyle = "#004389";
            ctx.font = "800 14px system-ui, sans-serif";
            ctx.fillText(
              `${i + 1}. ${st.fullName} (${st.studentCode})`,
              bx,
              by - 82 + i * 24
            );
          });
        }
      }

      animRef.current = requestAnimationFrame(render);
    };

    animRef.current = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animRef.current);
  }, []);

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-2xl border-2 border-[#004389] bg-[#0C2D48] shadow-lg">
        <canvas ref={canvasRef} width={960} height={520} className="block h-auto w-full" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-600">
          🦈 <strong>Cá Mập Săn Mồi 3D:</strong> Đàn cá đầy màu sắc mang bảng tên sinh viên bỏ chạy tán loạn,
          cá mập rượt đuổi trong <strong>{effectDurationSec} giây</strong> và chọn{" "}
          <strong className="text-[#C8102E]">{pickCount} sinh viên</strong> hiện trong bong bóng lớn!
        </p>
        <button
          type="button"
          disabled={phase === "running" || students.length === 0}
          onClick={startHunt}
          className="btn-crimson px-5 py-2.5 text-sm shadow-md"
        >
          {phase === "done" ? <RotateCcw className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {phase === "running"
            ? "Cá mập đang săn mồi..."
            : phase === "done"
              ? "Thả Cá Mập lượt mới!"
              : `🦈 Thả Cá Mập Săn ${pickCount} SV!`}
        </button>
      </div>
    </div>
  );
}
