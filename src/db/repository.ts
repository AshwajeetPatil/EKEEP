// src/db/repository.ts
import { getDatabase } from './database';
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
  ShoppingExtraItem,
  SpareCylinderState,
  StockState,
  VehicleItem,
  VehicleServiceStage,
  VehicleType,
} from '../types';
import { getTodayDateString, addDaysToDate, getNextAnnualDate, formatHumanDate } from '../utils/dateUtils';
import { computeVehicleNextTargetDate } from '../utils/vehicleUtils';
import { inferHouseholdGroup, isSafeHttpUrl } from '../utils/presets';

const VALID_CATEGORIES: Set<string> = new Set<ItemCategory>([
  'pantry',
  'household',
  'vehicle',
  'celebration',
  'appointment',
  'subscription',
  'general',
]);

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function parseServiceHistory(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const trimmed = String(raw).trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    const parsed = safeParseJson<unknown>(trimmed, []);
    if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
  }
  return trimmed.split('|').filter(Boolean);
}

function sanitizeHistoryNote(note?: string): string | undefined {
  const clean = note?.trim();
  return clean ? clean.replace(/\|/g, '/') : undefined;
}

// Helper: Convert raw SQLite database row into our typed EKeepItem object
function mapRowToItem(row: any): EKeepItem {
  const rawOffsets = safeParseJson<unknown>(row.reminder_offsets, [1]);
  const reminderOffsets = Array.isArray(rawOffsets)
    ? rawOffsets.map(Number).filter((n) => Number.isFinite(n))
    : [1];
  const rawNotifIds = safeParseJson<unknown>(row.notification_ids, undefined);
  const notificationIds = Array.isArray(rawNotifIds)
    ? rawNotifIds.filter((x): x is string => typeof x === 'string')
    : undefined;

  const base = {
    id: row.id,
    title: row.title,
    category: row.category as ItemCategory,
    targetDate: row.target_date,
    reminderOffsets,
    notes: row.notes || undefined,
    notificationIds,
    createdAt: row.created_at,
  };

  switch (row.category) {
    case 'celebration':
      return {
        ...base,
        category: 'celebration',
        celebrationType: row.celebration_type || 'birthday',
        originalYear: row.original_year || undefined,
      };

    case 'household':
      return {
        ...base,
        category: 'household',
        cycleDays: row.cycle_days || 90,
        windowMaxDays: row.window_max_days || undefined,
        householdGroup: (row.household_group as HouseholdGroup) || inferHouseholdGroup(row.title || ''),
        lastServicedDate: row.last_serviced_date || undefined,
        serviceHistory: parseServiceHistory(row.service_history),
      };

    case 'vehicle': {
      const rawStages = safeParseJson<unknown>(row.service_stages, []);
      const parsedStages = Array.isArray(rawStages) ? (rawStages as VehicleServiceStage[]) : [];
      return {
        ...base,
        category: 'vehicle',
        vehicleType: (row.vehicle_type as VehicleType) || 'scooter',
        purchaseDate: row.purchase_date || row.created_at?.slice(0, 10) || getTodayDateString(),
        odometerKm: typeof row.odometer_km === 'number' ? row.odometer_km : undefined,
        lastServiceDate: row.last_serviced_date || undefined,
        serviceStages: parsedStages,
        airCheckCycleDays: row.air_check_cycle_days || undefined,
        airCheckNextDate: row.air_check_next_date || undefined,
        pucDueDate: row.puc_due_date || undefined,
        insuranceDueDate: row.insurance_due_date || undefined,
        serviceHistory: parseServiceHistory(row.service_history),
      };
    }

    case 'pantry': {
      const cylinderCount: 1 | 2 = row.cylinder_count === 1 ? 1 : 2;
      const spareState: SpareCylinderState =
        row.spare_state === 'empty' || row.spare_state === 'booked' || row.spare_state === 'full'
          ? row.spare_state
          : row.has_backup
          ? 'full'
          : 'full';
      return {
        ...base,
        category: 'pantry',
        isLpgCylinder: Boolean(row.is_lpg),
        installedDate: row.installed_date || undefined,
        expectedBurnDays: row.expected_burn_days || (row.is_lpg ? 45 : 30),
        hasBackup: cylinderCount === 2 && spareState === 'full',
        cylinderCount,
        spareState,
        spareBookedDate: row.spare_booked_date || undefined,
        trackExpiry: Boolean(row.track_expiry),
        pantryGroup: (row.pantry_group as PantryGroup) || 'Other',
        quantity: row.quantity || undefined,
        needsRestock: Boolean(row.needs_restock),
        stockState: (row.stock_state as StockState) || (row.needs_restock ? 'restock' : 'fresh'),
        lastCycleDays: row.last_cycle_days || undefined,
      };
    }

    case 'subscription':
      return {
        ...base,
        category: 'subscription',
        isTrial: Boolean(row.is_trial),
        autoRenew: row.auto_renew === 0 ? false : true,
        noBillingDate: Boolean(row.no_billing_date),
        cost: row.cost || 0,
        currency: (row.currency as CurrencyCode) || 'INR',
        billingCycle: (row.billing_cycle as BillingCycle) || 'monthly',
        paymentMethod: row.payment_method || undefined,
        cancelUrl: row.cancel_url || undefined,
      };

    case 'appointment':
      return {
        ...base,
        category: 'appointment',
        time: row.appointment_time || '09:00',
        location: row.location || undefined,
      };

    case 'general':
      return {
        ...base,
        category: 'general',
      };

    default:
      return base as EKeepItem;
  }
}

/**
 * Insert a brand new reminder item into SQLite
 */
