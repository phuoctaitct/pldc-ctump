import { DEFAULT_STUDENT_PASSWORD, hashPassword, STUDENT_EMAIL_SUFFIX } from "./security";
import { OFFICIAL_CTUMP_ROSTER } from "./official-roster";
import officialCurriculum from "./official-curriculum-seed.json";
import seedHashes from "./seed-hashes.json";
import type { DatabaseSchema, Lesson, Question, SlideData, User } from "./types";

const precomputedHashes = seedHashes as {
  lecturer: string;
  students: Record<string, string>;
};

export function createInitialSeedData(): DatabaseSchema {
  const now = new Date().toISOString();
  const lecturerHash = precomputedHashes.lecturer;

  const lecturerUser: User = {
    id: "usr_lecturer_01",
    email: "nptai@ctump.edu.vn",
    fullName: "TS. Nguyễn Phước Tài",
    studentCode: "GV-CTUMP",
    className: "Giảng viên Pháp luật Đại cương",
    role: "lecturer",
    passwordHash: lecturerHash,
    mustChangePassword: false,
    createdAt: now,
    lastLoginAt: null,
    lastSeenAt: null,
  };

  // Mỗi sinh viên có mã băm scrypt kèm muối ngẫu nhiên riêng biệt (tạo sẵn để khởi động <2ms trên Vercel)
  const studentUsers: User[] = OFFICIAL_CTUMP_ROSTER.map((st) => ({
    id: `usr_sv_${st.studentCode}`,
    email: `${st.studentCode.toLowerCase()}${STUDENT_EMAIL_SUFFIX}`,
    fullName: st.fullName,
    studentCode: st.studentCode,
    className: st.className,
    gender: st.gender,
    dob: st.dob,
    role: "student",
    passwordHash:
      precomputedHashes.students[st.studentCode] || hashPassword(DEFAULT_STUDENT_PASSWORD),
    mustChangePassword: true,
    createdAt: now,
    lastLoginAt: null,
    lastSeenAt: null,
  }));

  const officialSlideLessons: Lesson[] = (
    officialCurriculum.slideDecks as Array<{
      id: string;
      title: string;
      chapter: string;
      description: string;
      pptxFileName: string;
      slides: SlideData[];
    }>
  ).map((d) => ({
    id: d.id,
    title: d.title,
    chapter: d.chapter,
    description: d.description,
    type: "pptx",
    pptxFileName: d.pptxFileName,
    slides: d.slides,
    durationSeconds: Math.max(300, d.slides.length * 20),
    attendancePoints: 10,
    penaltyPoints: 2,
    defaultTimeoutSeconds: 10,
    maxAttempts: 3,
    targetClass: "all",
    published: true,
    createdBy: "usr_lecturer_01",
    createdAt: now,
    updatedAt: now,
  }));

  const officialYoutubeLessons: Lesson[] = [];
  const officialQuestions: Question[] = [];

  for (const v of officialCurriculum.youtubeVideos as Array<{
    id: string;
    title: string;
    chapter: string;
    description: string;
    youtubeUrl: string;
    youtubeId: string;
    durationSeconds: number;
    defaultTimeoutSeconds: number;
    maxAttempts: number;
    questions: Array<{
      id: string;
      orderIndex: number;
      prompt: string;
      options: string[];
      correctOptionIndex: number;
      explanation: string;
      triggerTimeSeconds: number;
      timeLimitSeconds: number;
      points: number;
      penaltyPoints: number;
    }>;
  }>) {
    officialYoutubeLessons.push({
      id: v.id,
      title: v.title,
      chapter: v.chapter,
      description: v.description,
      type: "youtube",
      youtubeUrl: v.youtubeUrl,
      youtubeId: v.youtubeId,
      slides: [],
      durationSeconds: v.durationSeconds,
      attendancePoints: 10,
      penaltyPoints: 2,
      defaultTimeoutSeconds: v.defaultTimeoutSeconds || 8,
      maxAttempts: v.maxAttempts || 3,
      targetClass: "all",
      published: true,
      createdBy: "usr_lecturer_01",
      createdAt: now,
      updatedAt: now,
    });
    for (const q of v.questions) {
      officialQuestions.push({
        id: q.id,
        lessonId: v.id,
        orderIndex: q.orderIndex,
        prompt: q.prompt,
        options: q.options,
        correctOptionIndex: q.correctOptionIndex,
        explanation: q.explanation,
        triggerTimeSeconds: q.triggerTimeSeconds,
        timeLimitSeconds: q.timeLimitSeconds,
        points: q.points,
        penaltyPoints: q.penaltyPoints,
      });
    }
  }

  return {
    users: [lecturerUser, ...studentUsers],
    lessons: [...officialYoutubeLessons, ...officialSlideLessons],
    questions: officialQuestions,
    attempts: [],
    progress: [],
    qna: [],
    games: [
      {
        id: "game_sample_01",
        pinCode: "CT2026",
        title: "Đấu trường Y Đức & Pháp Luật (Offline Giảng đường)",
        description:
          "Trò chơi trắc nghiệm tốc độ dành cho sinh viên học trực tiếp tại giảng đường. Nhập mã PIN phòng để thi đua nhận điểm thưởng chuyên cần (+1.0 điểm).",
        mode: "live_quiz",
        targetClass: "all",
        status: "active",
        bonusPoints: 1.0,
        timePerQuestionSeconds: 15,
        pickedStudentIds: [],
        createdBy: "usr_lecturer_01",
        createdAt: now,
        updatedAt: now,
        questions: [
          {
            id: "gq_1",
            prompt: "Cơ quan nào có thẩm quyền ban hành Hiến pháp nước CHXHCN Việt Nam?",
            options: ["Chính phủ", "Quốc hội", "Tòa án nhân dân tối cao", "Bộ Y tế"],
            correctOptionIndex: 1,
            explanation: "Quốc hội là cơ quan quyền lực nhà nước cao nhất, có quyền lập hiến và lập pháp.",
            timeSeconds: 15,
          },
          {
            id: "gq_2",
            prompt: "Trong cấp cứu y khoa, khi người bệnh mất ý thức chưa có người thân, bác sĩ cần làm gì?",
            options: [
              "Chờ người thân ký cam kết rồi mới cấp cứu",
              "Tiến hành cấp cứu kịp thời để bảo vệ tính mạng người bệnh theo quy định pháp luật",
              "Chuyển sang bệnh viện khác ngay lập tức",
              "Chỉ theo dõi từ xa",
            ],
            correctOptionIndex: 1,
            explanation: "Ưu tiên cao nhất là bảo vệ tính mạng người bệnh trong tình huống cấp cứu.",
            timeSeconds: 15,
          },
          {
            id: "gq_3",
            prompt: "Hành vi tiết lộ thông tin bệnh án HIV/AIDS của bệnh nhân lên mạng xã hội vi phạm gì?",
            options: [
              "Không vi phạm nếu không ghi số điện thoại",
              "Vi phạm pháp luật về bảo mật bí mật đời tư và Luật Khám bệnh, chữa bệnh",
              "Chỉ nhắc nhở nội bộ nhẹ",
              "Được phép nếu nhằm mục đích giải trí",
            ],
            correctOptionIndex: 1,
            explanation: "Người hành nghề y bắt buộc giữ bí mật thông tin bệnh án và đời tư của người bệnh.",
            timeSeconds: 15,
          },
          {
            id: "gq_4",
            prompt: "Độ tuổi chịu trách nhiệm hình sự về mọi tội phạm theo Bộ luật Hình sự hiện hành là bao nhiêu?",
            options: ["Từ đủ 14 tuổi trở lên", "Từ đủ 16 tuổi trở lên", "Từ đủ 18 tuổi trở lên", "Từ đủ 20 tuổi trở lên"],
            correctOptionIndex: 1,
            explanation: "Người từ đủ 16 tuổi trở lên phải chịu trách nhiệm hình sự về mọi tội phạm.",
            timeSeconds: 15,
          },
        ],
      },
      {
        id: "game_sample_02",
        pinCode: "PL9999",
        title: "Phán Quyết Công Lý: Hợp pháp hay Vi phạm? (Tốc độ)",
        description:
          "Trò chơi nhanh 3 phút tại lớp: phân định Đúng/Sai các tình huống thực tế trong bệnh viện và nhà thuốc để cộng điểm chuyên cần.",
        mode: "true_false_blitz",
        targetClass: "all",
        status: "active",
        bonusPoints: 0.5,
        timePerQuestionSeconds: 10,
        pickedStudentIds: [],
        createdBy: "usr_lecturer_01",
        createdAt: now,
        updatedAt: now,
        questions: [
          {
            id: "gqb_1",
            prompt: "Tình huống: Một nhà thuốc tự ý bán thuốc kháng sinh kê đơn cho người dân không có đơn bác sĩ.",
            options: ["Hợp pháp", "Vi phạm pháp luật"],
            correctOptionIndex: 1,
            explanation: "Bán thuốc kê đơn không có đơn bác sĩ là hành vi vi phạm hành chính trong lĩnh vực y tế.",
            timeSeconds: 10,
          },
          {
            id: "gqb_2",
            prompt: "Tình huống: Bác sĩ giải thích rõ nguy cơ tai biến phẫu thuật và để gia đình người bệnh tự nguyện ký cam kết trước khi mổ phiên.",
            options: ["Hợp pháp", "Vi phạm pháp luật"],
            correctOptionIndex: 0,
            explanation: "Thực hiện đầy đủ nguyên tắc đồng ý sau khi được giải thích (Informed Consent).",
            timeSeconds: 10,
          },
          {
            id: "gqb_3",
            prompt: "Tình huống: Sinh viên thực tập chụp ảnh bệnh nhân đang hôn mê và đăng lên TikTok để chia sẻ trải nghiệm.",
            options: ["Hợp pháp", "Vi phạm pháp luật"],
            correctOptionIndex: 1,
            explanation: "Xâm phạm quyền hình ảnh, bí mật đời tư và vi phạm nghiêm trọng y đức.",
            timeSeconds: 10,
          },
        ],
      },
    ],
    gameSubmissions: [],
    exams: [
      {
        id: "exam_midterm_01",
        title: "Kiểm tra Giữa kỳ Pháp luật Đại cương (Phòng thi tập trung 400 SV)",
        description:
          "Bài kiểm tra trắc nghiệm trực tuyến có trộn câu hỏi và đáp án cho từng sinh viên. Yêu cầu khóa toàn màn hình, không click ra ngoài — thoát ra khỏi màn hình từ 1 phút (60 giây) sẽ bị hệ thống cảnh báo vi phạm ngay lập tức.",
        durationMinutes: 20,
        maxScore: 10,
        shuffleQuestions: true,
        shuffleOptions: true,
        awayWarningSeconds: 60,
        maxAwayWarnings: 3,
        autoSubmitOnMaxWarnings: false,
        status: "open",
        accessCode: "CTUMP400",
        createdBy: "usr_lecturer_01",
        createdAt: now,
        updatedAt: now,
        questions: [
          {
            id: "exq_1",
            orderIndex: 1,
            prompt: "Bản chất của Nhà nước Cộng hòa XHCN Việt Nam theo Hiến pháp 2013 là gì?",
            options: [
              "Nhà nước pháp quyền XHCN của Nhân dân, do Nhân dân, vì Nhân dân",
              "Nhà nước liên bang đa đảng",
              "Nhà nước quân chủ lập hiến",
              "Nhà nước hành chính tự trị địa phương",
            ],
            correctOptionIndex: 0,
            points: 2,
          },
          {
            id: "exq_2",
            orderIndex: 2,
            prompt: "Ba bộ phận cấu thành đầy đủ của một quy phạm pháp luật gồm:",
            options: [
              "Giả định, Quy định và Chế tài",
              "Chủ thể, Khách thể và Mặt khách quan",
              "Hiến pháp, Luật và Nghị định",
              "Lỗi cố ý, Lỗi vô ý và Hậu quả",
            ],
            correctOptionIndex: 0,
            points: 2,
          },
          {
            id: "exq_3",
            orderIndex: 3,
            prompt: "Trách nhiệm bồi thường thiệt hại về sức khỏe do sai sót chuyên môn y tế thuộc loại trách nhiệm pháp lý nào?",
            options: [
              "Trách nhiệm dân sự",
              "Trách nhiệm hình sự",
              "Trách nhiệm kỷ luật",
              "Trách nhiệm chính trị",
            ],
            correctOptionIndex: 0,
            points: 2,
          },
          {
            id: "exq_4",
            orderIndex: 4,
            prompt: "Văn bản nào sau đây do Chính phủ ban hành?",
            options: ["Nghị định", "Hiến pháp", "Bộ luật", "Pháp lệnh"],
            correctOptionIndex: 0,
            points: 2,
          },
          {
            id: "exq_5",
            orderIndex: 5,
            prompt: "Theo Luật Khám bệnh, chữa bệnh, người bệnh có quyền nào sau đây?",
            options: [
              "Được tôn trọng danh dự, bảo vệ sức khỏe và giữ bí mật thông tin hồ sơ bệnh án",
              "Tự ý kê đơn thuốc gây nghiện không cần bác sĩ",
              "Từ chối tuân thủ nội quy kiểm soát nhiễm khuẩn bệnh viện",
              "Yêu cầu tiết lộ hồ sơ bệnh án của bệnh nhân khác",
            ],
            correctOptionIndex: 0,
            points: 2,
          },
        ],
      },
    ],
    examSubmissions: [],
    chatMessages: [
      {
        id: "chat_welcome_01",
        room: "all",
        senderId: "usr_lecturer_01",
        senderName: "TS. Nguyễn Phước Tài",
        senderCode: "GV-CTUMP",
        senderClass: "Giảng viên",
        senderRole: "lecturer",
        content:
          "Chào mừng các bạn sinh viên lớp KTYS K50, PHCN K52 và TL K52 đến với Cổng Tự Học Pháp luật Đại cương CTUMP! Các bạn có thể trao đổi bài học trực tiếp tại đây.",
        pinned: true,
        createdAt: now,
      },
    ],
    settings: {
      googleSheetWebhookUrl: process.env.GOOGLE_SHEET_WEBHOOK_URL || "https://script.google.com/macros/s/AKfycbzaStTuJhuc3YTCmPQkKm7XCZSsBe4ZtlsRcA2LydMsggoT3IW4TvuMGFt_mEW_ujZo1A/exec",
      googleSheetAutoSync: true,
      lastSheetSyncAt: null,
      courseName: "Pháp luật Đại cương",
      academicYear: "2026 - 2027",
      semester: "Học kỳ 1",
      defaultPenaltyPoints: 2,
      defaultQuestionTimeSeconds: 8,
    },
  };
}
