export const COUPLE_LEVELS = [
  { level: 1, name: "Khởi đầu", minXp: 0, badge: "Bước chân đầu tiên" },
  { level: 2, name: "Thân quen", minXp: 100, badge: "Cùng nhịp trò chuyện" },
  { level: 3, name: "Gắn kết", minXp: 300, badge: "Đồng điệu mỗi ngày" },
  { level: 4, name: "Đồng hành", minXp: 650, badge: "Sát cánh bên nhau" },
  { level: 5, name: "Tri kỷ", minXp: 1200, badge: "Thấu hiểu không lời" },
  { level: 6, name: "Bền chặt", minXp: 2000, badge: "Vượt mọi thử thách" },
  { level: 7, name: "Vĩnh kết", minXp: 3200, badge: "Dấu ấn dài lâu" }
];

export const COUPLE_DAILY_TASKS = [
  {
    id: "daily_checkin",
    title: "Điểm danh cùng nhau",
    description: "Xác nhận điểm danh hằng ngày để giữ nhịp gắn kết và cộng thêm chuỗi ngày tương tác.",
    rewardXp: 20,
    rewardGold: 15,
    actionLabel: "Điểm danh ngay",
    doneLabel: "Đã điểm danh hôm nay"
  },
  {
    id: "daily_message",
    title: "Gửi lời nhắn",
    description: "Gửi một lời nhắn ngọt ngào hoặc lời động viên trực tiếp đến nửa kia.",
    rewardXp: 25,
    rewardGold: 20,
    requiresNote: true,
    notePlaceholder: "Viết lời nhắn gửi người ấy hôm nay...",
    actionLabel: "Gửi lời nhắn",
    doneLabel: "Đã gửi lời nhắn hôm nay"
  },
  {
    id: "daily_challenge",
    title: "Hoàn thành thử thách chung",
    description: "Cùng nhau thực hiện câu hỏi hoặc thử thách nhỏ của ngày hôm nay.",
    rewardXp: 40,
    rewardGold: 35,
    actionLabel: "Hoàn thành thử thách",
    doneLabel: "Đã hoàn thành hôm nay"
  },
  {
    id: "daily_profile_interact",
    title: "Tương tác với hồ sơ Couple",
    description: "Thả tim vào hồ sơ Couple để lưu giữ năng lượng tích cực mỗi ngày.",
    rewardXp: 15,
    rewardGold: 10,
    actionLabel: "Thả tim hồ sơ",
    doneLabel: "Đã tương tác hôm nay"
  }
];

export const COUPLE_DAILY_CHALLENGES = [
  "Kể cho nhau nghe một điều khiến bạn mỉm cười trong hôm nay.",
  "Cùng chọn một bài hát đại diện cho tâm trạng của cả hai tuần này.",
  "Đặt ra một mục tiêu nhỏ cùng nhau hoàn thành trước cuối tuần.",
  "Nhắc lại một kỷ niệm đáng nhớ nhất kể từ ngày hai bạn kết nối.",
  "Gửi cho đối phương ba từ mô tả cảm giác khi trò chuyện cùng nhau.",
  "Chia sẻ kế hoạch thư giãn cuối ngày để cả hai cùng tiếp thêm năng lượng.",
  "Chọn một địa điểm mà hai bạn muốn ghé thăm cùng nhau trong tháng tới."
];

export const COUPLE_ACHIEVEMENTS_CATALOG = [
  {
    key: "first_bond",
    title: "Khởi Đầu Đôi Lứa",
    badgeTitle: "Người Bạn Đồng Hành",
    description: "Kết nối Couple thành công khi cả hai cùng đồng ý.",
    metric: "connected",
    target: 1
  },
  {
    key: "first_task",
    title: "Tín Hiệu Đầu Tiên",
    badgeTitle: "Nhịp Đập Đầu Ngày",
    description: "Hoàn thành nhiệm vụ Couple đầu tiên.",
    metric: "tasksCount",
    target: 1
  },
  {
    key: "streak_3",
    title: "Ngọn Lửa 3 Ngày",
    badgeTitle: "Giữ Nhịp 3 Ngày",
    description: "Duy trì chuỗi tương tác Couple liên tiếp 3 ngày.",
    metric: "streakDays",
    target: 3
  },
  {
    key: "streak_7",
    title: "Tuần Lễ Ngọt Ngào",
    badgeTitle: "Bền Bỉ 7 Ngày",
    description: "Duy trì chuỗi tương tác Couple liên tiếp 7 ngày.",
    metric: "streakDays",
    target: 7
  },
  {
    key: "level_2",
    title: "Cột Mốc Thân Quen",
    badgeTitle: "Đôi Bạn Thân Quen",
    description: "Đạt cấp độ Couple 2 — Thân quen (100 XP).",
    metric: "level",
    target: 2
  },
  {
    key: "level_3",
    title: "Sợi Dây Gắn Kết",
    badgeTitle: "Tâm Giao Gắn Kết",
    description: "Đạt cấp độ Couple 3 — Gắn kết (300 XP).",
    metric: "level",
    target: 3
  },
  {
    key: "level_5",
    title: "Tri Kỷ Đồng Hành",
    badgeTitle: "Tri Kỷ Đích Thực",
    description: "Đạt cấp độ Couple 5 — Tri kỷ (1.200 XP).",
    metric: "level",
    target: 5
  },
  {
    key: "xp_1000",
    title: "Nghìn Điểm Thân Mật",
    badgeTitle: "Trái Tim 1.000 XP",
    description: "Tích lũy tổng cộng 1.000 điểm thân mật chung.",
    metric: "xp",
    target: 1000
  },
  {
    key: "tasks_12",
    title: "Chăm Chỉ Mỗi Ngày",
    badgeTitle: "Cặp Đôi Chăm Chỉ",
    description: "Hoàn thành tổng cộng 12 lượt nhiệm vụ Couple.",
    metric: "tasksCount",
    target: 12
  },
  {
    key: "level_7",
    title: "Vĩnh Kết Đồng Tâm",
    badgeTitle: "Huyền Thoại Vĩnh Kết",
    description: "Chạm tới cấp độ cao nhất: Cấp 7 — Vĩnh kết (3.200 XP).",
    metric: "level",
    target: 7
  }
];

export function resolveCoupleLevelInfo(totalXp = 0) {
  const safeXp = Math.max(0, Math.floor(Number(totalXp) || 0));
  let current = COUPLE_LEVELS[0];
  for (const lvl of COUPLE_LEVELS) {
    if (safeXp >= lvl.minXp) {
      current = lvl;
    }
  }
  const next = COUPLE_LEVELS.find((l) => l.level === current.level + 1) || null;
  const xpIntoLevel = safeXp - current.minXp;
  const xpSpan = next ? Math.max(1, next.minXp - current.minXp) : 1;
  const progressPct = next ? Math.min(100, Math.max(0, Math.round((xpIntoLevel / xpSpan) * 100))) : 100;
  return {
    current,
    next,
    xp: safeXp,
    xpIntoLevel,
    xpToNext: next ? Math.max(0, next.minXp - safeXp) : 0,
    progressPct
  };
}

export function getDailyChallengePrompt(dateKey) {
  const key = String(dateKey || new Date().toISOString().slice(0, 10));
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) % COUPLE_DAILY_CHALLENGES.length;
  }
  return COUPLE_DAILY_CHALLENGES[hash] || COUPLE_DAILY_CHALLENGES[0];
}

export function normalizeCoupleHandle(raw) {
  const cleaned = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
  if (!cleaned) return "";
  return cleaned.startsWith("@") ? cleaned : `@${cleaned}`;
}
