// src/utils/presets.ts
import { BillingCycle, HouseholdGroup, PantryGroup } from '../types';

export interface SubscriptionPreset {
  id: string;
  name: string;
  defaultCostINR: number;
  defaultCostUSD: number;
  defaultPaymentMethod: string;
  defaultTrialDays: number;
}

export const SUBSCRIPTION_PRESETS: SubscriptionPreset[] = [
  {
    id: 'sub_yt',
    name: 'YouTube Premium',
    defaultCostINR: 149,
    defaultCostUSD: 13.99,
    defaultPaymentMethod: 'UPI AutoPay',
    defaultTrialDays: 30,
  },
  {
    id: 'sub_spotify',
    name: 'Spotify Premium',
    defaultCostINR: 119,
    defaultCostUSD: 11.99,
    defaultPaymentMethod: 'UPI AutoPay',
    defaultTrialDays: 30,
  },
  {
    id: 'sub_netflix',
    name: 'Netflix',
    defaultCostINR: 199,
    defaultCostUSD: 15.49,
    defaultPaymentMethod: 'Credit Card',
    defaultTrialDays: 30,
  },
  {
    id: 'sub_prime',
    name: 'Amazon Prime',
    defaultCostINR: 299,
    defaultCostUSD: 14.99,
    defaultPaymentMethod: 'UPI AutoPay',
    defaultTrialDays: 30,
  },
  {
    id: 'sub_hotstar',
    name: 'JioHotstar',
    defaultCostINR: 299,
    defaultCostUSD: 9.99,
    defaultPaymentMethod: 'UPI AutoPay',
    defaultTrialDays: 30,
  },
  {
    id: 'sub_icloud',
    name: 'Apple iCloud+',
    defaultCostINR: 75,
    defaultCostUSD: 0.99,
    defaultPaymentMethod: 'App Store / Play',
    defaultTrialDays: 30,
  },
  {
    id: 'sub_google_one',
    name: 'Google One',
    defaultCostINR: 130,
    defaultCostUSD: 1.99,
    defaultPaymentMethod: 'App Store / Play',
    defaultTrialDays: 30,
  },
  {
    id: 'sub_chatgpt',
    name: 'ChatGPT Plus',
    defaultCostINR: 1950,
    defaultCostUSD: 20,
    defaultPaymentMethod: 'Credit Card',
    defaultTrialDays: 7,
  },
  {
    id: 'sub_swiggy',
    name: 'Swiggy One',
    defaultCostINR: 149,
    defaultCostUSD: 5,
    defaultPaymentMethod: 'UPI AutoPay',
    defaultTrialDays: 30,
  },
  {
    id: 'sub_zomato',
    name: 'Zomato Gold',
    defaultCostINR: 99,
    defaultCostUSD: 5,
    defaultPaymentMethod: 'UPI AutoPay',
    defaultTrialDays: 30,
  },
  {
    id: 'sub_audible',
    name: 'Audible',
    defaultCostINR: 199,
    defaultCostUSD: 14.95,
    defaultPaymentMethod: 'Credit Card',
    defaultTrialDays: 30,
  },
  {
    id: 'sub_canva',
    name: 'Canva Pro',
    defaultCostINR: 500,
    defaultCostUSD: 14.99,
    defaultPaymentMethod: 'Credit Card',
    defaultTrialDays: 30,
  },
  {
    id: 'sub_gym',
    name: 'Gym Membership',
    defaultCostINR: 1500,
    defaultCostUSD: 35,
    defaultPaymentMethod: 'UPI AutoPay',
    defaultTrialDays: 7,
  },
  {
    id: 'sub_jiofiber',
    name: 'JioFiber / Wi-Fi',
    defaultCostINR: 699,
    defaultCostUSD: 30,
    defaultPaymentMethod: 'UPI AutoPay',
    defaultTrialDays: 30,
  },
];

export function normalizeMonthlyCost(cost: number, billingCycle?: BillingCycle): number {
  if (!cost || cost <= 0) return 0;
  if (billingCycle === 'yearly') return cost / 12;
  if (billingCycle === 'quarterly') return cost / 3;
  return cost;
}

