// src/utils/quickAddParser.ts
import {
  BillingCycle,
  CurrencyCode,
  EKeepItem,
  HouseholdGroup,
  ItemCategory,
  PantryGroup,
  PantryItem,
  PantryPreset,
  RoutineItem,
  StockState,
  VehicleServiceStage,
  VehicleType,
} from '../types';
import { addDaysToDate, getNextAnnualDate, getTodayDateString } from './dateUtils';
import { getDefaultDaysForPantryGroup, inferHouseholdGroup, SUBSCRIPTION_PRESETS } from './presets';
import { computeVehicleNextTargetDate, parseVehicleBookletText } from './vehicleUtils';

export interface ParsedQuickAdd {
  title: string;
  category: ItemCategory;
  targetDate: string;
  cycleDays?: number;
  windowMaxDays?: number;
  householdGroup?: HouseholdGroup;
  vehicleType?: VehicleType;
  purchaseDate?: string;
  odometerKm?: number;
  serviceStages?: VehicleServiceStage[];
  airCheckCycleDays?: number;
  pucDueDate?: string;
  insuranceDueDate?: string;
  expectedBurnDays?: number;
  isLpgCylinder?: boolean;
  isTrial?: boolean;
  autoRenew?: boolean;
  noBillingDate?: boolean;
  cost?: number;
  currency?: CurrencyCode;
  billingCycle?: BillingCycle;
  paymentMethod?: string;
  celebrationType?: 'birthday' | 'anniversary';
  originalYear?: number;
  time?: string;
  location?: string;
  quantity?: string;
  pantryGroup?: PantryGroup;
  notes?: string;
}

export type ParsedDraft =
  | {
      kind: 'item';
      draftId: string;
      title: string;
      category: ItemCategory;
      targetDate: string;
      notes?: string;
      celebrationType?: 'birthday' | 'anniversary';
      originalYear?: number;
      cycleDays?: number;
      windowMaxDays?: number;
      householdGroup?: HouseholdGroup;
      vehicleType?: VehicleType;
      purchaseDate?: string;
      odometerKm?: number;
      serviceStages?: VehicleServiceStage[];
      airCheckCycleDays?: number;
      pucDueDate?: string;
      insuranceDueDate?: string;
      isLpgCylinder?: boolean;
      pantryGroup?: PantryGroup;
      quantity?: string;
      expectedBurnDays?: number;
      isTrial?: boolean;
      autoRenew?: boolean;
      noBillingDate?: boolean;
      cost?: number;
      currency?: CurrencyCode;
      billingCycle?: BillingCycle;
      paymentMethod?: string;
      time?: string;
      location?: string;
    }
  | {
      kind: 'routine';
      draftId: string;
      title: string;
      time: string;
    }
  | {
      kind: 'pantry_update';
      draftId: string;
      targetItemId: string;
      title: string;
      nextStockState: StockState;
      quantity?: string;
    };

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const KNOWN_STAPLES: { keywords: string[]; group: PantryGroup }[] = [
  {
    keywords: [
      'rice',
      'basmati',
      'wheat',
      'atta',
      'dal',
      'daal',
      'toor',
      'moong',
      'chana',
      'urad',
      'masoor',
      'rajma',
      'chole',
      'poha',
      'suji',
      'rava',
      'besan',
      'oats',
      'flour',
      'maida',
    ],
    group: 'Grains & Pulses',
  },
  {
    keywords: [
      'oil',
      'ghee',
      'salt',
      'turmeric',
      'haldi',
      'chilli',
      'chili',
      'coriander',
      'dhaniya',
      'jeera',
      'cumin',
      'masala',
      'pepper',
      'spice',
      'mustard',
    ],
    group: 'Oils & Spices',
  },
  {
    keywords: [
      'milk',
      'curd',
      'dahi',
      'paneer',
      'butter',
      'cheese',
      'tea',
      'chai',
      'coffee',
      'sugar',
      'jaggery',
      'gud',
      'honey',
      'juice',
    ],
    group: 'Dairy & Beverages',
  },
  {
    keywords: [
      'bread',
      'biscuit',
      'biscuits',
      'noodles',
      'pasta',
      'maggi',
      'snacks',
      'chips',
      'almonds',
      'dry fruits',
      'cashew',
    ],
    group: 'Snacks & Packaged',
  },
];

