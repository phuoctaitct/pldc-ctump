"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Award,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  HandCoins,
  PhoneCall,
  Play,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  XCircle,
  Zap,
} from "lucide-react";
import { playGameSound } from "@/lib/game-audio";
import type { ClassGroupSummary, PublicUser } from "@/lib/types";

interface MillionaireQuestion {
  level: number;
  rewardLabel: string;
  bonusPoints: number;
  teamPoints: number;
  safeMilestone?: boolean;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  advisorTip: string;
  explanation: string;
}

/**
 * 20 CÂU HỎI CHƯƠNG 2 - BÀI 1: NGÀNH LUẬT HIẾN PHÁP
 * Biên soạn sát giáo trình & slide bài giảng TS. Nguyễn Phước Tài (CTUMP · cập nhật 2025)
 */
const CHUONG2_BAI1_HIENPHAP_20: MillionaireQuestion[] = [
  {
    level: 1,
    rewardLabel: "+0.1đ · 100 điểm",
    bonusPoints: 0.1,
    teamPoints: 100,
    prompt: "Lịch sử lập hiến Việt Nam tính đến hiện nay đã ban hành bao nhiêu bản Hiến pháp?",
    options: [
      "3 bản (1946, 1992, 2013)",
      "4 bản (1946, 1959, 1992, 2013)",
      "5 bản (1946, 1959, 1980, 1992, 2013 — sửa đổi năm 2025)",
      "6 bản (thêm bản Hiến pháp 2025 thay thế hoàn toàn)",
    ],
    correctIndex: 2,
    advisorTip: "Hãy nhớ đủ 5 cột mốc: 1946, 1959, 1980, 1992 và 2013 (sửa đổi, bổ sung năm 2025).",
    explanation:
      "Việt Nam có 5 bản Hiến pháp: 1946 (đầu tiên), 1959 (CNXH miền Bắc), 1980 (thống nhất), 1992 (Đổi mới) và 2013 (hiện hành, sửa đổi năm 2025).",
  },
  {
    level: 2,
    rewardLabel: "+0.2đ · 100 điểm",
    bonusPoints: 0.2,
    teamPoints: 100,
    prompt:
      "Nhận định nào sau đây là ĐÚNG khi phân biệt giữa Ngành Luật Hiến pháp và văn bản Hiến pháp?",
    options: [
      "Ngành Luật Hiến pháp chỉ gồm duy nhất văn bản Hiến pháp",
      "Ngành Luật Hiến pháp rộng hơn, trong đó văn bản Hiến pháp là nguồn chủ yếu",
      "Văn bản Hiến pháp chỉ điều chỉnh lĩnh vực y tế và giáo dục",
      "Ngành Luật Hiến pháp có hiệu lực pháp lý thấp hơn Bộ luật Dân sự",
    ],
    correctIndex: 1,
    advisorTip: "Một ngành luật bao gồm tổng thể quy phạm từ Hiến pháp và nhiều đạo luật tổ chức liên quan.",
    explanation:
      "Ngành Luật Hiến pháp ≠ văn bản Hiến pháp; văn bản Hiến pháp là nguồn chủ yếu, bên cạnh các luật tổ chức bộ máy nhà nước và quyền con người.",
  },
  {
    level: 3,
    rewardLabel: "+0.3đ · 100 điểm",
    bonusPoints: 0.3,
    teamPoints: 100,
    prompt: "Đối tượng điều chỉnh của Ngành Luật Hiến pháp bao gồm 3 nhóm quan hệ xã hội cơ bản nào?",
    options: [
      "Hợp đồng dân sự, hôn nhân gia đình, thừa kế tài sản",
      "Tội phạm hình sự, xử phạt hành chính, tranh chấp lao động",
      "Nền tảng quốc gia; Nhà nước – cá nhân; Tổ chức hoạt động bộ máy nhà nước",
      "Đấu thầu y tế, cấp phép hành nghề dược, bảo hiểm y tế",
    ],
    correctIndex: 2,
    advisorTip: "Ngành Luật Hiến pháp điều chỉnh những quan hệ nền tảng nhất của cả quốc gia.",
    explanation:
      "Đối tượng điều chỉnh gồm 3 nhóm quan hệ cơ bản: (1) Nền tảng quốc gia, (2) Quan hệ giữa Nhà nước và cá nhân, (3) Tổ chức và hoạt động bộ máy nhà nước.",
  },
  {
    level: 4,
    rewardLabel: "+0.4đ · 100 điểm",
    bonusPoints: 0.4,
    teamPoints: 100,
    prompt:
      "Quy định của Hiến pháp về việc 'Nghiêm cấm tra tấn, bạo lực, truy bức, nhục hình hoặc đối xử vô nhân đạo' thể hiện phương pháp điều chỉnh nào?",
    options: [
      "Phương pháp xác nhận",
      "Phương pháp trao quyền",
      "Phương pháp bắt buộc",
      "Phương pháp cấm",
    ],
    correctIndex: 3,
    advisorTip: "Ngành Luật Hiến pháp có 4 phương pháp: Xác nhận, Trao quyền, Bắt buộc và Cấm.",
    explanation:
      "Bốn phương pháp điều chỉnh của Ngành Luật Hiến pháp gồm: Xác nhận, Trao quyền (bầu cử, khiếu nại), Bắt buộc (nộp thuế, tuân thủ Hiến pháp) và Cấm (tra tấn, phân biệt đối xử).",
  },
  {
    level: 5,
    rewardLabel: "+0.5đ (Mốc 1) · 100 điểm",
    bonusPoints: 0.5,
    teamPoints: 100,
    safeMilestone: true,
    prompt: "Theo Khoản 1 Điều 119 Hiến pháp 2013, vị trí pháp lý của Hiến pháp được xác định như thế nào?",
    options: [
      "Là luật cơ bản của nước CHXHCN Việt Nam, có hiệu lực pháp lý cao nhất",
      "Có hiệu lực ngang bằng với Nghị định của Chính phủ",
      "Chỉ có giá trị định hướng chính trị, không có hiệu lực bắt buộc",
      "Chỉ áp dụng cho cơ quan trung ương, không áp dụng ở địa phương",
    ],
    correctIndex: 0,
    advisorTip: "Mọi văn bản pháp luật khác đều phải phù hợp với Hiến pháp — Điều 119.",
    explanation:
      "Khoản 1 Điều 119 khẳng định: Hiến pháp là luật cơ bản, có hiệu lực pháp lý cao nhất; mọi văn bản pháp luật khác phải phù hợp với Hiến pháp.",
  },
  {
    level: 6,
    rewardLabel: "+0.6đ · 150 điểm",
    bonusPoints: 0.6,
    teamPoints: 150,
    prompt:
      "Theo Điều 120 Hiến pháp 2013, để thông qua việc sửa đổi Hiến pháp cần tỷ lệ biểu quyết tối thiểu bao nhiêu đại biểu Quốc hội tán thành?",
    options: [
      "Quá nửa (trên 50%) tổng số đại biểu Quốc hội",
      "Ít nhất 2/3 tổng số đại biểu Quốc hội",
      "Ít nhất 3/4 đại biểu có mặt tại kỳ họp",
      "Chỉ cần Ủy ban Thường vụ Quốc hội phê duyệt",
    ],
    correctIndex: 1,
    advisorTip: "Hiến pháp được sửa đổi theo trình tự đặc biệt chặt chẽ hơn luật thông thường.",
    explanation:
      "Theo Điều 120 Hiến pháp 2013, Hiến pháp được thông qua khi có ít nhất hai phần ba (2/3) tổng số đại biểu Quốc hội biểu quyết tán thành.",
  },
  {
    level: 7,
    rewardLabel: "+0.7đ · 150 điểm",
    bonusPoints: 0.7,
    teamPoints: 150,
    prompt:
      "Khi truy nguyên hiến định, Luật Khám bệnh, chữa bệnh năm 2023 cụ thể hóa trực tiếp quyền cơ bản nào trong Hiến pháp 2013?",
    options: [
      "Điều 38 — Quyền được bảo vệ, chăm sóc sức khỏe và bình đẳng sử dụng dịch vụ y tế",
      "Điều 27 — Quyền bầu cử và ứng cử vào Quốc hội",
      "Điều 33 — Quyền tự do kinh doanh trong những ngành nghề pháp luật không cấm",
      "Điều 42 — Quyền xác định dân tộc và ngôn ngữ mẹ đẻ",
    ],
    correctIndex: 0,
    advisorTip: "Đây là điều khoản nền tảng hiến định trực tiếp cho toàn ngành Y tế Việt Nam.",
    explanation:
      "Luật Khám bệnh, chữa bệnh 2023 cụ thể hóa trực tiếp Điều 38 Hiến pháp 2013 về quyền được bảo vệ, chăm sóc sức khỏe và bình đẳng trong sử dụng dịch vụ y tế.",
  },
  {
    level: 8,
    rewardLabel: "+0.8đ · 150 điểm",
    bonusPoints: 0.8,
    teamPoints: 150,
    prompt:
      "Theo Điều 4 Hiến pháp 2013, Đảng Cộng sản Việt Nam lãnh đạo Nhà nước và xã hội nhưng phải hoạt động trong khuôn khổ nào?",
    options: [
      "Chỉ trong khuôn khổ điều lệ nội bộ",
      "Trong khuôn khổ Hiến pháp và pháp luật",
      "Ngoài phạm vi điều chỉnh của Hiến pháp",
      "Theo quy chế riêng của từng địa phương",
    ],
    correctIndex: 1,
    advisorTip: "Đây là yêu cầu cốt lõi của nguyên tắc Nhà nước pháp quyền XHCN.",
    explanation:
      "Điều 4 Hiến pháp 2013 quy định các tổ chức của Đảng và đảng viên hoạt động trong khuôn khổ Hiến pháp và pháp luật.",
  },
  {
    level: 9,
    rewardLabel: "+0.9đ · 150 điểm",
    bonusPoints: 0.9,
    teamPoints: 150,
    prompt:
      "Chương II của Hiến pháp 2013 quy định về Quyền con người, quyền và nghĩa vụ cơ bản của công dân gồm bao nhiêu điều?",
    options: [
      "15 điều (từ Điều 1 đến Điều 15)",
      "24 điều (từ Điều 14 đến Điều 37)",
      "36 điều (từ Điều 14 đến Điều 49)",
      "50 điều (từ Điều 14 đến Điều 63)",
    ],
    correctIndex: 2,
    advisorTip: "Chương II được đặt trang trọng ngay sau Chương I Chế độ chính trị, kéo dài từ Điều 14 đến Điều 49.",
    explanation:
      "Chương II Hiến pháp 2013 gồm 36 điều (từ Điều 14 đến Điều 49), khẳng định vị trí trung tâm của quyền con người và quyền công dân.",
  },
  {
    level: 10,
    rewardLabel: "+1.0đ (Mốc 2) · 150 điểm",
    bonusPoints: 1.0,
    teamPoints: 150,
    safeMilestone: true,
    prompt:
      "Điểm khác biệt cơ bản giữa 'Quyền con người' và 'Quyền công dân' theo Hiến pháp 2013 là gì?",
    options: [
      "Quyền con người chỉ áp dụng cho người đủ 18 tuổi",
      "Quyền con người là vốn có của mọi người; Quyền công dân gắn với quốc tịch Việt Nam (Điều 17)",
      "Quyền công dân không được pháp luật bảo vệ như quyền con người",
      "Người nước ngoài cư trú tại Việt Nam có quyền bầu cử đại biểu Quốc hội",
    ],
    correctIndex: 1,
    advisorTip: "Ví dụ: Quyền sống (Điều 19) thuộc mọi người; còn quyền bầu cử, ứng cử (Điều 27) gắn với công dân Việt Nam.",
    explanation:
      "Quyền con người là quyền tự nhiên, vốn có của mọi cá nhân (như Điều 19); Quyền công dân gắn liền với quốc tịch (Điều 17), như quyền bầu cử và ứng cử (Điều 27).",
  },
  {
    level: 11,
    rewardLabel: "+1.1đ · 200 điểm",
    bonusPoints: 1.1,
    teamPoints: 200,
    prompt:
      "Theo Khoản 1 Điều 14 Hiến pháp 2013, 4 nghĩa vụ hiến định của Nhà nước đối với quyền con người, quyền công dân là gì?",
    options: [
      "Ban phát, cấp phép, thu hồi và giới hạn",
      "Công nhận, tôn trọng, bảo vệ và bảo đảm",
      "Giám sát, xử phạt, điều tra và truy tố",
      "Thỏa thuận, ủy quyền, xét xử và thi hành án",
    ],
    correctIndex: 1,
    advisorTip: "Quyền con người là vốn có nên Nhà nước không 'ban phát', mà có 4 nghĩa vụ hiến định tích cực.",
    explanation:
      "Khoản 1 Điều 14 Hiến pháp 2013 khẳng định quyền con người, quyền công dân được công nhận, tôn trọng, bảo vệ và bảo đảm theo Hiến pháp và pháp luật.",
  },
  {
    level: 12,
    rewardLabel: "+1.2đ · 200 điểm",
    bonusPoints: 1.2,
    teamPoints: 200,
    prompt:
      "Theo Khoản 2 Điều 14 Hiến pháp 2013, quyền con người và quyền công dân chỉ có thể bị hạn chế theo loại văn bản nào?",
    options: [
      "Theo quy định của luật (trong trường hợp cần thiết vì quốc phòng, an ninh, sức khỏe cộng đồng...)",
      "Theo công văn hành chính hoặc thông báo nội bộ của cơ quan",
      "Theo thông tư hướng dẫn của bất kỳ bộ, ngành nào",
      "Theo quyết định miệng của người đứng đầu đơn vị",
    ],
    correctIndex: 0,
    advisorTip: "Ví dụ thực tế y tế: cách ly y tế bắt buộc khi có dịch bệnh truyền nhiễm phải dựa trên quy định của Luật.",
    explanation:
      "Khoản 2 Điều 14 quy định quyền chỉ bị hạn chế theo quy định của LUẬT với 3 điều kiện: do luật định, vì mục tiêu hiến định (như sức khỏe cộng đồng) và thật sự cần thiết.",
  },
  {
    level: 13,
    rewardLabel: "+1.3đ · 200 điểm",
    bonusPoints: 1.3,
    teamPoints: 200,
    prompt:
      "Theo nguyên tắc bình đẳng trước pháp luật (Điều 16) và gắn kết quyền với nghĩa vụ (Điều 15), tình huống nào sau đây được xử lý ĐÚNG tinh thần Hiến pháp?",
    options: [
      "Ưu tiên hỗ trợ y tế cho nhóm yếu thế là hành vi phân biệt đối xử trái Hiến pháp",
      "Người bệnh chưa chấp hành đủ nội quy bệnh viện thì bác sĩ được từ chối cấp cứu",
      "Ưu tiên nhóm yếu thế không phải phân biệt đối xử; người bệnh chưa tuân thủ nội quy vẫn phải được cấp cứu kịp thời",
      "Chỉ người đã đóng đầy đủ viện phí mới được hưởng quyền sống tại Điều 19",
    ],
    correctIndex: 2,
    advisorTip: "Kết hợp Điều 15, Điều 16 và Điều 19 trong thực hành y khoa!",
    explanation:
      "Chính sách ưu tiên người yếu thế nhằm bảo đảm bình đẳng thực chất (Điều 16); và dù người bệnh chưa chấp hành nội quy, quyền sống và cấp cứu (Điều 19) vẫn luôn phải được bảo đảm.",
  },
  {
    level: 14,
    rewardLabel: "+1.4đ · 200 điểm",
    bonusPoints: 1.4,
    teamPoints: 200,
    prompt:
      "Trong 4 phương thức bảo vệ quyền hiến định, cơ quan nào thực hiện quyền tư pháp và cơ quan nào thực hành quyền công tố, kiểm sát hoạt động tư pháp?",
    options: [
      "Chính phủ thực hiện quyền tư pháp; Quốc hội thực hành quyền công tố",
      "Tòa án nhân dân thực hiện quyền tư pháp (Điều 102); Viện kiểm sát nhân dân thực hành quyền công tố (Điều 107)",
      "Kiểm toán nhà nước thực hiện quyền tư pháp; Bộ Y tế thực hành quyền công tố",
      "Hội đồng nhân dân thực hiện quyền tư pháp; UBND thực hành quyền công tố",
    ],
    correctIndex: 1,
    advisorTip: "Hãy nhớ cặp điều khoản kinh điển: Điều 102 (Tòa án) và Điều 107 (Viện kiểm sát).",
    explanation:
      "Hiến pháp 2013 quy định Tòa án nhân dân thực hiện quyền tư pháp (Điều 102) và Viện kiểm sát nhân dân thực hành quyền công tố, kiểm sát hoạt động tư pháp (Điều 107).",
  },
  {
    level: 15,
    rewardLabel: "+1.5đ (Mốc 3) · 200 điểm",
    bonusPoints: 1.5,
    teamPoints: 200,
    safeMilestone: true,
    prompt:
      "Theo Khoản 3 Điều 20 Hiến pháp 2013, việc thử nghiệm y học, dược học, khoa học trên cơ thể người bắt buộc phải đáp ứng điều kiện tiên quyết nào?",
    options: [
      "Chỉ cần được hãng dược tài trợ chấp thuận bằng văn bản",
      "Chỉ cần hội đồng khoa học của bệnh viện ký duyệt",
      "Phải có sự đồng ý của chính người được thử nghiệm",
      "Được tự động tiến hành đối với mọi bệnh nhân nội trú",
    ],
    correctIndex: 2,
    advisorTip: "Điều 20 bảo vệ quyền bất khả xâm phạm về thân thể của con người.",
    explanation:
      "Khoản 3 Điều 20 Hiến pháp 2013 quy định nghiêm ngặt: Mọi hình thức thử nghiệm y học, dược học, khoa học trên cơ thể người phải có sự đồng ý của người được thử nghiệm.",
  },
  {
    level: 16,
    rewardLabel: "+1.6đ · 300 điểm",
    bonusPoints: 1.6,
    teamPoints: 300,
    prompt:
      "Một sinh viên y khoa đi thực hành lâm sàng tự ý chụp ảnh người bệnh và đăng lên mạng xã hội khi chưa có sự đồng ý. Hành vi này xâm phạm trực tiếp những quy định nào?",
    options: [
      "Chỉ vi phạm quy tắc ứng xử trên mạng, không vi phạm Hiến pháp và luật",
      "Điều 21 Hiến pháp (bí mật đời tư), Luật Khám bệnh, chữa bệnh 2023 và Điều 32 Bộ luật Dân sự (quyền đối với hình ảnh)",
      "Chỉ vi phạm Luật Đấu thầu y tế và Luật Bảo hiểm y tế",
      "Không vi phạm nếu bài đăng nhằm mục đích chia sẻ kinh nghiệm học tập",
    ],
    correctIndex: 1,
    advisorTip: "Thông tin sức khỏe là dữ liệu cá nhân nhạy cảm được bảo vệ đồng thời ở cả Hiến pháp và các đạo luật.",
    explanation:
      "Đăng ảnh người bệnh khi chưa được đồng ý xâm phạm Điều 21 Hiến pháp (bí mật đời tư), nghĩa vụ giữ bí mật của Luật KCB 2023 và Điều 32 BLDS 2015 về quyền hình ảnh.",
  },
  {
    level: 17,
    rewardLabel: "+1.7đ · 300 điểm",
    bonusPoints: 1.7,
    teamPoints: 300,
    prompt:
      "Nguyên tắc 'suy đoán vô tội' trong Bộ luật Hình sự và Bộ luật Tố tụng hình sự được truy nguyên trực tiếp từ điều khoản nào của Hiến pháp 2013?",
    options: [
      "Điều 19 (Quyền sống)",
      "Điều 21 (Quyền bất khả xâm phạm về đời sống riêng tư)",
      "Điều 31 (Người bị buộc tội được coi là không có tội cho đến khi được chứng minh theo trình tự luật định và có bản án kết tội có hiệu lực)",
      "Điều 38 (Quyền chăm sóc sức khỏe)",
    ],
    correctIndex: 2,
    advisorTip: "Đây là nguyên tắc hiến định cốt lõi bảo vệ quyền con người trong tố tụng hình sự.",
    explanation:
      "Khoản 1 Điều 31 Hiến pháp 2013 ghi nhận nguyên tắc suy đoán vô tội — nền tảng hiến định trực tiếp của Bộ luật Hình sự và Bộ luật Tố tụng hình sự.",
  },
  {
    level: 18,
    rewardLabel: "+1.8đ · 300 điểm",
    bonusPoints: 1.8,
    teamPoints: 300,
    prompt:
      "Trong sơ đồ tổ chức bộ máy nhà nước CHXHCN Việt Nam theo Hiến pháp, cơ quan nào giữ vị trí đỉnh cao nhất — là cơ quan đại biểu cao nhất của Nhân dân và cơ quan quyền lực nhà nước cao nhất?",
    options: [
      "Chính phủ",
      "Quốc hội",
      "Tòa án nhân dân tối cao",
      "Hội đồng bầu cử quốc gia",
    ],
    correctIndex: 1,
    advisorTip: "Cơ quan duy nhất thực hiện quyền lập hiến và quyền lập pháp.",
    explanation:
      "Quốc hội là cơ quan đại biểu cao nhất của Nhân dân, cơ quan quyền lực nhà nước cao nhất, thực hiện quyền lập hiến, lập pháp và giám sát tối cao.",
  },
  {
    level: 19,
    rewardLabel: "+1.9đ · 300 điểm",
    bonusPoints: 1.9,
    teamPoints: 300,
    prompt:
      "Theo Nghị quyết 203/2025/QH15 sửa đổi, bổ sung Điều 110 và Điều 111 Hiến pháp 2013, mô hình chính quyền địa phương ở Việt Nam từ ngày 01/7/2025 được tổ chức như thế nào?",
    options: [
      "Giữ nguyên 3 cấp hành chính là tỉnh, huyện và xã",
      "Tổ chức 2 cấp gồm cấp tỉnh/thành phố trực thuộc trung ương và cấp xã; kết thúc hoạt động cấp huyện từ 01/7/2025",
      "Bỏ hoàn toàn Hội đồng nhân dân ở tất cả các cấp",
      "Chỉ giữ cấp huyện và cấp xã, bỏ cấp tỉnh",
    ],
    correctIndex: 1,
    advisorTip: "Đây là điểm cập nhật Hiến pháp quan trọng nhất năm 2025 trong slide bài giảng TS. Nguyễn Phước Tài!",
    explanation:
      "Nghị quyết 203/2025/QH15 sửa đổi Điều 110, 111 Hiến pháp: tổ chức chính quyền địa phương 2 cấp (cấp tỉnh và cấp xã), kết thúc hoạt động cấp huyện từ 01/7/2025, bên cạnh đơn vị hành chính – kinh tế đặc biệt.",
  },
  {
    level: 20,
    rewardLabel: "+2.0đ (ĐỈNH CAO) · 300 điểm",
    bonusPoints: 2.0,
    teamPoints: 300,
    safeMilestone: true,
    prompt:
      "Công dân phát hiện một cơ sở y tế công lập thu phí trái quy định và xâm phạm quyền lợi người bệnh. Theo Điều 30 Hiến pháp 2013, công dân có quyền hiến định nào để bảo vệ quyền lợi hợp pháp?",
    options: [
      "Quyền khiếu nại, tố cáo với cơ quan, tổ chức, cá nhân có thẩm quyền về những việc làm trái pháp luật",
      "Quyền tự ý đóng cửa cơ sở y tế mà không cần cơ quan chức năng",
      "Quyền công khai toàn bộ hồ sơ bệnh án của người khác lên mạng để gây áp lực",
      "Không có quyền can thiệp vì cơ sở y tế công lập tự quyết định nội bộ",
    ],
    correctIndex: 0,
    advisorTip: "Điều 30 Hiến pháp là một trong 4 phương thức bảo vệ quyền con người, quyền công dân.",
    explanation:
      "Điều 30 Hiến pháp 2013 bảo đảm mọi người có quyền khiếu nại, tố cáo với cơ quan, tổ chức, cá nhân có thẩm quyền về hành vi trái pháp luật để bảo vệ quyền và lợi ích hợp pháp.",
  },
];

