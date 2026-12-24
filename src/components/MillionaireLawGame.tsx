"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Award,
  CheckCircle2,
  Clock,
  Crown,
  HandCoins,
  PhoneCall,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import type { PublicUser } from "@/lib/types";

interface MillionaireQuestion {
  level: number;
  rewardLabel: string;
  bonusPoints: number;
  safeMilestone?: boolean;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  advisorTip: string;
  explanation: string;
}

const MILLIONAIRE_BANK: MillionaireQuestion[] = [
  {
    level: 1,
    rewardLabel: "+0.1đ CC",
    bonusPoints: 0.1,
    prompt: "Văn bản quy phạm pháp luật có hiệu lực pháp lý cao nhất tại Việt Nam là gì?",
    options: ["Nghị định", "Hiến pháp", "Thông tư", "Quyết định"],
    correctIndex: 1,
    advisorTip: "Đây là đạo luật gốc do Quốc hội ban hành, làm nền tảng cho mọi luật khác.",
    explanation: "Hiến pháp là đạo luật cơ bản có hiệu lực pháp lý cao nhất của nước CHXHCN Việt Nam.",
  },
  {
    level: 2,
    rewardLabel: "+0.2đ CC",
    bonusPoints: 0.2,
    prompt: "Một quy phạm pháp luật đầy đủ tiêu chuẩn gồm những bộ phận nào?",
    options: [
      "Giả định – Quy định – Chế tài",
      "Mở đầu – Nội dung – Kết luận",
      "Chủ thể – Khách thể – Nội dung",
      "Cơ sở – Nguyên tắc – Hình phạt",
    ],
    correctIndex: 0,
    advisorTip: "Hãy nhớ công thức 3 bước: Trong hoàn cảnh nào? Phải làm gì? Vi phạm thì bị gì?",
    explanation: "Cấu trúc tiêu chuẩn của quy phạm pháp luật gồm Giả định, Quy định và Chế tài.",
  },
  {
    level: 3,
    rewardLabel: "+0.3đ CC",
    bonusPoints: 0.3,
    prompt: "Theo Điều 38 Hiến pháp 2013, mọi người có quyền cơ bản nào liên quan trực tiếp đến ngành Y?",
    options: [
      "Quyền tự do thương mại quốc tế",
      "Quyền được bảo vệ, chăm sóc sức khỏe",
      "Quyền sở hữu đất đai tuyệt đối",
      "Quyền miễn đóng bảo hiểm xã hội",
    ],
    correctIndex: 1,
    advisorTip: "Điều 38 khẳng định quyền bình đẳng trong sử dụng các dịch vụ y tế.",
    explanation: "Điều 38 Hiến pháp 2013 bảo đảm quyền được bảo vệ, chăm sóc sức khỏe cho mọi người.",
  },
  {
    level: 4,
    rewardLabel: "+0.4đ CC",
    bonusPoints: 0.4,
    prompt: "Loại trách nhiệm pháp lý nào có chế tài nghiêm khắc nhất và chỉ do Tòa án áp dụng?",
    options: [
      "Trách nhiệm kỷ luật",
      "Trách nhiệm hành chính",
      "Trách nhiệm dân sự",
      "Trách nhiệm hình sự",
    ],
    correctIndex: 3,
    advisorTip: "Trách nhiệm này áp dụng đối với hành vi cấu thành tội phạm theo Bộ luật Hình sự.",
    explanation: "Trách nhiệm hình sự có hình phạt nghiêm khắc nhất và chỉ do Tòa án nhân dân tuyên phạt.",
  },
  {
    level: 5,
    rewardLabel: "★ MỐC AN TOÀN (+0.5đ)",
    bonusPoints: 0.5,
    safeMilestone: true,
    prompt: "Theo Điều 230 Bộ luật Dân sự 2015, khi nhặt được tài sản mà KHÔNG biết địa chỉ người đánh rơi, bạn phải làm gì?",
    options: [
      "Giữ lại dùng ngay nếu giá trị nhỏ",
      "Thông báo hoặc giao nộp cho UBND cấp xã hoặc Công an cấp xã gần nhất",
      "Đăng bán thanh lý sau 7 ngày",
      "Chỉ cần cất giữ trong tủ cá nhân 1 năm",
    ],
    correctIndex: 1,
    advisorTip: "Cần có cơ quan có thẩm quyền thực hiện thông báo công khai để chủ sở hữu nhận lại.",
    explanation: "Khoản 1 Điều 230 BLDS 2015 yêu cầu thông báo hoặc giao nộp cho UBND/Công an cấp xã nơi gần nhất.",
  },
  {
    level: 6,
    rewardLabel: "+0.7đ CC",
    bonusPoints: 0.7,
    prompt: "Khi sử dụng hình ảnh cá nhân của một sinh viên trưởng thành cho mục đích quảng cáo thương mại (không có thỏa thuận miễn), cần đáp ứng điều kiện gì?",
    options: [
      "Chỉ cần xin phép người chụp ảnh",
      "Phải được người có hình ảnh đồng ý và trả thù lao",
      "Chỉ cần ghi rõ nguồn trên bài đăng",
      "Không cần xin phép nếu chụp ở nơi công cộng",
    ],
    correctIndex: 1,
    advisorTip: "Tham chiếu Điều 32 BLDS 2015 về quyền của cá nhân đối với hình ảnh.",
    explanation: "Điều 32 BLDS 2015 quy định sử dụng hình ảnh cá nhân phải được sự đồng ý và trả thù lao khi dùng cho mục đích thương mại.",
  },
  {
    level: 7,
    rewardLabel: "+0.9đ CC",
    bonusPoints: 0.9,
    prompt: "Hành vi bác sĩ vô ý do cẩu thả dẫn đến sai sót chuyên môn gây tổn hại sức khỏe người bệnh phát sinh trách nhiệm bồi thường thiệt hại thuộc loại nào?",
    options: [
      "Trách nhiệm dân sự",
      "Trách nhiệm chính trị",
      "Trách nhiệm công đoàn",
      "Không phát sinh trách nhiệm vì là lỗi vô ý",
    ],
    correctIndex: 0,
    advisorTip: "Nghĩa vụ bù đắp tổn thất vật chất và tinh thần cho người bị thiệt hại thuộc lĩnh vực dân sự.",
    explanation: "Bồi thường thiệt hại ngoài hợp đồng về sức khỏe, tính mạng thuộc trách nhiệm dân sự.",
  },
  {
    level: 8,
    rewardLabel: "+1.1đ CC",
    bonusPoints: 1.1,
    prompt: "Trong Luật Khám bệnh, chữa bệnh 2023, nguyên tắc 'Informed Consent' bảo vệ quyền gì của người bệnh?",
    options: [
      "Quyền tự ý thay đổi liều thuốc trong hồ sơ bệnh án",
      "Quyền được giải thích đầy đủ lợi ích, nguy cơ và tự quyết định đồng ý hoặc từ chối điều trị",
      "Quyền yêu cầu xem bệnh án của bệnh nhân cùng phòng",
      "Quyền miễn toàn bộ thủ tục hành chính khi ra viện",
    ],
    correctIndex: 1,
    advisorTip: "Sự đồng ý chỉ có giá trị pháp lý khi người bệnh đã được tư vấn rõ ràng.",
    explanation: "Người bệnh có quyền được thông tin, giải thích rõ và tự quyết định đồng ý hay từ chối can thiệp y khoa.",
  },
  {
    level: 9,
    rewardLabel: "+1.3đ CC",
    bonusPoints: 1.3,
    prompt: "Theo Điều 117 BLDS 2015, nếu một hợp đồng có đầy đủ chữ ký và nội dung hợp pháp nhưng một bên bị đe dọa ép buộc ký kết thì vi phạm điều kiện nào?",
    options: [
      "Năng lực pháp luật dân sự",
      "Hình thức công chứng của hợp đồng",
      "Chủ thể tham gia giao dịch hoàn toàn tự nguyện",
      "Địa điểm ký kết giao dịch",
    ],
    correctIndex: 2,
    advisorTip: "Điểm b khoản 1 Điều 117 nhấn mạnh yếu tố ý chí tự do của các bên.",
    explanation: "Giao dịch dân sự chỉ có hiệu lực khi chủ thể tham gia hoàn toàn tự nguyện; bị cưỡng ép làm giao dịch vô hiệu.",
  },
  {
    level: 10,
    rewardLabel: "👑 TRẠNG NGUYÊN (+1.5đ)",
    bonusPoints: 1.5,
    safeMilestone: true,
    prompt: "Theo Bộ luật Hình sự hiện hành, người từ đủ bao nhiêu tuổi phải chịu trách nhiệm hình sự về MỌI tội phạm (trừ trường hợp luật có quy định khác)?",
    options: ["Từ đủ 14 tuổi", "Từ đủ 15 tuổi", "Từ đủ 16 tuổi", "Từ đủ 18 tuổi"],
    correctIndex: 2,
    advisorTip: "Từ đủ 14 đến dưới 16 chỉ chịu trách nhiệm với tội rất nghiêm trọng/đặc biệt nghiêm trọng nhất định.",
    explanation: "Điều 12 Bộ luật Hình sự quy định người từ đủ 16 tuổi trở lên phải chịu trách nhiệm hình sự về mọi tội phạm.",
  },
];

