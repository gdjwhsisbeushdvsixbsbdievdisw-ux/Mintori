import type { SeasonId, UserRole } from '../types/mintori';

export interface TopUpPackageConfig {
  id: string;
  label: string;
  diamonds: number;
  bonusDiamonds: number;
  priceVnd: number;
}

export const APP_CONFIG = {
  brandName: 'Mintori',
  // Placeholder defaults: easily customizable in one place
  extraColorName: 'Xanh Bạc Hà', // {{MAU_THEM}}
  extraColorHex: '#14B8A6',
  mascotName: 'Mino', // {{TEN_CHIM}}
  diamondToGoldRate: 100, // {{TY_LE}}: 1 Kim Cương = 100 Vàng
  creatorSharePercent: 70, // {{PHAN_TRAM}}: 70%

  storageKey: 'mintori_app_state_v1',

  // Auto-season month mapping: Xuân (2-4), Hạ (5-7), Thu (8-10), Đông (11-1)
  seasonMonthMap: {
    spring: [2, 3, 4],
    summer: [5, 6, 7],
    autumn: [8, 9, 10],
    winter: [11, 12, 1],
  } as Record<SeasonId, number[]>,

  topUpPackages: [
    { id: 'pack_20', label: 'Gói Khởi Đầu', diamonds: 20, bonusDiamonds: 0, priceVnd: 20000 },
    { id: 'pack_50', label: 'Gói Nhỏ Xinh', diamonds: 50, bonusDiamonds: 5, priceVnd: 50000 },
    { id: 'pack_120', label: 'Gói Phổ Biến', diamonds: 120, bonusDiamonds: 15, priceVnd: 100000 },
    { id: 'pack_300', label: 'Gói Sáng Tạo', diamonds: 300, bonusDiamonds: 50, priceVnd: 250000 },
    { id: 'pack_650', label: 'Gói Bầu Trời', diamonds: 650, bonusDiamonds: 120, priceVnd: 500000 },
  ] as TopUpPackageConfig[],

  paymentMethods: [
    { id: 'momo', name: 'MoMo', note: 'Ví điện tử giả lập' },
    { id: 'zalopay', name: 'ZaloPay', note: 'Ví điện tử giả lập' },
    { id: 'vnpay', name: 'VNPay QR', note: 'Cổng quét mã giả lập' },
    { id: 'bank', name: 'Chuyển khoản ngân hàng', note: 'Xác nhận chuyển khoản thử' },
  ] as const,

  vipPlans: [
    {
      id: 'monthly',
      name: 'VIP Tháng (30 ngày)',
      durationDays: 30,
      priceDiamonds: 80,
      bonusGold: 500,
      rewardMultiplierLabel: '+20% thưởng nhiệm vụ',
      perks: [
        'Huy hiệu VIP ánh vàng trên hồ sơ',
        'Mở khóa Khung Avatar Ánh Kim VIP',
        'Thưởng nhiệm vụ hằng ngày +20%',
        'Tặng ngay 500 Vàng khi kích hoạt',
      ],
    },
    {
      id: 'quarterly',
      name: 'VIP Quý (90 ngày)',
      durationDays: 90,
      priceDiamonds: 210,
      bonusGold: 1800,
      rewardMultiplierLabel: '+35% thưởng nhiệm vụ',
      perks: [
        'Toàn bộ quyền lợi VIP Tháng',
        'Tiết kiệm 12% so với gói tháng',
        'Thưởng nhiệm vụ hằng ngày +35%',
        'Tặng ngay 1.800 Vàng khi kích hoạt',
      ],
    },
    {
      id: 'yearly',
      name: 'VIP Năm (365 ngày)',
      durationDays: 365,
      priceDiamonds: 720,
      bonusGold: 8000,
      rewardMultiplierLabel: '+50% thưởng nhiệm vụ',
      perks: [
        'Toàn bộ quyền lợi VIP Quý',
        'Tiết kiệm 25% so với gói tháng',
        'Thưởng nhiệm vụ hằng ngày +50%',
        'Tặng ngay 8.000 Vàng khi kích hoạt',
      ],
    },
  ],

  chatLimits: {
    dailyStandard: 30,
    dailyVip: 150,
    rateLimitWindowMs: 12000,
    rateLimitMaxRequests: 5,
    minIntervalMs: 1500,
    maxHistoryTurns: 14,
    maxMessageLength: 1000,
  },

  adminRoles: ['Owner', 'Super Admin', 'Admin', 'Moderator'] as UserRole[],
  allRoles: ['Owner', 'Super Admin', 'Admin', 'Moderator', 'VIP', 'Creator', 'User'] as UserRole[],
} as const;
