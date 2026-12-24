"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Award,
  CheckCircle2,
  Clock,
  Dices,
  ExternalLink,
  FileSearch,
  Gavel,
  Pause,
  Play,
  RotateCcw,
  Scale,
  ScrollText,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { PublicUser } from "@/lib/types";

interface CaseVariant {
  id: number;
  label: string;
  lanStatement: string;
  consentForm: string;
  photographerStatement: string;
  paymentAppendix: string;
  adEvidence: string;
  legalConclusion: string;
  expectedScope: "Có" | "Không";
  expectedRemuneration: "Có" | "Không";
}

const EVIDENCE_QUESTIONS = [
  { idx: 0, title: "Lan nói gì? (Lời khai Nguyên đơn)", speaker: "Nguyên đơn" as const },
  { idx: 1, title: "Phiếu đồng ý ghi gì? (Chứng cứ văn bản)", speaker: "Chủ tọa" as const },
  { idx: 2, title: "Hỏi người chụp ảnh về mẫu đã duyệt (Nhân chứng)", speaker: "Nhân chứng" as const },
  { idx: 3, title: "Kiểm tra phụ lục và thanh toán thù lao", speaker: "Bị đơn" as const },
  { idx: 4, title: "Xem mẫu quảng cáo gốc đăng ngày 12/5", speaker: "Chủ tọa" as const },
];

const CASE_VARIANTS: CaseVariant[] = [
  {
    id: 0,
    label: "Hồ sơ 1",
    lanStatement: "Tôi chỉ cho phép đăng ảnh trong bản tin nội bộ tháng 5 của phòng khám, hoàn toàn không đồng ý chạy quảng cáo.",
    consentForm: "Phiếu đồng ý ghi rõ: 'Chỉ sử dụng hình ảnh cho bản tin nội bộ tháng 5.'",
    photographerStatement: "Tôi đã gửi bản tin nội bộ cho Lan duyệt. Tôi chưa từng hỏi Lan về việc dùng ảnh cho quảng cáo.",
    paymentAppendix: "Không có bất kỳ thỏa thuận nào về thù lao hoặc miễn thù lao giữa hai bên.",
    adEvidence: "Ảnh chụp màn hình ngày 12/5: Hình ảnh của Lan kèm mã giảm giá 30% và nút 'Đặt lịch khám ngay' chạy quảng cáo công khai.",
    legalConclusion:
      "Phạm vi đồng ý chỉ gồm bản tin nội bộ. Mẫu quảng cáo thương mại nằm ngoài phạm vi đồng ý. Cần tách bạch quyền đồng ý sử dụng hình ảnh với nghĩa vụ trả thù lao theo Điều 32 BLDS 2015.",
    expectedScope: "Không",
    expectedRemuneration: "Có",
  },
  {
    id: 1,
    label: "Hồ sơ 2",
    lanStatement: "Tôi có đồng ý cho phòng khám dùng ảnh chạy quảng cáo, nhưng từ đó đến nay chưa từng nhận được tiền thù lao.",
    consentForm: "Phiếu đồng ý ghi rõ: 'Được phép dùng hình ảnh cho quảng cáo tuyển khách trong tháng 5.'",
    photographerStatement: "Lan đã xem và xác nhận duyệt đúng mẫu quảng cáo đăng ngày 12/5.",
    paymentAppendix: "Hai bên chưa có thỏa thuận miễn thù lao và phòng khám chưa thực hiện khoản chi nào.",
    adEvidence: "Ảnh chụp màn hình ngày 12/5: Hình ảnh của Lan kèm mã giảm giá 30% và nút 'Đặt lịch khám ngay'.",
    legalConclusion:
      "Quảng cáo thuộc phạm vi Lan đã đồng ý. Tuy nhiên vì mục đích thương mại và không có thỏa thuận khác, phòng khám VẪN có nghĩa vụ trả thù lao theo khoản 1 Điều 32 BLDS 2015.",
    expectedScope: "Có",
    expectedRemuneration: "Có",
  },
  {
    id: 2,
    label: "Hồ sơ 3",
    lanStatement: "Tôi nghĩ buổi chụp ảnh miễn phí nhưng khi dùng chạy quảng cáo thì phòng khám vẫn phải trả thêm tiền.",
    consentForm: "Phiếu đồng ý ghi rõ: 'Được phép dùng hình ảnh cho quảng cáo tuyển khách trong tháng 5.'",
    photographerStatement: "Lan đã xem và duyệt đúng mẫu quảng cáo đăng ngày 12/5.",
    paymentAppendix:
      "Phụ lục có chữ ký xác thực của Lan ghi rõ: 'Đồng ý không nhận thù lao đối với chiến dịch quảng cáo tháng 5.'",
    adEvidence: "Ảnh chụp màn hình ngày 12/5: Hình ảnh của Lan kèm mã giảm giá 30% và nút 'Đặt lịch khám ngay'.",
    legalConclusion:
      "Đã có sự đồng ý đúng phạm vi quảng cáo VÀ có thỏa thuận miễn thù lao rõ ràng bằng phụ lục. (Lưu ý: Nếu phụ lục chỉ ghi miễn phí buổi chụp thì nghĩa vụ thù lao quảng cáo có thể thay đổi).",
    expectedScope: "Có",
    expectedRemuneration: "Không",
  },
];

type SpeakerFocus = "Chủ tọa" | "Nguyên đơn" | "Bị đơn" | "Nhân chứng";
type TrialPhase = "intro" | "investigate" | "argue_plaintiff" | "argue_defendant" | "deliberate" | "verdict";

function playGavelSound(enabled: boolean) {
  if (!enabled) return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [0, 0.22].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(165, now + offset);
      osc.frequency.exponentialRampToValueAtTime(52, now + offset + 0.14);
      gain.gain.setValueAtTime(0.28, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.18);
    });
  } catch {}
}

interface MockTrial3DGameProps {
  role: "lecturer" | "student";
  students?: PublicUser[];
  onRewardSaved?: () => void;
}

