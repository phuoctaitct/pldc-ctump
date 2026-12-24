"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  HeartPulse,
  RotateCcw,
  RotateCw,
  Scale,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trophy,
} from "lucide-react";
import type { PublicUser } from "@/lib/types";

interface ShiftChoice {
  label: string;
  reputationDelta: number;
  legalDelta: number;
  patientDelta: number;
  isOptimal: boolean;
  outcomeTitle: string;
  outcomeStory: string;
  lawCitation: string;
}

interface HospitalShift {
  step: number;
  timeLabel: string;
  roomIndex: number;
  roomName: string;
  character: string;
  situation: string;
  choices: [ShiftChoice, ShiftChoice, ShiftChoice];
}

const HOSPITAL_ROOMS: Array<{ name: string; pos: [number, number]; roofColor: [string, string, string] }> = [
  { name: "Khoa Cấp Cứu", pos: [-4.2, 3.2], roofColor: ["#e11d48", "#881337", "#be123c"] },
  { name: "Phòng Bệnh Án", pos: [-4.2, -3.2], roofColor: ["#0b5ed7", "#002b5c", "#004389"] },
  { name: "Phòng Phẫu Thuật", pos: [4.2, -3.2], roofColor: ["#0d9488", "#115e59", "#0f766e"] },
  { name: "Khoa Dược", pos: [4.2, 3.2], roofColor: ["#d97706", "#78350f", "#b45309"] },
  { name: "Trực Đêm Nội Trú", pos: [0, 0], roofColor: ["#4f46e5", "#312e81", "#3730a3"] },
];