function parseNaturalDate(
  text: string,
  today: string
): { targetDate: string; explicitYear?: number; matchedDateText?: RegExp } {
  const lower = text.toLowerCase();

  const isoMatch = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (isoMatch) {
    return {
      targetDate: isoMatch[0],
      explicitYear: parseInt(isoMatch[1], 10),
    };
  }

  // "15 August", "15th Aug 2000", "3 aug 2000"
  const dayFirst = lower.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+(\d{4}))?\b/i
  );
  if (dayFirst) {
    const month = MONTH_MAP[dayFirst[2].toLowerCase()] || 1;
    const explicitYear = dayFirst[3] ? parseInt(dayFirst[3], 10) : undefined;
    const yr = explicitYear || new Date().getFullYear();
    const maxDay = new Date(yr, month, 0).getDate();
    const day = Math.min(maxDay, Math.max(1, parseInt(dayFirst[1], 10)));
    const iso = `${yr}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return { targetDate: iso, explicitYear };
  }

  // "August 15", "Aug 15th 2000"
  const monthFirst = lower.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b/i
  );
  if (monthFirst) {
    const month = MONTH_MAP[monthFirst[1].toLowerCase()] || 1;
    const explicitYear = monthFirst[3] ? parseInt(monthFirst[3], 10) : undefined;
    const yr = explicitYear || new Date().getFullYear();
    const maxDay = new Date(yr, month, 0).getDate();
    const day = Math.min(maxDay, Math.max(1, parseInt(monthFirst[2], 10)));
    const iso = `${yr}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return { targetDate: iso, explicitYear };
  }

  if (/\btomorrow\b/.test(lower)) {
    return { targetDate: addDaysToDate(today, 1) };
  }
  if (/\btoday\b/.test(lower)) {
    return { targetDate: today };
  }

  const inDaysMatch = lower.match(
    /\b(?:in|after|every)\s+(\d+)\s*(day|days|d|week|weeks|w|month|months|m)\b/
  );
  if (inDaysMatch) {
    const amount = parseInt(inDaysMatch[1], 10);
    const unit = inDaysMatch[2];
    const multiplier = unit.startsWith('w') ? 7 : unit.startsWith('m') ? 30 : 1;
    return { targetDate: addDaysToDate(today, amount * multiplier) };
  }

  return { targetDate: today };
}

function normalizeQuantity(rawText: string): { quantity?: string; cleaned: string } {
  let cleaned = rawText;
  const halfMatch = cleaned.match(/\bhalf\s*(?:a\s*)?(kg|kilogram|kilograms|liter|litre|l)\b/i);
  if (halfMatch) {
    const u = halfMatch[1].toLowerCase().startsWith('l') ? 'L' : 'kg';
    cleaned = cleaned.replace(halfMatch[0], '');
    return { quantity: `0.5 ${u}`, cleaned };
  }

  const qtyMatch = cleaned.match(
    /\b(\d+(?:\.\d+)?)\s*(kgs?|kilograms?|grams?|gms?|g|ml|litres?|liters?|l|packs?|pkts?|packets?)\b/i
  );
  if (qtyMatch) {
    const num = qtyMatch[1];
    const rawUnit = qtyMatch[2].toLowerCase();
    let unit = rawUnit;
    if (rawUnit.startsWith('kg') || rawUnit.startsWith('kilogram')) unit = 'kg';
    else if (rawUnit.startsWith('g')) unit = 'g';
    else if (rawUnit === 'ml') unit = 'ml';
    else if (rawUnit.startsWith('l')) unit = 'L';
    else if (rawUnit.startsWith('p')) unit = 'Pack';
    cleaned = cleaned.replace(qtyMatch[0], '');
    return { quantity: `${num} ${unit}`, cleaned };
  }
  return { cleaned };
}