export function MockTrial3DGame({
  role,
  students = [],
  onRewardSaved,
}: MockTrial3DGameProps) {
  const [phase, setPhase] = useState<TrialPhase>("intro");
  const [variantId, setVariantId] = useState<number>(0);
  const [openedEvidence, setOpenedEvidence] = useState<number[]>([]);
  const [plaintiffSpeech, setPlaintiffSpeech] = useState("");
  const [defendantSpeech, setDefendantSpeech] = useState("");
  const [verdictScope, setVerdictScope] = useState<"Có" | "Không" | "Chưa đủ dữ kiện">("Có");
  const [verdictPay, setVerdictPay] = useState<"Có" | "Không" | "Chưa đủ dữ kiện">("Có");
  const [verdictReasoning, setVerdictReasoning] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  // 3D Camera & Stage Controls
  const [targetYaw, setTargetYaw] = useState<number>(-0.22);
  const [activeSpeaker, setActiveSpeaker] = useState<SpeakerFocus>("Chủ tọa");
  const [speechBubble, setSpeechBubble] = useState<string>("Phiên tòa Dân sự CTUMP chuẩn bị khai mạc");
  const [gavelStrikeTick, setGavelStrikeTick] = useState(0);
  const [soundOn, setSoundOn] = useState(true);

  // Host 90s Timer
  const [secondsLeft, setSecondsLeft] = useState(90);
  const [timerRunning, setTimerRunning] = useState(false);

  // Attendance reward state
  const [rewardStudentIds, setRewardStudentIds] = useState<string[]>([]);
  const [rewardBonusPoints, setRewardBonusPoints] = useState(1.0);
  const [rewardMsg, setRewardMsg] = useState<string | null>(null);
  const [savingReward, setSavingReward] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const currentYawRef = useRef(-0.22);
  const targetYawRef = useRef(-0.22);
  const speakerRef = useRef<SpeakerFocus>("Chủ tọa");
  const bubbleRef = useRef<string>(speechBubble);
  const gavelTimeRef = useRef<number>(0);

  targetYawRef.current = targetYaw;
  speakerRef.current = activeSpeaker;
  bubbleRef.current = speechBubble;

  const variant = CASE_VARIANTS[variantId];

  const getEvidenceText = (idx: number): string => {
    if (idx === 0) return variant.lanStatement;
    if (idx === 1) return variant.consentForm;
    if (idx === 2) return variant.photographerStatement;
    if (idx === 3) return variant.paymentAppendix;
    return variant.adEvidence;
  };

  // Timer interval
  useEffect(() => {
    if (!timerRunning || secondsLeft <= 0) return;
    const t = setTimeout(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          setTimerRunning(false);
          playGavelSound(soundOn);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearTimeout(t);
  }, [timerRunning, secondsLeft, soundOn]);

  const strikeGavel = () => {
    gavelTimeRef.current = performance.now();
    setGavelStrikeTick((v) => v + 1);
    playGavelSound(soundOn);
  };

  const resetTimer = () => {
    setTimerRunning(false);
    setSecondsLeft(90);
  };

  // =========================================================================
  // UPGRADED 3D COURTROOM CANVAS ENGINE (Crisp Mahogany Wood, Gold Scales,
  // Dynamic Spotlight, Animated Gavel Strike & Speech Bubbles!)
  // =========================================================================
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const g = canvas.getContext("2d");
    if (!g) return;

    let rafId = 0;

    const draw = (now: number) => {
      // Smooth camera interpolation
      currentYawRef.current += (targetYawRef.current - currentYawRef.current) * 0.08;

      const W = canvas.clientWidth;
      const H = canvas.clientHeight;
      if (W === 0 || H === 0) {
        rafId = requestAnimationFrame(draw);
        return;
      }
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(W * ratio) || canvas.height !== Math.round(H * ratio)) {
        canvas.width = Math.round(W * ratio);
        canvas.height = Math.round(H * ratio);
      }
      g.setTransform(ratio, 0, 0, ratio, 0, 0);

      // Rich courtroom radial backdrop
      const bg = g.createRadialGradient(W * 0.5, H * 0.32, 20, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
      bg.addColorStop(0, "#24435c");
      bg.addColorStop(0.6, "#102334");
      bg.addColorStop(1, "#07131e");
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);

      const S = Math.min(W / 24, H / 16);
      const A = Math.cos(currentYawRef.current);
      const B = Math.sin(currentYawRef.current);

      const project = (u: number, y: number, v: number): [number, number] => [
        W * 0.5 + S * (u * A - v * B),
        H * 0.68 + S * ((u * B + v * A) * 0.44 - y * 0.88),
      ];

      const face = (pts: Array<[number, number, number]>, color: string, stroke = "rgba(0,0,0,0.14)") => {
        g.beginPath();
        pts.forEach((p, idx) => {
          const [px, py] = project(p[0], p[1], p[2]);
          if (idx === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        });
        g.closePath();
        g.fillStyle = color;
        g.fill();
        if (stroke) {
          g.strokeStyle = stroke;
          g.lineWidth = 0.8;
          g.stroke();
        }
      };

      const box = (
        u: number,
        y: number,
        v: number,
        w: number,
        h: number,
        l: number,
        col: [string, string, string]
      ) => {
        const a = u - w / 2;
        const b = u + w / 2;
        const r = v - l / 2;
        const tt = v + l / 2;
        const sideX = B > 0 ? b : a;
        const frontZ = A > 0 ? tt : r;
        face(
          [
            [sideX, y, r],
            [sideX, y, tt],
            [sideX, y + h, tt],
            [sideX, y + h, r],
          ],
          col[1]
        );
        face(
          [
            [a, y, frontZ],
            [b, y, frontZ],
            [b, y + h, frontZ],
            [a, y + h, frontZ],
          ],
          col[2]
        );
        face(
          [
            [a, y + h, r],
            [b, y + h, r],
            [b, y + h, tt],
            [a, y + h, tt],
          ],
          col[0]
        );
      };

      // Palette: Mahogany wood, CTUMP Navy, Crimson velvet carpet, Brushed Gold
      const floorWood: [string, string, string] = ["#6d4534", "#3d2218", "#502f22"];
      const carpetRed: [string, string, string] = ["#b91c34", "#6e0f1e", "#8f1428"];
      const wood: [string, string, string] = ["#b16947", "#693722", "#8a4d32"];
      const darkWood: [string, string, string] = ["#6c3d2c", "#3a1e14", "#4f2a1d"];
      const gold: [string, string, string] = ["#ffe08a", "#a87424", "#dfb04b"];
      const paper: [string, string, string] = ["#f8f0dc", "#c7baa0", "#dfd3b8"];
      const skin: [string, string, string] = ["#f0bb92", "#b8825b", "#d69c72"];

      // Courtroom base floor + central crimson carpet aisle
      box(0, -0.7, 0, 20, 0.7, 13, floorWood);
      box(0, 0, 0.2, 4.4, 0.05, 11.4, carpetRed);
      // Raised Judge dais
      box(0, 0, -4.4, 14.5, 0.65, 4.2, darkWood);

      // Back Courtroom Paneled Wall
      for (let i = -4; i <= 4; i++) {
        box(i * 2.1, 0, -6.3, 1.98, 7.6, 0.45, i % 2 === 0 ? wood : darkWood);
      }
      box(0, 7.6, -6.2, 19.4, 0.35, 0.85, gold);
      // Crimson emblem plaque behind judge
      box(0, 4.1, -6.0, 5.2, 2.8, 0.22, carpetRed);
      box(0, 4.0, -6.05, 5.5, 0.14, 0.3, gold);
      box(0, 6.9, -6.05, 5.5, 0.14, 0.3, gold);

      const desk = (u: number, y: number, v: number, w: number) => {
        box(u, y, v, w, 1.65, 1.25, wood);
        box(u, y + 1.65, v, w + 0.28, 0.18, 1.45, darkWood);
        box(u, y + 1.38, v, w + 0.08, 0.09, 1.32, gold);
        box(u, y + 1.84, v, 1.1, 0.06, 0.75, paper);
      };

      const person = (
        u: number,
        y: number,
        v: number,
        robe: [string, string, string],
        label: SpeakerFocus,
        isSpeaking: boolean
      ) => {
        const bob = isSpeaking ? Math.abs(Math.sin(now / 180)) * 0.12 : 0;
        // Spotlight ring under active speaker
        if (isSpeaking) {
          const [sx, sy] = project(u, y + 0.05, v);
          const halo = g.createRadialGradient(sx, sy, 4, sx, sy, S * 2.6);
          halo.addColorStop(0, "rgba(255, 214, 129, 0.55)");
          halo.addColorStop(1, "rgba(255, 214, 129, 0)");
          g.fillStyle = halo;
          g.beginPath();
          g.ellipse(sx, sy, S * 2.5, S * 1.15, 0, 0, Math.PI * 2);
          g.fill();
        }
        // Body & arms & head
        box(u, y, v, 1.1, 1.1, 0.75, ["#233342", "#131e28", "#1b2835"]);
        box(u, y + 1.1 + bob, v, 1.45, 1.45, 0.82, robe);
        for (const k of [-1, 1]) {
          box(u + k * 0.85, y + 1.2 + bob, v, 0.3, 1.15, 0.52, robe);
        }
        box(u, y + 2.55 + bob, v, 0.95, 1.0, 0.88, skin);
        box(u, y + 3.45 + bob, v, 1.05, 0.34, 0.95, ["#272126", "#161215", "#1f191e"]);
        // Floating name tag
        const [tx, ty] = project(u, y + 4.35 + bob, v);
        g.font = `bold ${W < 520 ? 11 : 12}px system-ui, sans-serif`;
        g.textAlign = "center";
        const tw = g.measureText(label).width + 18;
        g.fillStyle = isSpeaking ? "#ffc47a" : "#0b2231";
        g.beginPath();
        g.roundRect(tx - tw / 2, ty - 12, tw, 24, 8);
        g.fill();
        g.strokeStyle = isSpeaking ? "#ffffff" : "#4b7187";
        g.lineWidth = 1.2;
        g.stroke();
        g.fillStyle = isSpeaking ? "#1f160c" : "#ffcf89";
        g.fillText(label, tx, ty + 4);
      };

      const renderItems: Array<[number, number, () => void]> = [
        // Judge Panel (3 judges look impressive: Chủ tọa + 2 Hội thẩm!)
        [
          0,
          -4.2,
          () => {
            person(-2.8, 0.65, -4.6, ["#1d2b44", "#0f1726", "#162136"], "Chủ tọa", false);
            person(2.8, 0.65, -4.6, ["#1d2b44", "#0f1726", "#162136"], "Chủ tọa", false);
            person(
              0,
              0.65,
              -4.6,
              ["#2c1f38", "#160e1d", "#21162c"],
              "Chủ tọa",
              speakerRef.current === "Chủ tọa"
            );
          },
        ],
        [
          0,
          -3.1,
          () => {
            desk(0, 0.65, -3.2, 10.6);
            // Animated Judge Gavel on desk
            const gavelAge = (now - gavelTimeRef.current) / 1000;
            const gavelLift = gavelAge < 0.6 ? Math.abs(Math.sin(gavelAge * Math.PI * 3.5)) * 0.55 : 0;
            box(2.1, 2.5 + gavelLift, -2.9, 0.7, 0.28, 0.28, gold);
            box(2.45, 2.5 + gavelLift, -2.9, 0.16, 0.14, 0.9, darkWood);
          },
        ],
        // Witness stand in center
        [
          0,
          1.4,
          () => {
            person(
              0,
              0,
              1.1,
              ["#d49b4b", "#8a6024", "#b37f35"],
              "Nhân chứng",
              speakerRef.current === "Nhân chứng"
            );
          },
        ],
        [0, 2.3, () => desk(0, 0, 2.25, 2.8)],
        // Plaintiff (Left — Teal/Cyan)
        [
          -5.8,
          1.8,
          () => {
            person(
              -5.8,
              0,
              1.6,
              ["#198e96", "#0e555a", "#137178"],
              "Nguyên đơn",
              speakerRef.current === "Nguyên đơn"
            );
          },
        ],
        [-5.8, 3.0, () => desk(-5.8, 0, 2.9, 4.6)],
        // Defendant (Right — CTUMP Royal Blue)
        [
          5.8,
          1.8,
          () => {
            person(
              5.8,
              0,
              1.6,
              ["#1e5cb3", "#103468", "#17488e"],
              "Bị đơn",
              speakerRef.current === "Bị đơn"
            );
          },
        ],
        [5.8, 3.0, () => desk(5.8, 0, 2.9, 4.6)],
      ];

      renderItems.sort((a, b) => (a[0] - b[0]) * B + (a[1] - b[1]) * A).forEach((o) => o[2]());

      // Draw Golden Scales Emblem on back plaque
      const [ex, ey] = project(0, 5.45, -5.85);
      g.font = `${Math.round(S * 1.9)}px serif`;
      g.textAlign = "center";
      g.fillStyle = "#ffe08a";
      g.fillText("⚖", ex, ey + S * 0.65);

      // Live Courtroom Banner Pill at top of 3D view
      const msg = bubbleRef.current;
      if (msg) {
        g.font = `600 ${W < 520 ? 11 : 12}px system-ui, sans-serif`;
        const maxText = msg.length > 70 ? msg.slice(0, 69) + "…" : msg;
        const bw = Math.min(W - 24, g.measureText(maxText).width + 28);
        g.fillStyle = "rgba(9, 23, 33, 0.88)";
        g.beginPath();
        g.roundRect(W / 2 - bw / 2, 12, bw, 30, 10);
        g.fill();
        g.strokeStyle = "rgba(255, 207, 137, 0.45)";
        g.lineWidth = 1;
        g.stroke();
        g.fillStyle = "#ffcf89";
        g.textAlign = "center";
        g.fillText(maxText, W / 2, 31);
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const startVariant = (idx: number) => {
    setVariantId(idx);
    setOpenedEvidence([]);
    setPlaintiffSpeech("");
    setDefendantSpeech("");
    setVerdictScope("Có");
    setVerdictPay("Có");
    setVerdictReasoning("");
    setFormError(null);
    setRewardMsg(null);
    setPhase("investigate");
    setTargetYaw(0);
    setActiveSpeaker("Chủ tọa");
    setSpeechBubble(`Khai mạc Phiên tòa · Hồ sơ ${idx + 1} — Vòng 1: Xét hỏi chứng cứ`);
    resetTimer();
    strikeGavel();
  };

  const handleOpenEvidence = (evIdx: number) => {
    if (openedEvidence.includes(evIdx) || openedEvidence.length >= 3) return;
    const next = [...openedEvidence, evIdx];
    setOpenedEvidence(next);
    const meta = EVIDENCE_QUESTIONS[evIdx];
    setActiveSpeaker(meta.speaker);
    if (meta.speaker === "Nguyên đơn") setTargetYaw(-0.44);
    else if (meta.speaker === "Bị đơn") setTargetYaw(0.44);
    else setTargetYaw(0);
    setSpeechBubble(`${meta.speaker}: "${getEvidenceText(evIdx).slice(0, 62)}…"`);
  };

  const startPlaintiffArgue = () => {
    setPhase("argue_plaintiff");
    setTargetYaw(-0.46);
    setActiveSpeaker("Nguyên đơn");
    setSpeechBubble("Vòng 2: Đại diện Nguyên đơn (Lan) có 90 giây trình bày lập luận!");
    setFormError(null);
    resetTimer();
    setTimerRunning(true);
    strikeGavel();
  };

  const startDefendantArgue = () => {
    if (!plaintiffSpeech.trim()) {
      setFormError("Quản trò vui lòng ghi tóm tắt ít nhất một ý kiến của Nguyên đơn trước khi chuyển lượt.");
      return;
    }
    setPhase("argue_defendant");
    setTargetYaw(0.46);
    setActiveSpeaker("Bị đơn");
    setSpeechBubble("Vòng 2: Đại diện Bị đơn (Phòng khám An Bình) có 90 giây phản biện!");
    setFormError(null);
    resetTimer();
    setTimerRunning(true);
    strikeGavel();
  };

  const startDeliberate = () => {
    if (!defendantSpeech.trim()) {
      setFormError("Quản trò vui lòng ghi tóm tắt ít nhất một ý kiến của Bị đơn trước khi Nghị án.");
      return;
    }
    setPhase("deliberate");
    setTargetYaw(0);
    setActiveSpeaker("Chủ tọa");
    setSpeechBubble("Vòng 3: Hội đồng xét xử nghị án và cân nhắc chứng cứ quyết định.");
    setFormError(null);
    resetTimer();
    strikeGavel();
  };

  const revealAllEvidence = () => {
    setOpenedEvidence([0, 1, 2, 3, 4]);
    setSpeechBubble("Đã mở xét hỏi bổ sung — Toàn bộ 5/5 chứng cứ được công khai!");
    strikeGavel();
  };

  const announceVerdict = async () => {
    if (!verdictReasoning.trim()) {
      setFormError("Hội đồng xét xử cần ghi rõ chứng cứ quyết định trước khi tuyên án.");
      return;
    }
    setFormError(null);
    setPhase("verdict");
    setTargetYaw(0);
    setActiveSpeaker("Chủ tọa");
    setSpeechBubble("🔨 TÒA TUYÊN ÁN! Đối chiếu kết quả nghị án với Điều 32 BLDS 2015.");
    resetTimer();
    strikeGavel();

    const scopeOk = verdictScope === variant.expectedScope;
    const payOk = verdictPay === variant.expectedRemuneration;
    const correctNum = Number(scopeOk) + Number(payOk);

    if (role === "student") {
      setSavingReward(true);
      try {
        const bonus = correctNum === 2 ? 1.0 : correctNum === 1 ? 0.5 : 0.25;
        const res = await fetch("/api/games/activity", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            activityKey: "mock_trial_3d",
            score: correctNum * 50,
            correctCount: correctNum,
            totalQuestions: 2,
            bonusPoints: bonus,
          }),
        });
        const data = await res.json();
        if (res.ok) {
          setRewardMsg(data.message);
          onRewardSaved?.();
        }
      } finally {
        setSavingReward(false);
      }
    }
  };

  const handleLecturerAward = async () => {
    if (rewardStudentIds.length === 0) return;
    setSavingReward(true);
    setRewardMsg(null);
    try {
      const scopeOk = verdictScope === variant.expectedScope;
      const payOk = verdictPay === variant.expectedRemuneration;
      const res = await fetch("/api/games/activity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activityKey: "mock_trial_3d",
          studentIds: rewardStudentIds,
          score: (Number(scopeOk) + Number(payOk)) * 50,
          correctCount: Number(scopeOk) + Number(payOk),
          totalQuestions: 2,
          bonusPoints: rewardBonusPoints,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setRewardMsg(data.message);
        onRewardSaved?.();
      }
    } finally {
      setSavingReward(false);
    }
  };

  const phaseSteps: Array<{ key: TrialPhase; num: string; label: string }> = [
    { key: "investigate", num: "01", label: "Xét hỏi" },
    { key: "argue_plaintiff", num: "02", label: "Tranh luận" },
    { key: "deliberate", num: "03", label: "Nghị án" },
    { key: "verdict", num: "04", label: "Tuyên án" },
  ];

  const scopeMatches = verdictScope === variant.expectedScope;
  const payMatches = verdictPay === variant.expectedRemuneration;

  return (
    <div className="overflow-hidden rounded-3xl border border-[#2d485c] bg-[#101e29] text-[#faf0de] shadow-2xl">
      {/* Courtroom Top Header & 90s Host Stopwatch */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#253c4d] bg-[#091721] px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#ffc47a] text-[#261a14] shadow">
            <Scale className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#ffcf89]">
              CTUMP · GIẢ LẬP PHÒNG XỬ ÁN 3D
            </p>
            <h3 className="font-serif text-lg font-bold text-white">
              Phiên Tòa Học Đường — Trước Vành Móng Ngựa
            </h3>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-2 rounded-xl border border-[#3a556a] bg-[#142938] px-3 py-1.5">
            <Clock className={`h-4 w-4 ${secondsLeft <= 15 ? "text-red-400 animate-pulse" : "text-[#ffcf89]"}`} />
            <span className="font-mono text-sm font-extrabold text-[#ffcf89] tabular-nums">
              {secondsLeft}s
            </span>
            <button
              type="button"
              onClick={() => setTimerRunning((v) => !v)}
              className="rounded-lg bg-[#203747] px-2.5 py-1 text-xs font-bold text-white hover:bg-[#32617a]"
            >
              {timerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={resetTimer}
              title="Đặt lại 90 giây"
              className="rounded-lg bg-[#203747] px-2 py-1 text-xs font-bold text-white hover:bg-[#32617a]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={strikeGavel}
            title="Gõ búa Thẩm phán"
            className="inline-flex items-center gap-1 rounded-xl border border-[#ffc47a]/40 bg-[#ffc47a]/15 px-3 py-1.5 text-xs font-bold text-[#ffcf89] hover:bg-[#ffc47a]/25"
          >
            <Gavel className={`h-4 w-4 ${gavelStrikeTick ? "" : ""}`} />
            Gõ búa
          </button>

          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            className="rounded-xl border border-[#3a556a] bg-[#142938] p-2 text-white hover:bg-[#203747]"
          >
            {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Main 2-Column Split: 3D Courtroom Left + Interactive Trial Panel Right */}
      <div className="grid lg:grid-cols-12">
        {/* LEFT COLUMN: 3D COURTROOM STAGE + LIVE TRANSCRIPT LOG */}
        <div className="flex flex-col border-b border-[#253c4d] bg-[#0c1a24] p-4 lg:col-span-6 lg:border-b-0 lg:border-r">
          {/* 4-Round Stepper Bar */}
          <div className="mb-3 grid grid-cols-4 gap-1.5 text-center text-[11px] font-bold">
            {phaseSteps.map((st) => {
              const isActive =
                phase === st.key ||
                (st.key === "argue_plaintiff" && phase === "argue_defendant");
              return (
                <div
                  key={st.key}
                  className={`rounded-lg px-2 py-1.5 transition ${
                    isActive
                      ? "bg-[#ffc47a] text-[#261a14] font-extrabold shadow"
                      : "bg-[#152836] text-[#9eb8c7]"
                  }`}
                >
                  {st.num}. {st.label}
                </div>
              );
            })}
          </div>

          {/* Interactive 3D Courtroom Canvas */}
          <div className="relative h-[320px] w-full overflow-hidden rounded-2xl border border-[#314f64] shadow-inner sm:h-[360px]">
            <canvas ref={canvasRef} className="h-full w-full" />
          </div>

          {/* 3D Camera Angle Switcher */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTargetYaw(-0.46);
                setActiveSpeaker("Nguyên đơn");
              }}
              className="rounded-xl border border-[#456175] bg-[#203747] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#32617a]"
            >
              ↶ Góc Nguyên đơn
            </button>
            <button
              type="button"
              onClick={() => {
                setTargetYaw(0);
                setActiveSpeaker("Chủ tọa");
              }}
              className="rounded-xl border border-[#456175] bg-[#203747] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#32617a]"
            >
              ⚖ Chính diện HĐXX
            </button>
            <button
              type="button"
              onClick={() => {
                setTargetYaw(0.46);
                setActiveSpeaker("Bị đơn");
              }}
              className="rounded-xl border border-[#456175] bg-[#203747] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#32617a]"
            >
              Góc Bị đơn ↷
            </button>
          </div>

          {/* Live Courtroom Evidence & Argument Log */}
          {phase !== "intro" && (
            <div className="mt-4 max-h-56 overflow-y-auto rounded-2xl border border-[#294356] bg-[#132533] p-4 text-xs">
              <p className="flex items-center gap-1.5 font-extrabold uppercase tracking-wider text-[#ffcf89]">
                <ScrollText className="h-4 w-4" />
                Biên bản Xét hỏi &amp; Tranh luận ({openedEvidence.length}/5 chứng cứ)
              </p>
              {openedEvidence.length === 0 ? (
                <p className="mt-2 text-[#9eb8c7]">
                  Hội đồng xét xử hãy chọn mở 3 nguồn chứng cứ ở bảng bên phải.
                </p>
              ) : (
                <div className="mt-2.5 space-y-2">
                  {openedEvidence.map((idx) => (
                    <blockquote
                      key={idx}
                      className="rounded-lg border-l-4 border-[#e9ac64] bg-[#192f3d] p-2.5 text-[#dce8ee]"
                    >
                      <strong className="text-[#ffcf89]">{EVIDENCE_QUESTIONS[idx].title}</strong>
                      <p className="mt-0.5">{getEvidenceText(idx)}</p>
                    </blockquote>
                  ))}
                </div>
              )}
              {plaintiffSpeech && (
                <div className="mt-2.5 rounded-lg bg-[#123d42] p-2.5">
                  <strong className="text-[#95ead6]">Lập luận Nguyên đơn (Lan):</strong>{" "}
                  <span>{plaintiffSpeech}</span>
                </div>
              )}
              {defendantSpeech && (
                <div className="mt-2 rounded-lg bg-[#183157] p-2.5">
                  <strong className="text-[#9ec5ff]">Lập luận Bị đơn (Phòng khám):</strong>{" "}
                  <span>{defendantSpeech}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: TRIAL PROCEDURE & ROLEPLAY PANEL */}
        <div className="flex flex-col justify-between p-5 sm:p-7 lg:col-span-6">
          {/* PHASE 0: INTRO & ROLE TABLE */}
          {phase === "intro" && (
            <div className="space-y-4">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ffc47a]/15 px-3 py-1 text-xs font-bold text-[#ffcf89]">
                <Users className="h-3.5 w-3.5" />
                Vụ án Dân sự · Quyền đối với hình ảnh (Điều 32 BLDS 2015)
              </span>
              <h2 className="font-serif text-2xl font-bold text-white sm:text-3xl">
                Bức ảnh trên quảng cáo Phòng khám An Bình
              </h2>
              <p className="text-sm leading-relaxed text-[#c6d7df]">
                Lan, nữ sinh viên 21 tuổi, phát hiện hình ảnh chụp riêng của mình được sử dụng để
                quảng cáo cho phòng khám tư nhân An Bình. Cô quyết định khởi kiện, trong khi phòng
                khám khẳng định đã có chữ ký đồng ý của Lan.{" "}
                <strong className="text-[#ffcf89]">
                  Ai đúng? Ai sai? Chứng cứ nào có giá trị quyết định?
                </strong>
              </p>

              {/* Classroom Role Assignment Table */}
              <div className="overflow-hidden rounded-2xl border border-[#2c4659] bg-[#152836] text-xs">
                <div className="bg-[#1b3344] px-3.5 py-2 font-extrabold uppercase tracking-wider text-[#ffcf89]">
                  Phân vai trong lớp học
                </div>
                <div className="divide-y divide-[#243d4f]">
                  {[
                    ["Giảng viên", "Quản trò, bấm giờ 90s, gõ búa & điều hành phiên tòa"],
                    ["Nhóm 1", "Nguyên đơn (Lan) và Luật sư bảo vệ quyền hình ảnh"],
                    ["Nhóm 2", "Bị đơn (Phòng khám An Bình) và Luật sư bảo vệ"],
                    ["Nhóm 3", "Hội đồng xét xử — Xét hỏi, nghị án & tuyên phán quyết"],
                    ["Nhân chứng", "Người chụp ảnh — Cung cấp thông tin theo hồ sơ"],
                  ].map(([r, task]) => (
                    <div key={r} className="grid grid-cols-12 px-3.5 py-2">
                      <span className="col-span-4 font-extrabold text-[#ffcf89]">{r}</span>
                      <span className="col-span-8 text-[#d1e2df]">{task}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#9eb8c7]">
                  Chọn 1 trong 3 biến thể hồ sơ (hoặc Bốc thăm ngẫu nhiên):
                </p>
                <div className="flex flex-wrap gap-2">
                  {[0, 1, 2].map((i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => startVariant(i)}
                      className="rounded-xl bg-[#ffc47a] px-4 py-2.5 text-sm font-extrabold text-[#2e211c] shadow transition hover:bg-[#ffe1aa]"
                    >
                      Hồ sơ {i + 1}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => startVariant(Math.floor(Math.random() * 3))}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#ffc47a] bg-[#203747] px-4 py-2.5 text-sm font-extrabold text-[#ffcf89] transition hover:bg-[#32617a]"
                  >
                    <Dices className="h-4 w-4" />
                    Bốc thăm hồ sơ
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* PHASE 1: XÉT HỎI (INVESTIGATE 3/5 EVIDENCES) */}
          {phase === "investigate" && (
            <div className="space-y-4">
              <p className="text-xs font-extrabold uppercase tracking-widest text-[#ffcf89]">
                VÒNG 1 / XÉT HỎI · {variant.label}
              </p>
              <h2 className="font-serif text-2xl font-bold text-white">Chữ ký có đủ không?</h2>
              <p className="text-sm text-[#c6d7df]">
                Ảnh chụp riêng trong studio. Hai bên công nhận tài liệu xác thực, tự nguyện và không
                có ngoại lệ theo khoản 2 Điều 32. Hội đồng xét xử chọn mở{" "}
                <strong className="text-[#ffcf89]">3 trong 5 nguồn chứng cứ</strong> trước khi bước
                vào tranh luận:
              </p>

              <div className="space-y-2">
                {EVIDENCE_QUESTIONS.map((q) => {
                  const isOpened = openedEvidence.includes(q.idx);
                  const disabled = isOpened || openedEvidence.length >= 3;
                  return (
                    <button
                      key={q.idx}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleOpenEvidence(q.idx)}
                      className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm font-semibold transition ${
                        isOpened
                          ? "border-emerald-500/50 bg-emerald-950/40 text-emerald-200"
                          : disabled
                            ? "border-[#2a4254] bg-[#162735] text-slate-500 cursor-not-allowed"
                            : "border-[#456175] bg-[#203747] text-white hover:border-[#ffcf89] hover:bg-[#2d536b]"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <FileSearch className="h-4 w-4 shrink-0 text-[#ffcf89]" />
                        {q.title}
                      </span>
                      <span className="text-xs font-bold">
                        {isOpened ? "✓ Đã mở" : "Mở chứng cứ"}
                      </span>
                    </button>
                  );
                })}
              </div>

              {openedEvidence.length >= 3 && (
                <button
                  type="button"
                  onClick={startPlaintiffArgue}
                  className="w-full rounded-xl bg-[#ffc47a] px-5 py-3 text-sm font-extrabold text-[#2e211c] shadow-lg transition hover:bg-[#ffe1aa]"
                >
                  Đủ 3 chứng cứ → Sang Vòng 2: Mời Nguyên đơn tranh luận →
                </button>
              )}
            </div>
          )}

          {/* PHASE 2: TRANH LUẬN (PLAINTIFF & DEFENDANT 90s) */}
          {(phase === "argue_plaintiff" || phase === "argue_defendant") && (
            <div className="space-y-4">
              <p className="text-xs font-extrabold uppercase tracking-widest text-[#ffcf89]">
                VÒNG 2 / TRANH LUẬN · ĐỒNG HỒ 90 GIÂY
              </p>
              <h2 className="font-serif text-2xl font-bold text-white">
                {phase === "argue_plaintiff"
                  ? "Nhóm 1: Đại diện Nguyên đơn (Lan)"
                  : "Nhóm 2: Đại diện Bị đơn (Phòng khám An Bình)"}
              </h2>
              <p className="text-sm text-[#c6d7df]">
                Trong <strong>90 giây</strong>, hãy nêu yêu cầu, viện dẫn ít nhất một chứng cứ đã
                xét hỏi và chỉ ra điểm yếu trong lập luận của phía đối lập. Quản trò ghi tóm tắt lập
                luận vào biên bản:
              </p>

              <textarea
                rows={5}
                value={phase === "argue_plaintiff" ? plaintiffSpeech : defendantSpeech}
                onChange={(e) =>
                  phase === "argue_plaintiff"
                    ? setPlaintiffSpeech(e.target.value)
                    : setDefendantSpeech(e.target.value)
                }
                placeholder={
                  phase === "argue_plaintiff"
                    ? "Nguyên đơn yêu cầu… căn cứ chứng cứ… theo Điều 32 BLDS 2015…"
                    : "Phòng khám An Bình phản biện rằng… căn cứ chứng cứ…"
                }
                className="w-full rounded-xl border border-[#456175] bg-[#162936] p-3.5 text-sm text-white placeholder:text-slate-400 focus:border-[#ffcf89] focus:outline-none"
              />

              {formError && <p className="text-xs font-bold text-red-300">{formError}</p>}

              <button
                type="button"
                onClick={phase === "argue_plaintiff" ? startDefendantArgue : startDeliberate}
                className="w-full rounded-xl bg-[#ffc47a] px-5 py-3 text-sm font-extrabold text-[#2e211c] shadow-lg transition hover:bg-[#ffe1aa]"
              >
                {phase === "argue_plaintiff"
                  ? "Lưu biên bản → Mời Bị đơn tranh luận (90s) →"
                  : "Kết thúc tranh luận → Vòng 3: Hội đồng Nghị án →"}
              </button>
            </div>
          )}

          {/* PHASE 3: NGHỊ ÁN (DELIBERATE) */}
          {phase === "deliberate" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-extrabold uppercase tracking-widest text-[#ffcf89]">
                  VÒNG 3 / NGHỊ ÁN · HỘI ĐỒNG XÉT XỬ
                </p>
                {openedEvidence.length < 5 && (
                  <button
                    type="button"
                    onClick={revealAllEvidence}
                    className="rounded-lg border border-[#ffc47a]/50 bg-[#203747] px-3 py-1 text-xs font-bold text-[#ffcf89] hover:bg-[#32617a]"
                  >
                    + Xét hỏi bổ sung (Mở đủ 5/5 hồ sơ)
                  </button>
                )}
              </div>

              <h2 className="font-serif text-2xl font-bold text-white">Hội đồng đưa ra Phán quyết</h2>

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#ffcf89]">
                    1. Mẫu quảng cáo có nằm trong phạm vi đồng ý của Lan không?
                  </label>
                  <select
                    value={verdictScope}
                    onChange={(e) =>
                      setVerdictScope(e.target.value as "Có" | "Không" | "Chưa đủ dữ kiện")
                    }
                    className="w-full rounded-xl border border-[#456175] bg-[#162936] p-3 text-sm font-bold text-white"
                  >
                    <option value="Có">Có</option>
                    <option value="Không">Không</option>
                    <option value="Chưa đủ dữ kiện">Chưa đủ dữ kiện</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-[#ffcf89]">
                    2. Phòng khám có nghĩa vụ trả thù lao thương mại theo Điều 32 BLDS 2015?
                  </label>
                  <select
                    value={verdictPay}
                    onChange={(e) =>
                      setVerdictPay(e.target.value as "Có" | "Không" | "Chưa đủ dữ kiện")
                    }
                    className="w-full rounded-xl border border-[#456175] bg-[#162936] p-3 text-sm font-bold text-white"
                  >
                    <option value="Có">Có</option>
                    <option value="Không">Không</option>
                    <option value="Chưa đủ dữ kiện">Chưa đủ dữ kiện</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-[#ffcf89]">
                    3. Căn cứ chứng cứ quyết định của Hội đồng xét xử:
                  </label>
                  <textarea
                    rows={3}
                    value={verdictReasoning}
                    onChange={(e) => setVerdictReasoning(e.target.value)}
                    placeholder="Nêu chứng cứ quyết định và lập luận pháp lý..."
                    className="w-full rounded-xl border border-[#456175] bg-[#162936] p-3 text-sm text-white placeholder:text-slate-400"
                  />
                </div>
              </div>

              {formError && <p className="text-xs font-bold text-red-300">{formError}</p>}

              <button
                type="button"
                onClick={() => void announceVerdict()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#ffc47a] px-5 py-3 text-sm font-extrabold text-[#2e211c] shadow-lg transition hover:bg-[#ffe1aa]"
              >
                <Gavel className="h-4 w-4" />
                Gõ búa Công bố Phán quyết &amp; Đối chiếu Luật
              </button>
            </div>
          )}

          {/* PHASE 4: CÔNG BỐ & ĐỐI CHIẾU + CỘNG ĐIỂM CHUYÊN CẦN */}
          {phase === "verdict" && (
            <div className="space-y-4">
              <p className="text-xs font-extrabold uppercase tracking-widest text-[#95ead6]">
                VÒNG 4 / CÔNG BỐ &amp; RÚT KINH NGHIỆM · {variant.label}
              </p>
              <h2 className="font-serif text-2xl font-bold text-white">Đối chiếu Phán quyết</h2>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div
                  className={`rounded-xl border p-3 text-xs ${
                    scopeMatches
                      ? "border-emerald-500/50 bg-emerald-950/50"
                      : "border-red-500/50 bg-red-950/40"
                  }`}
                >
                  <p className="font-bold text-[#ffcf89]">Phạm vi đồng ý</p>
                  <p className="mt-1">
                    HĐXX chọn: <strong>{verdictScope}</strong>
                  </p>
                  <p>
                    Hồ sơ đầy đủ: <strong className="text-emerald-300">{variant.expectedScope}</strong>
                  </p>
                </div>
                <div
                  className={`rounded-xl border p-3 text-xs ${
                    payMatches
                      ? "border-emerald-500/50 bg-emerald-950/50"
                      : "border-red-500/50 bg-red-950/40"
                  }`}
                >
                  <p className="font-bold text-[#ffcf89]">Nghĩa vụ trả thù lao</p>
                  <p className="mt-1">
                    HĐXX chọn: <strong>{verdictPay}</strong>
                  </p>
                  <p>
                    Hồ sơ đầy đủ:{" "}
                    <strong className="text-emerald-300">{variant.expectedRemuneration}</strong>
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[#3a5970] bg-[#162936] p-4 text-xs leading-relaxed">
                <p className="font-extrabold text-[#ffcf89]">Kết luận pháp lý ({variant.label}):</p>
                <p className="mt-1 text-white">{variant.legalConclusion}</p>
                <p className="mt-2 text-[#b8cfd9]">
                  <strong>Tài liệu chốt:</strong> {variant.consentForm} {variant.paymentAppendix}
                </p>
                <a
                  href="https://vbpl.vn/FileData/TW/Lists/vbpq/Attachments/95942/VanBanGoc_91.2015.QH13.P1.pdf#page=10"
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-center gap-1 font-bold text-[#95ead6] underline"
                >
                  Tra cứu Điều 32 Bộ luật Dân sự 2015 <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              {/* Lecturer Attendance Bonus Award */}
              {role === "lecturer" && students.length > 0 && (
                <div className="rounded-xl border border-[#ffc47a]/40 bg-[#183142] p-3.5 space-y-2">
                  <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#ffcf89]">
                    <Award className="h-4 w-4" />
                    Cộng điểm chuyên cần cho Nhóm tranh luận / HĐXX xuất sắc:
                  </p>
                  <div className="max-h-24 overflow-y-auto space-y-1 rounded-lg bg-[#0d1c27] p-2">
                    {students.map((st) => (
                      <label key={st.id} className="flex items-center gap-2 text-xs text-[#dce8ee]">
                        <input
                          type="checkbox"
                          checked={rewardStudentIds.includes(st.id)}
                          onChange={(e) =>
                            setRewardStudentIds((prev) =>
                              e.target.checked
                                ? [...prev, st.id]
                                : prev.filter((id) => id !== st.id)
                            )
                          }
                          className="accent-[#ffc47a]"
                        />
                        <span>
                          {st.fullName} ({st.studentCode} · {st.className})
                        </span>
                      </label>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0.25}
                      max={3}
                      step={0.25}
                      value={rewardBonusPoints}
                      onChange={(e) => setRewardBonusPoints(Number(e.target.value))}
                      className="w-24 rounded-lg border border-[#456175] bg-[#0d1c27] px-2.5 py-1.5 text-xs font-bold text-[#ffcf89]"
                    />
                    <button
                      type="button"
                      disabled={savingReward || rewardStudentIds.length === 0}
                      onClick={handleLecturerAward}
                      className="flex-1 rounded-lg bg-[#ffc47a] px-3 py-1.5 text-xs font-extrabold text-[#2e211c] disabled:opacity-50"
                    >
                      {savingReward
                        ? "Đang cộng..."
                        : `Cộng +${rewardBonusPoints}đ CC cho ${rewardStudentIds.length} SV`}
                    </button>
                  </div>
                </div>
              )}

              {rewardMsg && (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-900/60 p-3 text-xs font-bold text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{rewardMsg}</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setPhase("intro");
                  setTargetYaw(-0.22);
                  setActiveSpeaker("Chủ tọa");
                  setSpeechBubble("Chọn biến thể hồ sơ mới để đổi vai và tranh luận!");
                }}
                className="w-full rounded-xl border border-[#ffc47a]/60 bg-[#203747] px-5 py-2.5 text-sm font-extrabold text-[#ffcf89] hover:bg-[#32617a]"
              >
                Đổi vai &amp; Chơi hồ sơ khác
              </button>
            </div>
          )}

          {/* Footer info */}
          <div className="mt-5 flex items-center justify-between border-t border-[#243c4e] pt-3 text-[11px] text-[#8ba7b8]">
            <span>Vụ việc giả lập · Vận dụng Khoản 1 Điều 32 BLDS 2015</span>
            {phase !== "intro" && (
              <button
                type="button"
                onClick={() => setPhase("intro")}
                className="font-bold text-[#ffcf89] underline"
              >
                Đổi hồ sơ
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