export async function insertItem(item: EKeepItem): Promise<void> {
  const db = await getDatabase();

  const celebrationType = item.category === 'celebration' ? item.celebrationType : null;
  const originalYear = item.category === 'celebration' ? item.originalYear ?? null : null;
  const cycleDays = item.category === 'household' ? item.cycleDays : null;
  const windowMaxDays = item.category === 'household' ? item.windowMaxDays ?? null : null;
  const householdGroup =
    item.category === 'household' ? item.householdGroup ?? inferHouseholdGroup(item.title) : null;
  const lastServiced =
    item.category === 'household'
      ? item.lastServicedDate ?? null
      : item.category === 'vehicle'
      ? item.lastServiceDate ?? null
      : null;
  const history =
    item.category === 'household' || item.category === 'vehicle'
      ? JSON.stringify(item.serviceHistory || [])
      : null;
  const vehicleType = item.category === 'vehicle' ? item.vehicleType : null;
  const purchaseDate = item.category === 'vehicle' ? item.purchaseDate : null;
  const odometerKm = item.category === 'vehicle' ? item.odometerKm ?? null : null;
  const serviceStages =
    item.category === 'vehicle' ? JSON.stringify(item.serviceStages || []) : null;
  const airCheckCycleDays = item.category === 'vehicle' ? item.airCheckCycleDays ?? null : null;
  const airCheckNextDate = item.category === 'vehicle' ? item.airCheckNextDate ?? null : null;
  const pucDueDate = item.category === 'vehicle' ? item.pucDueDate ?? null : null;
  const insuranceDueDate = item.category === 'vehicle' ? item.insuranceDueDate ?? null : null;
  const isLpg = item.category === 'pantry' && item.isLpgCylinder ? 1 : 0;
  const installedDate = item.category === 'pantry' ? item.installedDate ?? null : null;
  const burnDays = item.category === 'pantry' ? item.expectedBurnDays ?? (isLpg ? 45 : 30) : null;
  const cylinderCount = item.category === 'pantry' ? item.cylinderCount ?? 2 : 2;
  const spareState = item.category === 'pantry' ? item.spareState ?? 'full' : 'full';
  const spareBookedDate = item.category === 'pantry' ? item.spareBookedDate ?? null : null;
  const trackExpiry = item.category === 'pantry' && item.trackExpiry ? 1 : 0;
  const hasBackup =
    item.category === 'pantry' && (item.hasBackup || (cylinderCount === 2 && spareState === 'full'))
      ? 1
      : 0;
  const pantryGroup = item.category === 'pantry' ? item.pantryGroup ?? 'Other' : null;
  const quantity = item.category === 'pantry' ? item.quantity ?? null : null;
  const needsRestock = item.category === 'pantry' && item.needsRestock ? 1 : 0;
  const stockState = item.category === 'pantry' ? item.stockState ?? 'fresh' : null;
  const lastCycleDays = item.category === 'pantry' ? item.lastCycleDays ?? null : null;
  const isTrial = item.category === 'subscription' && item.isTrial ? 1 : 0;
  const autoRenew =
    item.category === 'subscription' && item.autoRenew === false ? 0 : 1;
  const noBillingDate =
    item.category === 'subscription' && item.noBillingDate ? 1 : 0;
  const cost = item.category === 'subscription' ? item.cost : 0;
  const currency = item.category === 'subscription' ? item.currency || 'INR' : 'INR';
  const billingCycle = item.category === 'subscription' ? item.billingCycle || 'monthly' : 'monthly';
  const paymentMethod = item.category === 'subscription' ? item.paymentMethod ?? null : null;
  const cancelUrl = item.category === 'subscription' ? item.cancelUrl ?? null : null;
  const appointmentTime = item.category === 'appointment' ? item.time : null;
  const location = item.category === 'appointment' ? item.location ?? null : null;
  const notificationIds = item.notificationIds ? JSON.stringify(item.notificationIds) : null;
  const reminderOffsetsJson = JSON.stringify(
    Array.isArray(item.reminderOffsets) ? item.reminderOffsets : [1]
  );
  const createdAtIso = item.createdAt || new Date().toISOString();

  await db.runAsync(
    `INSERT INTO ekeep_items (
      id, title, category, target_date, reminder_offsets, notes,
      celebration_type, original_year,
      cycle_days, window_max_days, household_group, last_serviced_date, service_history,
      vehicle_type, purchase_date, odometer_km, service_stages, air_check_cycle_days, air_check_next_date, puc_due_date, insurance_due_date,
      is_lpg, installed_date, expected_burn_days, has_backup, cylinder_count, spare_state, spare_booked_date, track_expiry, pantry_group, quantity, needs_restock, stock_state, last_cycle_days,
      is_trial, auto_renew, no_billing_date, cost, currency, billing_cycle, payment_method, cancel_url,
      appointment_time, location, notification_ids, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      item.id,
      item.title,
      item.category,
      item.targetDate,
      reminderOffsetsJson,
      item.notes || null,
      celebrationType,
      originalYear,
      cycleDays,
      windowMaxDays,
      householdGroup,
      lastServiced,
      history,
      vehicleType,
      purchaseDate,
      odometerKm,
      serviceStages,
      airCheckCycleDays,
      airCheckNextDate,
      pucDueDate,
      insuranceDueDate,
      isLpg,
      installedDate,
      burnDays,
      hasBackup,
      cylinderCount,
      spareState,
      spareBookedDate,
      trackExpiry,
      pantryGroup,
      quantity,
      needsRestock,
      stockState,
      lastCycleDays,
      isTrial,
      autoRenew,
      noBillingDate,
      cost,
      currency,
      billingCycle,
      paymentMethod,
      cancelUrl,
      appointmentTime,
      location,
      notificationIds,
      createdAtIso,
    ]
  );
}

/**
 * Fetch all unarchived items for the Home Timeline, sorted chronologically
 */
export async function getTimelineItems(): Promise<EKeepItem[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync(
    `SELECT * FROM ekeep_items WHERE is_archived = 0 ORDER BY target_date ASC;`
  );
  return rows.map(mapRowToItem);
}

/**
 * Fetch items belonging to a specific tab/category
 */
export async function getItemsByCategory(category: ItemCategory): Promise<EKeepItem[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync(
    `SELECT * FROM ekeep_items WHERE category = ? AND is_archived = 0 ORDER BY target_date ASC;`,
    [category]
  );
  return rows.map(mapRowToItem);
}

/**
 * Reset a cycle when an item is completed:
 * - Household filter / maintenance: advances target_date by cycle_days, logs today to service history.
 * - LPG Cylinder: advances target_date by burn days, logs today as new installation date.
 * - Celebrations: advances target_date to next year's date.
 */
export async function markCycleCompleted(id: string, note?: string): Promise<void> {
  const db = await getDatabase();
  const row: any = await db.getFirstAsync(`SELECT * FROM ekeep_items WHERE id = ?;`, [id]);
  if (!row) return;

  const today = getTodayDateString();

  if (row.category === 'household') {
    const cycle = row.cycle_days || 90;
    const nextDate = addDaysToDate(today, cycle);
    const existingHistory = parseServiceHistory(row.service_history);
    const cleanNote = sanitizeHistoryNote(note);
    const logEntry = cleanNote ? `${today} · ${cleanNote}` : today;
    const updatedHistory = JSON.stringify([logEntry, ...existingHistory].slice(0, 30));

    await db.runAsync(
      `UPDATE ekeep_items 
       SET target_date = ?, last_serviced_date = ?, service_history = ? 
       WHERE id = ?;`,
      [nextDate, today, updatedHistory, id]
    );
  } else if (row.category === 'vehicle') {
    await completeVehicleStage(id, undefined, note);
  } else if (row.category === 'pantry' && row.is_lpg) {
    const burn = row.expected_burn_days || 45;
    const nextDate = addDaysToDate(today, burn);
    const isTwoCyl = row.cylinder_count !== 1;
    const prevSpare = row.spare_state;
    const nextSpareState: SpareCylinderState =
      isTwoCyl && (prevSpare === 'full' || !prevSpare)
        ? 'empty'
        : prevSpare === 'booked' || prevSpare === 'empty'
        ? prevSpare
        : 'full';
    const nextBookedDate = nextSpareState === 'booked' ? row.spare_booked_date ?? null : null;

    await db.runAsync(
      `UPDATE ekeep_items 
       SET target_date = ?, installed_date = ?, spare_state = ?, spare_booked_date = ?, has_backup = 0 
       WHERE id = ?;`,
      [nextDate, today, nextSpareState, nextBookedDate, id]
    );
  } else if (row.category === 'celebration') {
    const nextAnnual = getNextAnnualDate(row.target_date);
    await db.runAsync(
      `UPDATE ekeep_items SET target_date = ? WHERE id = ?;`,
      [nextAnnual, id]
    );
  } else if (row.category === 'subscription') {
    await markSubscriptionRenewed(id);
  } else {
    // One-time events or completed appointments get archived
    await db.runAsync(`UPDATE ekeep_items SET is_archived = 1 WHERE id = ?;`, [id]);
  }
}

/**
 * Advance a recurring subscription's next billing date when marked Paid / Renewed.
 * Non-renewing passes without auto-renew are archived cleanly.
 */
export async function markSubscriptionRenewed(id: string): Promise<void> {
  const db = await getDatabase();
  const row: any = await db.getFirstAsync(`SELECT * FROM ekeep_items WHERE id = ?;`, [id]);
  if (!row || row.category !== 'subscription') return;

  if (row.auto_renew === 0 || row.no_billing_date) {
    await db.runAsync(`UPDATE ekeep_items SET is_archived = 1 WHERE id = ?;`, [id]);
    return;
  }

  const cycleDays =
    row.billing_cycle === 'yearly' ? 365 : row.billing_cycle === 'quarterly' ? 90 : 30;
  const today = getTodayDateString();
  const baseDate = row.target_date && row.target_date >= today ? row.target_date : today;
  const nextBillingDate = addDaysToDate(baseDate, cycleDays);
  await db.runAsync(
    `UPDATE ekeep_items SET target_date = ?, is_trial = 0 WHERE id = ?;`,
    [nextBillingDate, id]
  );
}

/**
 * Convert a free-trial subscription into a recurring paid subscription
 */
export async function convertTrialToRecurring(id: string): Promise<void> {
  const db = await getDatabase();
  const row: any = await db.getFirstAsync(`SELECT * FROM ekeep_items WHERE id = ?;`, [id]);
  if (!row || row.category !== 'subscription') return;

  const cycleDays =
    row.billing_cycle === 'yearly' ? 365 : row.billing_cycle === 'quarterly' ? 90 : 30;
  const today = getTodayDateString();
  const baseDate = row.target_date && row.target_date >= today ? row.target_date : today;
  const nextMonthDate = addDaysToDate(baseDate, cycleDays);
  await db.runAsync(
    `UPDATE ekeep_items SET is_trial = 0, target_date = ? WHERE id = ?;`,
    [nextMonthDate, id]
  );
}

/**
 * Soft delete an item (keeps history safely intact)
 */
export async function archiveItem(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`UPDATE ekeep_items SET is_archived = 1 WHERE id = ?;`, [id]);
}

/**
 * Dump all database items for the Settings JSON backup feature
 */
export async function exportAllDataAsJSON(): Promise<string> {
  const db = await getDatabase();
  const [rows, routineRows, presetRows, extraRows] = await Promise.all([
    db.getAllAsync(`SELECT * FROM ekeep_items;`),
    db.getAllAsync(`SELECT * FROM routine_items ORDER BY routine_time ASC;`),
    db.getAllAsync(`SELECT id, name, group_name FROM pantry_presets ORDER BY group_name ASC, name ASC;`),
    db.getAllAsync(`SELECT id, title, quantity, created_at FROM shopping_extras ORDER BY created_at DESC;`),
  ]);
  return JSON.stringify(
    {
      app: 'EKEEP',
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      totalRecords: rows.length,
      data: rows.map(mapRowToItem),
      routines: routineRows.map((r: any) => ({
        id: r.id,
        title: r.title,
        time: r.routine_time,
        lastCompletedDate: r.last_completed_date || undefined,
        notificationId: r.notification_id || undefined,
        createdAt: r.created_at,
      })),
      pantryPresets: presetRows.map((r: any) => ({
        id: r.id,
        name: r.name,
        group: r.group_name,
      })),
      shoppingExtras: extraRows.map((r: any) => ({
        id: r.id,
        title: r.title,
        quantity: r.quantity || undefined,
        createdAt: r.created_at,
      })),
    },
    null,
    2
  );
}

/**
 * Update an existing item in SQLite
 */
export async function updateItem(item: EKeepItem): Promise<void> {
  const db = await getDatabase();
  const celebrationType = item.category === 'celebration' ? item.celebrationType : null;
  const originalYear = item.category === 'celebration' ? item.originalYear ?? null : null;
  const cycleDays = item.category === 'household' ? item.cycleDays : null;
  const windowMaxDays = item.category === 'household' ? item.windowMaxDays ?? null : null;
  const householdGroup =
    item.category === 'household' ? item.householdGroup ?? inferHouseholdGroup(item.title) : null;
  const lastServiced =
    item.category === 'household'
      ? item.lastServicedDate ?? null
      : item.category === 'vehicle'
      ? item.lastServiceDate ?? null
      : null;
  const history =
    item.category === 'household' || item.category === 'vehicle'
      ? JSON.stringify(item.serviceHistory || [])
      : null;
  const vehicleType = item.category === 'vehicle' ? item.vehicleType : null;
  const purchaseDate = item.category === 'vehicle' ? item.purchaseDate : null;
  const odometerKm = item.category === 'vehicle' ? item.odometerKm ?? null : null;
  const serviceStages =
    item.category === 'vehicle' ? JSON.stringify(item.serviceStages || []) : null;
  const airCheckCycleDays = item.category === 'vehicle' ? item.airCheckCycleDays ?? null : null;
  const airCheckNextDate = item.category === 'vehicle' ? item.airCheckNextDate ?? null : null;
  const pucDueDate = item.category === 'vehicle' ? item.pucDueDate ?? null : null;
  const insuranceDueDate = item.category === 'vehicle' ? item.insuranceDueDate ?? null : null;
  const isLpg = item.category === 'pantry' && item.isLpgCylinder ? 1 : 0;
  const burnDays = item.category === 'pantry' ? item.expectedBurnDays ?? (isLpg ? 45 : 30) : null;
  const cylinderCount = item.category === 'pantry' ? item.cylinderCount ?? 2 : 2;
  const spareState = item.category === 'pantry' ? item.spareState ?? 'full' : 'full';
  const spareBookedDate = item.category === 'pantry' ? item.spareBookedDate ?? null : null;
  const trackExpiry = item.category === 'pantry' && item.trackExpiry ? 1 : 0;
  const hasBackup =
    item.category === 'pantry' && (item.hasBackup || (cylinderCount === 2 && spareState === 'full'))
      ? 1
      : 0;
  const pantryGroup = item.category === 'pantry' ? item.pantryGroup ?? 'Other' : null;
  const quantity = item.category === 'pantry' ? item.quantity ?? null : null;
  const isTrial = item.category === 'subscription' && item.isTrial ? 1 : 0;
  const autoRenew =
    item.category === 'subscription' && item.autoRenew === false ? 0 : 1;
  const noBillingDate =
    item.category === 'subscription' && item.noBillingDate ? 1 : 0;
  const cost = item.category === 'subscription' ? item.cost : 0;
  const currency = item.category === 'subscription' ? item.currency || 'INR' : 'INR';
  const billingCycle = item.category === 'subscription' ? item.billingCycle || 'monthly' : 'monthly';
  const paymentMethod = item.category === 'subscription' ? item.paymentMethod ?? null : null;
  const cancelUrl = item.category === 'subscription' ? item.cancelUrl ?? null : null;
  const appointmentTime = item.category === 'appointment' ? item.time : null;
  const location = item.category === 'appointment' ? item.location ?? null : null;
  const notificationIds = item.notificationIds ? JSON.stringify(item.notificationIds) : null;
  const reminderOffsetsJson = JSON.stringify(
    Array.isArray(item.reminderOffsets) ? item.reminderOffsets : [1]
  );

  await db.runAsync(
    `UPDATE ekeep_items SET
      title = ?, category = ?, target_date = ?, reminder_offsets = ?, notes = ?,
      celebration_type = ?, original_year = ?,
      cycle_days = ?, window_max_days = ?, household_group = ?, last_serviced_date = ?, service_history = ?,
      vehicle_type = ?, purchase_date = ?, odometer_km = ?, service_stages = ?, air_check_cycle_days = ?, air_check_next_date = ?, puc_due_date = ?, insurance_due_date = ?,
      is_lpg = ?, expected_burn_days = ?, has_backup = ?, cylinder_count = ?, spare_state = ?, spare_booked_date = ?, track_expiry = ?, pantry_group = ?, quantity = ?,
      is_trial = ?, auto_renew = ?, no_billing_date = ?, cost = ?, currency = ?, billing_cycle = ?, payment_method = ?,
      cancel_url = CASE WHEN ? = 'subscription' THEN COALESCE(?, cancel_url) ELSE NULL END,
      appointment_time = ?, location = ?, notification_ids = ?
     WHERE id = ?;`,
    [
      item.title,
      item.category,
      item.targetDate,
      reminderOffsetsJson,
      item.notes || null,
      celebrationType,
      originalYear,
      cycleDays,
      windowMaxDays,
      householdGroup,
      lastServiced,
      history,
      vehicleType,
      purchaseDate,
      odometerKm,
      serviceStages,
      airCheckCycleDays,
      airCheckNextDate,
      pucDueDate,
      insuranceDueDate,
      isLpg,
      burnDays,
      hasBackup,
      cylinderCount,
      spareState,
      spareBookedDate,
      trackExpiry,
      pantryGroup,
      quantity,
      isTrial,
      autoRenew,
      noBillingDate,
      cost,
      currency,
      billingCycle,
      paymentMethod,
      item.category,
      cancelUrl,
      appointmentTime,
      location,
      notificationIds,
      item.id,
    ]
  );
}

/**
 * Import items from an EKEEP JSON backup snapshot (backward-compatible with older v1 arrays/objects)
 */
export async function importDataFromJSON(jsonText: string): Promise<number> {
  const parsed = JSON.parse(jsonText);
  const list: any[] = Array.isArray(parsed) ? parsed : parsed?.data;
  if (!Array.isArray(list)) {
    throw new Error('Invalid EKEEP backup JSON format.');
  }
  const db = await getDatabase();
  const nowIso = new Date().toISOString();
  let imported = 0;

  await db.withTransactionAsync(async () => {
    for (const raw of list) {
      if (!raw || typeof raw !== 'object') continue;
      if (!raw.id || !raw.title || typeof raw.targetDate !== 'string') continue;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(raw.targetDate.trim())) continue;
      if (typeof raw.category !== 'string' || !VALID_CATEGORIES.has(raw.category)) continue;

      const sanitizedCancelUrl =
        raw.category === 'subscription' && isSafeHttpUrl(raw.cancelUrl)
          ? raw.cancelUrl.trim()
          : undefined;

      const normalized: EKeepItem = {
        ...raw,
        id: String(raw.id),
        title: String(raw.title),
        targetDate: raw.targetDate.trim(),
        cancelUrl: sanitizedCancelUrl,
        reminderOffsets: Array.isArray(raw.reminderOffsets)
          ? raw.reminderOffsets.map(Number).filter((n: number) => Number.isFinite(n))
          : [1],
        serviceHistory: Array.isArray(raw.serviceHistory) ? raw.serviceHistory.map(String) : [],
        serviceStages: Array.isArray(raw.serviceStages) ? raw.serviceStages : [],
        createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : nowIso,
      };

      const exists: any = await db.getFirstAsync(`SELECT id FROM ekeep_items WHERE id = ?;`, [
        normalized.id,
      ]);
      if (exists) {
        await updateItem(normalized);
      } else {
        await insertItem(normalized);
      }
      imported += 1;
    }

    if (!Array.isArray(parsed) && Array.isArray(parsed?.routines)) {
      for (const r of parsed.routines) {
        if (!r?.id || !r?.title || !r?.time) continue;
        await db.runAsync(
          `INSERT OR REPLACE INTO routine_items (id, title, routine_time, last_completed_date, notification_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?);`,
          [
            String(r.id),
            String(r.title),
            String(r.time),
            r.lastCompletedDate || null,
            r.notificationId || null,
            r.createdAt || nowIso,
          ]
        );
      }
    }

    if (!Array.isArray(parsed) && Array.isArray(parsed?.pantryPresets)) {
      for (const p of parsed.pantryPresets) {
        if (!p?.id || !p?.name || !p?.group) continue;
        await db.runAsync(
          `INSERT OR IGNORE INTO pantry_presets (id, name, group_name) VALUES (?, ?, ?);`,
          [String(p.id), String(p.name), String(p.group)]
        );
      }
    }

    if (!Array.isArray(parsed) && Array.isArray(parsed?.shoppingExtras)) {
      for (const s of parsed.shoppingExtras) {
        if (!s?.id || !s?.title) continue;
        await db.runAsync(
          `INSERT OR IGNORE INTO shopping_extras (id, title, quantity, created_at) VALUES (?, ?, ?, ?);`,
          [String(s.id), String(s.title), s.quantity || null, s.createdAt || nowIso]
        );
      }
    }
  });
  return imported;
}

/**
 * Extend/snooze an item's target_date by N days (e.g. LPG cylinder not empty yet)
 */
export async function extendTargetDate(id: string, extraDays: number): Promise<void> {
  const db = await getDatabase();
  const row: any = await db.getFirstAsync(`SELECT target_date FROM ekeep_items WHERE id = ?;`, [id]);
  if (!row) return;
  const baseDate = row.target_date || getTodayDateString();
  const newDate = addDaysToDate(baseDate, extraDays);
  await db.runAsync(`UPDATE ekeep_items SET target_date = ? WHERE id = ?;`, [newDate, id]);
}

/**
 * Update 3-state stock pill (fresh -> low -> restock) and sync needs_restock
 */
export async function updatePantryStockState(id: string, stockState: StockState): Promise<void> {
  const db = await getDatabase();
  const needsRestock = stockState === 'low' || stockState === 'restock' ? 1 : 0;
  await db.runAsync(`UPDATE ekeep_items SET stock_state = ?, needs_restock = ? WHERE id = ?;`, [
    stockState,
    needsRestock,
    id,
  ]);
}

export async function updatePantryQuantity(id: string, quantity: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`UPDATE ekeep_items SET quantity = ? WHERE id = ?;`, [quantity, id]);
}

export async function markPantryItemsLow(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDatabase();
  const placeholders = ids.map(() => '?').join(', ');
  await db.runAsync(
    `UPDATE ekeep_items SET stock_state = 'low', needs_restock = 1 WHERE id IN (${placeholders});`,
    ids
  );
}

function computeBoughtFreshValues(row: any, today: string) {
  let learnedDays: number | null = row.last_cycle_days || null;

  if (row.installed_date) {
    const [sy, sm, sd] = String(row.installed_date).split('-').map(Number);
    const [ey, em, ed] = today.split('-').map(Number);
    if (sy && ey) {
      const start = new Date(sy, sm - 1, sd, 12, 0, 0).getTime();
      const end = new Date(ey, em - 1, ed, 12, 0, 0).getTime();
      const diff = Math.round((end - start) / (1000 * 60 * 60 * 24));
      if (diff >= 3) learnedDays = diff;
    }
  }

  const nextDays = learnedDays || row.expected_burn_days || 30;
  const nextDate = addDaysToDate(today, nextDays);
  return { nextDate, nextDays, learnedDays };
}

/**
 * Mark a pantry supply as Bought Fresh: learns how many days the last cycle took,
 * resets stock_state = 'fresh', and sets next target_date.
 */
export async function markPantryBoughtFresh(id: string): Promise<void> {
  const db = await getDatabase();
  const row: any = await db.getFirstAsync(`SELECT * FROM ekeep_items WHERE id = ?;`, [id]);
  if (!row) return;

  const today = getTodayDateString();
  const { nextDate, nextDays, learnedDays } = computeBoughtFreshValues(row, today);
  await db.runAsync(
    `UPDATE ekeep_items 
     SET target_date = ?, installed_date = ?, expected_burn_days = ?, last_cycle_days = ?, needs_restock = 0, stock_state = 'fresh'
     WHERE id = ?;`,
    [nextDate, today, nextDays, learnedDays, id]
  );
}

/**
 * Lookup the last remembered cycle days for a pantry item name
 */
export async function getLastCycleForPantryTitle(title: string): Promise<number | null> {
  const db = await getDatabase();
  const row: any = await db.getFirstAsync(
    `SELECT last_cycle_days, expected_burn_days FROM ekeep_items WHERE category = 'pantry' AND LOWER(title) = LOWER(?) ORDER BY created_at DESC LIMIT 1;`,
    [title.trim()]
  );
  if (!row) return null;
  return row.last_cycle_days || row.expected_burn_days || null;
}

const DEFAULT_INDIAN_STAPLES: { name: string; group: PantryGroup }[] = [
  { name: 'Rice', group: 'Grains & Pulses' },
  { name: 'Atta (Whole Wheat)', group: 'Grains & Pulses' },
  { name: 'Basmati Rice', group: 'Grains & Pulses' },
  { name: 'Toor Dal', group: 'Grains & Pulses' },
  { name: 'Moong Dal', group: 'Grains & Pulses' },
  { name: 'Chana Dal', group: 'Grains & Pulses' },
  { name: 'Urad Dal', group: 'Grains & Pulses' },
  { name: 'Masoor Dal', group: 'Grains & Pulses' },
  { name: 'Rajma', group: 'Grains & Pulses' },
  { name: 'Chole (Kabuli Chana)', group: 'Grains & Pulses' },
  { name: 'Poha', group: 'Grains & Pulses' },
  { name: 'Suji / Rava', group: 'Grains & Pulses' },
  { name: 'Besan', group: 'Grains & Pulses' },
  { name: 'Oats', group: 'Grains & Pulses' },
  { name: 'Cooking Oil', group: 'Oils & Spices' },
  { name: 'Mustard Oil', group: 'Oils & Spices' },
  { name: 'Desi Ghee', group: 'Oils & Spices' },
  { name: 'Salt', group: 'Oils & Spices' },
  { name: 'Turmeric (Haldi)', group: 'Oils & Spices' },
  { name: 'Red Chilli Powder', group: 'Oils & Spices' },
  { name: 'Coriander Powder', group: 'Oils & Spices' },
  { name: 'Jeera (Cumin)', group: 'Oils & Spices' },
  { name: 'Garam Masala', group: 'Oils & Spices' },
  { name: 'Milk', group: 'Dairy & Beverages' },
  { name: 'Curd / Dahi', group: 'Dairy & Beverages' },
  { name: 'Paneer', group: 'Dairy & Beverages' },
  { name: 'Butter', group: 'Dairy & Beverages' },
  { name: 'Tea Leaves (Chai)', group: 'Dairy & Beverages' },
  { name: 'Filter / Roast Coffee', group: 'Dairy & Beverages' },
  { name: 'Sugar', group: 'Dairy & Beverages' },
  { name: 'Jaggery', group: 'Dairy & Beverages' },
  { name: 'Honey', group: 'Dairy & Beverages' },
  { name: 'Dry Fruits / Almonds', group: 'Snacks & Packaged' },
  { name: 'Bread / Biscuits', group: 'Snacks & Packaged' },
  { name: 'Noodles / Pasta', group: 'Snacks & Packaged' },
  { name: 'Maggi / Snacks', group: 'Snacks & Packaged' },
];

export async function getPantryPresets(): Promise<PantryPreset[]> {
  const db = await getDatabase();
  const rows: any[] = await db.getAllAsync(
    `SELECT id, name, group_name FROM pantry_presets ORDER BY group_name ASC, name ASC;`
  );
  if (rows.length === 0) {
    const placeholders = DEFAULT_INDIAN_STAPLES.map(() => '(?, ?, ?)').join(', ');
    const params: string[] = [];
    for (let i = 0; i < DEFAULT_INDIAN_STAPLES.length; i++) {
      params.push(`preset_${i}`, DEFAULT_INDIAN_STAPLES[i].name, DEFAULT_INDIAN_STAPLES[i].group);
    }
    await db.runAsync(
      `INSERT OR IGNORE INTO pantry_presets (id, name, group_name) VALUES ${placeholders};`,
      params
    );
    const seeded: any[] = await db.getAllAsync(
      `SELECT id, name, group_name FROM pantry_presets ORDER BY group_name ASC, name ASC;`
    );
    return seeded.map((r) => ({ id: r.id, name: r.name, group: r.group_name as PantryGroup }));
  }
  return rows.map((r) => ({ id: r.id, name: r.name, group: r.group_name as PantryGroup }));
}

export async function addPantryPreset(name: string, group: PantryGroup): Promise<PantryPreset> {
  const db = await getDatabase();
  const id = `preset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  await db.runAsync(
    `INSERT INTO pantry_presets (id, name, group_name) VALUES (?, ?, ?);`,
    [id, name.trim(), group]
  );
  return { id, name: name.trim(), group };
}

export async function deletePantryPreset(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`DELETE FROM pantry_presets WHERE id = ?;`, [id]);
}

