import type { SeasonId, UserRole } from '../types/mintori';

export interface TopUpPackageConfig {
  id: string;
  label: string;
  diamonds: number;
  bonusDiamonds: number;
  priceVnd: number;
}

export declare const APP_CONFIG: {
  readonly brandName: string;
  readonly extraColorName: string;
  readonly extraColorHex: string;
  readonly mascotName: string;
  readonly diamondToGoldRate: number;
  readonly creatorSharePercent: number;
  readonly storageKey: string;
  readonly seasonMonthMap: Record<SeasonId, number[]>;
  readonly topUpPackages: TopUpPackageConfig[];
  readonly paymentMethods: readonly { readonly id: string; readonly name: string; readonly note: string }[];
  readonly vipPlans: readonly {
    readonly id: string;
    readonly name: string;
    readonly durationDays: number;
    readonly priceDiamonds: number;
    readonly bonusGold: number;
    readonly rewardMultiplierLabel: string;
    readonly perks: readonly string[];
  }[];
  readonly chatLimits: {
    readonly dailyStandard: number;
    readonly dailyVip: number;
    readonly rateLimitWindowMs: number;
    readonly rateLimitMaxRequests: number;
    readonly minIntervalMs: number;
    readonly maxHistoryTurns: number;
    readonly maxMessageLength: number;
  };
  readonly adminRoles: UserRole[];
  readonly allRoles: UserRole[];
};