const MILLIONAIRE_GENERAL_10: MillionaireQuestion[] = [
  {
    level: 1,
    rewardLabel: "+0.2đ · 100 điểm",
    bonusPoints: 0.2,
    teamPoints: 100,
    prompt: "Văn bản quy phạm pháp luật có hiệu lực pháp lý cao nhất tại Việt Nam là văn bản nào?",
    options: [
      "Bộ luật Hình sự",
      "Nghị định của Chính phủ",
      "Hiến pháp",
      "Thông tư của Bộ Y tế",
    ],
    correctIndex: 2,
    advisorTip: "Hiến pháp là đạo luật gốc của quốc gia, mọi văn bản khác không được trái Hiến pháp.",
    explanation: "Điều 119 Hiến pháp 2013: Hiến pháp là luật cơ bản, có hiệu lực pháp lý cao nhất.",
  },
  {
    level: 2,
    rewardLabel: "+0.4đ · 100 điểm",
    bonusPoints: 0.4,
    teamPoints: 100,
    prompt: "Cơ quan nào là cơ quan quyền lực nhà nước cao nhất của nước CHXHCN Việt Nam?",
    options: ["Chính phủ", "Quốc hội", "Tòa án nhân dân tối cao", "Chủ tịch nước"],
    correctIndex: 1,
    advisorTip: "Cơ quan duy nhất có quyền lập hiến, lập pháp do nhân dân cả nước bầu ra.",
    explanation: "Điều 69 Hiến pháp 2013 quy định Quốc hội là cơ quan quyền lực nhà nước cao nhất.",
  },
  {
    level: 3,
    rewardLabel: "+0.5đ (Mốc 1) · 150 điểm",
    bonusPoints: 0.5,
    teamPoints: 150,
    safeMilestone: true,
    prompt: "Theo Bộ luật Dân sự 2015, năng lực pháp luật dân sự của cá nhân bắt đầu từ khi nào?",
    options: [
      "Khi cá nhân sinh ra",
      "Khi cá nhân đủ 6 tuổi",
      "Khi cá nhân đủ 16 tuổi",
      "Khi cá nhân đủ 18 tuổi",
    ],
    correctIndex: 0,
    advisorTip: "Phân biệt 'năng lực pháp luật' (có từ khi sinh ra) và 'năng lực hành vi đầy đủ' (đủ 18 tuổi).",
    explanation: "Khoản 3 Điều 16 BLDS 2015: Năng lực pháp luật dân sự có từ khi sinh ra và chấm dứt khi chết.",
  },
  {
    level: 4,
    rewardLabel: "+0.7đ · 150 điểm",
    bonusPoints: 0.7,
    teamPoints: 150,
    prompt: "Cấu trúc đầy đủ của một quy phạm pháp luật gồm 3 bộ phận nào?",
    options: [
      "Chủ thể – Khách thể – Nội dung",
      "Giả định – Quy định – Chế tài",
      "Mặt khách quan – Mặt chủ quan – Lỗi",
      "Hành vi – Hậu quả – Nguyên nhân",
    ],
    correctIndex: 1,
    advisorTip: "Hoàn cảnh (Giả định) -> Cách xử sự (Quy định) -> Hậu quả pháp lý (Chế tài).",
    explanation: "Cấu trúc kinh điển của quy phạm pháp luật gồm Giả định, Quy định và Chế tài.",
  },
  {
    level: 5,
    rewardLabel: "+0.9đ · 200 điểm",
    bonusPoints: 0.9,
    teamPoints: 200,
    prompt: "Theo Luật Khám bệnh, chữa bệnh 2023, bác sĩ có quyền từ chối khám bệnh trong trường hợp nào?",
    options: [
      "Khi bệnh nhân đang trong tình trạng cấp cứu nguy kịch",
      "Khi dự đoán vượt quá khả năng chuyên môn hoặc trái phạm vi hành nghề (nhưng vẫn phải sơ cứu/chuyển tuyến)",
      "Khi bệnh nhân không quen biết trước",
      "Khi ca trực sắp kết thúc dù bệnh nhân đang suy hô hấp",
    ],
    correctIndex: 1,
    advisorTip: "Luật nghiêm cấm từ chối cấp cứu, chỉ cho phép từ chối khi vượt phạm vi chuyên môn kèm nghĩa vụ báo cáo/chuyển tuyến.",
    explanation: "Bác sĩ không được từ chối cấp cứu nhưng có thể từ chối khi vượt phạm vi chuyên môn và phải hướng dẫn chuyển cơ sở phù hợp.",
  },
  {
    level: 6,
    rewardLabel: "+1.0đ (Mốc 2) · 200 điểm",
    bonusPoints: 1.0,
    teamPoints: 200,
    safeMilestone: true,
    prompt: "Bác sĩ tự ý đăng ảnh bệnh nhân lên mạng xã hội khi chưa được đồng ý là xâm phạm quyền nào?",
    options: [
      "Quyền sở hữu trí tuệ",
      "Quyền thừa kế tài sản",
      "Quyền đối với hình ảnh cá nhân và bí mật đời sống riêng tư",
      "Quyền tự do kinh doanh",
    ],
    correctIndex: 2,
    advisorTip: "Liên hệ Điều 32 và Điều 38 Bộ luật Dân sự 2015 cùng Điều 21 Hiến pháp.",
    explanation: "Đăng ảnh bệnh nhân không phép vi phạm quyền hình ảnh (Điều 32 BLDS) và bí mật đời tư (Điều 21 Hiến pháp).",
  },
  {
    level: 7,
    rewardLabel: "+1.2đ · 250 điểm",
    bonusPoints: 1.2,
    teamPoints: 250,
    prompt: "Cơ quan hành chính nhà nước cao nhất của nước CHXHCN Việt Nam là cơ quan nào?",
    options: [
      "Viện Kiểm sát nhân dân tối cao",
      "Chính phủ",
      "Ủy ban Thường vụ Quốc hội",
      "Hội đồng nhân dân cấp tỉnh",
    ],
    correctIndex: 1,
    advisorTip: "Cơ quan thực hiện quyền hành pháp và là cơ quan chấp hành của Quốc hội.",
    explanation: "Điều 94 Hiến pháp 2013: Chính phủ là cơ quan hành chính nhà nước cao nhất, thực hiện quyền hành pháp.",
  },
  {
    level: 8,
    rewardLabel: "+1.5đ · 250 điểm",
    bonusPoints: 1.5,
    teamPoints: 250,
    prompt: "Người từ đủ bao nhiêu tuổi trở lên phải chịu trách nhiệm hình sự về MỌI tội phạm?",
    options: ["Đủ 14 tuổi", "Đủ 16 tuổi", "Đủ 18 tuổi", "Đủ 20 tuổi"],
    correctIndex: 1,
    advisorTip: "14–dưới 16 chỉ chịu với một số tội rất/đặc biệt nghiêm trọng; còn 'MỌI tội phạm' là mốc ngay sau đó.",
    explanation: "Khoản 1 Điều 12 BLHS 2015: Người từ đủ 16 tuổi trở lên phải chịu trách nhiệm hình sự về mọi tội phạm.",
  },
  {
    level: 9,
    rewardLabel: "+1.8đ · 300 điểm",
    bonusPoints: 1.8,
    teamPoints: 300,
    prompt: "Thời hiệu khởi kiện yêu cầu bồi thường thiệt hại ngoài hợp đồng theo BLDS 2015 là bao lâu?",
    options: ["1 năm", "2 năm", "3 năm", "5 năm"],
    correctIndex: 2,
    advisorTip: "Điều 588 Bộ luật Dân sự 2015 tính từ ngày người có quyền biết hoặc phải biết quyền bị xâm phạm.",
    explanation: "Điều 588 BLDS 2015 quy định thời hiệu khởi kiện yêu cầu bồi thường thiệt hại là 03 năm.",
  },
  {
    level: 10,
    rewardLabel: "+2.0đ (ĐỈNH CAO) · 300 điểm",
    bonusPoints: 2.0,
    teamPoints: 300,
    safeMilestone: true,
    prompt: "Việc kê đơn thuốc vượt quá chuyên môn gây hậu quả chết người cho bệnh nhân có thể dẫn đến loại trách nhiệm pháp lý nào?",
    options: [
      "Chỉ chịu nhắc nhở rút kinh nghiệm nội bộ",
      "Chỉ bồi thường tiền thuốc đã mua",
      "Trách nhiệm hình sự (Tội vi phạm quy định về khám chữa bệnh) kèm bồi thường dân sự & thu hồi giấy phép",
      "Không chịu trách nhiệm nếu bệnh nhân tự nguyện đến khám",
    ],
    correctIndex: 2,
    advisorTip: "Điều 315 Bộ luật Hình sự 2015 xử lý nghiêm hành vi vi phạm quy định về khám bệnh, chữa bệnh gây chết người.",
    explanation: "Có thể bị truy cứu trách nhiệm hình sự theo Điều 315 BLHS 2015, đồng thời bồi thường dân sự và bị tước giấy phép hành nghề.",
  },
];