export async function clearAllItems(): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(`DELETE FROM ekeep_items;`);
    await db.runAsync(`DELETE FROM routine_items;`);
    await db.runAsync(`DELETE FROM shopping_extras;`);
  });
}

// --- Standalone One-Time Shopping List Items ---
export async function getShoppingExtras(): Promise<ShoppingExtraItem[]> {
  const db = await getDatabase();
  const rows: any[] = await db.getAllAsync(
    `SELECT id, title, quantity, created_at FROM shopping_extras ORDER BY created_at DESC;`
  );
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    quantity: r.quantity || undefined,
    createdAt: r.created_at,
  }));
}

export async function addShoppingExtra(title: string, quantity?: string): Promise<ShoppingExtraItem> {
  const db = await getDatabase();
  const item: ShoppingExtraItem = {
    id: `shop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: title.trim(),
    quantity: quantity?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };
  await db.runAsync(
    `INSERT INTO shopping_extras (id, title, quantity, created_at) VALUES (?, ?, ?, ?);`,
    [item.id, item.title, item.quantity || null, item.createdAt]
  );
  return item;
}

export async function deleteShoppingExtras(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDatabase();
  const placeholders = ids.map(() => '?').join(', ');
  await db.runAsync(`DELETE FROM shopping_extras WHERE id IN (${placeholders});`, ids);
}

// --- Routine CRUD ---
export async function getRoutines(): Promise<RoutineItem[]> {
  const db = await getDatabase();
  const rows: any[] = await db.getAllAsync(
    `SELECT * FROM routine_items ORDER BY routine_time ASC;`
  );
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    time: r.routine_time,
    lastCompletedDate: r.last_completed_date || undefined,
    notificationId: r.notification_id || undefined,
    createdAt: r.created_at,
  }));
}

export async function insertRoutine(item: RoutineItem): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO routine_items (id, title, routine_time, last_completed_date, notification_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?);`,
    [
      item.id,
      item.title,
      item.time,
      item.lastCompletedDate || null,
      item.notificationId || null,
      item.createdAt,
    ]
  );
}