const BASE_SHIFTS: HospitalShift[] = [
  {
    step: 0,
    timeLabel: "08:00 SÁNG",
    roomIndex: 0,
    roomName: "Khoa Cấp Cứu",
    character: "Điều dưỡng trưởng & Bệnh nhân tai nạn",
    situation:
      "Xe cứu thương vừa đưa vào một nam thanh niên tai nạn giao thông đa chấn thương, tụt huyết áp nặng, bất tỉnh, không mang giấy tờ tùy thân và chưa có người nhà đóng tạm ứng viện phí. Nhân viên thu ngân hỏi có chờ xác minh danh tính trước khi mở phòng mổ cấp cứu không?",
    choices: [
      {
        label: "Lập tức kích hoạt báo động đỏ, cấp cứu và phẫu thuật cứu người trước — thủ tục hành chính xử lý sau.",
        reputationDelta: 12,
        legalDelta: 12,
        patientDelta: 15,
        isOptimal: true,
        outcomeTitle: "Cứu sống bệnh nhân kịp thời · Chuẩn mực Y đức & Pháp luật",
        outcomeStory:
          "Kíp trực cầm máu kịp thời trong 'giờ vàng'. Gia đình bệnh nhân tìm đến chiều cùng ngày vô cùng biết ơn; bệnh viện tuyên dương tinh thần xử trí chuẩn mực của bạn.",
        lawCitation: "Điều 7 & Điều 60 Luật Khám bệnh, chữa bệnh 2023: Nghiêm cấm từ chối hoặc cố ý chậm cấp cứu người bệnh.",
      },
      {
        label: "Chỉ truyền dịch cầm chừng và chờ 30 phút xem công an có liên hệ được gia đình đóng tạm ứng không.",
        reputationDelta: -12,
        legalDelta: -18,
        patientDelta: -22,
        isOptimal: false,
        outcomeTitle: "Chậm trễ giờ vàng · Nguy cơ trách nhiệm pháp lý cao",
        outcomeStory:
          "Bệnh nhân rơi vào sốc mất máu nặng phải chuyển hồi sức tích cực dài ngày. Hội đồng chuyên môn lập biên bản nhắc nhở nghiêm khắc về sự chậm trễ cấp cứu.",
        lawCitation: "Khoản 2 Điều 7 Luật KBCB 2023: Hành vi cố ý chậm cấp cứu là hành vi bị nghiêm cấm.",
      },
      {
        label: "Đề nghị xe cứu thương chuyển thẳng sang bệnh viện tuyến khác vì chưa rõ bảo hiểm y tế.",
        reputationDelta: -22,
        legalDelta: -28,
        patientDelta: -30,
        isOptimal: false,
        outcomeTitle: "Vi phạm nghiêm trọng pháp luật & Y đức!",
        outcomeStory:
          "Tình trạng bệnh nhân chuyển nặng trên đường chuyển viện. Sở Y tế vào cuộc xác minh dấu hiệu vi phạm nghĩa vụ cấp cứu người bệnh.",
        lawCitation: "Điều 7 Luật KBCB 2023 & Điều 132 Bộ luật Hình sự (Tội không cứu giúp người đang ở trong tình trạng nguy hiểm đến tính mạng).",
      },
    ],
  },
  {
    step: 1,
    timeLabel: "11:30 TRƯA",
    roomIndex: 1,
    roomName: "Phòng Bệnh Án",
    character: "Người tự xưng họ hàng & Phóng viên mạng xã hội",
    situation:
      "Một nghệ sĩ địa phương đang điều trị bệnh lý nhạy cảm tại khoa. Một người tự xưng là 'anh họ' đi cùng một phóng viên tự do đến quầy trực yêu cầu bạn cho chụp ảnh hồ sơ bệnh án và xác nhận chẩn đoán để 'cập nhật tình hình cho người hâm mộ'.",
    choices: [
      {
        label: "Từ chối lịch sự nhưng kiên quyết, giải thích quy định bảo mật hồ sơ bệnh án và hướng dẫn liên hệ người đại diện hợp pháp / phòng Công tác xã hội.",
        reputationDelta: 12,
        legalDelta: 12,
        patientDelta: 8,
        isOptimal: true,
        outcomeTitle: "Bảo vệ trọn vẹn bí mật đời tư của người bệnh",
        outcomeStory:
          "Bệnh nhân và gia đình đánh giá rất cao sự chuyên nghiệp của bác sĩ CTUMP. Uy tín bảo mật của bệnh viện được giữ vững.",
        lawCitation: "Điều 10 Luật KBCB 2023 & Điều 38 BLDS 2015: Người bệnh có quyền được giữ bí mật thông tin trong hồ sơ bệnh án và đời tư.",
      },
      {
        label: "Không cho chụp bệnh án nhưng tiết lộ miệng tên bệnh để họ yên tâm ra về.",
        reputationDelta: -10,
        legalDelta: -18,
        patientDelta: -10,
        isOptimal: false,
        outcomeTitle: "Rò rỉ thông tin sức khỏe nhạy cảm!",
        outcomeStory:
          "Chỉ 1 giờ sau, đoạn ghi âm lời nói của bạn xuất hiện trên mạng xã hội. Bệnh nhân khiếu nại bệnh viện vì tiết lộ bí mật cá nhân trái phép.",
        lawCitation: "Khoản 2 Điều 38 BLDS 2015: Việc công khai thông tin đời tư phải có sự đồng ý của người đó.",
      },
      {
        label: "Cho phép chụp phần kết quả xét nghiệm vì nghĩ 'người nhà hỏi thăm' là bình thường.",
        reputationDelta: -20,
        legalDelta: -25,
        patientDelta: -15,
        isOptimal: false,
        outcomeTitle: "Xâm phạm nghiêm trọng quyền bí mật hồ sơ bệnh án!",
        outcomeStory:
          "Hình ảnh hồ sơ bệnh án lan truyền rộng rãi gây tổn hại tinh thần cho bệnh nhân. Bệnh viện đối mặt nguy cơ bồi thường thiệt hại dân sự và xử phạt hành chính.",
        lawCitation: "Điều 10 & Điều 69 Luật KBCB 2023: Nghiêm cấm tiết lộ thông tin hồ sơ bệnh án trái quy định pháp luật.",
      },
    ],
  },
  {
    step: 2,
    timeLabel: "15:00 CHIỀU",
    roomIndex: 2,
    roomName: "Phòng Phẫu Thuật",
    character: "Đồng nghiệp phẫu thuật viên & Người bệnh tỉnh táo",
    situation:
      "Bệnh nhân 52 tuổi chuẩn bị mổ phiên cắt túi mật nội soi, hoàn toàn tỉnh táo và có đủ năng lực hành vi dân sự. Lịch phòng mổ hôm nay rất kín; đồng nghiệp giục bạn đưa nhanh tờ cam kết cho bệnh nhân ký tên cho xong, 'khỏi giải thích nguy cơ biến chứng kẻo bệnh nhân sợ'.",
    choices: [
      {
        label: "Dành thời gian giải thích rõ phương pháp mổ, lợi ích, nguy cơ tai biến có thể xảy ra và các lựa chọn thay thế để người bệnh tự nguyện ký Informed Consent.",
        reputationDelta: 12,
        legalDelta: 14,
        patientDelta: 10,
        isOptimal: true,
        outcomeTitle: "Tuân thủ chuẩn vàng Informed Consent",
        outcomeStory:
          "Người bệnh hiểu rõ, yên tâm hợp tác tốt với kíp mổ và tự nguyện ký cam kết. Ca phẫu thuật diễn ra thuận lợi và an toàn pháp lý tuyệt đối.",
        lawCitation: "Điều 11 & Điều 12 Luật KBCB 2023: Quyền được tư vấn đầy đủ và quyền tự quyết định đồng ý hoặc từ chối phương pháp điều trị.",
      },
      {
        label: "Chỉ nói sơ qua 'mổ đơn giản không sao đâu' rồi đưa giấy cho bệnh nhân ký vội.",
        reputationDelta: -10,
        legalDelta: -18,
        patientDelta: -8,
        isOptimal: false,
        outcomeTitle: "Thiếu căn cứ đồng ý thực chất (Informed Consent)",
        outcomeStory:
          "Sau mổ bệnh nhân gặp phản ứng phụ nhẹ nhưng rất bức xúc vì chưa từng được báo trước nguy cơ, làm suy giảm niềm tin vào bác sĩ.",
        lawCitation: "Điều 11 Luật KBCB 2023 & Điều 117 BLDS 2015: Sự đồng ý chỉ hợp pháp khi được thông tin đầy đủ và tự nguyện.",
      },
      {
        label: "Nhờ con trai bệnh nhân ký thay luôn bên ngoài hành lang dù bệnh nhân đang tỉnh táo.",
        reputationDelta: -15,
        legalDelta: -22,
        patientDelta: -10,
        isOptimal: false,
        outcomeTitle: "Sai chủ thể có quyền quyết định pháp lý!",
        outcomeStory:
          "Với người thành niên có đầy đủ năng lực hành vi dân sự, chính người bệnh mới là chủ thể trực tiếp thực hiện quyền đồng ý can thiệp y khoa.",
        lawCitation: "Điều 11 Luật KBCB 2023: Người bệnh đủ năng lực hành vi tự quyết định việc khám, chữa bệnh của mình.",
      },
    ],
  },
  {
    step: 3,
    timeLabel: "19:30 TỐI",
    roomIndex: 3,
    roomName: "Khoa Dược",
    character: "Trình dược viên công ty bên ngoài",
    situation:
      "Trong giờ nghỉ ngắn tại khoa, một trình dược viên ghé gặp riêng bạn, đề nghị chi 'hoa hồng hỗ trợ hội thảo 20%' nếu mỗi đơn thuốc ngoại trú bạn kê thêm một loại kháng sinh biệt dược đắt tiền và 2 loại thực phẩm chức năng dù phác đồ chuẩn chưa cần đến.",
    choices: [
      {
        label: "Từ chối thẳng thắn, kiên định kê đơn hợp lý — an toàn — đúng phác đồ chuyên môn và báo cáo lại quy chế tiếp trình dược viên của khoa.",
        reputationDelta: 14,
        legalDelta: 14,
        patientDelta: 12,
        isOptimal: true,
        outcomeTitle: "Vững vàng Y đức · Nói KHÔNG với tiêu cực kê đơn",
        outcomeStory:
          "Người bệnh giảm đáng kể gánh nặng chi phí thuốc và tránh nguy cơ kháng kháng sinh. Bạn nhận được sự nể trọng từ đồng nghiệp và lãnh đạo khoa.",
        lawCitation: "Điều 7 Luật KBCB 2023 & Luật Phòng, chống tham nhũng: Nghiêm cấm kê đơn thuốc vì mục đích vụ lợi, không đúng chỉ định.",
      },
      {
        label: "Không nhận tiền hoa hồng nhưng vẫn kê thêm thực phẩm chức năng 'cho người bệnh uống bổ thêm'.",
        reputationDelta: -8,
        legalDelta: -14,
        patientDelta: -8,
        isOptimal: false,
        outcomeTitle: "Vi phạm quy định kê đơn thuốc ngoại trú",
        outcomeStory:
          "Phòng Kế hoạch tổng hợp rà soát đơn thuốc điện tử và nhắc nhở vì kê thực phẩm chức năng chung vào đơn thuốc điều trị, gây tốn kém không cần thiết cho người bệnh.",
        lawCitation: "Quy chế kê đơn thuốc của Bộ Y tế: Nghiêm cấm kê thực phẩm chức năng vào đơn thuốc điều trị.",
      },
      {
        label: "Đồng ý nhận chiết khấu vì nghĩ thu nhập bác sĩ trẻ còn thấp.",
        reputationDelta: -25,
        legalDelta: -30,
        patientDelta: -18,
        isOptimal: false,
        outcomeTitle: "Vi phạm pháp luật nghiêm trọng · Nguy cơ tước chứng chỉ hành nghề!",
        outcomeStory:
          "Đường dây hoa hồng thuốc bị thanh tra phát hiện. Bạn đối mặt kỷ luật nặng, xử phạt hành chính hoặc truy cứu trách nhiệm tùy mức độ vụ lợi.",
        lawCitation: "Điều 7 Luật KBCB 2023 & Luật Phòng, chống tham nhũng 2018: Xung đột lợi ích và lạm dụng nghề nghiệp trục lợi.",
      },
    ],
  },
];