function findMatchedPantryPreset(
  lower: string,
  pantryPresets: PantryPreset[]
): { name?: string; group?: PantryGroup } {
  for (const preset of pantryPresets) {
    const pLower = preset.name.toLowerCase();
    if (pLower === 'basmati rice' && !lower.includes('basmati')) continue;
    if (lower.includes(pLower)) {
      return { name: preset.name, group: preset.group };
    }
    const baseWord = pLower.split('(')[0].trim();
    if (baseWord.length >= 3 && new RegExp(`\\b${baseWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(lower)) {
      return { name: preset.name, group: preset.group };
    }
  }

  for (const entry of KNOWN_STAPLES) {
    if (entry.keywords.some((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(lower))) {
      return { group: entry.group };
    }
  }
  return {};
}

function matchExistingPantryItem(
  lower: string,
  existingPantry: PantryItem[]
): PantryItem | undefined {
  if (existingPantry.length === 0) return undefined;
  // Exact / full title matches take priority (so "rice" doesn't collide with "Basmati Rice")
  const exact = existingPantry.find((item) => {
    const tLower = item.title.toLowerCase();
    const baseWord = tLower.split('(')[0].trim();
    return (
      new RegExp(`\\b${tLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(lower) ||
      new RegExp(`\\b${baseWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(lower)
    );
  });
  if (exact) return exact;

  // Fallback for multi-word items like "Atta (Whole Wheat)" -> match "atta", but skip "Basmati Rice" for plain "rice"
  return existingPantry.find((item) => {
    const tLower = item.title.toLowerCase();
    if (tLower === 'basmati rice' && !lower.includes('basmati')) return false;
    const baseWord = tLower.split('(')[0].trim();
    const words = baseWord.split(/\s+/).filter((w) => w.length >= 4);
    return words.some((w) => new RegExp(`\\b${w}\\b`, 'i').test(lower));
  });
}

function parseSingleDraft(
  rawSegment: string,
  contextHint: ItemCategory | null,
  pantryPresets: PantryPreset[],
  existingPantry: PantryItem[]
): ParsedDraft {
  const text = rawSegment.trim();
  const lower = text.toLowerCase();
  const today = getTodayDateString();
  const draftId = `draft_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  // Check if user is updating an existing pantry item (e.g. "Rice is running low", "Toor dal finished", "Bought rice 5 kg")
  const matchedExisting = matchExistingPantryItem(lower, existingPantry);
  const isLowPhrase = /\b(running low|getting low|almost over|nearly over|low)\b/.test(lower);
  const isRestockPhrase = /\b(over|finished|empty|out of|ran out|restock|need to buy)\b/.test(lower);
  const isBoughtPhrase = /\b(bought|restocked|refilled|got)\b/.test(lower);

  if (matchedExisting && (isLowPhrase || isRestockPhrase || isBoughtPhrase || contextHint === 'pantry')) {
    const qtyRes = normalizeQuantity(text);
    const nextStockState: StockState = isRestockPhrase
      ? 'restock'
      : isLowPhrase
      ? 'low'
      : 'fresh';
    return {
      kind: 'pantry_update',
      draftId,
      targetItemId: matchedExisting.id,
      title: matchedExisting.title,
      nextStockState,
      quantity: qtyRes.quantity || matchedExisting.quantity,
    };
  }

  // Time extraction (e.g. "4:30 pm", "9pm", "16:30")
  let time: string | undefined;
  const time12Match = lower.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  const time24Match = lower.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  const hasIsoDate = /\b\d{4}-\d{2}-\d{2}\b/.test(text);
  if (time12Match) {
    let hour = parseInt(time12Match[1], 10);
    const min = time12Match[2] ? parseInt(time12Match[2], 10) : 0;
    const period = time12Match[3];
    if (period === 'pm' && hour < 12) hour += 12;
    if (period === 'am' && hour === 12) hour = 0;
    time = `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  } else if (time24Match && !hasIsoDate) {
    time = `${String(parseInt(time24Match[1], 10)).padStart(2, '0')}:${time24Match[2]}`;
  }

  // Routine detection ("10 am office daily", "daily workout 7 am")
  const isRoutine =
    /\b(daily|everyday|every day|routine)\b/.test(lower) &&
    !/\b(filter|ro|ac|cylinder|lpg|subscription|trial)\b/.test(lower);

  if (isRoutine) {
    const cleanTitle = text
      .replace(/\b(add|log|to my|my|daily|everyday|every day|routine)\b/gi, '')
      .replace(/\b(?:at)\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi, '')
      .replace(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi, '')
      .replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    const title = cleanTitle
      ? cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1)
      : 'Daily Task';
    return {
      kind: 'routine',
      draftId,
      title,
      time: time || '09:00',
    };
  }

  // Category detection
  let category: ItemCategory = contextHint || 'general';
  let isLpgCylinder = false;
  let isTrial = false;
  let autoRenew = true;
  let noBillingDate = false;
  let celebrationType: 'birthday' | 'anniversary' = 'birthday';
  let pantryGroup: PantryGroup | undefined;

  const matchedPreset = findMatchedPantryPreset(lower, pantryPresets);
  const matchedSubPreset = SUBSCRIPTION_PRESETS.find((s) => {
    const nameLower = s.name.toLowerCase();
    if (nameLower.startsWith('apple')) {
      return /\bicloud\b/i.test(lower) || /\bapple\s+icloud\b/i.test(lower);
    }
    if (nameLower.startsWith('google')) {
      return /\bgoogle\s+one\b/i.test(lower);
    }
    const escapedFull = nameLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escapedFull}\\b`, 'i').test(lower)) {
      return true;
    }
    const firstWord = nameLower.split(/[\s/+]+/)[0];
    if (!firstWord || firstWord.length < 3) return false;
    const escapedFirst = firstWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escapedFirst}\\b`, 'i').test(lower);
  });

  if (/\b(lpg|gas|cylinder|indane|bharat gas|hp gas)\b/.test(lower)) {
    category = 'pantry';
    isLpgCylinder = true;
    pantryGroup = 'Other';
  } else if (
    /\b(birthday|bday|anniversary|wedding)\b/.test(lower)
  ) {
    category = 'celebration';
    celebrationType = /anniversary|wedding/.test(lower) ? 'anniversary' : 'birthday';
  } else if (
    /\b(scooter|bike|motorcycle|moped|car|activa|jupiter|access|pulsar|apache|bullet|enfield|splendor|swift|baleno|nexon|vehicle|puc|tyre|tire|air check|free service|paid service)\b/.test(
      lower
    )
  ) {
    category = 'vehicle';
  } else if (
    /\b(trial|subscription|netflix|spotify|prime|hotstar|youtube|icloud|chatgpt|swiggy|zomato|audible|canva|autopay|renewal|bill|emi)\b/.test(
      lower
    ) ||
    matchedSubPreset
  ) {
    category = 'subscription';
    isTrial = /\btrial\b/.test(lower);
    if (/\b(coins?|offer|promo|no\s*renew|no\s*renewal|does\s*not\s*renew|doesn'?t\s*renew|one[- ]?time)\b/i.test(lower)) {
      autoRenew = false;
    }
    if (/\b(no\s*(?:billing|end|expiry|renewal)\s*date|lifetime)\b/i.test(lower)) {
      autoRenew = false;
      noBillingDate = true;
    }
  } else if (
    /\b(filter|ro|ac|service|servicing|maintenance|tank|pest|chimney|descale|inverter|geyser|fridge)\b/.test(lower)
  ) {
    category = 'household';
  } else if (
    /\b(pantry|epantry|e-pantry|grocery|groceries|expiry|expires|bought)\b/.test(lower) ||
    matchedPreset.group
  ) {
    category = 'pantry';
    pantryGroup = matchedPreset.group || 'Grains & Pulses';
  } else if (
    /\b(appointment|doctor|dentist|clinic|hospital|meeting|interview|call with|visit|checkup)\b/.test(
      lower
    ) ||
    Boolean(time)
  ) {
    category = 'appointment';
  }

  // Date & Birth Year extraction
  const dateParsed = parseNaturalDate(text, today);
  let targetDate = dateParsed.targetDate;
  const originalYear =
    category === 'celebration' &&
    dateParsed.explicitYear &&
    dateParsed.explicitYear < new Date().getFullYear()
      ? dateParsed.explicitYear
      : undefined;

  if (category === 'celebration') {
    targetDate = getNextAnnualDate(targetDate);
  }

  const rangeMatch = lower.match(
    /\b(?:every|in|after)\s+(\d+)\s*(?:-|to|~|–)\s*(\d+)\s*(day|days|d|month|months|m|week|weeks|w)\b/
  );
  const inDaysMatch = lower.match(
    /\b(?:in|after|every)\s+(\d+)\s*(day|days|d|week|weeks|w|month|months|m)\b/
  );
  let cycleDays: number | undefined;
  let windowMaxDays: number | undefined;
  let expectedBurnDays: number | undefined;

  if (rangeMatch && category === 'household') {
    const u = rangeMatch[3];
    const mult = u.startsWith('w') ? 7 : u.startsWith('m') ? 30 : 1;
    const minD = parseInt(rangeMatch[1], 10) * mult;
    const maxD = parseInt(rangeMatch[2], 10) * mult;
    cycleDays = Math.min(minD, maxD);
    windowMaxDays = Math.max(minD, maxD);
    targetDate = addDaysToDate(today, cycleDays);
  } else if (inDaysMatch) {
    const amount = parseInt(inDaysMatch[1], 10);
    const unit = inDaysMatch[2];
    const days = amount * (unit.startsWith('w') ? 7 : unit.startsWith('m') ? 30 : 1);
    if (category === 'household') cycleDays = days;
    if (category === 'pantry') expectedBurnDays = days;
  }

  // Defaults when no explicit date was spoken
  if (
    targetDate === today &&
    !(/\btoday\b/.test(lower) || /\btomorrow\b/.test(lower) || inDaysMatch || rangeMatch || hasIsoDate)
  ) {
    if (category === 'household') {
      cycleDays = cycleDays || 90;
      targetDate = addDaysToDate(today, cycleDays);
    } else if (category === 'pantry' && isLpgCylinder) {
      expectedBurnDays = expectedBurnDays || 45;
      targetDate = addDaysToDate(today, expectedBurnDays);
    } else if (category === 'pantry') {
      const grp = pantryGroup || 'Grains & Pulses';
      expectedBurnDays = expectedBurnDays || getDefaultDaysForPantryGroup(grp);
      targetDate = addDaysToDate(today, expectedBurnDays);
    } else if (category === 'subscription') {
      targetDate = addDaysToDate(today, isTrial ? 7 : 30);
    } else if (category === 'vehicle') {
      targetDate = addDaysToDate(today, 30);
    }
  }

  // Currency, Cost, Billing Cycle & SMS AutoPay extraction
  let currency: CurrencyCode = 'INR';
  if (/(\$|usd|\bdollars?\b)/i.test(lower)) {
    currency = 'USD';
  }
  const billingCycle: BillingCycle =
    /\b(yearly|annual|annually|per\s*year|\/yr|1\s*year|12\s*months?)\b/i.test(lower)
      ? 'yearly'
      : /\b(quarterly|per\s*quarter|\/qtr|3\s*months?)\b/i.test(lower)
      ? 'quarterly'
      : 'monthly';

  let extractedPaymentMethod: string | undefined;
  if (/\bupi\s*auto\s*pay|\bupi\b/i.test(lower)) {
    extractedPaymentMethod = 'UPI AutoPay';
  } else if (/\bcredit\s*card\b/i.test(lower)) {
    extractedPaymentMethod = 'Credit Card';
  } else if (/\bdebit\s*card\b/i.test(lower)) {
    extractedPaymentMethod = 'Debit Card';
  } else if (/\b(google\s*play|play\s*store|app\s*store|apple)\b/i.test(lower)) {
    extractedPaymentMethod = 'App Store / Play';
  }

  let cost: number | undefined;
  const costMatch =
    lower.match(/(?:₹|\$|rs\.?\s*|inr\s*|usd\s*)(\d+(?:\.\d{1,2})?)/i) ||
    lower.match(/\b(\d+(?:\.\d{1,2})?)\s*(?:rs|rupees|inr|dollars?|usd)\b/i);
  if (costMatch) {
    cost = parseFloat(costMatch[1]);
  }

  // Quantity extraction
  const qtyRes = normalizeQuantity(text);
  const quantity = qtyRes.quantity;

  // Location extraction (appointments)
  let location: string | undefined;
  if (category === 'appointment') {
    const locMatch = text.match(/\bat\s+(?!\d)(.+?)(?:,|$)/i);
    if (locMatch) {
      location = locMatch[1].trim();
    }
  }

  // Gift / Note extraction (celebrations)
  let notes: string | undefined;
  if (category === 'celebration') {
    const giftMatch = text.match(/\b(?:gift|present|note)\s*(?:idea)?\s*[:\-]?\s*(.+)$/i);
    if (giftMatch) {
      notes = `Gift: ${giftMatch[1].trim()}`;
    }
  }

  // Clean up title
  let cleanTitle = qtyRes.cleaned
    .replace(/^(?:log|add|remind me to|remind me|i bought|bought|got|set reminder for)\s+/i, '')
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, '')
    .replace(
      /\b\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+\d{4})?\b/gi,
      ''
    )
    .replace(
      /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?\b/gi,
      ''
    )
    .replace(/\b(?:today|tomorrow|on)\b/gi, '')
    .replace(/\b(?:at)\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi, '')
    .replace(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi, '')
    .replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, '')
    .replace(/\b(?:in|after|every)\s+\d+\s*(?:day|days|d|week|weeks|w|month|months|m)\b/gi, '')
    .replace(/(?:₹|\$|rs\.?\s*|inr\s*|usd\s*)\d+(?:\.\d{1,2})?/gi, '')
    .replace(/\b\d+(?:\.\d{1,2})?\s*(?:rs|rupees|inr|dollars?|usd)\b/gi, '')
    .replace(/\b(?:in|to)\s+(?:e-?pantry|pantry)\b/gi, '')
    .replace(/\b(?:gift|present|note)\s*(?:idea)?\s*[:\-]?\s*.+$/i, '')
    .replace(
      /\b(?:your\s+)?(?:upi\s*)?(?:auto\s*pay|auto-?debit|mandate|recurring\s*payment|will\s+be\s+debited|executed|debited|yearly|annually|annual|quarterly|monthly|for\s+rs\.?|ends?\s+on)\b/gi,
      ''
    )
    .replace(location ? new RegExp(`\\bat\\s+${location.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i') : /^$/, '')
    .replace(/\b(?:birthday|bday)\b/gi, '')
    .replace(/^[,\s-]+|[,\s-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleanTitle) {
    cleanTitle = matchedPreset.name || matchedSubPreset?.name || text;
  } else if (category === 'subscription' && matchedSubPreset) {
    cleanTitle = matchedSubPreset.name;
  } else if (category === 'pantry' && matchedPreset.name && cleanTitle.length <= 14) {
    // Prefer canonical staple spelling if closely matched, otherwise keep capitalized user text
    const basePreset = matchedPreset.name.toLowerCase();
    if (basePreset.includes(cleanTitle.toLowerCase())) {
      cleanTitle = matchedPreset.name;
    }
  }

  cleanTitle = cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1);

  let vehicleType: VehicleType | undefined;
  let serviceStages: VehicleServiceStage[] | undefined;
  let airCheckCycleDays: number | undefined;
  let pucDueDate: string | undefined;
  let insuranceDueDate: string | undefined;
  let vehicleTargetDate = targetDate;

  if (category === 'vehicle') {
    vehicleType = /\b(car|swift|baleno|nexon|creta|city|sedan|suv)\b/.test(lower)
      ? 'car'
      : /\b(bike|motorcycle|pulsar|apache|bullet|enfield|splendor|duke|r15)\b/.test(lower)
      ? 'bike'
      : 'scooter';

    const hasBookletStageKeywords = /\b(free|paid|km|kilomete?r|stage|1st|2nd|3rd)\b/.test(lower);
    const hasSpecialCheck = /\b(air|tyre|tire|pressure|puc|insurance)\b/.test(lower);

    if (hasBookletStageKeywords) {
      const parsedStages = parseVehicleBookletText(text);
      if (parsedStages.length > 0) serviceStages = parsedStages;
    } else if (!hasSpecialCheck) {
      const simpleDays = inDaysMatch
        ? parseInt(inDaysMatch[1], 10) *
          (inDaysMatch[2].startsWith('w') ? 7 : inDaysMatch[2].startsWith('m') ? 30 : 1)
        : 90;
      serviceStages = [
        {
          id: `stg_${Date.now()}_0`,
          label: /\bfree\b/.test(lower) ? '1st Free Service' : 'Periodic Service',
          isFree: /\bfree\b/.test(lower),
          maxDays: simpleDays,
          fromPurchaseDate: false,
        },
      ];
    } else {
      serviceStages = [];
    }

    if (/\b(air|tyre|tire|pressure)\b/.test(lower)) {
      airCheckCycleDays = inDaysMatch
        ? parseInt(inDaysMatch[1], 10) * (inDaysMatch[2].startsWith('w') ? 7 : 1)
        : 14;
    }
    if (/\bpuc\b/.test(lower)) {
      pucDueDate = targetDate;
    }
    if (/\binsurance\b/.test(lower)) {
      insuranceDueDate = targetDate;
    }

    const computed = computeVehicleNextTargetDate({
      purchaseDate: today,
      serviceStages: serviceStages || [],
      airCheckNextDate: airCheckCycleDays ? addDaysToDate(today, airCheckCycleDays) : undefined,
      pucDueDate,
      insuranceDueDate,
      targetDate,
    });
    vehicleTargetDate = computed.date;
  }

  return {
    kind: 'item',
    draftId,
    title: cleanTitle,
    category,
    targetDate: category === 'vehicle' ? vehicleTargetDate : targetDate,
    notes,
    celebrationType: category === 'celebration' ? celebrationType : undefined,
    originalYear,
    cycleDays: category === 'household' ? cycleDays || 90 : undefined,
    windowMaxDays: category === 'household' ? windowMaxDays : undefined,
    householdGroup: category === 'household' ? inferHouseholdGroup(cleanTitle) : undefined,
    vehicleType,
    purchaseDate: category === 'vehicle' ? today : undefined,
    serviceStages,
    airCheckCycleDays,
    pucDueDate,
    insuranceDueDate,
    isLpgCylinder: category === 'pantry' ? isLpgCylinder : undefined,
    pantryGroup: category === 'pantry' ? pantryGroup || 'Grains & Pulses' : undefined,
    quantity: category === 'pantry' ? quantity : undefined,
    expectedBurnDays: category === 'pantry' ? expectedBurnDays || 30 : undefined,
    isTrial: category === 'subscription' ? isTrial : undefined,
    autoRenew: category === 'subscription' ? (isTrial ? true : autoRenew) : undefined,
    noBillingDate: category === 'subscription' ? (isTrial ? false : noBillingDate) : undefined,
    cost: category === 'subscription' ? cost ?? 0 : undefined,
    currency: category === 'subscription' ? currency : undefined,
    billingCycle: category === 'subscription' ? billingCycle : undefined,
    paymentMethod:
      category === 'subscription'
        ? extractedPaymentMethod || matchedSubPreset?.defaultPaymentMethod
        : undefined,
    time: category === 'appointment' ? time || '09:00' : undefined,
    location: category === 'appointment' ? location : undefined,
  };
}

/**
 * Splits a natural voice utterance into 1 or more structured drafts
 * (supports multi-item grocery dumps like "log rice 5kg, wheat 10kg, toor dal 2kgs in epantry").
 */
export function parseQuickAddMulti(
  rawInput: string,
  pantryPresets: PantryPreset[] = [],
  existingPantry: PantryItem[] = []
): ParsedDraft[] {
  let working = rawInput.trim();
  if (!working) return [];

  let contextHint: ItemCategory | null = null;
  if (/\b(?:in|to|under)\s+(?:e-?pantry|pantry)\b/i.test(working)) {
    contextHint = 'pantry';
    working = working.replace(/\b(?:in|to|under)\s+(?:e-?pantry|pantry)\b/gi, '').trim();
  } else if (/\b(?:in|to|under)\s+household\b/i.test(working)) {
    contextHint = 'household';
    working = working.replace(/\b(?:in|to|under)\s+household\b/gi, '').trim();
  } else if (/\b(?:in|to|under)\s+vehicles?\b/i.test(working)) {
    contextHint = 'vehicle';
    working = working.replace(/\b(?:in|to|under)\s+vehicles?\b/gi, '').trim();
  }

  const hadBoughtVerb = /^(?:please\s+)?(?:i bought|bought|got|restocked)\s+/i.test(working);
  working = working.replace(/^(?:please\s+)?(?:log|add|mark|i bought|bought|got|restocked)\s+/i, '').trim();

  // Split by commas, semicolons, or " and " when segments look like separate entries
  const rawParts = working
    .split(/\s*(?:,|;|\n|\band\b)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);

  // Merge fragments that belong to the previous clause (e.g. ", gift watch" or ", at Apollo")
  const mergedParts: string[] = [];
  for (const part of rawParts) {
    const isOrdinalStage = /^(?:1st|2nd|3rd|\d+(?:st|nd|rd|th))\s*(?:free|paid)?\b/i.test(part);
    const isModifier =
      /^(?:gift|present|note|at\s+|with\s+|for\s+₹|\$|rs)/i.test(part) ||
      (/^(?:today|tomorrow|\d{4}-\d{2}-\d{2})$/i.test(part) && mergedParts.length > 0);
    if (isOrdinalStage && mergedParts.length > 0) {
      mergedParts[mergedParts.length - 1] = `${mergedParts[mergedParts.length - 1]}, ${part}`;
    } else if (isModifier && mergedParts.length > 0) {
      mergedParts[mergedParts.length - 1] = `${mergedParts[mergedParts.length - 1]} ${part}`;
    } else if (
      mergedParts.length > 0 &&
      /\b(anniversary|wedding)\b/i.test(part) &&
      !/\d/.test(mergedParts[mergedParts.length - 1])
    ) {
      // Keep "Maya and Arjun's anniversary" together
      mergedParts[mergedParts.length - 1] = `${mergedParts[mergedParts.length - 1]} and ${part}`;
    } else {
      mergedParts.push(part);
    }
  }

  return mergedParts.map((seg) =>
    parseSingleDraft(
      hadBoughtVerb && !/\b(bought|low|over)\b/i.test(seg) ? `bought ${seg}` : seg,
      contextHint,
      pantryPresets,
      existingPantry
    )
  );
}

export function parseQuickAddText(rawInput: string): ParsedQuickAdd {
  const drafts = parseQuickAddMulti(rawInput);
  const first = drafts[0];
  if (!first) {
    return {
      title: rawInput.trim(),
      category: 'general',
      targetDate: getTodayDateString(),
    };
  }
  if (first.kind === 'routine') {
    return {
      title: first.title,
      category: 'appointment',
      targetDate: getTodayDateString(),
      time: first.time,
    };
  }
  if (first.kind === 'pantry_update') {
    return {
      title: first.title,
      category: 'pantry',
      targetDate: getTodayDateString(),
      quantity: first.quantity,
    };
  }
  return {
    title: first.title,
    category: first.category,
    targetDate: first.targetDate,
    cycleDays: first.cycleDays,
    windowMaxDays: first.windowMaxDays,
    householdGroup: first.householdGroup,
    vehicleType: first.vehicleType,
    purchaseDate: first.purchaseDate,
    serviceStages: first.serviceStages,
    airCheckCycleDays: first.airCheckCycleDays,
    pucDueDate: first.pucDueDate,
    insuranceDueDate: first.insuranceDueDate,
    expectedBurnDays: first.expectedBurnDays,
    isLpgCylinder: first.isLpgCylinder,
    isTrial: first.isTrial,
    autoRenew: first.autoRenew,
    noBillingDate: first.noBillingDate,
    cost: first.cost,
    currency: first.currency,
    billingCycle: first.billingCycle,
    paymentMethod: first.paymentMethod,
    celebrationType: first.celebrationType,
    originalYear: first.originalYear,
    time: first.time,
    location: first.location,
    quantity: first.quantity,
    pantryGroup: first.pantryGroup,
    notes: first.notes,
  };
}

export function buildEKeepItemFromDraft(draft: Extract<ParsedDraft, { kind: 'item' }>): EKeepItem {
  const now = new Date().toISOString();
  const id = `ekeep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const defaultReminderOffsets =
    draft.category === 'pantry'
      ? draft.isLpgCylinder
        ? [5, 1]
        : []
      : draft.category === 'subscription'
      ? draft.isTrial
        ? [7, 3, 1]
        : draft.noBillingDate
        ? []
        : [3, 1]
      : draft.category === 'household' || draft.category === 'vehicle'
      ? [5, 1]
      : [1];
  const base = {
    id,
    title: draft.title.trim() || 'Untitled Reminder',
    targetDate: draft.targetDate,
    reminderOffsets: defaultReminderOffsets,
    notes: draft.notes?.trim() || undefined,
    createdAt: now,
  };

  switch (draft.category) {
    case 'celebration':
      return {
        ...base,
        category: 'celebration',
        celebrationType: draft.celebrationType || 'birthday',
        originalYear: draft.originalYear,
      };
    case 'household':
      return {
        ...base,
        category: 'household',
        cycleDays: draft.cycleDays || 90,
        windowMaxDays: draft.windowMaxDays,
        householdGroup: draft.householdGroup || inferHouseholdGroup(base.title),
        serviceHistory: [],
      };
    case 'vehicle': {
      const purchaseDate = draft.purchaseDate || getTodayDateString();
      const airNext = draft.airCheckCycleDays
        ? addDaysToDate(purchaseDate, draft.airCheckCycleDays)
        : undefined;
      return {
        ...base,
        category: 'vehicle',
        vehicleType: draft.vehicleType || 'scooter',
        purchaseDate,
        odometerKm: draft.odometerKm,
        serviceStages: draft.serviceStages || [],
        airCheckCycleDays: draft.airCheckCycleDays,
        airCheckNextDate: airNext,
        pucDueDate: draft.pucDueDate,
        insuranceDueDate: draft.insuranceDueDate,
        serviceHistory: [],
      };
    }
    case 'pantry':
      return {
        ...base,
        category: 'pantry',
        isLpgCylinder: draft.isLpgCylinder ?? false,
        installedDate: getTodayDateString(),
        expectedBurnDays: draft.expectedBurnDays || (draft.isLpgCylinder ? 45 : 30),
        pantryGroup: draft.pantryGroup || 'Grains & Pulses',
        quantity: draft.quantity,
        stockState: 'fresh',
        needsRestock: false,
      };
    case 'subscription':
      return {
        ...base,
        category: 'subscription',
        isTrial: draft.isTrial ?? false,
        autoRenew: draft.isTrial ? true : draft.autoRenew ?? true,
        noBillingDate: draft.isTrial ? false : draft.noBillingDate ?? false,
        cost: draft.cost ?? 0,
        currency: draft.currency || 'INR',
        billingCycle: draft.billingCycle || 'monthly',
        paymentMethod: draft.paymentMethod,
      };
    case 'appointment':
      return {
        ...base,
        category: 'appointment',
        time: draft.time || '09:00',
        location: draft.location,
      };
    case 'general':
    default:
      return {
        ...base,
        category: 'general',
      };
  }
}

export function buildRoutineFromDraft(draft: Extract<ParsedDraft, { kind: 'routine' }>): RoutineItem {
  return {
    id: `routine_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: draft.title.trim() || 'Daily Task',
    time: draft.time || '09:00',
    createdAt: new Date().toISOString(),
  };
}