const TEAM_COLORS = [
  { bg: "from-rose-600 to-red-700", ring: "ring-rose-400", badge: "bg-rose-500", light: "text-rose-200" },
  { bg: "from-blue-600 to-indigo-700", ring: "ring-sky-400", badge: "bg-blue-500", light: "text-sky-200" },
  { bg: "from-amber-500 to-orange-600", ring: "ring-amber-300", badge: "bg-amber-500", light: "text-amber-200" },
  { bg: "from-emerald-600 to-teal-700", ring: "ring-emerald-400", badge: "bg-emerald-500", light: "text-emerald-200" },
  { bg: "from-purple-600 to-fuchsia-700", ring: "ring-purple-400", badge: "bg-purple-500", light: "text-purple-200" },
  { bg: "from-cyan-600 to-sky-700", ring: "ring-cyan-400", badge: "bg-cyan-500", light: "text-cyan-200" },
  { bg: "from-pink-600 to-rose-700", ring: "ring-pink-400", badge: "bg-pink-500", light: "text-pink-200" },
  { bg: "from-lime-600 to-green-700", ring: "ring-lime-400", badge: "bg-lime-500", light: "text-lime-200" },
];

interface TeamState {
  groupNumber: number;
  score: number;
  correctCount: number;
  streak: number;
  used5050: boolean;
  usedAudience: boolean;
  usedAdvisor: boolean;
}