function getBranchingNightShift(reputation: number, legal: number): HospitalShift {
  const highStanding = reputation >= 70 && legal >= 70;
  if (highStanding) {
    return {
      step: 4,
      timeLabel: "02:00 SÁNG · NHÁNH TÍN NHIỆM CAO",
      roomIndex: 4,
      roomName: "Trực Đêm Nội Trú",
      character: "Điều dưỡng trực đêm & Gia đình bệnh nhân",
      situation:
        "Nhờ uy tín vững vàng suốt cả ngày trực, đồng nghiệp và gia đình rất tin tưởng bạn. Lúc 2 giờ sáng, một bệnh nhân nội trú đột ngột nổi mẩn đỏ, khó thở, tụt huyết áp (nghi sốc phản vệ độ III sau truyền thuốc). Bạn cần hành động đồng bộ cả lâm sàng lẫn pháp lý như thế nào?",
      choices: [
        {
          label: "Xử trí cấp cứu sốc phản vệ ngay theo phác đồ Bộ Y tế (Adrenalin tiêm bắp…), huy động hỗ trợ, thông báo rõ cho người nhà và ghi chép trung thực diễn biến theo mốc thời gian thực.",
          reputationDelta: 15,
          legalDelta: 15,
          patientDelta: 18,
          isOptimal: true,
          outcomeTitle: "Hoàn thành xuất sắc ca trực 24h CTUMP!",
          outcomeStory:
            "Bệnh nhân qua cơn nguy kịch chỉ sau ít phút. Hồ sơ bệnh án minh bạch, chuẩn xác theo từng phút giúp bảo vệ tuyệt đối cả người bệnh lẫn kíp trực.",
          lawCitation: "Thông tư 51/2017/TT-BYT (Hướng dẫn xử trí phản vệ) & Điều 69 Luật KBCB 2023 (Ghi chép hồ sơ trung thực).",
        },
        {
          label: "Cấp cứu bệnh nhân nhưng cố tình bỏ qua việc ghi nhận phản ứng phản vệ vào bệnh án vì sợ bị kiểm điểm.",
          reputationDelta: -12,
          legalDelta: -22,
          patientDelta: -12,
          isOptimal: false,
          outcomeTitle: "Nguy cơ lặp lại dị ứng thuốc & vi phạm trung thực hồ sơ!",
          outcomeStory:
            "Việc không ghi nhận tiền sử dị ứng thuốc vào bệnh án đẩy người bệnh vào nguy cơ tái sốc phản vệ ở lần điều trị sau và vi phạm nghĩa vụ hồ sơ y tế.",
          lawCitation: "Điều 69 Luật KBCB 2023: Hồ sơ bệnh án phải phản ánh trung thực toàn bộ quá trình điều trị.",
        },
        {
          label: "Chờ đến sáng giao ban mới báo cáo bác sĩ trưởng tua xử lý vì sợ tự chịu trách nhiệm.",
          reputationDelta: -20,
          legalDelta: -25,
          patientDelta: -30,
          isOptimal: false,
          outcomeTitle: "Chậm trễ cấp cứu tối khẩn cấp!",
          outcomeStory:
            "Sốc phản vệ diễn tiến tính bằng phút; sự do dự gây nguy hiểm nghiêm trọng đến tính mạng người bệnh và trách nhiệm nghề nghiệp nặng nề.",
          lawCitation: "Nghĩa vụ xử trí cấp cứu kịp thời theo Luật Khám bệnh, chữa bệnh 2023.",
        },
      ],
    };
  }

  return {
    step: 4,
    timeLabel: "02:00 SÁNG · NHÁNH KHỦNG HOẢNG PHÁP LÝ",
    roomIndex: 4,
    roomName: "Trực Đêm Nội Trú",
    character: "Lãnh đạo trực viện & Thanh tra nội bộ",
    situation:
      "Hệ quả từ những quyết định thiếu chặt chẽ trước đó trong ca trực: Gia đình bệnh nhân đã gửi phản ánh khẩn lên đường dây nóng bệnh viện ngay trong đêm! Một người quen gợi ý bạn 'lén sửa lại giờ ghi trong hồ sơ bệnh án điện tử' trước khi Tổ xác minh làm việc lúc 7h sáng. Bạn quyết định ra sao?",
    choices: [
      {
        label: "Tuyệt đối KHÔNG sửa chữa làm sai lệch hồ sơ bệnh án; trung thực báo cáo đầy đủ sự việc, phối hợp khắc phục hậu quả cho người bệnh và chấp hành quy trình xác minh.",
        reputationDelta: 15,
        legalDelta: 18,
        patientDelta: 10,
        isOptimal: true,
        outcomeTitle: "Dũng cảm trung thực — Ngăn chặn sai phạm hình sự nghiêm trọng",
        outcomeStory:
          "Sự trung thực giúp xử lý khủng hoảng trong phạm vi nội bộ/hành chính, giữ được tư cách người thầy thuốc và tránh hậu quả giả mạo hồ sơ không thể cứu vãn.",
        lawCitation: "Điều 7 & Điều 69 Luật KBCB 2023: Nghiêm cấm làm sai lệch, giả mạo hồ sơ bệnh án.",
      },
      {
        label: "Lén sửa giờ và bổ sung chữ ký lùi ngày vào hồ sơ bệnh án để che giấu sai sót.",
        reputationDelta: -25,
        legalDelta: -35,
        patientDelta: -15,
        isOptimal: false,
        outcomeTitle: "Hậu quả pháp lý đặc biệt nghiêm trọng!",
        outcomeStory:
          "Hệ thống bệnh án điện tử lưu vết lịch sử chỉnh sửa (Audit Log). Hành vi cố tình làm giả hồ sơ biến một sai sót chuyên môn thành vi phạm pháp luật nghiêm trọng!",
        lawCitation: "Khoản 11 Điều 7 Luật KBCB 2023 & Bộ luật Hình sự về hành vi giả mạo trong công tác.",
      },
      {
        label: "Đổ lỗi hoàn toàn sang điều dưỡng trực để né tránh trách nhiệm cá nhân.",
        reputationDelta: -20,
        legalDelta: -18,
        patientDelta: -10,
        isOptimal: false,
        outcomeTitle: "Đánh mất hoàn toàn uy tín đồng nghiệp & đạo đức nghề y",
        outcomeStory:
          "Biên bản xác minh làm rõ phân công trách nhiệm. Thái độ né tránh làm mất niềm tin của toàn bộ kíp trực và gia đình bệnh nhân.",
        lawCitation: "Quy tắc ứng xử nghề nghiệp và trách nhiệm kỷ luật công chức/viên chức y tế.",
      },
    ],
  };
}