function playTone(kind: "select" | "win" | "wrong" | "lifeline", enabled: boolean) {
  if (!enabled) return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const playNote = (freq: number, offset: number, dur: number, type: OscillatorType = "triangle") => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + offset);
      g.gain.setValueAtTime(0.12, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.02);
    };
    if (kind === "select") playNote(520, 0, 0.12);
    if (kind === "lifeline") {
      playNote(440, 0, 0.1);
      playNote(660, 0.1, 0.15);
    }
    if (kind === "win") {
      playNote(523.25, 0, 0.12);
      playNote(659.25, 0.1, 0.12);
      playNote(783.99, 0.2, 0.25);
    }
    if (kind === "wrong") {
      playNote(260, 0, 0.18, "sawtooth");
      playNote(185, 0.18, 0.3, "sawtooth");
    }
  } catch {}
}

interface MillionaireLawGameProps {
  role: "lecturer" | "student";
  students?: PublicUser[];
  onRewardSaved?: () => void;
}

export function MillionaireLawGame({
  role,
  students = [],
  onRewardSaved,
}: MillionaireLawGameProps) {
  const [phase, setPhase] = useState<"intro" | "playing" | "ended">("intro");
  const [hotSeatStudentId, setHotSeatStudentId] = useState<string>(students[0]?.id || "");
  const [soundOn, setSoundOn] = useState(true);

  const [levelIdx, setLevelIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(30);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);

  // 3 Classic Lifelines
  const [used5050, setUsed5050] = useState(false);
  const [eliminatedOpts, setEliminatedOpts] = useState<number[]>([]);
  const [usedAudience, setUsedAudience] = useState(false);
  const [audiencePoll, setAudiencePoll] = useState<number[] | null>(null);
  const [usedAdvisor, setUsedAdvisor] = useState(false);
  const [advisorNote, setAdvisorNote] = useState<string | null>(null);

  // Final result
  const [endReason, setEndReason] = useState<"champion" | "stopped" | "wrong" | "timeout">("champion");
  const [earnedBonus, setEarnedBonus] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [rewardMsg, setRewardMsg] = useState<string | null>(null);
  const [savingReward, setSavingReward] = useState(false);

  const currentQ = MILLIONAIRE_BANK[levelIdx];
  const hotSeatStudent = useMemo(
    () => students.find((s) => s.id === hotSeatStudentId) || null,
    [students, hotSeatStudentId]
  );

  const startNewRun = () => {
    setPhase("playing");
    setLevelIdx(0);
    setTimeLeft(30);
    setSelectedIdx(null);
    setRevealed(false);
    setUsed5050(false);
    setEliminatedOpts([]);
    setUsedAudience(false);
    setAudiencePoll(null);
    setUsedAdvisor(false);
    setAdvisorNote(null);
    setEarnedBonus(0);
    setCorrectCount(0);
    setRewardMsg(null);
  };

  const persistBonusIfEligible = async (
    bonus: number,
    correct: number,
    targetStudentId?: string
  ) => {
    if (bonus <= 0) return;
    if (role === "lecturer" && !targetStudentId) return;
    setSavingReward(true);
    try {
      const res = await fetch("/api/games/activity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activityKey: "millionaire",
          studentId: role === "lecturer" ? targetStudentId : undefined,
          score: correct * 100,
          correctCount: correct,
          totalQuestions: MILLIONAIRE_BANK.length,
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
  };

  const finishGame = (
    reason: "champion" | "stopped" | "wrong" | "timeout",
    finalBonus: number,
    finalCorrect: number
  ) => {
    setEndReason(reason);
    setEarnedBonus(finalBonus);
    setCorrectCount(finalCorrect);
    setPhase("ended");
    if (role === "student" && finalBonus > 0) {
      void persistBonusIfEligible(finalBonus, finalCorrect);
    }
  };

  // Countdown timer during active question
  useEffect(() => {
    if (phase !== "playing" || revealed) return;
    if (timeLeft <= 0) {
      playTone("wrong", soundOn);
      const safeBonus = levelIdx >= 5 ? 0.5 : 0;
      finishGame("timeout", safeBonus, levelIdx);
      return;
    }
    const t = setTimeout(() => setTimeLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, revealed, timeLeft]);

  const handleChooseOption = (idx: number) => {
    if (revealed || eliminatedOpts.includes(idx)) return;
    setSelectedIdx(idx);
    playTone("select", soundOn);

    setTimeout(() => {
      setRevealed(true);
      const isRight = idx === currentQ.correctIndex;
      if (isRight) {
        playTone("win", soundOn);
        const nextCorrect = levelIdx + 1;
        setCorrectCount(nextCorrect);
        setEarnedBonus(currentQ.bonusPoints);
        if (levelIdx === MILLIONAIRE_BANK.length - 1) {
          setTimeout(() => finishGame("champion", currentQ.bonusPoints, nextCorrect), 1400);
        }
      } else {
        playTone("wrong", soundOn);
        const safeBonus = levelIdx >= 5 ? 0.5 : 0;
        setTimeout(() => finishGame("wrong", safeBonus, levelIdx), 1600);
      }
    }, 650);
  };

  const handleNextLevel = () => {
    setLevelIdx((i) => i + 1);
    setSelectedIdx(null);
    setRevealed(false);
    setTimeLeft(30);
    setEliminatedOpts([]);
    setAudiencePoll(null);
    setAdvisorNote(null);
  };

  const handleStopAndKeep = () => {
    const secured = levelIdx > 0 ? MILLIONAIRE_BANK[levelIdx - 1].bonusPoints : 0;
    finishGame("stopped", secured, levelIdx);
  };

  const trigger5050 = () => {
    if (used5050 || revealed) return;
    playTone("lifeline", soundOn);
    const wrongs = [0, 1, 2, 3].filter((i) => i !== currentQ.correctIndex);
    const toRemove = wrongs.sort(() => Math.random() - 0.5).slice(0, 2);
    setEliminatedOpts(toRemove);
    setUsed5050(true);
  };

  const triggerAudience = () => {
    if (usedAudience || revealed) return;
    playTone("lifeline", soundOn);
    const rightPct = Math.max(46, 76 - levelIdx * 3) + Math.floor(Math.random() * 10);
    let rem = 100 - rightPct;
    const poll = [0, 0, 0, 0];
    poll[currentQ.correctIndex] = rightPct;
    const others = [0, 1, 2, 3].filter(
      (i) => i !== currentQ.correctIndex && !eliminatedOpts.includes(i)
    );
    others.forEach((optIdx, idx) => {
      if (idx === others.length - 1) {
        poll[optIdx] = rem;
      } else {
        const slice = Math.floor(Math.random() * (rem + 1));
        poll[optIdx] = slice;
        rem -= slice;
      }
    });
    setAudiencePoll(poll);
    setUsedAudience(true);
  };

  const triggerAdvisor = () => {
    if (usedAdvisor || revealed) return;
    playTone("lifeline", soundOn);
    setAdvisorNote(currentQ.advisorTip);
    setUsedAdvisor(true);
  };

  return (
    <div className="overflow-hidden rounded-3xl border-2 border-[#004389]/30 bg-gradient-to-br from-[#041430] via-[#072659] to-[#2c0920] text-white shadow-2xl">
      {/* Top Studio Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-black/25 px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400 text-slate-900 shadow">
            <Crown className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">
              GHẾ NÓNG PHÁP LUẬT ĐẠI CƯƠNG · CTUMP
            </p>
            <h3 className="text-base font-extrabold text-white sm:text-lg">
              Ai Là Triệu Phú Pháp Lý
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {role === "lecturer" && hotSeatStudent && phase !== "intro" && (
            <span className="rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-amber-200">
              Ghế nóng: {hotSeatStudent.fullName} ({hotSeatStudent.studentCode})
            </span>
          )}
          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            className="rounded-xl border border-white/15 bg-white/10 p-2 text-white hover:bg-white/20"
            title={soundOn ? "Tắt âm thanh" : "Bật âm thanh"}
          >
            {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* INTRO SCREEN */}
      {phase === "intro" && (
        <div className="grid gap-6 p-6 lg:grid-cols-12 sm:p-8">
          <div className="space-y-4 lg:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-bold text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              10 Mốc Câu Hỏi · 3 Quyền Trợ Giúp · Cộng Điểm Chuyên Cần
            </span>
            <h4 className="text-2xl font-extrabold leading-tight sm:text-3xl">
              Chinh phục 10 câu hỏi để trở thành{" "}
              <span className="text-amber-300">Trạng Nguyên Pháp Lý CTUMP</span>
            </h4>
            <ul className="space-y-2 text-sm text-blue-100/90">
              <li className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" />
                Vượt qua <strong>Mốc An Toàn #5</strong> đảm bảo chắc chắn{" "}
                <strong className="text-amber-300">+0.5đ chuyên cần</strong>.
              </li>
              <li className="flex items-center gap-2">
                <Crown className="h-4 w-4 shrink-0 text-amber-300" />
                Chinh phục <strong>Mốc #10</strong> nhận trọn{" "}
                <strong className="text-emerald-300">+1.5đ thưởng chuyên cần</strong>!
              </li>
              <li className="flex items-center gap-2">
                <PhoneCall className="h-4 w-4 shrink-0 text-sky-300" />
                Sử dụng 3 quyền trợ giúp: <strong>50:50</strong>,{" "}
                <strong>Hỏi ý kiến Giảng đường</strong>, và <strong>Gọi Cố vấn Pháp lý</strong>.
              </li>
            </ul>

            {role === "lecturer" && students.length > 0 && (
              <div className="rounded-2xl border border-white/15 bg-white/10 p-4">
                <label className="mb-1.5 block text-xs font-bold text-amber-200">
                  Chọn sinh viên ngồi Ghế Nóng (để cộng điểm thưởng chuyên cần khi kết thúc):
                </label>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={hotSeatStudentId}
                    onChange={(e) => setHotSeatStudentId(e.target.value)}
                    className="flex-1 rounded-xl border border-white/20 bg-[#061c42] px-3 py-2 text-sm font-semibold text-white"
                  >
                    {students.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.fullName} ({st.studentCode} · {st.className})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const pick = students[Math.floor(Math.random() * students.length)];
                      if (pick) setHotSeatStudentId(pick.id);
                    }}
                    className="rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-900 hover:bg-amber-300"
                  >
                    Chọn ngẫu nhiên
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={startNewRun}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-300 px-7 py-3.5 text-sm font-extrabold text-slate-950 shadow-lg transition hover:brightness-105"
            >
              <Play className="h-5 w-5" />
              Bắt đầu ngồi Ghế Nóng ngay!
            </button>
          </div>

          {/* Prize Ladder Preview */}
          <div className="rounded-2xl border border-white/15 bg-black/30 p-4 lg:col-span-5">
            <p className="mb-2 text-center text-xs font-bold uppercase tracking-wider text-amber-300">
              Thang Điểm Thưởng Chuyên Cần
            </p>
            <div className="space-y-1">
              {[...MILLIONAIRE_BANK].reverse().map((q) => (
                <div
                  key={q.level}
                  className={`flex items-center justify-between rounded-lg px-3 py-1.5 text-xs font-bold ${
                    q.safeMilestone
                      ? "bg-amber-400/20 text-amber-300 ring-1 ring-amber-400/40"
                      : "text-blue-100/80"
                  }`}
                >
                  <span>Câu {q.level}</span>
                  <span>{q.rewardLabel}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE PLAYING SCREEN */}
      {phase === "playing" && currentQ && (
        <div className="grid gap-5 p-5 lg:grid-cols-12 sm:p-6">
          <div className="space-y-4 lg:col-span-8">
            {/* Lifelines + Clock Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={used5050 || revealed}
                  onClick={trigger5050}
                  className={`rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                    used5050
                      ? "border-white/10 bg-white/5 text-white/30 line-through"
                      : "border-amber-400/50 bg-amber-400/15 text-amber-300 hover:bg-amber-400 hover:text-slate-900"
                  }`}
                >
                  50:50
                </button>
                <button
                  type="button"
                  disabled={usedAudience || revealed}
                  onClick={triggerAudience}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                    usedAudience
                      ? "border-white/10 bg-white/5 text-white/30 line-through"
                      : "border-sky-400/50 bg-sky-400/15 text-sky-200 hover:bg-sky-400 hover:text-slate-900"
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  Hỏi Giảng đường
                </button>
                <button
                  type="button"
                  disabled={usedAdvisor || revealed}
                  onClick={triggerAdvisor}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                    usedAdvisor
                      ? "border-white/10 bg-white/5 text-white/30 line-through"
                      : "border-emerald-400/50 bg-emerald-400/15 text-emerald-200 hover:bg-emerald-400 hover:text-slate-900"
                  }`}
                >
                  <PhoneCall className="h-3.5 w-3.5" />
                  Gọi Cố vấn
                </button>
              </div>

              <div className="flex items-center gap-2">
                {levelIdx > 0 && !revealed && (
                  <button
                    type="button"
                    onClick={handleStopAndKeep}
                    className="inline-flex items-center gap-1 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20"
                  >
                    <HandCoins className="h-3.5 w-3.5 text-amber-300" />
                    Dừng bảo toàn (+{MILLIONAIRE_BANK[levelIdx - 1].bonusPoints}đ)
                  </button>
                )}
                <div
                  className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-mono text-base font-extrabold ${
                    timeLeft <= 8 ? "animate-pulse bg-[#C8102E]" : "bg-white/15"
                  }`}
                >
                  <Clock className="h-4 w-4" />
                  {timeLeft}s
                </div>
              </div>
            </div>

            {/* Question Box */}
            <div className="rounded-2xl border-2 border-amber-400/40 bg-black/35 p-5 sm:p-6">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Câu hỏi số {currentQ.level} / 10 · Giá trị: {currentQ.rewardLabel}
              </p>
              <h4 className="mt-2 text-lg font-extrabold leading-relaxed text-white sm:text-xl">
                {currentQ.prompt}
              </h4>
            </div>

            {/* Audience Poll Bar Chart */}
            {audiencePoll && (
              <div className="rounded-2xl border border-sky-400/30 bg-sky-950/50 p-4">
                <p className="mb-2.5 text-xs font-bold text-sky-200">
                  📊 Kết quả bình chọn từ Giảng đường CTUMP:
                </p>
                <div className="grid grid-cols-4 gap-3 text-center">
                  {audiencePoll.map((pct, i) => (
                    <div key={i} className="flex flex-col items-center">
                      <span className="text-xs font-extrabold text-amber-300">{pct}%</span>
                      <div className="mt-1 flex h-20 w-8 items-end overflow-hidden rounded-t-lg bg-white/10">
                        <div
                          className="w-full rounded-t-lg bg-gradient-to-t from-[#0B5ED7] to-sky-300 transition-all duration-500"
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span className="mt-1 text-xs font-bold">{"ABCD"[i]}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Legal Advisor Hint */}
            {advisorNote && (
              <div className="rounded-2xl border border-emerald-400/35 bg-emerald-950/50 p-3.5 text-xs text-emerald-100">
                <strong className="text-emerald-300">📞 Cố vấn Pháp lý CTUMP tư vấn:</strong>{" "}
                &ldquo;{advisorNote}&rdquo;
              </div>
            )}

            {/* 4 Classic Millionaire Options */}
            <div className="grid gap-3 sm:grid-cols-2">
              {currentQ.options.map((opt, idx) => {
                const eliminated = eliminatedOpts.includes(idx);
                const isSelected = selectedIdx === idx;
                const isRight = idx === currentQ.correctIndex;

                let style =
                  "border-white/20 bg-white/10 text-white hover:border-amber-300 hover:bg-white/20";
                if (eliminated) {
                  style = "border-white/5 bg-white/5 text-white/20 line-through cursor-not-allowed";
                } else if (revealed) {
                  if (isRight) {
                    style = "border-emerald-400 bg-emerald-600 text-white shadow-lg";
                  } else if (isSelected) {
                    style = "border-red-400 bg-[#C8102E] text-white";
                  } else {
                    style = "border-white/10 bg-white/5 text-white/50";
                  }
                } else if (isSelected) {
                  style = "border-amber-300 bg-amber-400 text-slate-950 font-extrabold";
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={eliminated || revealed || selectedIdx !== null}
                    onClick={() => handleChooseOption(idx)}
                    className={`flex items-start gap-3 rounded-2xl border-2 p-4 text-left text-sm font-semibold transition ${style}`}
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-black/30 text-xs font-extrabold text-amber-300">
                      {"ABCD"[idx]}
                    </span>
                    <span className="leading-snug">{opt}</span>
                  </button>
                );
              })}
            </div>

            {/* Explanation & Next Level Button */}
            {revealed && selectedIdx === currentQ.correctIndex && levelIdx < MILLIONAIRE_BANK.length - 1 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/40 bg-emerald-950/60 p-4">
                <div className="text-xs text-emerald-100">
                  <p className="font-extrabold text-emerald-300">
                    ✓ CHÍNH XÁC! Bạn đã đạt {currentQ.rewardLabel}
                  </p>
                  <p className="mt-1">{currentQ.explanation}</p>
                </div>
                <button
                  type="button"
                  onClick={handleNextLevel}
                  className="shrink-0 rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
                >
                  Tiến lên Câu {currentQ.level + 1} →
                </button>
              </div>
            )}
          </div>

          {/* Right: Live Ladder */}
          <div className="rounded-2xl border border-white/15 bg-black/30 p-4 lg:col-span-4">
            <p className="mb-2 text-center text-xs font-bold uppercase tracking-wider text-amber-300">
              Tiến trình chinh phục
            </p>
            <div className="space-y-1">
              {[...MILLIONAIRE_BANK].reverse().map((q) => {
                const isCurrent = q.level === currentQ.level;
                const isPassed = q.level < currentQ.level;
                return (
                  <div
                    key={q.level}
                    className={`flex items-center justify-between rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      isCurrent
                        ? "bg-amber-400 text-slate-950 shadow"
                        : isPassed
                          ? "bg-emerald-500/20 text-emerald-300"
                          : q.safeMilestone
                            ? "bg-white/10 text-amber-200"
                            : "text-blue-100/65"
                    }`}
                  >
                    <span>
                      {isPassed ? "✓ " : ""}Câu {q.level}
                    </span>
                    <span>{q.rewardLabel}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* END SCREEN */}
      {phase === "ended" && (
        <div className="p-6 text-center sm:p-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-400/20 text-amber-300">
            {endReason === "champion" ? (
              <Trophy className="h-9 w-9" />
            ) : earnedBonus > 0 ? (
              <Award className="h-9 w-9" />
            ) : (
              <XCircle className="h-9 w-9 text-red-400" />
            )}
          </div>
          <h4 className="mt-4 text-2xl font-extrabold text-white">
            {endReason === "champion"
              ? "👑 CHÚC MỪNG TRẠNG NGUYÊN PHÁP LÝ CTUMP!"
              : endReason === "stopped"
                ? "Dừng cuộc chơi thành công — Bảo toàn điểm thưởng!"
                : endReason === "timeout"
                  ? "Hết giờ suy nghĩ!"
                  : "Rất tiếc — Đáp án chưa chính xác!"}
          </h4>
          <p className="mt-2 text-sm text-blue-100">
            Trả lời đúng <strong>{correctCount}/10 câu hỏi</strong> · Điểm thưởng chuyên cần đạt
            được:{" "}
            <strong className="text-lg text-amber-300">+{earnedBonus} điểm</strong>
          </p>

          {role === "lecturer" && earnedBonus > 0 && hotSeatStudent && !rewardMsg && (
            <div className="mt-5 flex justify-center">
              <button
                type="button"
                disabled={savingReward}
                onClick={() =>
                  void persistBonusIfEligible(earnedBonus, correctCount, hotSeatStudent.id)
                }
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-extrabold text-white shadow-lg hover:bg-emerald-600"
              >
                <CheckCircle2 className="h-5 w-5" />
                {savingReward
                  ? "Đang cộng điểm..."
                  : `Cộng +${earnedBonus}đ chuyên cần cho ${hotSeatStudent.fullName}`}
              </button>
            </div>
          )}

          {rewardMsg && (
            <div className="mx-auto mt-4 max-w-md rounded-xl bg-emerald-900/60 p-3 text-xs font-bold text-emerald-200">
              {rewardMsg}
            </div>
          )}

          <div className="mt-6 flex justify-center gap-3">
            <button
              type="button"
              onClick={startNewRun}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-300"
            >
              <RotateCcw className="h-4 w-4" />
              Chơi lượt mới
            </button>
            <button
              type="button"
              onClick={() => setPhase("intro")}
              className="rounded-xl border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/20"
            >
              Đổi người chơi / Về sảnh
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