export async function toggleRoutineForToday(id: string, completedToday: boolean): Promise<void> {
  const db = await getDatabase();
  const val = completedToday ? getTodayDateString() : null;
  await db.runAsync(`UPDATE routine_items SET last_completed_date = ? WHERE id = ?;`, [val, id]);
}

export async function deleteRoutine(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`DELETE FROM routine_items WHERE id = ?;`, [id]);
}

export async function updateRoutineNotificationId(
  id: string,
  notificationId: string | null
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`UPDATE routine_items SET notification_id = ? WHERE id = ?;`, [
    notificationId,
    id,
  ]);
}

export async function getItemById(id: string): Promise<EKeepItem | null> {
  const db = await getDatabase();
  const row: any = await db.getFirstAsync(
    `SELECT * FROM ekeep_items WHERE id = ? AND is_archived = 0;`,
    [id]
  );
  return row ? mapRowToItem(row) : null;
}

export async function updateItemNotificationIds(id: string, ids: string[]): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`UPDATE ekeep_items SET notification_ids = ? WHERE id = ?;`, [
    JSON.stringify(ids),
    id,
  ]);
}

export async function getAppSetting(key: string): Promise<string | null> {
  const db = await getDatabase();
  const row: any = await db.getFirstAsync(`SELECT value FROM app_settings WHERE key = ?;`, [key]);
  return row ? String(row.value) : null;
}

