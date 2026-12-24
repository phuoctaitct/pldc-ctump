"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  BookOpen,
  CheckCircle2,
  Compass,
  KeyRound,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Trophy,
} from "lucide-react";
import type { PublicUser } from "@/lib/types";

interface CaseItem {
  location: string;
  evidence: string;
  scenario: string;
  options: [string, string, string];
  correctIndex: number;
  articleNumber: number;
  articleTitle: string;
  explanation: string;
  hint: string;
}

interface MissionPack {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  lawRefLabel: string;
  lawRefUrl: string;
  discussionQuestion: string;
  discussionAnswer: string;
  cases: [CaseItem, CaseItem, CaseItem, CaseItem];
}

const MISSION_PACKS: MissionPack[] = [
  {
    id: "blds_2015",
    badge: "HỒ SƠ 01 · NGÀY HỘI Y DƯỢC",
    title: "Mật mã công lý — Rương Học Bổng",
    subtitle:
      "Chiếc rương học bổng giữa sân trường CTUMP bị khóa. Bốn vật chứng quanh 4 tòa nhà giữ 4 điều luật của Bộ luật Dân sự 2015 để mở khóa rương.",
    lawRefLabel: "Bộ luật Dân sự 91/2015/QH13",
    lawRefUrl:
      "https://vbpl.vn/FileData/TW/Lists/vbpq/Attachments/95942/VanBanGoc_91.2015.QH13.P1.pdf",
    discussionQuestion:
      "Thảo luận cuối giờ: Nếu An biết địa chỉ người đánh rơi chiếc ví thì cách xử lý thay đổi thế nào?",
    discussionAnswer:
      "Khoản 1 Điều 230 BLDS 2015 yêu cầu người nhặt được phải thông báo hoặc trả lại tài sản trực tiếp cho người đánh rơi nếu biết địa chỉ của họ.",
    cases: [
      {
        location: "Sảnh đón",
        evidence: "Chiếc ví",
        scenario:
          "Tại ngày hội, An nhặt được ví và không biết địa chỉ người đánh rơi. An phải làm gì theo Bộ luật Dân sự?",
        options: [
          "Giữ ví đúng một năm tính từ lúc nhặt",
          "Thông báo hoặc giao nộp cho UBND cấp xã hoặc công an cấp xã gần nhất",
          "Chỉ đăng tin trong nhóm lớp rồi giữ ví",
        ],
        correctIndex: 1,
        articleNumber: 230,
        articleTitle: "Điều 230 · BLDS 2015",
        explanation:
          "Khoản 1 yêu cầu thông báo hoặc giao nộp để cơ quan có thẩm quyền thông báo công khai. Mốc một năm ở khoản 2 tính từ ngày thông báo công khai.",
        hint: "Ai có thẩm quyền thông báo công khai tài sản nhặt được?",
      },
      {
        location: "Studio",
        evidence: "Ảnh chân dung",
        scenario:
          "Nhà tài trợ muốn dùng ảnh chụp riêng của một sinh viên trưởng thành để quảng cáo. Không có ngoại lệ hay thỏa thuận miễn thù lao. Cần làm gì?",
        options: [
          "Xin sinh viên đồng ý và trả thù lao",
          "Chỉ cần người chụp đồng ý",
          "Chỉ cần ghi tên sinh viên",
        ],
        correctIndex: 0,
        articleNumber: 32,
        articleTitle: "Điều 32 · BLDS 2015",
        explanation:
          "Khoản 1 bảo vệ quyền của cá nhân đối với hình ảnh. Khi sử dụng vì mục đích thương mại, phải trả thù lao cho người có hình ảnh trừ khi có thỏa thuận khác.",
        hint: "Phân biệt quyền của người chụp ảnh và quyền nhân thân của người trong ảnh.",
      },
      {
        location: "Phòng tư vấn",
        evidence: "Lá thư",
        scenario:
          "Một người trưởng thành gửi riêng cho tư vấn viên thông tin sức khỏe thuộc bí mật cá nhân. CLB muốn công khai tên và nội dung thư. Không có ngoại lệ luật định. Ai cần đồng ý?",
        options: [
          "Trưởng câu lạc bộ",
          "Người quản lý hộp thư",
          "Chính người có thông tin riêng tư",
        ],
        correctIndex: 2,
        articleNumber: 38,
        articleTitle: "Điều 38 · BLDS 2015",
        explanation:
          "Khoản 2 yêu cầu sự đồng ý của người có bí mật cá nhân khi công khai thông tin, trừ trường hợp luật có quy định khác. Việc gửi để tư vấn chưa phải đồng ý công khai.",
        hint: "Người nhận thư tư vấn được phép sử dụng thông tin cá nhân đến phạm vi nào?",
      },
      {
        location: "Văn phòng",
        evidence: "Bản cam kết",
        scenario:
          "Một bên bị ép buộc ký hợp đồng tài trợ dù đủ năng lực và nội dung hợp pháp. Điều kiện có hiệu lực nào bị ảnh hưởng trực tiếp?",
        options: [
          "Năng lực pháp luật",
          "Sự tự nguyện của chủ thể",
          "Hình thức văn bản",
        ],
        correctIndex: 1,
        articleNumber: 117,
        articleTitle: "Điều 117 · BLDS 2015",
        explanation:
          "Điểm b khoản 1 Điều 117 đòi hỏi chủ thể tham gia giao dịch dân sự hoàn toàn tự nguyện. Chữ ký không tự chứng minh ý chí tự nguyện.",
        hint: "Hãy phân biệt việc có chữ ký trên giấy với ý chí tự nguyện khi ký.",
      },
    ],
  },
  {
    id: "y_te_2023",
    badge: "HỒ SƠ 02 · PHÁP LUẬT Y TẾ",
    title: "Mật mã Y đức — Rương Hồ Sơ Lâm Sàng",
    subtitle:
      "Bốn tình huống pháp lý tại Bệnh viện Trường Đại học Y Dược Cần Thơ. Khám phá 4 phòng ban, thu thập số Điều Luật Khám bệnh, chữa bệnh 2023 để mở rương!",
    lawRefLabel: "Luật Khám bệnh, chữa bệnh số 15/2023/QH15",
    lawRefUrl: "https://vbpl.vn/TW/Pages/vbpq-toanvan.aspx?ItemID=158614",
    discussionQuestion:
      "Thảo luận cuối giờ: Trong tình huống cấp cứu tối khẩn cấp không có người thân, bác sĩ xử lý quyền đồng ý điều trị thế nào?",
    discussionAnswer:
      "Người hành nghề ưu tiên cứu sống người bệnh trước, thực hiện hội chẩn và lập biên bản chuyên môn theo quy định pháp luật khám chữa bệnh.",
    cases: [
      {
        location: "Khoa Cấp Cứu",
        evidence: "Hồ sơ trực đêm",
        scenario:
          "Bệnh nhân tai nạn giao thông nặng được đưa vào cấp cứu nhưng chưa đóng tạm ứng viện phí. Cơ sở y tế phải xử lý thế nào?",
        options: [
          "Tạm hoãn xử trí đến khi người nhà nộp đủ tiền",
          "Tiếp nhận cấp cứu kịp thời ngay lập tức, không được từ chối vì lý do tài chính",
          "Yêu cầu chuyển tuyến ngay dù chưa sơ cứu ổn định",
        ],
        correctIndex: 1,
        articleNumber: 7,
        articleTitle: "Điều 7 · Luật KBCB 2023",
        explanation:
          "Luật nghiêm cấm hành vi từ chối hoặc cố ý chậm cấp cứu người bệnh. Bảo vệ tính mạng luôn là ưu tiên tối thượng.",
        hint: "Hành vi nào bị nghiêm cấm tuyệt đối tại Khoa Cấp cứu?",
      },
      {
        location: "Phòng Bệnh Án",
        evidence: "Tập hồ sơ kín",
        scenario:
          "Sinh viên thực tập muốn đăng kết quả xét nghiệm kèm họ tên, ảnh mặt bệnh nhân lên nhóm học tập công khai trên mạng xã hội. Điều này đúng hay sai?",
        options: [
          "Vi phạm quyền giữ bí mật thông tin trong hồ sơ bệnh án của người bệnh",
          "Được phép nếu nhằm mục đích ôn thi",
          "Được phép nếu không ghi địa chỉ nhà",
        ],
        correctIndex: 0,
        articleNumber: 10,
        articleTitle: "Điều 10 · Luật KBCB 2023",
        explanation:
          "Người bệnh có quyền được giữ bí mật thông tin về tình trạng sức khỏe và đời tư được ghi trong hồ sơ bệnh án.",
        hint: "Nghiên cứu học tập cần ẩn danh hoàn toàn thông tin định danh người bệnh.",
      },
      {
        location: "Phòng Hội Chẩn",
        evidence: "Phiếu cam kết mổ",
        scenario:
          "Trước khi tiến hành phẫu thuật phiên có nguy cơ tai biến, bác sĩ cần thực hiện thủ tục gì với người bệnh đủ năng lực hành vi?",
        options: [
          "Tự quyết định mổ ngay để tiết kiệm thời gian",
          "Chỉ cần báo miệng cho điều dưỡng",
          "Giải thích rõ lợi ích, nguy cơ và nhận sự đồng ý của người bệnh",
        ],
        correctIndex: 2,
        articleNumber: 11,
        articleTitle: "Điều 11 · Luật KBCB 2023",
        explanation:
          "Người bệnh có quyền được tư vấn đầy đủ và quyền tự quyết định đồng ý hoặc từ chối phương pháp khám chữa bệnh.",
        hint: "Nguyên tắc Informed Consent (Đồng ý sau khi được giải thích).",
      },
      {
        location: "Nhà Thuốc BV",
        evidence: "Đơn thuốc xanh",
        scenario:
          "Hành vi kê đơn thuốc không phù hợp chẩn đoán để nhận hoa hồng từ hãng dược phẩm bị pháp luật xếp vào nhóm nào?",
        options: [
          "Khuyến khích cạnh tranh lành mạnh",
          "Hành vi bị nghiêm cấm — lạm dụng nghề nghiệp trục lợi",
          "Chỉ là lỗi hành chính nhẹ không bị xử lý",
        ],
        correctIndex: 1,
        articleNumber: 69,
        articleTitle: "Điều 69 · Luật KBCB 2023",
        explanation:
          "Người hành nghề bị nghiêm cấm lạm dụng chuyên môn, kê đơn thuốc hoặc chỉ định dịch vụ kỹ thuật vì mục đích vụ lợi.",
        hint: "Liên hệ giữa chuẩn mực Y đức và quy định cấm trục lợi trong hành nghề.",
      },
    ],
  },
];