export function formatCycleSuffix(billingCycle?: BillingCycle): string {
  if (billingCycle === 'yearly') return '/yr';
  if (billingCycle === 'quarterly') return '/qtr';
  return '/mo';
}

export type BrandIconKey =
  | 'play'
  | 'music'
  | 'film'
  | 'tv'
  | 'star'
  | 'cloud'
  | 'sparkles'
  | 'utensils'
  | 'crown'
  | 'headphones'
  | 'palette'
  | 'dumbbell'
  | 'wifi'
  | 'card';

export interface BrandMeta {
  iconKey: BrandIconKey;
  initials: string;
  color: string;
  bg: string;
  darkBg: string;
}

const KNOWN_BRANDS: { pattern: RegExp; meta: BrandMeta }[] = [
  { pattern: /youtube/i, meta: { iconKey: 'play', initials: 'YT', color: '#DC2626', bg: '#FEE2E2', darkBg: '#3D151A' } },
  { pattern: /spotify/i, meta: { iconKey: 'music', initials: 'SP', color: '#16A34A', bg: '#DCFCE7', darkBg: '#123322' } },
  { pattern: /netflix/i, meta: { iconKey: 'film', initials: 'NF', color: '#E11D48', bg: '#FFE4E6', darkBg: '#3B1822' } },
  { pattern: /prime|amazon/i, meta: { iconKey: 'tv', initials: 'PR', color: '#0284C7', bg: '#E0F2FE', darkBg: '#0E2A3F' } },
  { pattern: /hotstar|jiohotstar/i, meta: { iconKey: 'star', initials: 'JH', color: '#2563EB', bg: '#DBEAFE', darkBg: '#172554' } },
  { pattern: /swiggy/i, meta: { iconKey: 'utensils', initials: 'SW', color: '#EA580C', bg: '#FFEDD5', darkBg: '#3B1E10' } },
  { pattern: /zomato/i, meta: { iconKey: 'crown', initials: 'ZM', color: '#DC2626', bg: '#FEE2E2', darkBg: '#3B1822' } },
  { pattern: /icloud|apple/i, meta: { iconKey: 'cloud', initials: 'iC', color: '#0284C7', bg: '#E0F2FE', darkBg: '#0E2A3F' } },
  { pattern: /google\s*one|google/i, meta: { iconKey: 'cloud', initials: 'G1', color: '#2563EB', bg: '#DBEAFE', darkBg: '#172554' } },
  { pattern: /chatgpt|openai/i, meta: { iconKey: 'sparkles', initials: 'AI', color: '#059669', bg: '#D1FAE5', darkBg: '#113328' } },
  { pattern: /canva/i, meta: { iconKey: 'palette', initials: 'CV', color: '#7C3AED', bg: '#EDE9FE', darkBg: '#2B1E4A' } },
  { pattern: /audible/i, meta: { iconKey: 'headphones', initials: 'AU', color: '#D97706', bg: '#FEF3C7', darkBg: '#3A2A12' } },
  { pattern: /gym|fitness/i, meta: { iconKey: 'dumbbell', initials: 'GY', color: '#059669', bg: '#D1FAE5', darkBg: '#113328' } },
  { pattern: /jio|airtel|wifi|fiber/i, meta: { iconKey: 'wifi', initials: 'WF', color: '#4F46E5', bg: '#E0E7FF', darkBg: '#1E254D' } },
];

export function getBrandMeta(title: string): BrandMeta {
  const found = KNOWN_BRANDS.find((b) => b.pattern.test(title));
  if (found) return found.meta;
  const words = title.trim().split(/\s+/).filter(Boolean);
  const initials =
    words.length >= 2
      ? (words[0][0] + words[1][0]).toUpperCase()
      : title.trim().slice(0, 2).toUpperCase() || 'SB';
  return { iconKey: 'card', initials, color: '#E14B5A', bg: '#FFE4E6', darkBg: '#3B1822' };
}

export const PAYMENT_METHOD_CHIPS = [
  'UPI AutoPay',
  'Credit Card',
  'Debit Card',
  'App Store / Play',
  'No Card / Free',
];

export interface HouseholdPreset {
  id: string;
  name: string;
  cycleDays: number;
  windowMaxDays?: number;
  group: HouseholdGroup;
}