export async function setAppSetting(key: string, value: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO app_settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
    [key, value]
  );
}

/**
 * 2-Cylinder LPG Actions:
 * - Swap Spare: connects full spare as active, moves old empty cylinder into Spare ('empty')
 * - Mark Booked: marks empty spare as booked today ('booked')
 * - Mark Delivered: delivery guy swaps empty for full ('full')
 */
export async function swapLpgSpareCylinder(id: string): Promise<void> {
  const db = await getDatabase();
  const row: any = await db.getFirstAsync(`SELECT * FROM ekeep_items WHERE id = ?;`, [id]);
  if (!row) return;

  const today = getTodayDateString();
  const burn = row.expected_burn_days || 45;
  const nextDate = addDaysToDate(today, burn);
  const cylinderCount = row.cylinder_count === 1 ? 1 : 2;
  const nextSpareState: SpareCylinderState = cylinderCount === 2 ? 'empty' : 'full';

  await db.runAsync(
    `UPDATE ekeep_items
     SET target_date = ?, installed_date = ?, spare_state = ?, spare_booked_date = NULL, has_backup = 0
     WHERE id = ?;`,
    [nextDate, today, nextSpareState, id]
  );
}

export async function markLpgSpareBooked(id: string): Promise<void> {
  const db = await getDatabase();
  const today = getTodayDateString();
  await db.runAsync(
    `UPDATE ekeep_items SET spare_state = 'booked', spare_booked_date = ?, has_backup = 0 WHERE id = ?;`,
    [today, id]
  );
}