const POSITIONS: Array<[number, number]> = [
  [-4, 3.6],
  [-4, -3.6],
  [4, -3.6],
  [4, 3.6],
  [0, 0],
];

interface Team {
  name: string;
  points: number;
}

interface TreasureHunt3DGameProps {
  role: "lecturer" | "student";
  students?: PublicUser[];
  onRewardSaved?: () => void;
}

export function TreasureHunt3DGame({
  role,
  students = [],
  onRewardSaved,
}: TreasureHunt3DGameProps) {
  const [packId, setPackId] = useState<string>(MISSION_PACKS[0].id);
  const pack = useMemo(
    () => MISSION_PACKS.find((p) => p.id === packId) || MISSION_PACKS[0],
    [packId]
  );

  // Game State
  const [started, setStarted] = useState(false);
  const [teamInput, setTeamInput] = useState("Công lý, Lẽ phải");
  const [teams, setTeams] = useState<Team[]>([
    { name: "Công lý", points: 0 },
    { name: "Lẽ phải", points: 0 },
  ]);
  const [turn, setTurn] = useState(0);
  const [doneIndices, setDoneIndices] = useState<number[]>([]);
  const [hintShown, setHintShown] = useState<Record<number, boolean>>({});
  const [secondsPerTurn, setSecondsPerTurn] = useState(90);

  // Active modal state
  const [modal, setModal] = useState<
    | null
    | { kind: "case"; caseIdx: number; timeLeft: number; paused: boolean }
    | { kind: "case_result"; caseIdx: number; correct: boolean }
    | { kind: "chest"; pin: string; error: string }
    | { kind: "victory" }
    | { kind: "notes" }
    | { kind: "host" }
  >(null);

  // Attendance Bonus Reward State
  const [rewardStudentIds, setRewardStudentIds] = useState<string[]>([]);
  const [rewardBonusPoints, setRewardBonusPoints] = useState<number>(1.0);
  const [rewardMessage, setRewardMessage] = useState<string | null>(null);
  const [savingReward, setSavingReward] = useState(false);

  // 3D Isometric Canvas Refs (preserving exact 3D engine from user's Mật mã công lý!)
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const angleRef = useRef(0.48);
  const playerPosRef = useRef<{ x: number; z: number }>({ x: 0, z: 2 });
  const targetIdxRef = useRef<number>(-1);
  const hitsRef = useRef<Array<[number, number, number, number, number]>>([]);
  const scaleRef = useRef<number>(30);
  const doneRef = useRef<number[]>(doneIndices);
  const modalOpenRef = useRef<boolean>(false);
  const packRef = useRef<MissionPack>(pack);
  const secondsRef = useRef<number>(secondsPerTurn);

  doneRef.current = doneIndices;
  modalOpenRef.current = modal !== null;
  packRef.current = pack;
  secondsRef.current = secondsPerTurn;

  const openLocationModal = (idx: number) => {
    if (idx === 4) {
      setModal({ kind: "chest", pin: "", error: "" });
      return;
    }
    if (doneRef.current.includes(idx)) {
      setModal({ kind: "notes" });
      return;
    }
    setModal({
      kind: "case",
      caseIdx: idx,
      timeLeft: secondsRef.current,
      paused: false,
    });
  };

  // Timer tick when a case modal is active
  useEffect(() => {
    if (!modal || modal.kind !== "case" || modal.paused || modal.timeLeft <= 0) return;
    const t = setTimeout(() => {
      setModal((prev) =>
        prev && prev.kind === "case"
          ? { ...prev, timeLeft: Math.max(0, prev.timeLeft - 1) }
          : prev
      );
    }, 1000);
    return () => clearTimeout(t);
  }, [modal]);

  // 3D Isometric Campus Animation Loop
  useEffect(() => {
    if (!started) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const g = canvas.getContext("2d");
    if (!g) return;

    let rafId = 0;
    let last = 0;
    let lastDraw = 0;

    const stone = ["#ffefc9", "#a99780", "#dec9a4"];
    const gold = ["#ffe294", "#b17130", "#efa942"];
    const blue = ["#417185", "#17344c", "#235069"];
    const red = ["#ee8563", "#873c36", "#b95145"];
    const leaf = ["#79cc94", "#21685d", "#38997a"];

    const draw = (t: number) => {
      const W = canvas.clientWidth;
      const H = canvas.clientHeight;
      if (W === 0 || H === 0) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(W * ratio) || canvas.height !== Math.round(H * ratio)) {
        canvas.width = Math.round(W * ratio);
        canvas.height = Math.round(H * ratio);
      }
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      g.clearRect(0, 0, W, H);

      const S = Math.min(W / 19, H / 12.5);
      scaleRef.current = S;
      const A = Math.cos(angleRef.current);
      const B = Math.sin(angleRef.current);

      const project = (u: number, y: number, v: number): [number, number] => [
        W / 2 + S * (u * A - v * B),
        H * 0.54 + S * ((u * B + v * A) * 0.59 - y * 0.807),
      ];

      const face = (points: Array<[number, number, number]>, color: string) => {
        g.beginPath();
        points.forEach((p) => {
          const [px, py] = project(p[0], p[1], p[2]);
          g.lineTo(px, py);
        });
        g.closePath();
        g.fillStyle = color;
        g.fill();
      };

      const box = (
        u: number,
        y: number,
        v: number,
        w: number,
        h: number,
        l: number,
        col: string[]
      ) => {
        const a = u - w / 2;
        const b = u + w / 2;
        const r = v - l / 2;
        const tt = v + l / 2;
        const i = B > 0 ? b : a;
        const j = A > 0 ? tt : r;
        face(
          [
            [i, y, r],
            [i, y, tt],
            [i, y + h, tt],
            [i, y + h, r],
          ],
          col[1] || col[0]
        );
        face(
          [
            [a, y, j],
            [b, y, j],
            [b, y + h, j],
            [a, y + h, j],
          ],
          col[2] || col[0]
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

      const building = (u: number, v: number, i: number) => {
        box(u, 0, v, 3, 0.22, 2.7, stone);
        box(u, 0.22, v, 2, 1.45, 1.6, blue);
        for (const a of [-1.16, 0, 1.16]) {
          for (const b of [-1, 1]) {
            box(u + a, 0.22, v + b, 0.22, 1.52, 0.22, stone);
          }
        }
        box(u, 1.72, v, 3, 0.14, 2.7, gold);
        for (let k = 0; k < 5; k++) {
          box(
            u,
            1.86 + 0.13 * k,
            v,
            3.15 - 0.45 * k,
            0.14,
            2.8 - 0.44 * k,
            [red, blue, leaf, red][i]
          );
        }
        box(u, 2.56, v, 0.16, 0.55, 0.16, gold);
      };

      // Campus base & tile walkways
      box(0, -0.85, 0, 14, 0.8, 14, blue);
      box(0, -0.08, 0, 14, 0.08, 14, leaf);
      for (let a = -6; a <= 6; a++) {
        for (let b = -6; b <= 6; b++) {
          if (Math.abs(a) < 2 || Math.abs(b) < 2 || Math.abs(a) + Math.abs(b) < 6) {
            box(a, 0, b, 0.98, 0.025, 0.98, [(a + b) % 2 ? "#ccceaf" : "#d8dabe"]);
          }
        }
      }

      const objects: Array<[number, number, () => void]> = POSITIONS.slice(0, 4).map(
        ([u, v], i) => [u, v, () => building(u, v, i)]
      );

      // Decorative trees
      for (const k of [-6, 6]) {
        for (const m of [-6, -1, 1, 6]) {
          objects.push([
            k,
            m,
            () => {
              box(k, 0, m, 0.25, 0.8, 0.25, red);
              for (let j = 0; j < 3; j++) {
                box(k, 0.54 + j * 0.48, m, 1.16 - j * 0.31, 0.58, 1.16 - j * 0.31, leaf);
              }
            },
          ]);
        }
      }

      // Central Treasure Chest
      objects.push([
        0,
        0,
        () => {
          box(0, 0.04, 0, 2, 0.23, 2, blue);
          box(0, 0.27, 0, 1.45, 0.9, 1, red);
          box(0, 0.91, 0, 1.5, 0.11, 1.05, gold);
          for (const k of [-0.5, 0.5]) box(k, 0.27, 0, 0.13, 0.94, 1.05, gold);
        },
      ]);

      // Animated Investigator Avatar
      const { x, z } = playerPosRef.current;
      objects.push([
        x,
        z,
        () => {
          for (const k of [-1, 1]) {
            box(
              x + k * 0.13,
              0.04,
              z + (targetIdxRef.current < 0 ? 0 : k * 0.12 * Math.sin(t / 60)),
              0.2,
              0.39,
              0.22,
              blue
            );
          }
          box(x, 0.42, z, 0.57, 0.58, 0.38, red);
          box(x, 1, z, 0.48, 0.44, 0.46, stone);
          box(x, 1.37, z, 0.54, 0.17, 0.52, blue);
          box(x, 1.8 + 0.07 * Math.sin(t / 250), z, 0.19, 0.19, 0.19, gold);
        },
      ]);

      // Painter's depth sort
      objects.sort((a, b) => (a[0] - b[0]) * B + (a[1] - b[1]) * A).forEach((o) => o[2]());

      // Floating clickable labels
      const nextHits: Array<[number, number, number, number, number]> = [];
      g.font = `bold ${W < 600 ? 12 : 14}px system-ui, sans-serif`;
      g.textAlign = "center";

      POSITIONS.forEach(([u, v], i) => {
        const [rawA, b] = project(u, i === 4 ? 1.9 : 3.6, v);
        const isDone = doneRef.current.includes(i);
        const label =
          i === 4
            ? "◆ Rương kho báu"
            : `${isDone ? "✓ " : ""}${packRef.current.cases[i].location}`;
        const w = g.measureText(label).width + 24;
        const a = Math.max(w / 2 + 4, Math.min(W - w / 2 - 4, rawA));
        const clampedB = Math.max(20, b);

        g.fillStyle = i === 4 ? "#ffda87" : isDone ? "#136457" : "#092736";
        g.beginPath();
        g.roundRect(a - w / 2, clampedB - 16, w, 32, 12);
        g.fill();
        g.strokeStyle = i === 4 ? "#fff3c4" : "#4ea5b4";
        g.lineWidth = 1.2;
        g.stroke();

        g.fillStyle = i === 4 ? "#362607" : "#ffffff";
        g.fillText(label, a, clampedB + 5);

        const [pu, pv] = project(u, 1, v);
        nextHits.push([a, clampedB, w, pu, pv]);
      });

      hitsRef.current = nextHits;
    };

    const frame = (t: number) => {
      const step = Math.min(0.1, (t - last) / 1000) * 6;
      last = t;
      if (targetIdxRef.current >= 0 && !modalOpenRef.current) {
        const [u, v] = POSITIONS[targetIdxRef.current];
        const dx = u - playerPosRef.current.x;
        const dz = v - playerPosRef.current.z;
        const r = Math.hypot(dx, dz);
        if (r < (targetIdxRef.current === 4 ? 1.35 : 1.95)) {
          const arrived = targetIdxRef.current;
          targetIdxRef.current = -1;
          openLocationModal(arrived);
        } else {
          playerPosRef.current.x += (step * dx) / r;
          playerPosRef.current.z += (step * dz) / r;
        }
      }
      if (t - lastDraw > 28) {
        draw(t);
        lastDraw = t;
      }
      rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);

    return () => cancelAnimationFrame(rafId);
  }, [started]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (modal) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const a = e.clientX - rect.left;
    const b = e.clientY - rect.top;
    let idx = hitsRef.current.findIndex(
      ([u, v, w]) => Math.abs(a - u) < w / 2 && Math.abs(b - v) < 18
    );
    if (idx < 0) {
      idx = hitsRef.current.findIndex(
        ([, , , pu, pv]) => Math.hypot(a - pu, b - pv) < scaleRef.current * 1.45
      );
    }
    if (idx >= 0) {
      targetIdxRef.current = idx;
    }
  };

  const handleStartMission = () => {
    const parsedTeams =
      role === "student"
        ? [{ name: "Điều tra viên CTUMP", points: 0 }]
        : teamInput
            .split(",")
            .map((s) => s.trim().slice(0, 18))
            .filter(Boolean)
            .slice(0, 4)
            .map((name) => ({ name, points: 0 }));

    if (parsedTeams.length === 0) return;
    setTeams(parsedTeams);
    setTurn(0);
    setDoneIndices([]);
    setHintShown({});
    setRewardMessage(null);
    playerPosRef.current = { x: 0, z: 2 };
    targetIdxRef.current = -1;
    setModal(null);
    setStarted(true);
  };

  const handleAnswerCase = (caseIdx: number, optIdx: number) => {
    const c = pack.cases[caseIdx];
    const ok = optIdx === c.correctIndex;
    setTeams((prev) =>
      prev.map((t, i) => (i === turn ? { ...t, points: t.points + (ok ? 10 : -5) } : t))
    );
    if (ok && !doneIndices.includes(caseIdx)) {
      setDoneIndices((prev) => [...prev, caseIdx]);
    }
    setModal({ kind: "case_result", caseIdx, correct: ok });
  };

  const handleNextTurn = (bonusArgPoints = 0) => {
    if (bonusArgPoints > 0) {
      setTeams((prev) =>
        prev.map((t, i) => (i === turn ? { ...t, points: t.points + bonusArgPoints } : t))
      );
    }
    setTurn((prev) => (prev + 1) % teams.length);
    setModal(null);
  };

  const expectedPin = useMemo(
    () =>
      pack.cases
        .map((c) => c.articleNumber)
        .sort((a, b) => a - b)
        .map((v) => v % 10)
        .join(""),
    [pack]
  );

  const handleUnlockChest = async (pin: string) => {
    if (pin.trim() !== expectedPin) {
      setModal({
        kind: "chest",
        pin,
        error: "Khóa chưa mở! Hãy xếp số Điều luật tăng dần rồi lấy chữ số hàng đơn vị của từng điều.",
      });
      return;
    }
    setModal({ kind: "victory" });

    // If student solved it in self-study mode, automatically record attendance bonus!
    if (role === "student") {
      setSavingReward(true);
      try {
        const res = await fetch("/api/games/activity", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            activityKey: "treasure_3d",
            score: Math.max(40, teams[0]?.points || 40),
            correctCount: 4,
            totalQuestions: 4,
            bonusPoints: 1.0,
          }),
        });
        const data = await res.json();
        if (res.ok) {
          setRewardMessage(data.message);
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
    setRewardMessage(null);
    try {
      const topScore = Math.max(...teams.map((t) => t.points), 40);
      const res = await fetch("/api/games/activity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activityKey: "treasure_3d",
          studentIds: rewardStudentIds,
          score: topScore,
          correctCount: 4,
          totalQuestions: 4,
          bonusPoints: rewardBonusPoints,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setRewardMessage(data.message);
        onRewardSaved?.();
      } else {
        setRewardMessage(data.error || "Không thể cộng điểm.");
      }
    } finally {
      setSavingReward(false);
    }
  };

  // =========================================================================
  // INTRO / MISSION SELECTOR
  // =========================================================================
  if (!started) {
    return (
      <div className="overflow-hidden rounded-3xl border border-[#1d4c5d] bg-[#071e2b] text-[#f5f0dc] shadow-xl">
        <div className="border-b border-[#1d4c5d] bg-[#092332] px-6 py-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#ffd681]">
            CTUMP · TRÒ CHƠI TRUY TÌM KHO BÁU 3D
          </p>
          <h3 className="mt-1 font-serif text-2xl font-bold text-white sm:text-3xl">
            Mật Mã Công Lý — Sân Trường 3D
          </h3>
        </div>

        <div className="grid gap-6 p-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <p className="text-xs font-bold uppercase tracking-wider text-[#95ead6]">
              1. Chọn Hồ sơ vụ án (Bộ tình huống 3D)
            </p>
            <div className="grid gap-3">
              {MISSION_PACKS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPackId(p.id)}
                  className={`rounded-2xl border p-4 text-left transition ${
                    packId === p.id
                      ? "border-[#ffd681] bg-[#123747] shadow-md"
                      : "border-[#285463] bg-[#0d2a38] hover:border-[#4e8a9c]"
                  }`}
                >
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#ffd681]">
                    {p.badge}
                  </span>
                  <h4 className="mt-1 text-base font-bold text-white">{p.title}</h4>
                  <p className="mt-1 text-xs leading-relaxed text-[#c6dad7]">{p.subtitle}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-[#285463] bg-[#0d2c39] p-5 lg:col-span-5">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#ffd681]/15 px-3 py-1 text-xs font-bold text-[#ffd681]">
                <Compass className="h-3.5 w-3.5" />
                Luật chơi &amp; Điểm thưởng chuyên cần
              </div>
              <p className="text-xs leading-relaxed text-[#d1e2df]">
                Điều khiển nhân vật 3D di chuyển qua 4 tòa nhà sân trường để thu thập 4 vật chứng
                pháp lý. Đúng <strong>+10đ</strong>, sai <strong>−5đ</strong>, gợi ý{" "}
                <strong>−3đ</strong>, lập luận sắc bén <strong>+5đ</strong>. Cuối cùng ghép 4 chữ
                số hàng đơn vị của các Điều luật theo thứ tự tăng dần để mở khóa Rương Học Bổng!
              </p>

              {role === "lecturer" && (
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-[#ffd681]">
                    Tên 1–4 đội chơi trên lớp (ngăn cách bởi dấu phẩy)
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={teamInput}
                    onChange={(e) => setTeamInput(e.target.value)}
                    className="w-full rounded-xl border border-[#467079] bg-[#071e2b] px-3.5 py-2.5 text-sm font-semibold text-white focus:border-[#ffd681] focus:outline-none"
                  />
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleStartMission}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#ffcf76] px-5 py-3 text-sm font-extrabold text-[#202d36] shadow-md transition hover:bg-[#ffe4a4]"
            >
              <Sparkles className="h-4 w-4" />
              Vào Sân Trường 3D Khám Phá Ngay →
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ACTIVE 3D ISOMETRIC CAMPUS STAGE
  // =========================================================================
  return (
    <div className="relative overflow-hidden rounded-3xl border border-[#1d4c5d] bg-[#071e2b] text-[#f5f0dc] shadow-2xl">
      {/* Top HUD Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1d4c5d] bg-[#092332] px-4 py-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#ffd681]">
            {pack.badge}
          </p>
          <h3 className="font-serif text-lg font-bold text-white">{pack.title}</h3>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          {teams.map((t, i) => (
            <span
              key={i}
              className={`rounded-lg px-2.5 py-1 ${
                i === turn
                  ? "bg-[#ffcf76] text-[#202d36]"
                  : "bg-[#173d49] text-[#d1e2df]"
              }`}
            >
              {i === turn ? "▶ " : ""}
              {t.name}: {t.points}đ
            </span>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {role === "lecturer" && (
            <button
              type="button"
              onClick={() => setModal({ kind: "host" })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#467079] bg-[#173d49] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#267369]"
            >
              <Settings className="h-3.5 w-3.5" />
              Quản trò
            </button>
          )}
          <button
            type="button"
            onClick={() => setStarted(false)}
            className="inline-flex items-center gap-1 rounded-xl border border-[#467079] bg-[#173d49] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#267369]"
          >
            Đổi hồ sơ
          </button>
        </div>
      </div>

      {/* 3D Isometric Interactive Canvas */}
      <div className="relative h-[460px] w-full sm:h-[520px]">
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          className="h-full w-full cursor-pointer"
          style={{ background: "radial-gradient(#236069, #061928)" }}
        />

        {/* Quick location chips for accessibility & touch devices */}
        <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5">
          {pack.cases.map((c, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                targetIdxRef.current = idx;
              }}
              className={`pointer-events-auto rounded-lg px-2.5 py-1 text-[11px] font-bold shadow transition ${
                doneIndices.includes(idx)
                  ? "bg-[#136457] text-white"
                  : "bg-[#092736]/90 text-[#ffd681] hover:bg-[#267369]"
              }`}
            >
              {doneIndices.includes(idx) ? "✓ " : `${idx + 1}. `}
              {c.location}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              targetIdxRef.current = 4;
            }}
            className="pointer-events-auto rounded-lg bg-[#ffda87] px-2.5 py-1 text-[11px] font-extrabold text-[#362607] shadow hover:bg-[#ffe4a4]"
          >
            ◆ Rương ({doneIndices.length}/4)
          </button>
        </div>
      </div>

      {/* Bottom Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1d4c5d] bg-[#092332] px-4 py-2.5 text-xs">
        <p className="font-semibold text-[#d1e2df]">
          <strong className="text-[#ffd681]">{doneIndices.length}/4 vật chứng</strong> ·{" "}
          {doneIndices.length === 4
            ? "Đã đủ 4 vật chứng! Click vào Rương giữa sân để giải mã 4 chữ số."
            : "Click vào một tòa nhà trên bản đồ 3D để di chuyển tới tìm vật chứng."}
        </p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              angleRef.current -= 0.32;
            }}
            title="Xoay camera sang trái"
            className="rounded-lg border border-[#467079] bg-[#173d49] p-2 text-white hover:bg-[#267369]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              angleRef.current += 0.32;
            }}
            title="Xoay camera sang phải"
            className="rounded-lg border border-[#467079] bg-[#173d49] p-2 text-white hover:bg-[#267369]"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setModal({ kind: "notes" })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#467079] bg-[#173d49] px-3 py-1.5 font-bold text-white hover:bg-[#267369]"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#ffd681]" />
            Sổ tay ({doneIndices.length})
          </button>
        </div>
      </div>

      {/* MODAL OVERLAYS INSIDE GAME STAGE */}
      {modal && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#02111d]/80 p-4 backdrop-blur-sm">
          <div className="max-h-[92%] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#477580] bg-[#0d2c39] p-5 text-[#f5f0dc] shadow-2xl sm:p-6">
            {/* CASE QUESTION MODAL */}
            {modal.kind === "case" && (() => {
              const c = pack.cases[modal.caseIdx];
              return (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#ffd681]">
                    <span>
                      {teams[turn]?.name} · {c.location}
                    </span>
                    <span className="rounded-lg bg-[#173d49] px-2.5 py-1 font-mono text-sm">
                      {modal.timeLeft > 0 ? `${modal.timeLeft}s` : "HẾT GIỜ"}
                    </span>
                  </div>
                  <h4 className="font-serif text-xl font-bold text-white">
                    Vật chứng: {c.evidence}
                  </h4>
                  <p className="text-sm leading-relaxed text-[#d1e2df]">{c.scenario}</p>

                  <div className="space-y-2">
                    {c.options.map((opt, j) => (
                      <button
                        key={j}
                        type="button"
                        onClick={() => handleAnswerCase(modal.caseIdx, j)}
                        className="flex w-full items-start gap-2.5 rounded-xl border border-[#467079] bg-[#173d49] p-3 text-left text-sm font-semibold text-white transition hover:border-[#99efcf] hover:bg-[#267369]"
                      >
                        <span className="rounded bg-[#092332] px-2 py-0.5 text-xs font-extrabold text-[#ffd681]">
                          {"ABC"[j]}
                        </span>
                        <span>{opt}</span>
                      </button>
                    ))}
                  </div>

                  <div className="rounded-xl bg-[#092332] p-3 text-xs text-[#95ead6]">
                    {hintShown[modal.caseIdx] ? (
                      <p>
                        <strong>Gợi ý:</strong> {c.hint}
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setTeams((prev) =>
                            prev.map((t, i) =>
                              i === turn ? { ...t, points: t.points - 3 } : t
                            )
                          );
                          setHintShown((prev) => ({ ...prev, [modal.caseIdx]: true }));
                        }}
                        className="font-bold text-[#ffd681] underline"
                      >
                        Mở gợi ý (−3 điểm)
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setModal((prev) =>
                          prev && prev.kind === "case"
                            ? { ...prev, paused: !prev.paused }
                            : prev
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-[#467079] bg-[#173d49] px-3 py-2 text-xs font-bold text-white"
                    >
                      {modal.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                      {modal.paused ? "Tiếp tục" : "Tạm dừng"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNextTurn(0)}
                      className="rounded-xl border border-[#467079] bg-[#173d49] px-3 py-2 text-xs font-bold text-white"
                    >
                      Nhường lượt
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* CASE RESULT MODAL */}
            {modal.kind === "case_result" && (() => {
              const c = pack.cases[modal.caseIdx];
              return (
                <div className="space-y-4">
                  {modal.correct ? (
                    <>
                      <p className="text-xs font-bold uppercase tracking-widest text-[#95ead6]">
                        +10 ĐIỂM · THU THẬP THÀNH CÔNG: {c.evidence}
                      </p>
                      <h4 className="font-serif text-2xl font-bold text-[#ffd681]">
                        {c.articleTitle}
                      </h4>
                      <p className="text-sm leading-relaxed text-[#d1e2df]">{c.explanation}</p>
                      {role === "lecturer" ? (
                        <div className="rounded-xl border border-[#467079] bg-[#092332] p-3.5">
                          <p className="text-xs font-bold text-[#ffd681]">
                            Quản trò chấm lập luận của đội trước khi chuyển lượt:
                          </p>
                          <p className="mt-1 text-xs text-[#d1e2df]">
                            Đội có nêu đúng dữ kiện quyết định và giải thích vì sao loại phương án khác?
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleNextTurn(5)}
                              className="rounded-xl bg-[#ffcf76] px-4 py-2 text-xs font-extrabold text-[#202d36]"
                            >
                              Lập luận tốt · +5đ
                            </button>
                            <button
                              type="button"
                              onClick={() => handleNextTurn(0)}
                              className="rounded-xl border border-[#467079] bg-[#173d49] px-4 py-2 text-xs font-bold text-white"
                            >
                              Chuyển lượt
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setModal(null)}
                          className="rounded-xl bg-[#ffcf76] px-5 py-2.5 text-xs font-extrabold text-[#202d36]"
                        >
                          Lưu vào Sổ tay &amp; Khám phá tiếp →
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <h4 className="font-serif text-2xl font-bold text-red-300">
                        Chưa chính xác · −5 điểm
                      </h4>
                      <p className="text-sm text-[#d1e2df]">
                        Vật chứng vẫn còn tại <strong>{c.location}</strong>. Bạn hoặc đội kế tiếp có
                        thể quay lại thử sức lại!
                      </p>
                      <button
                        type="button"
                        onClick={() => handleNextTurn(0)}
                        className="rounded-xl bg-[#ffcf76] px-5 py-2.5 text-xs font-extrabold text-[#202d36]"
                      >
                        {role === "lecturer" ? "Chuyển lượt" : "Quay lại sân trường"}
                      </button>
                    </>
                  )}
                </div>
              );
            })()}

            {/* CHEST UNLOCK MODAL */}
            {modal.kind === "chest" && (
              <div className="space-y-4">
                {doneIndices.length < 4 ? (
                  <>
                    <h4 className="font-serif text-xl font-bold text-[#ffd681]">
                      Rương kho báu đang khóa
                    </h4>
                    <p className="text-sm text-[#d1e2df]">
                      Cần giải mã thêm <strong>{4 - doneIndices.length} vật chứng</strong> quanh sân
                      trường để đủ 4 Điều luật mở khóa rương.
                    </p>
                    <button
                      type="button"
                      onClick={() => setModal(null)}
                      className="rounded-xl bg-[#ffcf76] px-4 py-2 text-xs font-extrabold text-[#202d36]"
                    >
                      Tiếp tục khám phá
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-xs font-bold uppercase tracking-widest text-[#95ead6]">
                      THỬ THÁCH GIẢI MÃ CUỐI CÙNG
                    </p>
                    <h4 className="font-serif text-2xl font-bold text-white">
                      Mở Khóa Rương 4 Chữ Số
                    </h4>
                    <p className="text-sm text-[#d1e2df]">
                      Xếp 4 số Điều luật theo thứ tự <strong>tăng dần</strong>, sau đó lấy{" "}
                      <strong>chữ số hàng đơn vị</strong> của từng điều ghép thành mật mã 4 số!
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {doneIndices.map((idx) => (
                        <span
                          key={idx}
                          className="rounded-lg bg-[#173d49] px-3 py-1.5 font-mono text-sm font-extrabold text-[#ffd681]"
                        >
                          Điều {pack.cases[idx].articleNumber}
                        </span>
                      ))}
                    </div>
                    <input
                      type="text"
                      maxLength={4}
                      inputMode="numeric"
                      value={modal.pin}
                      onChange={(e) =>
                        setModal({
                          ...modal,
                          pin: e.target.value.replace(/[^0-9]/g, ""),
                          error: "",
                        })
                      }
                      placeholder="Nhập 4 chữ số mật mã..."
                      className="w-full rounded-xl border border-[#467079] bg-[#071e2b] px-4 py-3 text-center font-mono text-xl font-extrabold tracking-[0.5em] text-[#ffd681] focus:border-[#ffd681] focus:outline-none"
                    />
                    {modal.error && (
                      <p className="text-xs font-bold text-red-300">{modal.error}</p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleUnlockChest(modal.pin)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#ffcf76] px-5 py-2.5 text-xs font-extrabold text-[#202d36]"
                      >
                        <KeyRound className="h-4 w-4" />
                        Mở khóa rương
                      </button>
                      <button
                        type="button"
                        onClick={() => setModal(null)}
                        className="rounded-xl border border-[#467079] bg-[#173d49] px-4 py-2.5 text-xs font-bold text-white"
                      >
                        Quay lại
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* VICTORY MODAL + ATTENDANCE BONUS INTEGRATION */}
            {modal.kind === "victory" && (
              <div className="space-y-4">
                <div className="text-center">
                  <Trophy className="mx-auto h-12 w-12 text-[#ffd681]" />
                  <p className="mt-2 text-xs font-bold uppercase tracking-widest text-[#95ead6]">
                    ✦ RƯƠNG HỌC BỔNG ĐÃ MỞ KHÓA ✦
                  </p>
                  <h4 className="mt-1 font-serif text-2xl font-bold text-white">
                    Giải Mã Thành Công!
                  </h4>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  {[...teams]
                    .sort((a, b) => b.points - a.points)
                    .map((t, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between rounded-xl bg-[#092332] px-4 py-2.5 text-sm font-bold"
                      >
                        <span>
                          {i === 0 ? "🏆 " : ""}
                          {t.name}
                        </span>
                        <span className="text-[#ffd681]">{t.points} điểm</span>
                      </div>
                    ))}
                </div>

                <div className="rounded-xl border border-[#467079] bg-[#092332] p-3.5 text-xs">
                  <p className="font-bold text-[#ffd681]">{pack.discussionQuestion}</p>
                  <details className="mt-2 text-[#95ead6]">
                    <summary className="cursor-pointer font-semibold">
                      Mở kết luận pháp lý
                    </summary>
                    <p className="mt-1 text-[#d1e2df]">{pack.discussionAnswer}</p>
                  </details>
                </div>

                {/* Lecturer Award to Students */}
                {role === "lecturer" && students.length > 0 && (
                  <div className="rounded-xl border border-[#ffd681]/40 bg-[#123747] p-4 space-y-2.5">
                    <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#ffd681]">
                      <Award className="h-4 w-4" />
                      Cộng điểm chuyên cần cho sinh viên đội chiến thắng:
                    </p>
                    <div className="max-h-28 overflow-y-auto space-y-1 rounded-lg bg-[#071e2b] p-2">
                      {students.map((st) => (
                        <label
                          key={st.id}
                          className="flex items-center gap-2 text-xs text-[#d1e2df]"
                        >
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
                            className="accent-[#ffcf76]"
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
                        className="w-24 rounded-lg border border-[#467079] bg-[#071e2b] px-2.5 py-1.5 text-xs font-bold text-[#ffd681]"
                      />
                      <button
                        type="button"
                        disabled={savingReward || rewardStudentIds.length === 0}
                        onClick={handleLecturerAward}
                        className="flex-1 rounded-lg bg-[#ffcf76] px-3 py-1.5 text-xs font-extrabold text-[#202d36] disabled:opacity-50"
                      >
                        {savingReward
                          ? "Đang cộng..."
                          : `Cộng +${rewardBonusPoints}đ CC cho ${rewardStudentIds.length} SV`}
                      </button>
                    </div>
                  </div>
                )}

                {rewardMessage && (
                  <div className="flex items-center gap-2 rounded-xl bg-emerald-900/60 p-3 text-xs font-bold text-emerald-200">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{rewardMessage}</span>
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setStarted(false)}
                    className="rounded-xl bg-[#ffcf76] px-4 py-2 text-xs font-extrabold text-[#202d36]"
                  >
                    Chơi hồ sơ khác
                  </button>
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    className="rounded-xl border border-[#467079] bg-[#173d49] px-4 py-2 text-xs font-bold text-white"
                  >
                    Về sân trường 3D
                  </button>
                </div>
              </div>
            )}

            {/* LEGAL NOTEBOOK MODAL */}
            {modal.kind === "notes" && (
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-widest text-[#ffd681]">
                  SỔ VẬT CHỨNG PHÁP LÝ
                </p>
                {doneIndices.length === 0 ? (
                  <p className="text-sm text-[#d1e2df]">
                    Chưa thu thập được điều luật nào. Hãy di chuyển tới các tòa nhà để giải tình huống!
                  </p>
                ) : (
                  doneIndices.map((idx) => {
                    const c = pack.cases[idx];
                    return (
                      <div key={idx} className="rounded-xl bg-[#092332] p-3 text-xs">
                        <p className="font-bold text-[#ffd681]">
                          {c.evidence} · {c.articleTitle}
                        </p>
                        <p className="mt-1 text-[#d1e2df]">{c.explanation}</p>
                      </div>
                    );
                  })
                )}
                <p className="text-xs">
                  Nguồn tra cứu:{" "}
                  <a
                    href={pack.lawRefUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#95ead6] underline"
                  >
                    {pack.lawRefLabel} ↗
                  </a>
                </p>
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="rounded-xl bg-[#ffcf76] px-4 py-2 text-xs font-extrabold text-[#202d36]"
                >
                  Đóng sổ tay
                </button>
              </div>
            )}

            {/* LECTURER HOST CONTROL MODAL */}
            {modal.kind === "host" && (
              <div className="space-y-4">
                <p className="text-xs font-bold uppercase tracking-widest text-[#ffd681]">
                  ĐIỀU HÀNH LỚP · QUẢN TRÒ
                </p>
                <div className="space-y-2">
                  {teams.map((t, i) => (
                    <div
                      key={i}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#092332] p-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setTurn(i);
                          setModal(null);
                        }}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                          i === turn
                            ? "bg-[#267369] text-white"
                            : "bg-[#173d49] text-[#d1e2df]"
                        }`}
                      >
                        {t.name} · {t.points}đ
                      </button>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setTeams((prev) =>
                              prev.map((tm, idx) =>
                                idx === i ? { ...tm, points: tm.points - 5 } : tm
                              )
                            )
                          }
                          className="rounded-lg border border-[#467079] bg-[#173d49] px-2.5 py-1 text-xs font-bold"
                        >
                          −5
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setTeams((prev) =>
                              prev.map((tm, idx) =>
                                idx === i ? { ...tm, points: tm.points + 5 } : tm
                              )
                            )
                          }
                          className="rounded-lg border border-[#467079] bg-[#173d49] px-2.5 py-1 text-xs font-bold"
                        >
                          +5
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-bold text-[#95ead6]">
                    Thời gian mỗi lượt trả lời:
                  </p>
                  <div className="flex gap-2">
                    {[60, 90, 120].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setSecondsPerTurn(sec)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                          secondsPerTurn === sec
                            ? "bg-[#267369] text-white"
                            : "bg-[#173d49] text-[#d1e2df]"
                        }`}
                      >
                        {sec} giây
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setStarted(false)}
                    className="rounded-xl border border-red-400/40 bg-red-950/60 px-4 py-2 text-xs font-bold text-red-200"
                  >
                    Ván mới
                  </button>
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    className="rounded-xl bg-[#ffcf76] px-4 py-2 text-xs font-extrabold text-[#202d36]"
                  >
                    Trở lại sân 3D
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Hidden icon ref */}
      <span className="hidden">
        <ShieldCheck />
      </span>
    </div>
  );
}
