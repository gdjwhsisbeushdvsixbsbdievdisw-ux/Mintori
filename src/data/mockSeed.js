const SHOP_ITEMS = [
  // Khung avatar
  {
    id: "frame_sky",
    name: "Khung Bầu Trời Xanh",
    category: "avatar_frame",
    currency: "gold",
    price: 300,
    description: "Viền xanh dương bo mềm tươi sáng cho ảnh đại diện.",
    previewKey: "sky"
  },
  {
    id: "frame_mint",
    name: "Khung Lá Bạc Hà",
    category: "avatar_frame",
    currency: "gold",
    price: 450,
    description: "Viền bạc hà thanh mát dịu mắt.",
    previewKey: "mint"
  },
  {
    id: "frame_vip_gold",
    name: "Khung Ánh Kim Hoàng Gia",
    category: "avatar_frame",
    currency: "diamonds",
    price: 45,
    description: "Viền vàng cam rực rỡ dành cho bộ sưu tập cao cấp.",
    previewKey: "gold"
  },
  // Hình nền chat
  {
    id: "bg_cloud",
    name: "Nền Mây Sớm",
    category: "chat_bg",
    currency: "gold",
    price: 350,
    description: "Nền xanh da trời dịu nhẹ cho khung trò chuyện.",
    previewKey: "cloud"
  },
  {
    id: "bg_mint_garden",
    name: "Nền Vườn Bạc Hà",
    category: "chat_bg",
    currency: "gold",
    price: 500,
    description: "Sắc xanh bạc hà pha ánh nắng ấm áp.",
    previewKey: "mint_garden"
  },
  {
    id: "bg_starlight",
    name: "Nền Đêm Đầy Sao",
    category: "chat_bg",
    currency: "diamonds",
    price: 35,
    description: "Không gian bầu trời đêm sâu lắng với ánh sao nhẹ.",
    previewKey: "starlight"
  },
  // Skin chim Mino
  {
    id: "skin_snow",
    name: "Mino Tuyết Trắng (Mặc định)",
    category: "bird_skin",
    currency: "gold",
    price: 0,
    description: "Bộ lông trắng tinh khôi nguyên bản của Mino.",
    previewKey: "snow"
  },
  {
    id: "skin_sky_blue",
    name: "Mino Cánh Xanh Biển",
    category: "bird_skin",
    currency: "gold",
    price: 400,
    description: "Điểm cánh xanh dương bầu trời và mũ nhỏ xinh.",
    previewKey: "sky_blue"
  },
  {
    id: "skin_golden",
    name: "Mino Ánh Nắng Vàng",
    category: "bird_skin",
    currency: "diamonds",
    price: 40,
    description: "Tỏa sắc vàng ấm áp cùng vương miện nhỏ.",
    previewKey: "golden"
  },
  // Hiệu ứng mùa đặc biệt
  {
    id: "effect_sparkle",
    name: "Ánh Sao Lấp Lánh Mùa",
    category: "season_effect",
    currency: "gold",
    price: 600,
    description: "Thêm hạt ánh sao vàng dịu nhẹ cùng hiệu ứng 4 mùa.",
    previewKey: "sparkle"
  },
  {
    id: "effect_sakura_breeze",
    name: "Gió Hoa Nở Rộ",
    category: "season_effect",
    currency: "diamonds",
    price: 50,
    description: "Tăng sắc hoa đào dịu dàng hòa cùng cánh lá rơi.",
    previewKey: "sakura"
  },
  // Quà tặng
  {
    id: "gift_tea",
    name: "Trà Bạc Hà Ấm",
    category: "gift",
    currency: "gold",
    price: 50,
    description: "Thêm 1 tách trà vào kho quà để tặng nhân vật khi chat.",
    previewKey: "gift_tea"
  },
  {
    id: "gift_lantern",
    name: "Đèn Lồng Gió Xuân",
    category: "gift",
    currency: "diamonds",
    price: 5,
    description: "Thêm 1 đèn lồng cao cấp vào kho quà tặng.",
    previewKey: "gift_lantern"
  }
];
const HERO_BANNER_IMAGE = "/src/assets/images/mintori_hero_banner_1798814206360.jpg";
const DEFAULT_CHARACTER_AVATARS = {
  char_sora: "/src/assets/images/avatar_sora_1798814206638.jpg",
  char_kuro: "/src/assets/images/avatar_kuro_1798814205940.jpg",
  char_mei: "/src/assets/images/avatar_mei_1798814207461.jpg",
  char_lumina: "/src/assets/images/avatar_lumina_1798814206528.jpg",
  char_mino_card: "/src/assets/images/avatar_mino_music_1798814207741.jpg"
};
const PRESET_AVATARS = [
  { label: "Sora — Bầu trời", url: DEFAULT_CHARACTER_AVATARS.char_sora },
  { label: "Kuro — Cà phê sáng", url: DEFAULT_CHARACTER_AVATARS.char_kuro },
  { label: "Mei — Nhà kính", url: DEFAULT_CHARACTER_AVATARS.char_mei },
  { label: "Lumina — Đêm sao", url: DEFAULT_CHARACTER_AVATARS.char_lumina },
  { label: "Mino — Hộp nhạc", url: DEFAULT_CHARACTER_AVATARS.char_mino_card }
];
const STARTER_HTML_TEMPLATE = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <style>
    body {
      margin: 0;
      font-family: system-ui, sans-serif;
      background: linear-gradient(135deg, #e0f2fe, #ccfbf1);
      color: #0f172a;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      padding: 16px;
      box-sizing: border-box;
    }
    .card {
      background: #ffffff;
      border-radius: 18px;
      padding: 18px;
      max-width: 320px;
      width: 100%;
      text-align: center;
      box-shadow: 0 8px 24px rgba(2, 132, 199, 0.14);
    }
    button {
      margin-top: 12px;
      border: 0;
      background: #0284c7;
      color: #fff;
      padding: 10px 16px;
      border-radius: 12px;
      font-weight: 600;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="card">
    <h3 style="margin:0 0 6px;">Thiệp Tương Tác Mintori</h3>
    <p id="mood" style="margin:0;color:#475569;font-size:14px;">Chạm nút bên dưới để đổi lời chúc hôm nay.</p>
    <button onclick="nextWish()">Nhận lời chúc mới</button>
  </div>
  <script>
    const wishes = [
      'Chúc bạn một ngày thật nhẹ nhàng và nhiều cảm hứng!',
      'Hôm nay bầu trời rất xanh, hãy mỉm cười nhé!',
      'Một bước nhỏ hôm nay sẽ tạo nên điều tuyệt vời.'
    ];
    let idx = 0;
    function nextWish() {
      idx = (idx + 1) % wishes.length;
      document.getElementById('mood').textContent = wishes[idx];
    }
  <\/script>
</body>
</html>`;
const SAMPLE_GIFTS = [
  {
    id: "gift_tea",
    name: "Trà Bạc Hà Ấm",
    currency: "gold",
    price: 50,
    description: "Tách trà thơm dịu tăng sự gắn kết"
  },
  {
    id: "gift_feather",
    name: "Lông Vũ Mây Trắng",
    currency: "gold",
    price: 150,
    description: "Món quà lưu niệm may mắn"
  },
  {
    id: "gift_lantern",
    name: "Đèn Lồng Gió Xuân",
    currency: "diamonds",
    price: 5,
    description: "Quà cao cấp tỏa sáng rực rỡ"
  },
  {
    id: "gift_crown",
    name: "Vương Miện Ánh Sao",
    currency: "diamonds",
    price: 15,
    description: "Món quà đặc biệt dành cho nhân vật yêu thích"
  }
];
const INITIAL_CHARACTERS = [
  {
    id: "char_sora",
    name: "Sora — Người Đưa Thư Bầu Trời",
    type: "standard",
    avatarUrl: DEFAULT_CHARACTER_AVATARS.char_sora,
    category: "Bạn đồng hành",
    description: "Cô gái đưa thư giữa những hòn đảo mây xanh, luôn mang theo những lá thư ấm áp và câu chuyện phiêu lưu.",
    personality: "Lạc quan, nhanh nhẹn, hay kể chuyện bầu trời và động viên người khác",
    greeting: "Chào bạn! Mình vừa đáp xuống từ tầng mây xanh đây. Hôm nay bạn muốn kể mình nghe chuyện gì nào?",
    tags: ["Bầu trời", "Tích cực", "Phiêu lưu"],
    isPublic: true,
    creatorId: "creator_mintori",
    creatorName: "Mintori Studio",
    featured: true,
    likes: 428,
    chatsCount: 1540,
    giftsCount: 62,
    createdAt: "2026-12-20T09:00:00Z"
  },
  {
    id: "char_kuro",
    name: "Kuro — Quán Cà Phê Sáng",
    type: "standard",
    avatarUrl: DEFAULT_CHARACTER_AVATARS.char_kuro,
    category: "Đời thường",
    description: "Chủ tiệm cà phê nhỏ ở góc phố yên tĩnh, giỏi lắng nghe tâm sự và pha chế những món đồ uống theo tâm trạng.",
    personality: "Điềm tĩnh, ấm áp, tinh tế và thích trò chuyện sâu sắc",
    greeting: "Chào mừng bạn ghé quán. Ngoài trời gió hơi se lạnh, bạn muốn một ly latte ấm hay chỉ muốn ngồi trò chuyện thôi?",
    tags: ["Đời thường", "Chữa lành", "Cà phê"],
    isPublic: true,
    creatorId: "creator_mintori",
    creatorName: "Tiệm Gió Nhẹ",
    featured: true,
    likes: 365,
    chatsCount: 1290,
    giftsCount: 49,
    createdAt: "2026-12-22T10:30:00Z"
  },
  {
    id: "char_mei",
    name: "Mei — Người Trông Nhà Kính",
    type: "standard",
    avatarUrl: DEFAULT_CHARACTER_AVATARS.char_mei,
    category: "Học tập",
    description: "Nhà thực vật học trẻ yêu cây bạc hà và hoa bốn mùa. Cô ấy giúp bạn tập trung học tập và thư giãn.",
    personality: "Dịu dàng, kiên nhẫn, am hiểu cây cỏ và phương pháp học nhẹ nhàng",
    greeting: "Khu vườn bạc hà hôm nay nở hoa rồi nè. Bạn đang làm việc hay học bài cùng mình nhé?",
    tags: ["Thực vật", "Tập trung", "Dịu dàng"],
    isPublic: true,
    creatorId: "creator_hana",
    creatorName: "Hana Garden",
    featured: true,
    likes: 294,
    chatsCount: 980,
    giftsCount: 38,
    createdAt: "2026-12-24T14:15:00Z"
  },
  {
    id: "char_lumina",
    name: "Lumina — Học Giả Đêm Sao",
    type: "standard",
    avatarUrl: DEFAULT_CHARACTER_AVATARS.char_lumina,
    category: "Giả tưởng",
    description: "Người ghi chép bản đồ các chòm sao trên đài quan sát cổ, luôn tò mò về những giấc mơ và câu hỏi lớn.",
    personality: "Tò mò, mộng mơ, thông thái và thích đặt những câu hỏi thú vị",
    greeting: "Nhìn kìa, chòm sao Mintori đang sáng rõ nhất trong tuần! Bạn có câu hỏi nào gửi lên bầu trời đêm nay không?",
    tags: ["Giả tưởng", "Thiên văn", "Bí ẩn"],
    isPublic: true,
    creatorId: "creator_mintori",
    creatorName: "Đài Sao Bắc",
    featured: false,
    likes: 312,
    chatsCount: 870,
    giftsCount: 41,
    createdAt: "2026-12-26T20:00:00Z"
  },
  {
    id: "char_mino_card",
    name: "Hộp Nhạc Thời Tiết HTML",
    type: "html",
    avatarUrl: DEFAULT_CHARACTER_AVATARS.char_mino_card,
    category: "Tương tác HTML",
    description: "Nhân vật HTML tương tác chạy độc lập trong khung sandbox an toàn, cho phép bấm chọn tâm trạng và nhận thông điệp.",
    personality: "Vui tươi, tương tác trực quan qua thẻ HTML sandbox",
    greeting: "Mình là nhân vật HTML sandbox! Bạn có thể vừa trò chuyện vừa mở bảng tương tác HTML của mình ngay trong khung chat.",
    tags: ["HTML", "Sandbox", "Tương tác"],
    isPublic: true,
    htmlContent: STARTER_HTML_TEMPLATE,
    creatorId: "creator_mintori",
    creatorName: "Mintori Lab",
    featured: false,
    likes: 189,
    chatsCount: 540,
    giftsCount: 25,
    createdAt: "2026-12-28T08:45:00Z"
  }
];
const INITIAL_MINTORI_STATE = {
  activeTab: "home",
  user: {
    id: "user_mintori_01",
    name: "Linh Chi",
    handle: "@linhchi.mint",
    role: "User",
    bio: "Yêu thích tạo nhân vật dịu dàng và khám phá thế giới Mintori.",
    vipExpiresAt: null
  },
  wallet: {
    diamonds: 120,
    gold: 2450
  },
  settings: {
    theme: "light",
    season: "auto",
    seasonEffectsEnabled: true,
    particleDensity: "low",
    mascotEnabled: true,
    mascotPose: "perching"
  },
  notifications: [
    {
      id: "notif_sys_model",
      title: "📢 Thông báo nâng cấp mô hình Flash Neo & Pilsner V1",
      message: "Tối ưu văn phong nhập vai, hỗ trợ Suy nghĩ bên trong (💭) và chế độ Thân thiết.",
      createdAt: "23 giờ trước",
      read: false,
      category: "system",
      badge: "Mới",
      fullContent: `Thân gửi người dùng Mintori,\n\nMintori vừa hoàn tất đợt nâng cấp trải nghiệm trò chuyện nhập vai cho các mô hình chat trong phần Tin nhắn.\n\n📅 Thời gian áp dụng\nBắt đầu từ hôm nay trên toàn hệ thống Mintori.\n\n💎 Điểm nổi bật sau nâng cấp\n• Pilsner V1: Văn phong tinh tế, tự nhiên, phân tách lời thoại và suy nghĩ nội tâm (💭) rõ ràng.\n• Flash Neo & Flash New: Phản hồi nhanh, duy trì mạch truyện ổn định với ngữ cảnh Bộ nhớ & Nhật ký.\n• Mức độ thân thiết: Đồng bộ từ mốc Đã biết (0~20) đến Đối tác (>2000) theo từng nhân vật.\n\n🌟 Gợi ý sử dụng\nBạn có thể bấm vào nhãn mô hình ở góc trên khung chat hoặc mở nút + để bật/tắt Suy nghĩ bên trong, ghi chú Bộ nhớ và tặng quà cho nhân vật.\n\nĐội ngũ Mintori`
    },
    {
      id: "notif_sys_beta",
      title: "🍺 Đã mở trải nghiệm Pilsner V1 phiên bản nâng cấp!",
      message: "Thử ngay chế độ suy nghĩ nội tâm và thanh độ thân thiết mới ngay trong khung Tin nhắn.",
      createdAt: "2027-01-01",
      read: false,
      category: "system",
      badge: "Lời mời thử nghiệm",
      fullContent: `Chào bạn,\n\nPhiên bản nâng cấp của Pilsner V1 đã sẵn sàng cho toàn bộ thành viên Mintori.\n\nBạn có thể chọn Pilsner V1 ở thanh tiêu đề khung chat để trải nghiệm câu thoại in đậm nổi bật kết hợp dòng suy nghĩ bên trong (💭) giàu cảm xúc.\n\nChúc bạn có những cuộc trò chuyện thật trọn vẹn trên Mintori!\n\nĐội ngũ Mintori`
    },
    {
      id: "notif_01",
      title: "✉️ Chào mừng đến với Mintori",
      message: "5 trang chính đã sẵn sàng: Trang Chủ, Khám Phá, Tạo mới, Tin Nhắn và Hồ sơ.",
      createdAt: "Vừa xong",
      read: false,
      category: "system",
      fullContent: `Chào mừng bạn gia nhập cộng đồng Mintori!\n\nTại đây bạn có thể:\n• Trò chuyện với các nhân vật AI phong cách 2D và nhân vật HTML tương tác.\n• Tự tạo nhân vật riêng trong mục Tạo mới.\n• Lưu Bộ nhớ ngữ cảnh, Nhật ký và nâng cấp Mức độ thân thiết với từng nhân vật.\n• Kết nối bạn bè qua Diễn đàn cộng đồng và tính năng Couple.\n\nĐội ngũ Mintori`
    },
    {
      id: "notif_follow_01",
      title: "Mintori Studio",
      message: "Đã phát hành một nhân vật mới: Lumina — Người Gác Đêm Sao",
      createdAt: "18 giờ trước",
      read: false,
      category: "follow_update",
      actorName: "Mintori Studio",
      actorAvatarUrl: DEFAULT_CHARACTER_AVATARS.char_sora,
      characterId: "char_lumina",
      characterAvatarUrl: DEFAULT_CHARACTER_AVATARS.char_lumina
    },
    {
      id: "notif_02",
      title: "🎁 Quà khởi đầu & Ví Kim Cương Mintori",
      message: "Nhận ngay quà khởi đầu Kim Cương và Vàng để tặng quà trong khung Tin Nhắn.",
      createdAt: "2026-12-30",
      read: true,
      category: "reward",
      fullContent: `Quà khởi đầu của bạn đã sẵn sàng!\n\nBạn có thể dùng Kim Cương và Vàng để:\n• Tặng quà cho nhân vật trong khung chat (mục Quà tặng trong nút +) để tăng điểm Thân thiết.\n• Mua Khung Avatar, Hình nền trò chuyện, Skin chim Mino và Hiệu ứng mùa tại Cửa hàng.\n\nLàm nhiệm vụ Điểm danh mỗi ngày để nhận thêm thưởng miễn phí nhé!\n\nĐội ngũ Mintori`
    },
    {
      id: "notif_follow_02",
      title: "Xưởng Sáng Tạo Mintori",
      message: "Đã đăng một bài viết hướng dẫn Thẻ HTML tương tác mới",
      createdAt: "2026-12-29",
      read: true,
      category: "follow_update",
      actorName: "Xưởng Sáng Tạo Mintori",
      actorAvatarUrl: DEFAULT_CHARACTER_AVATARS.char_kuro,
      characterId: "char_mino_card",
      characterAvatarUrl: DEFAULT_CHARACTER_AVATARS.char_mino_card
    },
    {
      id: "notif_like_01",
      title: "Minh Anh",
      message: "đã thích nhân vật của bạn",
      createdAt: "2026-12-31",
      read: false,
      category: "like",
      actorName: "Minh Anh",
      characterId: "char_sora",
      characterAvatarUrl: DEFAULT_CHARACTER_AVATARS.char_sora
    },
    {
      id: "notif_like_02",
      title: "Thanh Trúc",
      message: "đã thích nhân vật của bạn",
      createdAt: "2026-12-28",
      read: true,
      category: "like",
      actorName: "Thanh Trúc",
      characterId: "char_lumina",
      characterAvatarUrl: DEFAULT_CHARACTER_AVATARS.char_lumina
    },
    {
      id: "notif_comment_01",
      title: "Gia Bảo",
      message: "đã bình luận về nhân vật của bạn: Cốt truyện rất cuốn, phần suy nghĩ nội tâm cực tự nhiên!",
      createdAt: "2026-12-31",
      read: false,
      category: "comment",
      actorName: "Gia Bảo",
      characterId: "char_sora",
      characterAvatarUrl: DEFAULT_CHARACTER_AVATARS.char_sora
    },
    {
      id: "notif_comment_02",
      title: "Khánh Vy",
      message: "đã bình luận về nhân vật của bạn: Thẻ HTML hộp nhạc thời tiết mở ngay trong khung chat rất tiện ✨",
      createdAt: "2026-12-27",
      read: true,
      category: "comment",
      actorName: "Khánh Vy",
      characterId: "char_mino_card",
      characterAvatarUrl: DEFAULT_CHARACTER_AVATARS.char_mino_card
    },
    {
      id: "notif_save_01",
      title: "Hải Đăng",
      message: "đã thêm nhân vật của bạn vào yêu thích",
      createdAt: "2026-12-30",
      read: true,
      category: "save",
      actorName: "Hải Đăng",
      characterId: "char_sora",
      characterAvatarUrl: DEFAULT_CHARACTER_AVATARS.char_sora
    },
    {
      id: "notif_save_02",
      title: "Bảo Ngọc",
      message: "đã thêm nhân vật của bạn vào yêu thích",
      createdAt: "2026-12-24",
      read: true,
      category: "save",
      actorName: "Bảo Ngọc",
      characterId: "char_mei",
      characterAvatarUrl: DEFAULT_CHARACTER_AVATARS.char_mei
    },
    {
      id: "notif_follower_01",
      title: "Phương Linh",
      message: "đã bắt đầu theo dõi bạn",
      createdAt: "2026-12-29",
      read: true,
      category: "follower",
      actorName: "Phương Linh"
    },
    {
      id: "notif_follower_02",
      title: "Tuấn Kiệt",
      message: "đã bắt đầu theo dõi bạn",
      createdAt: "2026-12-22",
      read: true,
      category: "follower",
      actorName: "Tuấn Kiệt"
    }
  ],
  characters: INITIAL_CHARACTERS,
  favoriteCharacterIds: ["char_sora", "char_mei"],
  likedCharacterIds: ["char_sora"],
  conversations: {
    char_sora: [
      {
        id: "msg_sora_1",
        sender: "character",
        text: "Chào bạn! Mình vừa đáp xuống từ tầng mây xanh đây. Hôm nay bạn muốn kể mình nghe chuyện gì nào?",
        createdAt: "09:15"
      }
    ],
    char_kuro: [
      {
        id: "msg_kuro_1",
        sender: "character",
        text: "Chào mừng bạn ghé quán. Ngoài trời gió hơi se lạnh, bạn muốn một ly latte ấm hay chỉ muốn ngồi trò chuyện thôi?",
        createdAt: "10:02"
      }
    ]
  },
  activeChatCharacterId: "char_sora",
  transactions: [
    {
      id: "tx_init_01",
      code: "MNT-2026-0001",
      createdAt: "30/12 09:00",
      type: "topup",
      description: "Quà khởi đầu Kim Cương (Dữ liệu mẫu)",
      amountDelta: 120,
      currency: "diamonds",
      status: "success",
      balanceAfter: 120,
      method: "Hệ thống"
    },
    {
      id: "tx_init_02",
      code: "MNT-2026-0002",
      createdAt: "30/12 09:00",
      type: "exchange",
      description: "Quà khởi đầu Vàng (Dữ liệu mẫu)",
      amountDelta: 2450,
      currency: "gold",
      status: "success",
      balanceAfter: 2450,
      method: "Hệ thống"
    }
  ],
  inventoryItemIds: ["skin_snow"],
  giftCounts: {
    gift_tea: 1
  },
  equipped: {
    avatarFrame: null,
    chatBg: null,
    birdSkin: "skin_snow",
    seasonEffect: null
  },
  quests: {
    dailyCheckInDone: false,
    dailyChatCount: 0,
    weeklyRecommendCount: 0,
    inviteFriendUsed: false,
    claimedQuestIds: []
  },
  creator: {
    status: "none",
    penName: "Linh Chi Studio",
    specialty: "Nhân vật đời thường & HTML thẻ tương tác",
    appliedAt: null,
    followersCount: 128,
    claimedEarningsDiamonds: 0
  },
  forumPosts: [
    {
      id: "post_01",
      title: "Chia sẻ mẫu lời chào tự nhiên cho nhân vật đời thường",
      category: "Chia sẻ nhân vật",
      content: "Mình thấy khi viết lời chào mở đầu có thêm một câu hỏi nhỏ ở cuối, cuộc trò chuyện bắt đầu tự nhiên và ấm áp hơn hẳn. Mọi người thường viết theo phong cách nào?",
      authorId: "user_minhanh",
      authorName: "Minh Anh",
      createdAt: "2 giờ trước",
      likes: 18,
      likedByMe: false,
      comments: [
        {
          id: "cmt_01",
          authorName: "Hana Garden",
          content: "Mình cũng hay thêm gợi ý bối cảnh như quán cà phê hoặc buổi sáng!",
          createdAt: "1 giờ trước"
        }
      ]
    },
    {
      id: "post_02",
      title: "Cách trang trí thẻ HTML sandbox nhẹ và mượt trên điện thoại",
      category: "Hướng dẫn HTML",
      content: "Ưu tiên dùng flex/grid gọn nhẹ và hạn chế ảnh quá nặng để nhân vật HTML tải tức thì ngay cả trên màn hình 360px.",
      authorId: "creator_mintori",
      authorName: "Mintori Lab",
      createdAt: "Hôm nay",
      likes: 24,
      likedByMe: true,
      comments: []
    }
  ],
  forumReports: [],
  couple: {
    status: "single",
    coupleId: null,
    partnerName: "",
    partnerHandle: "",
    intimacyPoints: 0,
    xp: 0,
    level: 1,
    levelName: "Khởi đầu",
    streakDays: 0,
    pairedAt: null,
    lastDailyGreetingDate: null,
    incomingInvites: [],
    outgoingInvite: null,
    tasks: [],
    achievements: [],
    history: []
  },
  managedUsers: [
    { id: "u_01", name: "Bảo Ngọc", handle: "@baongoc.mint", role: "Admin", createdAt: "15/12" },
    { id: "u_02", name: "Minh Anh", handle: "@minhanh.art", role: "Creator", createdAt: "18/12" },
    { id: "u_03", name: "Hoàng Nam", handle: "@hoangnam.sky", role: "Moderator", createdAt: "20/12" },
    { id: "u_04", name: "Hana Garden", handle: "@hana.mint", role: "VIP", createdAt: "22/12" }
  ],
  topUpPackages: [
    { id: "pack_20", label: "Gói Khởi Đầu", diamonds: 20, bonusDiamonds: 0, priceVnd: 2e4 },
    { id: "pack_50", label: "Gói Nhỏ Xinh", diamonds: 50, bonusDiamonds: 5, priceVnd: 5e4 },
    { id: "pack_120", label: "Gói Phổ Biến", diamonds: 120, bonusDiamonds: 15, priceVnd: 1e5 },
    { id: "pack_300", label: "Gói Sáng Tạo", diamonds: 300, bonusDiamonds: 50, priceVnd: 25e4 },
    { id: "pack_650", label: "Gói Bầu Trời", diamonds: 650, bonusDiamonds: 120, priceVnd: 5e5 }
  ],
  shopItems: SHOP_ITEMS
};
export {
  DEFAULT_CHARACTER_AVATARS,
  HERO_BANNER_IMAGE,
  INITIAL_CHARACTERS,
  INITIAL_MINTORI_STATE,
  PRESET_AVATARS,
  SAMPLE_GIFTS,
  SHOP_ITEMS,
  STARTER_HTML_TEMPLATE
};