export async function markLpgSpareDelivered(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `UPDATE ekeep_items SET spare_state = 'full', spare_booked_date = NULL, has_backup = 1 WHERE id = ?;`,
    [id]
  );
}

export async function finishShoppingItems(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDatabase();
  const today = getTodayDateString();
  const placeholders = ids.map(() => '?').join(', ');
  const rows: any[] = await db.getAllAsync(
    `SELECT * FROM ekeep_items WHERE id IN (${placeholders});`,
    ids
  );
  if (rows.length === 0) return;

  await db.withTransactionAsync(async () => {
    for (const row of rows) {
      const { nextDate, nextDays, learnedDays } = computeBoughtFreshValues(row, today);
      await db.runAsync(
        `UPDATE ekeep_items 
         SET target_date = ?, installed_date = ?, expected_burn_days = ?, last_cycle_days = ?, needs_restock = 0, stock_state = 'fresh'
         WHERE id = ?;`,
        [nextDate, today, nextDays, learnedDays, row.id]
      );
    }
  });
}

export async function findActivePantryByTitle(title: string): Promise<PantryItem | null> {
  const db = await getDatabase();
  const row: any = await db.getFirstAsync(
    `SELECT * FROM ekeep_items
     WHERE category = 'pantry' AND is_lpg = 0 AND is_archived = 0 AND LOWER(title) = LOWER(?)
     LIMIT 1;`,
    [title.trim()]
  );
  return row ? (mapRowToItem(row) as PantryItem) : null;
}