interface MillionaireLawGameProps {
  role: "student" | "lecturer";
  students?: PublicUser[];
  classes?: string[];
  onRewardSaved?: () => void;
}

export function MillionaireLawGame({
  role,
  students = [],
  classes = [],
  onRewardSaved,
}: MillionaireLawGameProps) {
  const [deckKey, setDeckKey] = useState<"chuong2_bai1" | "general10">("chuong2_bai1");
  const [playMode, setPlayMode] = useState<"team" | "solo">(role === "lecturer" ? "team" : "solo");
  const [phase, setPhase] = useState<"intro" | "playing" | "ended">("intro");
  const [soundOn, setSoundOn] = useState(true);

  const bank = useMemo(
    () => (deckKey === "chuong2_bai1" ? CHUONG2_BAI1_HIENPHAP_20 : MILLIONAIRE_GENERAL_10),
    [deckKey]
  );

  // Team Battle configuration & real class groups from /api/groups
  const derivedClasses = useMemo(() => {
    const set = new Set<string>(classes.filter((c) => c && c !== "all"));
    for (const s of students) {
      if (s.className) set.add(s.className);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "vi"));
  }, [classes, students]);

  const [selectedClass, setSelectedClass] = useState<string>("");
  const [cohortOptions, setCohortOptions] = useState<
    Array<{ name: string; label: string; memberClasses: string[]; studentCount: number }>
  >([]);
  const [classGroups, setClassGroups] = useState<ClassGroupSummary[]>([]);
  const [groupCount, setGroupCount] = useState<number>(6);
  const [loadingGroups, setLoadingGroups] = useState(false);

  const [teamTurnMode, setTeamTurnMode] = useState<"rotate" | "buzz">("rotate");
  const [activeTeamNum, setActiveTeamNum] = useState<number>(1);
  const [teams, setTeams] = useState<TeamState[]>([]);
  const [attemptedTeamsThisQ, setAttemptedTeamsThisQ] = useState<number[]>([]);
  const [stealBanner, setStealBanner] = useState<string | null>(null);
  const [winRewardPoints, setWinRewardPoints] = useState<number>(1.0);
  const [awardedGroups, setAwardedGroups] = useState<Record<number, string>>({});

  // Shared question state
  const [levelIdx, setLevelIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(30);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);

  // Solo Lifelines
  const [solo5050, setSolo5050] = useState(false);
  const [soloAudience, setSoloAudience] = useState(false);
  const [soloAdvisor, setSoloAdvisor] = useState(false);

  const [eliminatedOpts, setEliminatedOpts] = useState<number[]>([]);
  const [audiencePoll, setAudiencePoll] = useState<number[] | null>(null);
  const [advisorNote, setAdvisorNote] = useState<string | null>(null);

  // Solo Ending & Reward state
  const [endReason, setEndReason] = useState<"champion" | "stopped" | "wrong" | "timeout" | "team_finished">("champion");
  const [earnedBonus, setEarnedBonus] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [hotSeatStudentId, setHotSeatStudentId] = useState<string>("");
  const [savingReward, setSavingReward] = useState(false);
  const [rewardMsg, setRewardMsg] = useState<string | null>(null);

  const loadClassGroups = useCallback(async (cls?: string) => {
    setLoadingGroups(true);
    try {
      const qs = cls ? `?className=${encodeURIComponent(cls)}` : "";
      const res = await fetch(`/api/groups${qs}`);
      if (res.ok) {
        const data = await res.json();
        setClassGroups(data.groups || []);
        setGroupCount(Math.max(2, Math.min(12, Number(data.groupCount || 6))));
        if (Array.isArray(data.cohortOptions) && data.cohortOptions.length > 0) {
          setCohortOptions(data.cohortOptions);
        }
        if (data.className && !cls) {
          setSelectedClass(data.className);
        }
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoadingGroups(false);
    }
  }, []);

  useEffect(() => {
    if (role === "lecturer") {
      void loadClassGroups(selectedClass || undefined);
    }
  }, [role, selectedClass, loadClassGroups]);

  const currentQ = bank[levelIdx];
  const activeTeam = useMemo(
    () => teams.find((t) => t.groupNumber === activeTeamNum) || teams[0] || null,
    [teams, activeTeamNum]
  );

  const used5050 = playMode === "team" ? Boolean(activeTeam?.used5050) : solo5050;
  const usedAudience = playMode === "team" ? Boolean(activeTeam?.usedAudience) : soloAudience;
  const usedAdvisor = playMode === "team" ? Boolean(activeTeam?.usedAdvisor) : soloAdvisor;

  const persistSoloBonus = useCallback(
    async (bonus: number, correct: number, targetStudentId?: string) => {
      if (bonus <= 0) return;
      if (role === "lecturer" && !targetStudentId) return;
      setSavingReward(true);
      try {
        const res = await fetch("/api/games/activity", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            activityKey: "millionaire",
            score: correct * 100,
            correctCount: correct,
            totalQuestions: bank.length,
            bonusPoints: bonus,
            studentId: targetStudentId,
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
    },
    [role, bank.length, onRewardSaved]
  );

  const awardTeamMembers = async (groupNum: number, bonusPts: number) => {
    const grp = classGroups.find((g) => g.groupNumber === groupNum);
    const members = grp?.members || [];
    if (members.length === 0) {
      setAwardedGroups((prev) => ({
        ...prev,
        [groupNum]: `Nhóm ${groupNum} chưa có sinh viên đăng ký vào nhóm. Hãy nhắc sinh viên chọn nhóm trước!`,
      }));
      return;
    }
    setSavingReward(true);
    try {
      const teamStat = teams.find((t) => t.groupNumber === groupNum);
      const res = await fetch("/api/games/activity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activityKey: "millionaire_team",
          score: teamStat?.score || 0,
          correctCount: teamStat?.correctCount || 0,
          totalQuestions: bank.length,
          bonusPoints: bonusPts,
          studentIds: members.map((m) => m.id),
          teamLabel: `Nhóm ${groupNum} (${selectedClass})`,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        playGameSound("kahoot_podium", soundOn);
        setAwardedGroups((prev) => ({ ...prev, [groupNum]: data.message }));
        onRewardSaved?.();
      } else {
        setAwardedGroups((prev) => ({
          ...prev,
          [groupNum]: data.error || "Không thể cộng điểm cho nhóm.",
        }));
      }
    } finally {
      setSavingReward(false);
    }
  };

  const getSafeSoloBonus = useCallback(
    (currentLevelIdx: number) => {
      let safe = 0;
      for (let i = 0; i < currentLevelIdx; i++) {
        if (bank[i]?.safeMilestone) safe = bank[i].bonusPoints;
      }
      return safe;
    },
    [bank]
  );

  const finishSoloGame = useCallback(
    (reason: "champion" | "stopped" | "wrong" | "timeout", bonus: number, correct: number) => {
      setEndReason(reason);
      setEarnedBonus(bonus);
      setCorrectCount(correct);
      setPhase("ended");
      playGameSound(bonus > 0 ? "kahoot_podium" : "kahoot_wrong", soundOn);
      if (role === "student" && bonus > 0) {
        void persistSoloBonus(bonus, correct);
      }
    },
    [role, soundOn, persistSoloBonus]
  );

  // Countdown timer
  useEffect(() => {
    if (phase !== "playing" || revealed || selectedIdx !== null) return;
    if (timeLeft <= 0) {
      playGameSound("kahoot_wrong", soundOn);
      if (playMode === "team") {
        setRevealed(true);
        setStealBanner(`Hết giờ cho Nhóm ${activeTeamNum}! Giảng viên có thể chuyển sang câu tiếp theo.`);
      } else {
        const safe = getSafeSoloBonus(levelIdx);
        finishSoloGame("timeout", safe, levelIdx);
      }
      return;
    }
    const timer = setTimeout(() => {
      setTimeLeft((t) => {
        if (t <= 6 && t > 1) playGameSound("kahoot_tick", soundOn);
        return t - 1;
      });
    }, 1000);
    return () => clearTimeout(timer);
  }, [
    phase,
    revealed,
    selectedIdx,
    timeLeft,
    playMode,
    activeTeamNum,
    levelIdx,
    soundOn,
    getSafeSoloBonus,
    finishSoloGame,
  ]);

  const startNewRun = () => {
    setLevelIdx(0);
    setTimeLeft(30);
    setSelectedIdx(null);
    setRevealed(false);
    setSolo5050(false);
    setSoloAudience(false);
    setSoloAdvisor(false);
    setEliminatedOpts([]);
    setAudiencePoll(null);
    setAdvisorNote(null);
    setRewardMsg(null);
    setEarnedBonus(0);
    setCorrectCount(0);
    setAttemptedTeamsThisQ([]);
    setStealBanner(null);
    setAwardedGroups({});

    if (playMode === "team") {
      const count = Math.max(2, Math.min(12, groupCount || 6));
      const initialTeams: TeamState[] = Array.from({ length: count }, (_, idx) => ({
        groupNumber: idx + 1,
        score: 0,
        correctCount: 0,
        streak: 0,
        used5050: false,
        usedAudience: false,
        usedAdvisor: false,
      }));
      setTeams(initialTeams);
      setActiveTeamNum(1);
    }

    setPhase("playing");
    playGameSound("kahoot_countdown", soundOn);
  };

  const handleChooseOption = (idx: number) => {
    if (revealed || selectedIdx !== null || eliminatedOpts.includes(idx)) return;
    setSelectedIdx(idx);

    setTimeout(() => {
      const isCorrect = idx === currentQ.correctIndex;

      if (playMode === "team") {
        if (isCorrect) {
          setRevealed(true);
          setStealBanner(null);
          playGameSound("kahoot_correct", soundOn);
          setTeams((prev) =>
            prev.map((t) =>
              t.groupNumber === activeTeamNum
                ? {
                    ...t,
                    score: t.score + currentQ.teamPoints + (t.streak >= 2 ? 50 : 0),
                    correctCount: t.correctCount + 1,
                    streak: t.streak + 1,
                  }
                : t
            )
          );
        } else {
          playGameSound("kahoot_wrong", soundOn);
          setTeams((prev) =>
            prev.map((t) => (t.groupNumber === activeTeamNum ? { ...t, streak: 0 } : t))
          );
          const nextAttempted = [...attemptedTeamsThisQ, activeTeamNum];
          setAttemptedTeamsThisQ(nextAttempted);
          // Mark wrong option as eliminated and allow another group to steal!
          setEliminatedOpts((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
          const remainingTeams = teams.filter((t) => !nextAttempted.includes(t.groupNumber));
          if (remainingTeams.length > 0 && eliminatedOpts.length < 2) {
            setSelectedIdx(null);
            setTimeLeft(15);
            setStealBanner(
              `Nhóm ${activeTeamNum} trả lời chưa đúng! Các nhóm còn lại có thể bấm chọn nhóm mình để CƯỚP QUYỀN TRẢ LỜI (+${currentQ.teamPoints}đ) hoặc giảng viên bấm "Mở đáp án".`
            );
            setActiveTeamNum(remainingTeams[0].groupNumber);
          } else {
            setRevealed(true);
            setStealBanner("Không nhóm nào giành được điểm ở câu này. Xem giải thích pháp lý bên dưới!");
          }
        }
        return;
      }

      // SOLO MODE
      setRevealed(true);
      if (isCorrect) {
        playGameSound("kahoot_correct", soundOn);
        if (levelIdx === bank.length - 1) {
          setTimeout(() => {
            finishSoloGame("champion", currentQ.bonusPoints, bank.length);
          }, 1200);
        }
      } else {
        playGameSound("kahoot_wrong", soundOn);
        setTimeout(() => {
          const safe = getSafeSoloBonus(levelIdx);
          finishSoloGame("wrong", safe, levelIdx);
        }, 1600);
      }
    }, 550);
  };

  const handleNextLevel = () => {
    if (levelIdx + 1 >= bank.length) {
      if (playMode === "team") {
        setEndReason("team_finished");
        setPhase("ended");
        playGameSound("kahoot_podium", soundOn);
      }
      return;
    }

    const nextIdx = levelIdx + 1;
    setLevelIdx(nextIdx);
    setSelectedIdx(null);
    setRevealed(false);
    setEliminatedOpts([]);
    setAudiencePoll(null);
    setAdvisorNote(null);
    setAttemptedTeamsThisQ([]);
    setStealBanner(null);
    setTimeLeft(30);

    if (playMode === "team" && teamTurnMode === "rotate" && teams.length > 0) {
      setActiveTeamNum((nextIdx % teams.length) + 1);
    }
  };

  const handleStopAndKeep = () => {
    if (levelIdx === 0) return;
    const prevQ = bank[levelIdx - 1];
    finishSoloGame("stopped", prevQ.bonusPoints, levelIdx);
  };

  const trigger5050 = () => {
    if (used5050 || revealed) return;
    const wrongIndices = [0, 1, 2, 3].filter(
      (i) => i !== currentQ.correctIndex && !eliminatedOpts.includes(i)
    );
    const shuffled = [...wrongIndices].sort(() => Math.random() - 0.5);
    setEliminatedOpts((prev) => [...prev, ...shuffled.slice(0, 2)]);
    if (playMode === "team") {
      setTeams((prev) =>
        prev.map((t) => (t.groupNumber === activeTeamNum ? { ...t, used5050: true } : t))
      );
    } else {
      setSolo5050(true);
    }
  };

  const triggerAudience = () => {
    if (usedAudience || revealed) return;
    const correctPct = 56 + Math.floor(Math.random() * 20);
    let rem = 100 - correctPct;
    const dist = [0, 0, 0, 0];
    dist[currentQ.correctIndex] = correctPct;
    const others = [0, 1, 2, 3].filter((i) => i !== currentQ.correctIndex);
    others.forEach((idx, pos) => {
      if (pos === others.length - 1) {
        dist[idx] = rem;
      } else {
        const val = Math.floor(Math.random() * (rem + 1));
        dist[idx] = val;
        rem -= val;
      }
    });
    setAudiencePoll(dist);
    if (playMode === "team") {
      setTeams((prev) =>
        prev.map((t) => (t.groupNumber === activeTeamNum ? { ...t, usedAudience: true } : t))
      );
    } else {
      setSoloAudience(true);
    }
  };

  const triggerAdvisor = () => {
    if (usedAdvisor || revealed) return;
    setAdvisorNote(currentQ.advisorTip);
    if (playMode === "team") {
      setTeams((prev) =>
        prev.map((t) => (t.groupNumber === activeTeamNum ? { ...t, usedAdvisor: true } : t))
      );
    } else {
      setSoloAdvisor(true);
    }
  };

  const rankedTeams = useMemo(() => {
    return [...teams].sort(
      (a, b) => b.score - a.score || b.correctCount - a.correctCount || a.groupNumber - b.groupNumber
    );
  }, [teams]);

  const hotSeatStudent = students.find((s) => s.id === hotSeatStudentId);

  return (
    <div className="overflow-hidden rounded-3xl border border-[#004389]/25 bg-gradient-to-br from-[#061329] via-[#0A2558] to-[#1A0D2E] text-white shadow-xl">
      {/* TOP SHOW HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-black/25 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-yellow-500 text-slate-950 shadow-lg">
            <Crown className="h-6 w-6" />
          </div>
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
              <Sparkles className="h-3 w-3" />
              Game Show Pháp Lý CTUMP · {bank.length} câu hỏi
            </span>
            <h3 className="text-lg font-extrabold tracking-tight sm:text-xl">
              Ai Là Triệu Phú Pháp Lý{" "}
              {playMode === "team" && role === "lecturer" ? "· Thi Đấu Theo Nhóm" : ""}
            </h3>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20"
          >
            {soundOn ? (
              <Volume2 className="h-3.5 w-3.5 text-amber-300" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-slate-400" />
            )}
            {soundOn ? "Âm thanh" : "Tắt tiếng"}
          </button>

          {phase === "playing" && (
            <button
              type="button"
              onClick={() => {
                if (playMode === "team") {
                  setEndReason("team_finished");
                  setPhase("ended");
                } else {
                  setPhase("intro");
                }
              }}
              className="rounded-xl bg-[#C8102E] px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700"
            >
              {playMode === "team" ? "Tổng kết & Trao điểm" : "Về sảnh"}
            </button>
          )}
        </div>
      </div>

      {/* INTRO LOBBY */}
      {phase === "intro" && (
        <div className="grid gap-6 p-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            {/* Deck Selector */}
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                1. Chọn bộ câu hỏi thi đấu
              </p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setDeckKey("chuong2_bai1")}
                  className={`rounded-2xl border-2 p-3.5 text-left transition ${
                    deckKey === "chuong2_bai1"
                      ? "border-amber-400 bg-amber-400/20 shadow-lg"
                      : "border-white/15 bg-white/5 hover:bg-white/10"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-[#C8102E] px-2 py-0.5 text-[10px] font-extrabold text-white">
                      MỚI · 20 CÂU
                    </span>
                    <span className="text-[11px] font-bold text-amber-300">Khuyên dùng</span>
                  </div>
                  <p className="mt-2 text-sm font-extrabold text-white">
                    Chương 2 - Bài 1: Ngành Luật Hiến pháp
                  </p>
                  <p className="mt-1 text-[11px] text-blue-100/80">
                    Bám sát 29 slide bài giảng TS. Nguyễn Phước Tài · cập nhật chính quyền 2 cấp
                    01/7/2025.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setDeckKey("general10")}
                  className={`rounded-2xl border-2 p-3.5 text-left transition ${
                    deckKey === "general10"
                      ? "border-amber-400 bg-amber-400/20 shadow-lg"
                      : "border-white/15 bg-white/5 hover:bg-white/10"
                  }`}
                >
                  <span className="rounded-md bg-blue-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                    10 CÂU
                  </span>
                  <p className="mt-2 text-sm font-extrabold text-white">
                    Tổng hợp Pháp luật Đại cương &amp; Y tế
                  </p>
                  <p className="mt-1 text-[11px] text-blue-100/80">
                    10 mốc câu hỏi tổng hợp Hiến pháp, Dân sự, Hình sự và Luật KCB 2023.
                  </p>
                </button>
              </div>
            </div>

            {/* Play Mode Switcher (Lecturer sees Team Battle + Solo) */}
            {role === "lecturer" && (
              <div className="space-y-3">
                <p className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                  2. Chọn thể thức tổ chức trên lớp
                </p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setPlayMode("team")}
                    className={`flex items-start gap-3 rounded-2xl border-2 p-3.5 text-left transition ${
                      playMode === "team"
                        ? "border-emerald-400 bg-emerald-500/20 shadow-lg"
                        : "border-white/15 bg-white/5 hover:bg-white/10"
                    }`}
                  >
                    <Swords className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
                    <div>
                      <p className="text-sm font-extrabold text-white">Thi đấu đối kháng Theo Nhóm</p>
                      <p className="mt-0.5 text-[11px] text-blue-100/80">
                        Các nhóm (Nhóm 1 → Nhóm {groupCount}) đấu với nhau; nhóm thắng cộng điểm
                        thẳng vào toàn bộ thành viên nhóm!
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPlayMode("solo")}
                    className={`flex items-start gap-3 rounded-2xl border-2 p-3.5 text-left transition ${
                      playMode === "solo"
                        ? "border-amber-400 bg-amber-400/20 shadow-lg"
                        : "border-white/15 bg-white/5 hover:bg-white/10"
                    }`}
                  >
                    <Crown className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
                    <div>
                      <p className="text-sm font-extrabold text-white">Ghế Nóng Cá Nhân</p>
                      <p className="mt-0.5 text-[11px] text-blue-100/80">
                        Mời 1 sinh viên lên ghế nóng chinh phục từng mốc câu hỏi và nhận điểm riêng.
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            )}

            {/* Team Battle Class & Group Config */}
            {role === "lecturer" && playMode === "team" && (
              <div className="space-y-3 rounded-2xl border border-emerald-400/30 bg-emerald-950/35 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-emerald-300">
                    🏆 Cấu hình Đấu Nhóm theo Lớp học
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadClassGroups(selectedClass)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/20"
                  >
                    <RefreshCw className={`h-3 w-3 ${loadingGroups ? "animate-spin" : ""}`} />
                    Làm mới danh sách nhóm
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="text-[11px] font-bold text-blue-100">
                    Chọn lớp học phần thi đấu
                    <select
                      value={selectedClass}
                      onChange={(e) => setSelectedClass(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-white/20 bg-slate-900 px-3 py-2 text-xs font-semibold text-white"
                    >
                      {(cohortOptions.length > 0
                        ? cohortOptions
                        : derivedClasses.map((c) => ({ name: c, label: c }))
                      ).map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="text-[11px] font-bold text-blue-100">
                    Thứ tự lượt chơi
                    <select
                      value={teamTurnMode}
                      onChange={(e) => setTeamTurnMode(e.target.value as "rotate" | "buzz")}
                      className="mt-1 w-full rounded-xl border border-white/20 bg-slate-900 px-3 py-2 text-xs font-semibold text-white"
                    >
                      <option value="rotate">Xoay vòng Nhóm 1 → Nhóm {groupCount}</option>
                      <option value="buzz">Giành quyền trả lời tự do</option>
                    </select>
                  </label>

                  <label className="text-[11px] font-bold text-blue-100">
                    Điểm cộng cho Nhóm Thắng
                    <select
                      value={winRewardPoints}
                      onChange={(e) => setWinRewardPoints(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl border border-white/20 bg-slate-900 px-3 py-2 text-xs font-semibold text-white"
                    >
                      <option value={0.5}>+0.5đ / mỗi thành viên</option>
                      <option value={1.0}>+1.0đ / mỗi thành viên</option>
                      <option value={1.5}>+1.5đ / mỗi thành viên</option>
                      <option value={2.0}>+2.0đ / mỗi thành viên</option>
                    </select>
                  </label>
                </div>
              </div>
            )}

            {/* Solo Hot Seat Picker */}
            {role === "lecturer" && playMode === "solo" && students.length > 0 && (
              <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4">
                <label className="mb-1.5 block text-xs font-bold text-amber-300">
                  Chọn sinh viên ngồi Ghế Nóng (để cộng điểm thưởng sau khi hoàn thành):
                </label>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={hotSeatStudentId}
                    onChange={(e) => setHotSeatStudentId(e.target.value)}
                    className="flex-1 rounded-xl border border-white/20 bg-slate-900 px-3 py-2 text-xs text-white"
                  >
                    <option value="">-- Chơi demo trên bảng (chưa gắn sinh viên) --</option>
                    {students.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.studentCode} · {st.fullName} ({st.className}
                        {st.groupNumber ? ` · Nhóm ${st.groupNumber}` : ""})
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
              {playMode === "team" && role === "lecturer"
                ? `Bắt đầu Đấu ${groupCount} Nhóm (${bank.length} câu hỏi)!`
                : `Bắt đầu ngồi Ghế Nóng (${bank.length} câu hỏi)!`}
            </button>
          </div>

          {/* Right Panel: Live Class Groups Preview (Team Mode) OR Prize Ladder (Solo) */}
          <div className="rounded-2xl border border-white/15 bg-black/30 p-4 lg:col-span-5">
            {playMode === "team" && role === "lecturer" ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                    Đội hình {groupCount} nhóm lớp {selectedClass}
                  </p>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold text-sky-200">
                    {classGroups.reduce((s, g) => s + g.memberCount, 0)} SV đã vào nhóm
                  </span>
                </div>
                <div className="grid max-h-80 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                  {Array.from({ length: groupCount }, (_, i) => i + 1).map((num) => {
                    const g = classGroups.find((x) => x.groupNumber === num);
                    const color = TEAM_COLORS[(num - 1) % TEAM_COLORS.length];
                    const leaderName = g?.officialLeaderName || g?.proposedLeaderName;
                    return (
                      <div
                        key={num}
                        className="rounded-xl border border-white/15 bg-white/5 p-3"
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`rounded-lg bg-gradient-to-r px-2 py-0.5 text-xs font-extrabold text-white ${color.bg}`}
                          >
                            Nhóm {num}
                          </span>
                          <span className="text-[11px] font-bold text-blue-100">
                            {g?.memberCount || 0} SV
                          </span>
                        </div>
                        <p className="mt-1.5 truncate text-[11px] text-amber-200">
                          {leaderName ? (
                            <>
                              👑 {leaderName}
                              {!g?.officialLeaderName && (
                                <span className="text-white/60"> (Đề xuất)</span>
                              )}
                            </>
                          ) : (
                            <span className="text-white/45">Chưa có nhóm trưởng</span>
                          )}
                        </p>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] leading-relaxed text-blue-200/80">
                  Sinh viên tự chọn nhóm trong mục <strong>Nhóm học tập</strong> (mỗi sinh viên
                  chỉ chọn 1 nhóm). Khi kết thúc 20 câu, giảng viên bấm 1 nút để cộng điểm thưởng
                  cho toàn bộ thành viên nhóm thắng!
                </p>
              </div>
            ) : (
              <div>
                <p className="mb-2 text-center text-xs font-bold uppercase tracking-wider text-amber-300">
                  Thang Điểm Thưởng ({bank.length} câu)
                </p>
                <div className="max-h-80 space-y-1 overflow-y-auto pr-1">
                  {[...bank].reverse().map((q) => (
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
            )}
          </div>
        </div>
      )}

      {/* ACTIVE PLAYING SCREEN */}
      {phase === "playing" && currentQ && (
        <div className="grid gap-5 p-5 lg:grid-cols-12 sm:p-6">
          <div className="space-y-4 lg:col-span-8">
            {/* TEAM MODE: Active Group Banner + Quick Switch / Steal Selector */}
            {playMode === "team" && (
              <div className="rounded-2xl border border-white/15 bg-black/30 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                    🎯 Nhóm đang trả lời (Click để đổi / cướp quyền):
                  </span>
                  <span className="text-xs font-bold text-emerald-300">
                    +{currentQ.teamPoints}đ nếu trả lời đúng
                  </span>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {teams.map((t) => {
                    const color = TEAM_COLORS[(t.groupNumber - 1) % TEAM_COLORS.length];
                    const isActive = t.groupNumber === activeTeamNum;
                    const alreadyMissed = attemptedTeamsThisQ.includes(t.groupNumber);
                    return (
                      <button
                        key={t.groupNumber}
                        type="button"
                        disabled={revealed || alreadyMissed}
                        onClick={() => setActiveTeamNum(t.groupNumber)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                          isActive
                            ? `bg-gradient-to-r ${color.bg} text-white ring-2 ring-amber-300 shadow-lg scale-105`
                            : alreadyMissed
                              ? "bg-white/5 text-white/30 line-through cursor-not-allowed"
                              : "bg-white/10 text-blue-100 hover:bg-white/20"
                        }`}
                      >
                        <span>Nhóm {t.groupNumber}</span>
                        <span className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[11px]">
                          {t.score}
                        </span>
                        {t.streak >= 2 && <Flame className="h-3.5 w-3.5 text-amber-300" />}
                      </button>
                    );
                  })}
                </div>
                {stealBanner && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/40 bg-amber-500/20 px-3 py-2 text-xs font-bold text-amber-100">
                    <span>⚡ {stealBanner}</span>
                    {!revealed && (
                      <button
                        type="button"
                        onClick={() => setRevealed(true)}
                        className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-extrabold text-slate-900 hover:bg-amber-100"
                      >
                        Mở đáp án ngay
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Lifelines + Clock Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {playMode === "team" && (
                  <span className="text-[11px] font-bold text-sky-200">
                    Trợ giúp Nhóm {activeTeamNum}:
                  </span>
                )}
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
                {playMode === "solo" && levelIdx > 0 && !revealed && (
                  <button
                    type="button"
                    onClick={handleStopAndKeep}
                    className="inline-flex items-center gap-1 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20"
                  >
                    <HandCoins className="h-3.5 w-3.5 text-amber-300" />
                    Dừng (+{bank[levelIdx - 1].bonusPoints}đ)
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Câu hỏi số {currentQ.level} / {bank.length} ·{" "}
                  {playMode === "team"
                    ? `Giá trị: +${currentQ.teamPoints} điểm nhóm`
                    : `Giá trị: ${currentQ.rewardLabel}`}
                </p>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-sky-200">
                  {deckKey === "chuong2_bai1" ? "Chương 2 · Bài 1: Luật Hiến pháp" : "Tổng hợp PLĐC"}
                </span>
              </div>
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
                if (eliminated && !revealed) {
                  style = "border-white/5 bg-white/5 text-white/20 line-through cursor-not-allowed";
                } else if (revealed) {
                  if (isRight) {
                    style = "border-emerald-400 bg-emerald-600 text-white shadow-lg";
                  } else if (isSelected || eliminated) {
                    style = "border-red-400/70 bg-[#C8102E]/70 text-white/80";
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

            {/* Explanation & Next Button */}
            {revealed && (playMode === "team" || (selectedIdx === currentQ.correctIndex && levelIdx < bank.length - 1)) && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/40 bg-emerald-950/60 p-4">
                <div className="flex-1 text-xs text-emerald-100">
                  <p className="font-extrabold text-emerald-300">
                    {selectedIdx === currentQ.correctIndex
                      ? playMode === "team"
                        ? `✓ CHÍNH XÁC! Nhóm ${activeTeamNum} giành +${currentQ.teamPoints} điểm!`
                        : `✓ CHÍNH XÁC! Bạn đã đạt ${currentQ.rewardLabel}`
                      : `📘 Đáp án đúng: ${"ABCD"[currentQ.correctIndex]}. ${currentQ.options[currentQ.correctIndex]}`}
                  </p>
                  <p className="mt-1 leading-relaxed">{currentQ.explanation}</p>
                </div>
                <button
                  type="button"
                  onClick={handleNextLevel}
                  className="shrink-0 rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
                >
                  {levelIdx + 1 < bank.length
                    ? `Tiến lên Câu ${currentQ.level + 1} →`
                    : "🏆 Xem Bục Vinh Quang & Trao điểm Nhóm"}
                </button>
              </div>
            )}
          </div>

          {/* Right Panel: Live Team Scoreboard (Team Mode) OR Prize Ladder (Solo) */}
          <div className="rounded-2xl border border-white/15 bg-black/30 p-4 lg:col-span-4">
            {playMode === "team" ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                    🏆 Bảng Xếp Hạng Nhóm
                  </p>
                  <span className="text-[11px] font-bold text-sky-200">{selectedClass}</span>
                </div>
                <div className="space-y-2">
                  {rankedTeams.map((t, rankIdx) => {
                    const g = classGroups.find((x) => x.groupNumber === t.groupNumber);
                    const color = TEAM_COLORS[(t.groupNumber - 1) % TEAM_COLORS.length];
                    const isActive = t.groupNumber === activeTeamNum;
                    return (
                      <div
                        key={t.groupNumber}
                        className={`rounded-xl border p-3 transition ${
                          isActive
                            ? "border-amber-300 bg-white/15 shadow-lg"
                            : "border-white/10 bg-white/5"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-black text-amber-300">
                              {rankIdx === 0 ? "🥇" : rankIdx === 1 ? "🥈" : rankIdx === 2 ? "🥉" : `#${rankIdx + 1}`}
                            </span>
                            <span
                              className={`rounded-md bg-gradient-to-r px-2 py-0.5 text-xs font-extrabold text-white ${color.bg}`}
                            >
                              Nhóm {t.groupNumber}
                            </span>
                            <span className="text-[10px] text-sky-200">
                              ({g?.memberCount || 0} SV)
                            </span>
                          </div>
                          <span className="font-mono text-base font-black text-amber-300">
                            {t.score}đ
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[10px] text-blue-100/80">
                          <span>
                            Đúng {t.correctCount} câu{t.streak >= 2 ? ` · 🔥 Chuỗi ${t.streak}` : ""}
                          </span>
                          <span className="flex gap-1">
                            <span className={t.used5050 ? "opacity-25 line-through" : "text-amber-300"}>
                              50:50
                            </span>
                            ·
                            <span className={t.usedAudience ? "opacity-25 line-through" : "text-sky-300"}>
                              Hỏi
                            </span>
                            ·
                            <span className={t.usedAdvisor ? "opacity-25 line-through" : "text-emerald-300"}>
                              Cố vấn
                            </span>
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div>
                <p className="mb-2 text-center text-xs font-bold uppercase tracking-wider text-amber-300">
                  Tiến trình chinh phục ({bank.length} câu)
                </p>
                <div className="max-h-[420px] space-y-1 overflow-y-auto pr-1">
                  {[...bank].reverse().map((q) => {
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
            )}
          </div>
        </div>
      )}

      {/* END SCREEN: TEAM PODIUM & 1-CLICK AWARD TO ALL WINNING TEAM MEMBERS */}
      {phase === "ended" && playMode === "team" && (
        <div className="space-y-6 p-6 sm:p-8">
          <div className="text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-4 py-1 text-xs font-extrabold uppercase tracking-widest text-amber-300">
              <Trophy className="h-4 w-4" />
              Kết Quả Chung Cuộc — Đấu Nhóm Ai Là Triệu Phú ({selectedClass})
            </span>
            <h4 className="mt-2 text-2xl font-black text-white sm:text-3xl">
              {rankedTeams[0] && rankedTeams[0].score > 0
                ? `👑 CHÚC MỪNG NHÓM ${rankedTeams[0].groupNumber} GIÀNH CHIẾN THẮNG!`
                : "Kết thúc lượt thi đấu các nhóm!"}
            </h4>
            <p className="mt-1 text-xs text-sky-200">
              Bấm nút bên dưới để cộng điểm thưởng chuyên cần trực tiếp cho toàn bộ thành viên nhóm
              thắng (tự động cập nhật Bảng điểm &amp; Google Sheet).
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {rankedTeams.map((t, idx) => {
              const grp = classGroups.find((g) => g.groupNumber === t.groupNumber);
              const members = grp?.members || [];
              const isWinner = idx === 0 && t.score > 0;
              const isSecond = idx === 1 && t.score > 0;
              const suggestedPts = isWinner ? winRewardPoints : Math.max(0.5, winRewardPoints / 2);
              const awardNote = awardedGroups[t.groupNumber];
              const color = TEAM_COLORS[(t.groupNumber - 1) % TEAM_COLORS.length];

              return (
                <div
                  key={t.groupNumber}
                  className={`flex flex-col justify-between rounded-2xl border p-4 ${
                    isWinner
                      ? "border-amber-400 bg-amber-400/15 ring-2 ring-amber-300/60 shadow-xl"
                      : isSecond
                        ? "border-sky-400/40 bg-white/10"
                        : "border-white/15 bg-white/5"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r px-3 py-1 text-xs font-black text-white ${color.bg}`}
                      >
                        {idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `#${idx + 1}`}{" "}
                        Nhóm {t.groupNumber}
                      </span>
                      <span className="font-mono text-lg font-black text-amber-300">
                        {t.score} điểm
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-blue-100">
                      Trả lời đúng <strong>{t.correctCount}</strong> câu ·{" "}
                      <strong>{members.length} thành viên</strong> đã đăng ký nhóm
                    </p>

                    {members.length > 0 ? (
                      <div className="mt-3 max-h-36 space-y-1 overflow-y-auto rounded-xl bg-black/25 p-2.5 text-[11px]">
                        {members.map((m) => (
                          <div
                            key={m.id}
                            className="flex items-center justify-between gap-1 text-blue-50"
                          >
                            <span className="truncate font-semibold">
                              {m.isGroupLeader ? "👑 " : "• "}
                              {m.fullName}
                            </span>
                            <span className="shrink-0 font-mono text-[10px] text-sky-300">
                              {m.studentCode}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-3 rounded-xl bg-black/25 p-2.5 text-[11px] text-amber-200/80">
                        Chưa có sinh viên chọn Nhóm {t.groupNumber}.
                      </p>
                    )}
                  </div>

                  <div className="mt-4 space-y-2">
                    <button
                      type="button"
                      disabled={savingReward || members.length === 0}
                      onClick={() => void awardTeamMembers(t.groupNumber, suggestedPts)}
                      className={`flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-extrabold transition disabled:opacity-40 ${
                        isWinner
                          ? "bg-emerald-500 text-white shadow-lg hover:bg-emerald-400"
                          : "bg-white/15 text-white hover:bg-white/25"
                      }`}
                    >
                      <UserCheck className="h-4 w-4" />
                      {savingReward
                        ? "Đang cộng điểm..."
                        : `Cộng +${suggestedPts}đ cho ${members.length} SV Nhóm ${t.groupNumber}`}
                    </button>

                    {awardNote && (
                      <p className="rounded-xl bg-emerald-900/70 p-2 text-[11px] font-bold text-emerald-200">
                        ✓ {awardNote}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={startNewRun}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-300"
            >
              <RotateCcw className="h-4 w-4" />
              Đấu lượt mới
            </button>
            <button
              type="button"
              onClick={() => setPhase("intro")}
              className="rounded-xl border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/20"
            >
              Đổi lớp / Bộ câu hỏi
            </button>
          </div>
        </div>
      )}

      {/* END SCREEN: SOLO MODE */}
      {phase === "ended" && playMode === "solo" && (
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
            Trả lời đúng{" "}
            <strong>
              {correctCount}/{bank.length} câu hỏi
            </strong>{" "}
            · Điểm thưởng chuyên cần đạt được:{" "}
            <strong className="text-lg text-amber-300">+{earnedBonus} điểm</strong>
          </p>

          {role === "lecturer" && earnedBonus > 0 && hotSeatStudent && !rewardMsg && (
            <div className="mt-5 flex justify-center">
              <button
                type="button"
                disabled={savingReward}
                onClick={() => void persistSoloBonus(earnedBonus, correctCount, hotSeatStudent.id)}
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
              Đổi bộ câu hỏi / Về sảnh
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