export const HOUSEHOLD_GROUPS: HouseholdGroup[] = [
  'Water & Kitchen',
  'Cooling & Appliances',
  'Home Care',
  'Other',
];

export const HOUSEHOLD_PRESETS: HouseholdPreset[] = [
  { id: 'hh_ro_sediment', name: 'RO Sediment Filter', cycleDays: 90, windowMaxDays: 120, group: 'Water & Kitchen' },
  { id: 'hh_ro_carbon', name: 'RO Carbon / Membrane', cycleDays: 180, windowMaxDays: 240, group: 'Water & Kitchen' },
  { id: 'hh_tank', name: 'Water Tank Cleaning', cycleDays: 90, windowMaxDays: 120, group: 'Water & Kitchen' },
  { id: 'hh_chimney', name: 'Kitchen Chimney Clean', cycleDays: 60, windowMaxDays: 90, group: 'Water & Kitchen' },
  { id: 'hh_fridge', name: 'Fridge Coil / Defrost Clean', cycleDays: 90, group: 'Water & Kitchen' },
  { id: 'hh_ac', name: 'AC Filter & Service', cycleDays: 180, group: 'Cooling & Appliances' },
  { id: 'hh_washer', name: 'Washing Machine Descale', cycleDays: 30, group: 'Cooling & Appliances' },
  { id: 'hh_inverter', name: 'Inverter Battery Water', cycleDays: 60, windowMaxDays: 90, group: 'Cooling & Appliances' },
  { id: 'hh_geyser', name: 'Geyser / Water Heater Check', cycleDays: 365, group: 'Cooling & Appliances' },
  { id: 'hh_pest', name: 'Pest Control', cycleDays: 180, group: 'Home Care' },
  { id: 'hh_drain', name: 'Bathroom Drain & Exhaust Clean', cycleDays: 60, group: 'Home Care' },
  { id: 'hh_mattress', name: 'Sofa / Mattress Deep Clean', cycleDays: 180, group: 'Home Care' },
];

export function inferHouseholdGroup(title: string): HouseholdGroup {
  const lower = title.toLowerCase();
  if (/\b(ro|filter|water|tank|chimney|fridge|refrigerator|sink|kitchen|purifier)\b/.test(lower)) {
    return 'Water & Kitchen';
  }
  if (/\b(ac|air condition|washer|washing|inverter|battery|geyser|heater|cooler|fan)\b/.test(lower)) {
    return 'Cooling & Appliances';
  }
  if (/\b(pest|termite|drain|exhaust|sofa|mattress|curtain|paint|roof|seepage)\b/.test(lower)) {
    return 'Home Care';
  }
  return 'Other';
}

export const APPOINTMENT_LOCATIONS = ['Clinic', 'Hospital', 'Office', 'Home', 'Online'];

export function getDefaultDaysForPantryGroup(group: PantryGroup): number {
  switch (group) {
    case 'Dairy & Beverages':
      return 7;
    case 'Snacks & Packaged':
      return 90;
    case 'Grains & Pulses':
    case 'Oils & Spices':
      return 180;
    default:
      return 30;
  }
}

export function isSafeHttpUrl(raw?: string | null): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  return /^https?:\/\/\S+$/i.test(trimmed);
}

export function getSmartDefaultQuantity(name: string, group: PantryGroup): string {
  const lower = name.toLowerCase();
  if (/\b(milk)\b/.test(lower)) return '1 L';
  if (/\b(cooking oil)\b/.test(lower)) return '1 L';
  if (/\b(mustard oil|honey)\b/.test(lower)) return '500 ml';
  if (/\b(ghee|curd|dahi|jaggery)\b/.test(lower)) return '500 g';
  if (
    /\b(coffee|tea|chai|paneer|butter|turmeric|haldi|chilli|coriander|jeera|masala|almonds|dry fruits)\b/.test(
      lower
    )
  ) {
    return '250 g';
  }
  if (/\b(bread|biscuit|noodles|pasta|maggi|snacks|pack)\b/.test(lower) || group === 'Snacks & Packaged') {
    return '1 Pack';
  }
  if (/\b(atta|basmati|wheat)\b/.test(lower) || lower === 'rice') {
    return '5 kg';
  }
  if (group === 'Dairy & Beverages') return '500 g';
  return '1 kg';
}