export async function upsertPantrySupplyItem(item: PantryItem): Promise<string[]> {
  const existing = await findActivePantryByTitle(item.title);
  if (!existing) {
    await insertItem(item);
    return [];
  }

  const db = await getDatabase();
  const today = getTodayDateString();
  const reminderOffsetsJson = JSON.stringify(
    Array.isArray(item.reminderOffsets) ? item.reminderOffsets : []
  );
  await db.runAsync(
    `UPDATE ekeep_items
     SET quantity = ?, pantry_group = ?, target_date = ?, installed_date = ?,
         expected_burn_days = ?, track_expiry = ?, reminder_offsets = ?, notification_ids = ?, stock_state = 'fresh', needs_restock = 0
     WHERE id = ?;`,
    [
      item.quantity ?? existing.quantity ?? null,
      item.pantryGroup ?? existing.pantryGroup ?? 'Grains & Pulses',
      item.targetDate,
      today,
      item.expectedBurnDays ?? existing.expectedBurnDays ?? 30,
      item.trackExpiry ? 1 : 0,
      reminderOffsetsJson,
      item.notificationIds ? JSON.stringify(item.notificationIds) : null,
      existing.id,
    ]
  );
  return existing.notificationIds || [];
}

/**
 * Vehicle Servicing & Maintenance Helpers
 */
