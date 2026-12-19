// src/utils/vehicleUtils.ts
import { VehicleItem, VehicleServiceStage } from '../types';
import { addDaysToDate, getTodayDateString } from './dateUtils';

export function getNextPendingStage(item: VehicleItem): VehicleServiceStage | null {
  return item.serviceStages.find((s) => !s.completedDate) || null;
}

export function getStageDueDate(
  purchaseDate: string,
  lastServiceDate: string | undefined,
  stage: VehicleServiceStage
): string {
  const anchor = stage.fromPurchaseDate
    ? purchaseDate || getTodayDateString()
    : lastServiceDate || purchaseDate || getTodayDateString();
  return addDaysToDate(anchor, Math.max(1, stage.maxDays || 90));
}

export function getStageWindowStartDate(
  purchaseDate: string,
  lastServiceDate: string | undefined,
  stage: VehicleServiceStage
): string | null {
  if (!stage.minDays || stage.minDays <= 0 || stage.minDays >= stage.maxDays) return null;
  const anchor = stage.fromPurchaseDate
    ? purchaseDate || getTodayDateString()
    : lastServiceDate || purchaseDate || getTodayDateString();
  return addDaysToDate(anchor, stage.minDays);
}

export function formatDaysLabel(days: number): string {
  if (days >= 365 && days % 365 === 0) {
    const yrs = days / 365;
    return `${yrs} ${yrs === 1 ? 'year' : 'years'}`;
  }
  if (days >= 30 && days % 30 === 0) {
    const mos = days / 30;
    return `${mos} ${mos === 1 ? 'month' : 'months'}`;
  }
  return `${days} days`;
}

export function formatStageRuleSummary(stage: VehicleServiceStage): string {
  const parts: string[] = [];
  if (stage.minKm && stage.maxKm) {
    parts.push(`${stage.minKm.toLocaleString()}–${stage.maxKm.toLocaleString()} km`);
  } else if (stage.maxKm) {
    parts.push(`${stage.maxKm.toLocaleString()} km`);
  }

  if (stage.minDays && stage.maxDays && stage.minDays < stage.maxDays) {
    parts.push(`${stage.minDays}–${stage.maxDays} days`);
  } else if (stage.maxDays) {
    parts.push(formatDaysLabel(stage.maxDays));
  }

  if (parts.length === 0) return 'Scheduled service';
  return parts.join(' or ');
}

/**
 * Computes the earliest active due date & reason across Service Stages, Tyre Air Check, PUC, and Insurance
 */
export function computeVehicleNextTargetDate(item: {
  purchaseDate: string;
  lastServiceDate?: string;
  serviceStages: VehicleServiceStage[];
  airCheckNextDate?: string;
  pucDueDate?: string;
  insuranceDueDate?: string;
  targetDate?: string;
}): { date: string; reason: string } {
  const candidates: { date: string; reason: string }[] = [];

  const nextStage = item.serviceStages.find((s) => !s.completedDate);
  if (nextStage) {
    candidates.push({
      date: getStageDueDate(item.purchaseDate, item.lastServiceDate, nextStage),
      reason: nextStage.label,
    });
  }
  if (item.airCheckNextDate) {
    candidates.push({ date: item.airCheckNextDate, reason: 'Tyre Air Check' });
  }
  if (item.pucDueDate) {
    candidates.push({ date: item.pucDueDate, reason: 'PUC Renewal' });
  }
  if (item.insuranceDueDate) {
    candidates.push({ date: item.insuranceDueDate, reason: 'Insurance Renewal' });
  }

  if (candidates.length === 0) {
    return {
      date: item.targetDate || addDaysToDate(item.purchaseDate || getTodayDateString(), 90),
      reason: 'Scheduled upkeep',
    };
  }

  candidates.sort((a, b) => a.date.localeCompare(b.date));
  return candidates[0];
}

function makeStageId(index: number): string {
  return `stg_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 5)}`;
}

/**
 * Parses dictated or typed vehicle service booklet notes into editable stages (1 to 15+).
 * Supports e.g.:
 * - "1st free 500 to 750 km or 30 to 60 days, 2nd free 5500 to 6000 km or 6 months, 3rd free 11500 to 12000 km or 12 months"
 * - "paid service every 6 months 4000 km"
 * - "3 free services 1st 1 month, 2nd 6 months, 3rd 12 months"
 */
export function parseVehicleBookletText(rawInput: string): VehicleServiceStage[] {
  const text = rawInput.trim();
  if (!text) return [];

  const clauses = text
    .split(/\s*(?:,|;|\n|\bthen\b)\s*/i)
    .map((c) => c.trim())
    .filter(Boolean);

  const stages: VehicleServiceStage[] = [];

  clauses.forEach((clause, idx) => {
    const lower = clause.toLowerCase();

    // Extract km range ("500 to 750 km", "500-750km", "4000 km")
    let minKm: number | undefined;
    let maxKm: number | undefined;
    const kmRange = lower.match(/(\d[\d,]*)\s*(?:-|to|~|–)\s*(\d[\d,]*)\s*(?:kms?|kilomete?rs?)\b/);
    const kmSingle = lower.match(/(\d[\d,]*)\s*(?:kms?|kilomete?rs?)\b/);
    if (kmRange) {
      minKm = parseInt(kmRange[1].replace(/,/g, ''), 10);
      maxKm = parseInt(kmRange[2].replace(/,/g, ''), 10);
    } else if (kmSingle) {
      maxKm = parseInt(kmSingle[1].replace(/,/g, ''), 10);
    }

    // Extract time range ("30 to 60 days", "3-4 months", "6 months", "1 year")
    let minDays: number | undefined;
    let maxDays = 90;
    const dayRange = lower.match(/(\d+)\s*(?:-|to|~|–)\s*(\d+)\s*(days?|d|months?|mos?|m|years?|yrs?|y)\b/);
    const daySingle = lower.match(/(\d+)\s*(days?|months?|mos?|years?|yrs?)\b/);
    const toDays = (n: number, unit: string) =>
      unit.startsWith('y') ? n * 365 : unit.startsWith('m') ? n * 30 : n;

    if (dayRange) {
      const a = toDays(parseInt(dayRange[1], 10), dayRange[3]);
      const b = toDays(parseInt(dayRange[2], 10), dayRange[3]);
      minDays = Math.min(a, b);
      maxDays = Math.max(a, b);
    } else if (daySingle) {
      maxDays = toDays(parseInt(daySingle[1], 10), daySingle[2]);
    } else if (idx === 0) {
      maxDays = 60;
    }

    const isPaid = /\bpaid\b/.test(lower);
    const isFree = /\bfree\b/.test(lower) || !isPaid;

    const ordinalMatch = clause.match(/\b(\d+(?:st|nd|rd|th)?)\b/i);
    const ord = ordinalMatch ? ordinalMatch[1] : String(stages.length + 1);
    const label = isPaid
      ? `Paid Service ${stages.filter((s) => !s.isFree).length + 1}`
      : `${ord}${/^\d+$/.test(ord) ? (ord === '1' ? 'st' : ord === '2' ? 'nd' : ord === '3' ? 'rd' : 'th') : ''} Free Service`;

    stages.push({
      id: makeStageId(idx),
      label,
      isFree,
      minKm,
      maxKm,
      minDays,
      maxDays,
      fromPurchaseDate: isFree,
    });
  });

  return stages;
}