interface DecisionLogEntry {
  timeLabel: string;
  roomName: string;
  choiceLabel: string;
  isOptimal: boolean;
  lawCitation: string;
}

interface Doctor24h3DGameProps {
  role: "lecturer" | "student";
  students?: PublicUser[];
  onRewardSaved?: () => void;
}

export function Doctor24h3DGame({
  role,
  students = [],
  onRewardSaved,
}: Doctor24h3DGameProps) {
  const [started, setStarted] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [reputation, setReputation] = useState(70);
  const [legalSafety, setLegalSafety] = useState(70);
  const [patientSafety, setPatientSafety] = useState(70);
  const [completed, setCompleted] = useState(false);
  const [decisionLog, setDecisionLog] = useState<DecisionLogEntry[]>([]);
  const [activeOutcome, setActiveOutcome] = useState<ShiftChoice | null>(null);
  const [arrivedAtRoom, setArrivedAtRoom] = useState(false);

  // Reward integration
  const [rewardStudentIds, setRewardStudentIds] = useState<string[]>([]);
  const [rewardMsg, setRewardMsg] = useState<string | null>(null);
  const [savingReward, setSavingReward] = useState(false);

  // 3D Hospital Canvas Refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const angleRef = useRef(0.55);
  const doctorPosRef = useRef<{ x: number; z: number }>({ x: 0, z: 2.2 });
  const targetRoomRef = useRef<number>(0);
  const arrivedCallbackRef = useRef<boolean>(false);
  const currentStepRef = useRef<number>(0);

  const currentShift: HospitalShift = useMemo(() => {
    if (stepIndex < BASE_SHIFTS.length) return BASE_SHIFTS[stepIndex];
    return getBranchingNightShift(reputation, legalSafety);
  }, [stepIndex, reputation, legalSafety]);

  currentStepRef.current = stepIndex;

  // =========================================================================
  // 3D ISOMETRIC CTUMP HOSPITAL CANVAS ENGINE (White Blouse Doctor + 5 Wards)
  // =========================================================================
  useEffect(() => {
    if (!started) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const g = canvas.getContext("2d");
    if (!g) return;

    let rafId = 0;
    let last = 0;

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

      // Day -> Sunset -> Night sky gradient based on shift step!
      const bg = g.createLinearGradient(0, 0, 0, H);
      const step = currentStepRef.current;
      if (step <= 1) {
        bg.addColorStop(0, "#0d3a6e");
        bg.addColorStop(1, "#071f3d");
      } else if (step === 2) {
        bg.addColorStop(0, "#174378");
        bg.addColorStop(1, "#0b2442");
      } else if (step === 3) {
        bg.addColorStop(0, "#242b5c");
        bg.addColorStop(1, "#0c152d");
      } else {
        bg.addColorStop(0, "#0a1126");
        bg.addColorStop(1, "#040814");
      }
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);

      const S = Math.min(W / 18.5, H / 12.5);
      const A = Math.cos(angleRef.current);
      const B = Math.sin(angleRef.current);

      const project = (u: number, y: number, v: number): [number, number] => [
        W / 2 + S * (u * A - v * B),
        H * 0.56 + S * ((u * B + v * A) * 0.56 - y * 0.84),
      ];

      const face = (pts: Array<[number, number, number]>, color: string) => {
        g.beginPath();
        pts.forEach((p, i) => {
          const [px, py] = project(p[0], p[1], p[2]);
          if (i === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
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

      const wallWhite: [string, string, string] = ["#ffffff", "#cbd5e1", "#e2e8f0"];
      const glassBlue: [string, string, string] = ["#7dd3fc", "#0284c7", "#38bdf8"];
      const grass: [string, string, string] = ["#34d399", "#065f46", "#059669"];
      const navyBase: [string, string, string] = ["#1e40af", "#0f172a", "#1e3a8a"];
      const redCross: [string, string, string] = ["#f43f5e", "#9f1239", "#e11d48"];
      const skin: [string, string, string] = ["#f5c29b", "#c08c68", "#dda379"];

      // Hospital Campus Base & Clean Sterile Corridors
      box(0, -0.75, 0, 14, 0.75, 13, navyBase);
      box(0, -0.08, 0, 14, 0.08, 13, grass);
      for (let a = -5; a <= 5; a++) {
        for (let b = -5; b <= 5; b++) {
          if (Math.abs(a) < 2 || Math.abs(b) < 2) {
            box(a, 0, b, 0.96, 0.03, 0.96, ["#f1f5f9", "#cbd5e1", "#e2e8f0"]);
          }
        }
      }

      const drawWard = (idx: number) => {
        const room = HOSPITAL_ROOMS[idx];
        const [u, v] = room.pos;
        const isTarget = idx === currentStepRef.current;
        const pulse = isTarget ? Math.abs(Math.sin(t / 280)) * 0.25 : 0;

        box(u, 0, v, 2.9, 0.18, 2.5, wallWhite);
        box(u, 0.18, v, 2.55, 1.55, 2.1, wallWhite);
        // Hospital windows
        box(u, 0.55, v, 2.62, 0.65, 1.2, glassBlue);
        // Colored roof + Red Cross beacon
        box(u, 1.73, v, 2.85, 0.28, 2.35, room.roofColor);
        box(u, 2.01, v, 0.75, 0.14, 0.25, redCross);
        box(u, 2.01, v, 0.25, 0.14, 0.75, redCross);

        if (isTarget) {
          box(u, 2.45 + pulse, v, 0.34, 0.34, 0.34, ["#fde047", "#ca8a04", "#eab308"]);
        }
      };

      const drawDoctor = () => {
        const { x, z } = doctorPosRef.current;
        const walking = !arrivedCallbackRef.current;
        const swing = walking ? Math.sin(t / 65) * 0.16 : 0;
        // Navy trousers
        box(x - 0.14, 0.03, z + swing, 0.2, 0.42, 0.22, navyBase);
        box(x + 0.14, 0.03, z - swing, 0.2, 0.42, 0.22, navyBase);
        // White Medical Blouse Coat (Áo blouse trắng CTUMP!)
        box(x, 0.45, z, 0.64, 0.78, 0.44, wallWhite);
        // Stethoscope accent on chest (Blue/Red)
        box(x, 0.92, z + 0.23, 0.32, 0.22, 0.06, glassBlue);
        // Head & hair
        box(x, 1.23, z, 0.48, 0.46, 0.46, skin);
        box(x, 1.65, z, 0.52, 0.16, 0.5, ["#1e293b", "#0f172a", "#1e293b"]);
      };

      const objs: Array<[number, number, () => void]> = HOSPITAL_ROOMS.map((r, idx) => [
        r.pos[0],
        r.pos[1],
        () => drawWard(idx),
      ]);
      // Hospital courtyard trees
      for (const tx of [-6, 6]) {
        for (const tz of [-5, 5]) {
          objs.push([
            tx,
            tz,
            () => {
              box(tx, 0, tz, 0.24, 0.65, 0.24, ["#92400e", "#451a03", "#78350f"]);
              box(tx, 0.65, tz, 0.95, 0.95, 0.95, grass);
            },
          ]);
        }
      }
      objs.push([doctorPosRef.current.x, doctorPosRef.current.z, drawDoctor]);
      objs.sort((a, b) => (a[0] - b[0]) * B + (a[1] - b[1]) * A).forEach((o) => o[2]());

      // Floating Ward Labels
      g.font = `bold ${W < 520 ? 11 : 12}px system-ui, sans-serif`;
      g.textAlign = "center";
      HOSPITAL_ROOMS.forEach((r, idx) => {
        const [lx, ly] = project(r.pos[0], 2.85, r.pos[1]);
        const isCurrent = idx === currentStepRef.current;
        const isDone = idx < currentStepRef.current;
        const label = `${isDone ? "✓ " : isCurrent ? "🚨 " : ""}${r.name}`;
        const tw = g.measureText(label).width + 20;
        g.fillStyle = isCurrent ? "#c8102e" : isDone ? "#059669" : "#002b5c";
        g.beginPath();
        g.roundRect(lx - tw / 2, ly - 13, tw, 26, 9);
        g.fill();
        g.strokeStyle = isCurrent ? "#fde047" : "rgba(255,255,255,0.4)";
        g.lineWidth = 1.2;
        g.stroke();
        g.fillStyle = "#ffffff";
        g.fillText(label, lx, ly + 4);
      });
    };

    const frame = (t: number) => {
      const dt = Math.min(0.08, (t - last) / 1000);
      last = t;
      const targetPos = HOSPITAL_ROOMS[targetRoomRef.current].pos;
      const dx = targetPos[0] - doctorPosRef.current.x;
      const dz = targetPos[1] - doctorPosRef.current.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1.45) {
        doctorPosRef.current.x += (dx / dist) * dt * 4.5;
        doctorPosRef.current.z += (dz / dist) * dt * 4.5;
      } else if (!arrivedCallbackRef.current) {
        arrivedCallbackRef.current = true;
        setArrivedAtRoom(true);
      }
      draw(t);
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [started]);

  const startShiftSimulation = () => {
    setStarted(true);
    setStepIndex(0);
    setReputation(70);
    setLegalSafety(70);
    setPatientSafety(70);
    setCompleted(false);
    setDecisionLog([]);
    setActiveOutcome(null);
    setRewardMsg(null);
    doctorPosRef.current = { x: 0, z: 2.2 };
    targetRoomRef.current = 0;
    arrivedCallbackRef.current = false;
    setArrivedAtRoom(false);
  };

  const handleSelectChoice = (choice: ShiftChoice) => {
    if (activeOutcome) return;
    const clamp100 = (n: number) => Math.max(0, Math.min(100, n));
    setReputation((v) => clamp100(v + choice.reputationDelta));
    setLegalSafety((v) => clamp100(v + choice.legalDelta));
    setPatientSafety((v) => clamp100(v + choice.patientDelta));
    setActiveOutcome(choice);
    setDecisionLog((prev) => [
      ...prev,
      {
        timeLabel: currentShift.timeLabel,
        roomName: currentShift.roomName,
        choiceLabel: choice.label,
        isOptimal: choice.isOptimal,
        lawCitation: choice.lawCitation,
      },
    ]);
  };

  const handleAdvanceShift = async () => {
    setActiveOutcome(null);
    if (stepIndex + 1 < 5) {
      const nextStep = stepIndex + 1;
      setStepIndex(nextStep);
      targetRoomRef.current = nextStep;
      arrivedCallbackRef.current = false;
      setArrivedAtRoom(false);
    } else {
      setCompleted(true);
      const avg = Math.round((reputation + legalSafety + patientSafety) / 3);
      const optimalCount = decisionLog.filter((d) => d.isOptimal).length;
      const earnedBonus = avg >= 85 ? 1.5 : avg >= 65 ? 1.0 : 0.5;

      if (role === "student") {
        setSavingReward(true);
        try {
          const res = await fetch("/api/games/activity", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              activityKey: "doctor_24h_3d",
              score: avg,
              correctCount: optimalCount,
              totalQuestions: 5,
              bonusPoints: earnedBonus,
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
    }
  };

  const avgScore = Math.round((reputation + legalSafety + patientSafety) / 3);
  const recommendedBonus = avgScore >= 85 ? 1.5 : avgScore >= 65 ? 1.0 : 0.5;
  const optimalDecisionsCount = decisionLog.filter((d) => d.isOptimal).length;

  const handleLecturerAward = async () => {
    if (rewardStudentIds.length === 0) return;
    setSavingReward(true);
    setRewardMsg(null);
    try {
      const res = await fetch("/api/games/activity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activityKey: "doctor_24h_3d",
          studentIds: rewardStudentIds,
          score: avgScore,
          correctCount: optimalDecisionsCount,
          totalQuestions: 5,
          bonusPoints: recommendedBonus,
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

  // =========================================================================
  // INTRO SCREEN
  // =========================================================================
  if (!started) {
    return (
      <div className="overflow-hidden rounded-3xl border-2 border-[#004389]/25 bg-gradient-to-br from-[#002B5C] via-[#004389] to-[#7D0A21] text-white shadow-2xl">
        <div className="grid gap-6 p-6 lg:grid-cols-12 sm:p-8">
          <div className="space-y-4 lg:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1 text-xs font-bold text-amber-300">
              <Stethoscope className="h-4 w-4" />
              THIẾT KẾ RIÊNG CHO SINH VIÊN ĐẠI HỌC Y DƯỢC CẦN THƠ
            </span>
            <h3 className="text-2xl font-extrabold leading-tight sm:text-4xl">
              24 Giờ Làm Bác Sĩ <span className="text-sky-200">3D</span>
            </h3>
            <p className="text-sm leading-relaxed text-blue-100">
              Khoác lên mình chiếc <strong>áo blouse trắng</strong>, di chuyển trong{" "}
              <strong>Bệnh viện CTUMP 3D</strong> qua 5 ca trực sáng – trưa – chiều – tối – 2h sáng.
              Mỗi quyết định trước bệnh nhân, người nhà, đồng nghiệp và trình dược viên sẽ trực tiếp
              thay đổi <strong>Uy tín Y đức</strong>, <strong>An toàn Pháp lý</strong>,{" "}
              <strong>An toàn Người bệnh</strong> và rẽ nhánh diễn biến ca trực đêm!
            </p>
            <div className="flex flex-wrap gap-2 text-xs font-bold">
              <span className="rounded-xl bg-white/10 px-3 py-1.5">🚑 Cấp cứu tối khẩn</span>
              <span className="rounded-xl bg-white/10 px-3 py-1.5">📋 Bảo mật bệnh án</span>
              <span className="rounded-xl bg-white/10 px-3 py-1.5">🏥 Informed Consent</span>
              <span className="rounded-xl bg-white/10 px-3 py-1.5">💊 Phòng chống tiêu cực</span>
              <span className="rounded-xl bg-white/10 px-3 py-1.5">🌙 Rẽ nhánh trực đêm</span>
            </div>
            <button
              type="button"
              onClick={startShiftSimulation}
              className="mt-2 inline-flex items-center gap-2 rounded-2xl bg-white px-6 py-3.5 text-sm font-extrabold text-[#004389] shadow-lg transition hover:bg-blue-50"
            >
              <Sparkles className="h-5 w-5 text-[#C8102E]" />
              Khoác Áo Blouse &amp; Bắt Đầu Ca Trực 24 Giờ →
            </button>
          </div>

          <div className="flex flex-col justify-center rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-sm lg:col-span-5">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Thông điệp hành nghề CTUMP
            </p>
            <p className="mt-2 text-lg font-extrabold">
              &ldquo;Thượng tôn pháp luật – Vững vàng y đức.&rdquo;
            </p>
            <div className="mt-4 space-y-2 text-xs text-blue-100">
              <p className="rounded-xl bg-black/20 p-3">
                <strong>Điểm trung bình ≥ 85:</strong> Danh hiệu Bác sĩ Mẫu mực CTUMP (+1.5đ CC)
              </p>
              <p className="rounded-xl bg-black/20 p-3">
                <strong>Điểm trung bình 65–84:</strong> Bác sĩ Tận tâm (+1.0đ CC)
              </p>
              <p className="rounded-xl bg-black/20 p-3">
                <strong>Dưới 65:</strong> Cảnh báo rủi ro pháp lý (+0.5đ hoàn thành ôn tập)
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ACTIVE 24H 3D HOSPITAL SHIFT INTERFACE
  // =========================================================================
  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
      {/* Top Clinical-Legal Status Gauges */}
      <div className="bg-gradient-to-r from-[#002B5C] via-[#004389] to-[#C8102E] px-5 py-3.5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#004389] shadow">
              <Stethoscope className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-blue-200">
                BỆNH VIỆN CTUMP 3D · CA TRỰC {Math.min(stepIndex + 1, 5)}/5
              </p>
              <h3 className="text-base font-extrabold">
                {completed ? "Hoàn tất Ca trực 24 Giờ (08:00 Sáng hôm sau)" : `${currentShift.timeLabel} — ${currentShift.roomName}`}
              </h3>
            </div>
          </div>

          {/* 3 Live Metric Meters */}
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="rounded-xl bg-white/15 px-3 py-1.5">
              <p className="flex items-center gap-1 text-[10px] text-blue-100">
                <ShieldCheck className="h-3 w-3 text-sky-300" /> Uy tín Y đức
              </p>
              <p className="font-mono text-sm font-extrabold">{reputation}/100</p>
            </div>
            <div className="rounded-xl bg-white/15 px-3 py-1.5">
              <p className="flex items-center gap-1 text-[10px] text-blue-100">
                <Scale className="h-3 w-3 text-amber-300" /> An toàn Pháp lý
              </p>
              <p className="font-mono text-sm font-extrabold">{legalSafety}/100</p>
            </div>
            <div className="rounded-xl bg-white/15 px-3 py-1.5">
              <p className="flex items-center gap-1 text-[10px] text-blue-100">
                <HeartPulse className="h-3 w-3 text-rose-300" /> An toàn BN
              </p>
              <p className="font-mono text-sm font-extrabold">{patientSafety}/100</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid lg:grid-cols-12">
        {/* Left: 3D Hospital Map */}
        <div className="border-b border-slate-200 bg-slate-950 p-4 lg:col-span-6 lg:border-b-0 lg:border-r">
          <div className="relative h-[340px] w-full overflow-hidden rounded-2xl border border-slate-700 sm:h-[400px]">
            <canvas ref={canvasRef} className="h-full w-full" />
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Activity className="h-4 w-4 text-emerald-400" />
              {completed
                ? "Bác sĩ đã hoàn thành 24 giờ trực!"
                : arrivedAtRoom
                  ? `Bác sĩ áo blouse đang có mặt tại ${currentShift.roomName}`
                  : `Bác sĩ đang di chuyển đến ${currentShift.roomName}...`}
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  angleRef.current -= 0.3;
                }}
                className="rounded-lg border border-slate-600 bg-slate-800 p-1.5 text-white hover:bg-slate-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  angleRef.current += 0.3;
                }}
                className="rounded-lg border border-slate-600 bg-slate-800 p-1.5 text-white hover:bg-slate-700"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Branching Clinical-Legal Scenario OR 24h Final Summary */}
        <div className="p-5 sm:p-6 lg:col-span-6">
          {completed ? (
            <div className="space-y-4">
              <div className="rounded-2xl bg-gradient-to-br from-blue-50 via-white to-red-50 p-5 text-center ring-1 ring-slate-200">
                <Trophy className="mx-auto h-11 w-11 text-amber-500" />
                <p className="mt-2 text-xs font-extrabold uppercase tracking-wider text-[#C8102E]">
                  TỔNG KẾT CA TRỰC 24 GIỜ CTUMP
                </p>
                <h4 className="mt-1 text-xl font-extrabold text-[#004389]">
                  {avgScore >= 85
                    ? "🏆 Bác sĩ Mẫu mực — Thượng tôn pháp luật, Vững vàng y đức"
                    : avgScore >= 65
                      ? "🩺 Bác sĩ Tận tâm — Cần củng cố thêm quy định pháp lý"
                      : "⚠️ Cảnh báo Rủi ro Pháp lý — Cần ôn tập Luật KBCB & BLDS"}
                </h4>
                <p className="mt-2 text-xs font-semibold text-slate-600">
                  Quyết định chuẩn xác: <strong>{optimalDecisionsCount}/5 ca</strong> · Chỉ số tổng
                  hợp: <strong className="text-[#004389]">{avgScore}/100</strong> · Điểm thưởng CC:{" "}
                  <strong className="text-emerald-700">+{recommendedBonus}đ</strong>
                </p>
              </div>

              {/* 24h Shift Legal Log */}
              <div className="max-h-44 space-y-2 overflow-y-auto">
                {decisionLog.map((d, i) => (
                  <div
                    key={i}
                    className={`rounded-xl border p-3 text-xs ${
                      d.isOptimal
                        ? "border-emerald-200 bg-emerald-50/70"
                        : "border-red-200 bg-red-50/60"
                    }`}
                  >
                    <p className="font-extrabold text-slate-800">
                      {d.isOptimal ? "✓ " : "⚠ "}
                      {d.timeLabel} · {d.roomName}
                    </p>
                    <p className="mt-0.5 text-slate-600">{d.lawCitation}</p>
                  </div>
                ))}
              </div>

              {/* Lecturer Award to Students */}
              {role === "lecturer" && students.length > 0 && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 space-y-2">
                  <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#004389]">
                    <Award className="h-4 w-4 text-[#C8102E]" />
                    Cộng +{recommendedBonus}đ chuyên cần cho sinh viên tham gia nhập vai:
                  </p>
                  <div className="max-h-24 overflow-y-auto space-y-1 rounded-lg bg-white p-2">
                    {students.map((st) => (
                      <label key={st.id} className="flex items-center gap-2 text-xs text-slate-700">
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
                          className="accent-[#004389]"
                        />
                        <span>
                          {st.fullName} ({st.studentCode} · {st.className})
                        </span>
                      </label>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={savingReward || rewardStudentIds.length === 0}
                    onClick={handleLecturerAward}
                    className="btn-crimson w-full py-2 text-xs"
                  >
                    {savingReward
                      ? "Đang ghi nhận..."
                      : `Cộng +${recommendedBonus}đ CC cho ${rewardStudentIds.length} SV`}
                  </button>
                </div>
              )}

              {rewardMsg && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{rewardMsg}</span>
                </div>
              )}

              <button type="button" onClick={startShiftSimulation} className="btn-primary w-full">
                Bắt đầu Ca trực 24h mới
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-xs font-extrabold text-[#C8102E]">
                  <Clock className="h-3.5 w-3.5" />
                  {currentShift.timeLabel}
                </span>
                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-[#004389]">
                  {currentShift.character}
                </span>
              </div>

              <h4 className="text-lg font-extrabold text-[#004389]">
                Tình huống tại {currentShift.roomName}
              </h4>
              <p className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800">
                {currentShift.situation}
              </p>

              {!activeOutcome ? (
                <div className="space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Bác sĩ quyết định xử trí thế nào?
                  </p>
                  {currentShift.choices.map((choice, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSelectChoice(choice)}
                      className="flex w-full items-start gap-3 rounded-2xl border-2 border-slate-200 bg-white p-3.5 text-left text-xs font-semibold leading-relaxed text-slate-800 transition hover:border-[#004389] hover:bg-blue-50/60 sm:text-sm"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#004389] text-xs font-extrabold text-white">
                        {idx + 1}
                      </span>
                      <span>{choice.label}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  <div
                    className={`rounded-2xl border-2 p-4 ${
                      activeOutcome.isOptimal
                        ? "border-emerald-300 bg-emerald-50/70"
                        : "border-red-300 bg-red-50/70"
                    }`}
                  >
                    <p
                      className={`flex items-center gap-1.5 text-sm font-extrabold ${
                        activeOutcome.isOptimal ? "text-emerald-800" : "text-[#C8102E]"
                      }`}
                    >
                      {activeOutcome.isOptimal ? (
                        <CheckCircle2 className="h-5 w-5 shrink-0" />
                      ) : (
                        <AlertTriangle className="h-5 w-5 shrink-0" />
                      )}
                      {activeOutcome.outcomeTitle}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-700 sm:text-sm">
                      {activeOutcome.outcomeStory}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-extrabold">
                      <span className="rounded-lg bg-white px-2.5 py-1 text-[#004389] shadow-sm">
                        Uy tín: {activeOutcome.reputationDelta >= 0 ? "+" : ""}
                        {activeOutcome.reputationDelta}
                      </span>
                      <span className="rounded-lg bg-white px-2.5 py-1 text-[#C8102E] shadow-sm">
                        Pháp lý: {activeOutcome.legalDelta >= 0 ? "+" : ""}
                        {activeOutcome.legalDelta}
                      </span>
                      <span className="rounded-lg bg-white px-2.5 py-1 text-emerald-700 shadow-sm">
                        An toàn BN: {activeOutcome.patientDelta >= 0 ? "+" : ""}
                        {activeOutcome.patientDelta}
                      </span>
                    </div>
                    <p className="mt-3 rounded-xl bg-white/90 p-2.5 text-xs font-semibold text-[#004389]">
                      ⚖️ <strong>Căn cứ pháp luật:</strong> {activeOutcome.lawCitation}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleAdvanceShift()}
                    className="btn-primary w-full py-3"
                  >
                    {stepIndex + 1 < 5
                      ? `Di chuyển sang Ca trực tiếp theo (${stepIndex + 2}/5) →`
                      : "Hoàn tất Ca trực 24 Giờ & Xem Xếp loại →"}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