export async function completeVehicleStage(
  id: string,
  odometerKm?: number,
  note?: string
): Promise<void> {
  const db = await getDatabase();
  const row: any = await db.getFirstAsync(`SELECT * FROM ekeep_items WHERE id = ?;`, [id]);
  if (!row || row.category !== 'vehicle') return;

  const vehicle = mapRowToItem(row) as VehicleItem;
  const today = getTodayDateString();
  const nextIdx = vehicle.serviceStages.findIndex((s) => !s.completedDate);
  const updatedStages = [...vehicle.serviceStages];

  let logLabel = 'Service completed';
  if (nextIdx >= 0) {
    updatedStages[nextIdx] = {
      ...updatedStages[nextIdx],
      completedDate: today,
      completedKm: odometerKm ?? vehicle.odometerKm,
    };
    logLabel = updatedStages[nextIdx].label;
  }

  const nextOdo = odometerKm ?? vehicle.odometerKm;
  const logParts = [formatHumanDate(today), logLabel];
  if (typeof nextOdo === 'number') logParts.push(`${nextOdo.toLocaleString()} km`);
  const cleanNote = sanitizeHistoryNote(note);
  if (cleanNote) logParts.push(cleanNote);
  const updatedHistory = [logParts.join(' · '), ...(vehicle.serviceHistory || [])].slice(0, 30);

  const nextTarget = computeVehicleNextTargetDate({
    purchaseDate: vehicle.purchaseDate,
    lastServiceDate: today,
    serviceStages: updatedStages,
    airCheckNextDate: vehicle.airCheckNextDate,
    pucDueDate: vehicle.pucDueDate,
    insuranceDueDate: vehicle.insuranceDueDate,
    targetDate: vehicle.targetDate,
  });

  await db.runAsync(
    `UPDATE ekeep_items
     SET service_stages = ?, last_serviced_date = ?, odometer_km = ?, service_history = ?, target_date = ?
     WHERE id = ?;`,
    [
      JSON.stringify(updatedStages),
      today,
      nextOdo ?? null,
      JSON.stringify(updatedHistory),
      nextTarget.date,
      id,
    ]
  );
}

export async function markVehicleAirChecked(id: string): Promise<void> {
  const db = await getDatabase();
  const row: any = await db.getFirstAsync(`SELECT * FROM ekeep_items WHERE id = ?;`, [id]);
  if (!row || row.category !== 'vehicle') return;

  const vehicle = mapRowToItem(row) as VehicleItem;
  const today = getTodayDateString();
  const cycle = vehicle.airCheckCycleDays || 14;
  const nextAirDate = addDaysToDate(today, cycle);
  const updatedHistory = [
    `${formatHumanDate(today)} · Tyre Air Check`,
    ...(vehicle.serviceHistory || []),
  ].slice(0, 30);

  const nextTarget = computeVehicleNextTargetDate({
    purchaseDate: vehicle.purchaseDate,
    lastServiceDate: vehicle.lastServiceDate,
    serviceStages: vehicle.serviceStages,
    airCheckNextDate: nextAirDate,
    pucDueDate: vehicle.pucDueDate,
    insuranceDueDate: vehicle.insuranceDueDate,
    targetDate: vehicle.targetDate,
  });

  await db.runAsync(
    `UPDATE ekeep_items SET air_check_next_date = ?, service_history = ?, target_date = ? WHERE id = ?;`,
    [nextAirDate, JSON.stringify(updatedHistory), nextTarget.date, id]
  );
}

export async function renewVehicleDoc(
  id: string,
  docType: 'puc' | 'insurance',
  nextDueDate: string
): Promise<void> {
  const db = await getDatabase();
  const row: any = await db.getFirstAsync(`SELECT * FROM ekeep_items WHERE id = ?;`, [id]);
  if (!row || row.category !== 'vehicle') return;

  const vehicle = mapRowToItem(row) as VehicleItem;
  const today = getTodayDateString();
  const nextPuc = docType === 'puc' ? nextDueDate : vehicle.pucDueDate;
  const nextIns = docType === 'insurance' ? nextDueDate : vehicle.insuranceDueDate;
  const docLabel = docType === 'puc' ? 'PUC Renewed' : 'Insurance Renewed';
  const updatedHistory = [
    `${formatHumanDate(today)} · ${docLabel} (until ${formatHumanDate(nextDueDate)})`,
    ...(vehicle.serviceHistory || []),
  ].slice(0, 30);

  const nextTarget = computeVehicleNextTargetDate({
    purchaseDate: vehicle.purchaseDate,
    lastServiceDate: vehicle.lastServiceDate,
    serviceStages: vehicle.serviceStages,
    airCheckNextDate: vehicle.airCheckNextDate,
    pucDueDate: nextPuc,
    insuranceDueDate: nextIns,
    targetDate: vehicle.targetDate,
  });

  await db.runAsync(
    `UPDATE ekeep_items SET puc_due_date = ?, insurance_due_date = ?, service_history = ?, target_date = ? WHERE id = ?;`,
    [nextPuc ?? null, nextIns ?? null, JSON.stringify(updatedHistory), nextTarget.date, id]
  );
}

export async function updateVehicleOdometer(id: string, odometerKm: number): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`UPDATE ekeep_items SET odometer_km = ? WHERE id = ?;`, [odometerKm, id]);
}