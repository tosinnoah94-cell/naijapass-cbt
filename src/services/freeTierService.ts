import type { SubscriptionTier } from '../types';

export const FREE_DAILY_QUESTION_LIMIT = 15;

export type PaidPlanId = 'pro_weekly' | 'pro_monthly' | 'utme_season';
export type SubscriptionPlanRank = 0 | 1 | 2 | 3;

const FREE_QUOTA_PREFIX = 'naijapass_free_q_used_';
const FREE_QUOTA_EVENT = 'naijapass:free-tier-quota-updated';

function getLocalDateStamp(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getFreeDailyStorageKey(date = new Date()): string {
  return `${FREE_QUOTA_PREFIX}${getLocalDateStamp(date)}`;
}

export function getFreeQuestionsUsedToday(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(getFreeDailyStorageKey());
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) return 0;
    return Math.min(FREE_DAILY_QUESTION_LIMIT, Math.floor(parsed));
  } catch {
    return 0;
  }
}

export function getRemainingFreeQuestionsToday(): number {
  return Math.max(0, FREE_DAILY_QUESTION_LIMIT - getFreeQuestionsUsedToday());
}

export function recordFreeQuestionsUsed(count: number): number {
  if (typeof window === 'undefined') return 0;
  const increment = Math.max(0, Math.floor(Number(count) || 0));
  if (increment <= 0) {
    return getFreeQuestionsUsedToday();
  }

  const current = getFreeQuestionsUsedToday();
  const next = Math.min(FREE_DAILY_QUESTION_LIMIT, current + increment);

  try {
    const key = getFreeDailyStorageKey();
    window.localStorage.setItem(key, String(next));
    // Clean up older daily quota keys so localStorage stays lean
    for (let i = window.localStorage.length - 1; i >= 0; i -= 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(FREE_QUOTA_PREFIX) && k !== key) {
        window.localStorage.removeItem(k);
      }
    }
    window.dispatchEvent(
      new CustomEvent(FREE_QUOTA_EVENT, { detail: { used: next } })
    );
  } catch {
    // Ignore storage quota errors
  }

  return next;
}

export function subscribeFreeTierUsage(
  callback: (usedToday: number) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleUpdate = () => {
    callback(getFreeQuestionsUsedToday());
  };

  const handleStorage = (e: StorageEvent) => {
    if (!e.key || e.key.startsWith(FREE_QUOTA_PREFIX)) {
      handleUpdate();
    }
  };

  window.addEventListener(FREE_QUOTA_EVENT, handleUpdate);
  window.addEventListener('storage', handleStorage);

  return () => {
    window.removeEventListener(FREE_QUOTA_EVENT, handleUpdate);
    window.removeEventListener('storage', handleStorage);
  };
}

export interface SubscriptionPlanStatus {
  rank: SubscriptionPlanRank;
  isActivePro: boolean;
  isExpiredPro: boolean;
  isReferralReward: boolean;
  activePlanId: PaidPlanId | null;
  activePlanTitle: string;
}

export function getSubscriptionPlanStatus(params: {
  isAdmin?: boolean;
  tier?: SubscriptionTier | null;
  planName?: string | null;
  expiresAt?: string | null;
}): SubscriptionPlanStatus {
  const { isAdmin = false, tier = 'beta', planName, expiresAt } = params;

  if (isAdmin) {
    return {
      rank: 3,
      isActivePro: true,
      isExpiredPro: false,
      isReferralReward: false,
      activePlanId: 'utme_season',
      activePlanTitle: 'Admin — Unlimited Pro Plus',
    };
  }

  const normalizedPlan = (planName || '').trim().toLowerCase();
  const expiryMs = expiresAt ? Date.parse(expiresAt) : Number.NaN;
  const isExpired =
    Boolean(expiresAt) && Number.isFinite(expiryMs) && expiryMs <= Date.now();

  if (tier === 'beta') {
    return {
      rank: 0,
      isActivePro: false,
      isExpiredPro: false,
      isReferralReward: false,
      activePlanId: null,
      activePlanTitle: 'Founding Beta Pass',
    };
  }

  if (tier !== 'pro' || isExpired) {
    return {
      rank: 0,
      isActivePro: false,
      isExpiredPro: tier === 'pro' && isExpired,
      isReferralReward: false,
      activePlanId: null,
      activePlanTitle:
        tier === 'pro' && isExpired ? 'Expired Pro Plan' : 'Free Starter Plan',
    };
  }

  // Active Pro tier — map plan string to rank 0..3
  if (
    normalizedPlan === 'utme_season' ||
    normalizedPlan.includes('season') ||
    normalizedPlan.includes('90') ||
    normalizedPlan.includes('3_month')
  ) {
    return {
      rank: 3,
      isActivePro: true,
      isExpiredPro: false,
      isReferralReward: false,
      activePlanId: 'utme_season',
      activePlanTitle: '3-Month UTME Season Pass',
    };
  }

  if (
    normalizedPlan === 'pro_monthly' ||
    normalizedPlan.includes('monthly') ||
    normalizedPlan.includes('30')
  ) {
    return {
      rank: 2,
      isActivePro: true,
      isExpiredPro: false,
      isReferralReward: false,
      activePlanId: 'pro_monthly',
      activePlanTitle: 'Monthly Pro',
    };
  }

  if (
    normalizedPlan === 'pro_weekly' ||
    normalizedPlan.includes('weekly') ||
    normalizedPlan.includes('7d')
  ) {
    return {
      rank: 1,
      isActivePro: true,
      isExpiredPro: false,
      isReferralReward: false,
      activePlanId: 'pro_weekly',
      activePlanTitle: 'Weekly Pro',
    };
  }

  if (
    normalizedPlan === 'referral_reward' ||
    normalizedPlan.includes('referral') ||
    normalizedPlan.includes('invite')
  ) {
    return {
      rank: 0,
      isActivePro: true,
      isExpiredPro: false,
      isReferralReward: true,
      activePlanId: null,
      activePlanTitle: 'Referral Reward Pro Access',
    };
  }

  // Generic active Pro fallback -> treat as rank 1 so higher passes remain visible
  return {
    rank: 1,
    isActivePro: true,
    isExpiredPro: false,
    isReferralReward: false,
    activePlanId: 'pro_weekly',
    activePlanTitle: 'NaijaPass Pro',
  };
}
