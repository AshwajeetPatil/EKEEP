// src/utils/notifications.ts
import {
  AndroidImportance,
  AndroidNotificationPriority,
  NotificationAction,
  SchedulableTriggerInputTypes,
  cancelAllScheduledNotificationsAsync,
  cancelScheduledNotificationAsync,
  clearLastNotificationResponseAsync,
  deleteNotificationCategoryAsync,
  dismissNotificationAsync,
  getAllScheduledNotificationsAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationCategoryAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { Platform } from 'react-native';
import { EKeepItem, ItemCategory } from '../types';
import { addDaysToDate } from './dateUtils';

export const REMINDER_CHANNEL_ID = 'ekeep-reminders-v2';
export const CONFIRMATION_CHANNEL_ID = 'ekeep_confirmations';

/**
 * Underscore-only notification category IDs.
 * expo-notifications warns not to use ':' or '-' in category identifiers.
 */
export const NOTIFICATION_CATEGORIES = {
  appointment: 'ekeep_appointment',
  subscription: 'ekeep_subscription',
  trial: 'ekeep_trial',
  pantrySupply: 'ekeep_pantry_supply',
  lpgGas: 'ekeep_lpg_gas',
  household: 'ekeep_household',
  vehicle: 'ekeep_vehicle',
  birthdayCelebration: 'ekeep_birthday_celebration',
  routine: 'ekeep_routine',
} as const;

export type NotificationCategoryId =
  (typeof NOTIFICATION_CATEGORIES)[keyof typeof NOTIFICATION_CATEGORIES];

export const VALID_NOTIFICATION_CATEGORY_IDS = new Set<string>(
  Object.values(NOTIFICATION_CATEGORIES)
);

const LEGACY_CATEGORY_IDS = ['ekeep-routine', 'ekeep-item'];

export const NOTIFICATION_ACTIONS = {
  done: 'done',
  paidRenewed: 'paid_renewed',
  keepConvert: 'keep_convert',
  restocked: 'restocked',
  addToList: 'add_to_list',
  markBooked: 'mark_booked',
  extend5d: 'extend_5d',
  markServiced: 'mark_serviced',
  markDone: 'mark_done',
  wishedDone: 'wished_done',
  snooze15m: 'snooze_15m',
  snooze30m: 'snooze_30m',
  snooze1h: 'snooze_1h',
  snooze2h: 'snooze_2h',
  snooze1d: 'snooze_1d',
  snooze3d: 'snooze_3d',
} as const;

export const SNOOZE_CONFIG: Record<string, { seconds: number; label: string }> = {
  [NOTIFICATION_ACTIONS.snooze15m]: { seconds: 15 * 60, label: '15m' },
  [NOTIFICATION_ACTIONS.snooze30m]: { seconds: 30 * 60, label: '30m' },
  [NOTIFICATION_ACTIONS.snooze1h]: { seconds: 60 * 60, label: '1h' },
  [NOTIFICATION_ACTIONS.snooze2h]: { seconds: 2 * 60 * 60, label: '2h' },
  [NOTIFICATION_ACTIONS.snooze1d]: { seconds: 24 * 60 * 60, label: '1d' },
  [NOTIFICATION_ACTIONS.snooze3d]: { seconds: 3 * 24 * 60 * 60, label: '3d' },
};

export interface NotificationCategoryDefinition {
  id: NotificationCategoryId;
  label: string;
  sampleTitle: string;
  sampleBody: string;
  dataCategory: ItemCategory | 'routine';
  subType: string;
  actions: NotificationAction[];
}

export const NOTIFICATION_CATEGORY_DEFS: NotificationCategoryDefinition[] = [
  {
    id: NOTIFICATION_CATEGORIES.appointment,
    label: 'Appointments',
    sampleTitle: 'Dentist Visit',
    sampleBody: 'Due today · 10:30 AM',
    dataCategory: 'appointment',
    subType: 'appointment',
    actions: [
      {
        identifier: NOTIFICATION_ACTIONS.done,
        buttonTitle: 'Done',
        options: { opensAppToForeground: true },
      },
      {
        identifier: NOTIFICATION_ACTIONS.snooze15m,
        buttonTitle: '+15m',
        options: { opensAppToForeground: true },
      },
      {
        identifier: NOTIFICATION_ACTIONS.snooze1h,
        buttonTitle: '+1h',
        options: { opensAppToForeground: true },
      },
    ],
  },
  {
    id: NOTIFICATION_CATEGORIES.subscription,
    label: 'Subscriptions',
    sampleTitle: 'Spotify Premium',
    sampleBody: 'Due today · Monthly renewal',
    dataCategory: 'subscription',
    subType: 'subscription',
    actions: [
      {
        identifier: NOTIFICATION_ACTIONS.paidRenewed,
        buttonTitle: 'Renewed',
        options: { opensAppToForeground: true },
      },
      {
        identifier: NOTIFICATION_ACTIONS.snooze1d,
        buttonTitle: '+1d',
        options: { opensAppToForeground: true },
      },
    ],
  },
  {
    id: NOTIFICATION_CATEGORIES.trial,
    label: 'Free Trials',
    sampleTitle: 'YouTube Premium Trial',
    sampleBody: 'Ends tomorrow · Review before debit',
    dataCategory: 'subscription',
    subType: 'trial',
    actions: [
      {
        identifier: NOTIFICATION_ACTIONS.keepConvert,
        buttonTitle: 'Convert',
        options: { opensAppToForeground: true },
      },
      {
        identifier: NOTIFICATION_ACTIONS.snooze1d,
        buttonTitle: '+1d',
        options: { opensAppToForeground: true },
      },
    ],
  },
  {
    id: NOTIFICATION_CATEGORIES.pantrySupply,
    label: 'E-Pantry Supplies',
    sampleTitle: 'Toor Dal (2 kg)',
    sampleBody: 'Running low or expiring soon',
    dataCategory: 'pantry',
    subType: 'pantry_supply',
    actions: [
      {
        identifier: NOTIFICATION_ACTIONS.restocked,
        buttonTitle: 'Restocked',
        options: { opensAppToForeground: true },
      },
      {
        identifier: NOTIFICATION_ACTIONS.addToList,
        buttonTitle: 'Add List',
        options: { opensAppToForeground: true },
      },
      {
        identifier: NOTIFICATION_ACTIONS.snooze1d,
        buttonTitle: '+1d',
        options: { opensAppToForeground: true },
      },
    ],
  },
  {
    id: NOTIFICATION_CATEGORIES.lpgGas,
    label: 'E-Pantry LPG Gas',
    sampleTitle: 'HP Gas Cylinder',
    sampleBody: 'Active cylinder nearing empty',
    dataCategory: 'pantry',
    subType: 'lpg',
    actions: [
      {
        identifier: NOTIFICATION_ACTIONS.markBooked,
        buttonTitle: 'Booked',
        options: { opensAppToForeground: true },
      },
      {
        identifier: NOTIFICATION_ACTIONS.extend5d,
        buttonTitle: '+5d',
        options: { opensAppToForeground: true },
      },
    ],
  },
  {
    id: NOTIFICATION_CATEGORIES.household,
    label: 'Household',
    sampleTitle: 'RO Sediment Filter',
    sampleBody: 'Service window due today',
    dataCategory: 'household',
    subType: 'household',
    actions: [
      {
        identifier: NOTIFICATION_ACTIONS.markServiced,
        buttonTitle: 'Serviced',
        options: { opensAppToForeground: true },
      },
      {
        identifier: NOTIFICATION_ACTIONS.snooze3d,
        buttonTitle: '+3d',
        options: { opensAppToForeground: true },
      },
    ],
  },
  {
    id: NOTIFICATION_CATEGORIES.vehicle,
    label: 'Vehicle',
    sampleTitle: 'Scooter Service',
    sampleBody: 'Scheduled service or check due',
    dataCategory: 'vehicle',
    subType: 'vehicle',
    actions: [
      {
        identifier: NOTIFICATION_ACTIONS.markDone,
        buttonTitle: 'Done',
        options: { opensAppToForeground: true },
      },
      {
        identifier: NOTIFICATION_ACTIONS.snooze3d,
        buttonTitle: '+3d',
        options: { opensAppToForeground: true },
      },
    ],
  },
  {
    id: NOTIFICATION_CATEGORIES.birthdayCelebration,
    label: 'Birthdays & Celebrations',
    sampleTitle: "Rohan's Birthday",
    sampleBody: 'Today · Wish them a great day!',
    dataCategory: 'celebration',
    subType: 'birthday',
    actions: [
      {
        identifier: NOTIFICATION_ACTIONS.wishedDone,
        buttonTitle: 'Wished',
        options: { opensAppToForeground: true },
      },
      {
        identifier: NOTIFICATION_ACTIONS.snooze2h,
        buttonTitle: '+2h',
        options: { opensAppToForeground: true },
      },
    ],
  },
  {
    id: NOTIFICATION_CATEGORIES.routine,
    label: 'Routine',
    sampleTitle: 'Drink Water',
    sampleBody: 'Time for: Drink Water',
    dataCategory: 'routine',
    subType: 'routine',
    actions: [
      {
        identifier: NOTIFICATION_ACTIONS.done,
        buttonTitle: 'Done',
        options: { opensAppToForeground: true },
      },
      {
        identifier: NOTIFICATION_ACTIONS.snooze30m,
        buttonTitle: '+30m',
        options: { opensAppToForeground: true },
      },
    ],
  },
];

export const ACTION_LABELS: Record<string, string> = NOTIFICATION_CATEGORY_DEFS.reduce(
  (acc, def) => {
    for (const action of def.actions) {
      acc[action.identifier] = action.buttonTitle;
    }
    return acc;
  },
  {} as Record<string, string>
);

export const HANDLED_ACTION_IDS = new Set<string>(Object.keys(ACTION_LABELS));

export function getNotificationCategoryDef(
  id?: string
): NotificationCategoryDefinition | undefined {
  return NOTIFICATION_CATEGORY_DEFS.find((def) => def.id === id);
}

export function resolveItemNotificationMeta(item: EKeepItem): {
  categoryIdentifier: NotificationCategoryId;
  subType: string;
} {
  switch (item.category) {
    case 'appointment':
      return {
        categoryIdentifier: NOTIFICATION_CATEGORIES.appointment,
        subType: 'appointment',
      };
    case 'subscription':
      return item.isTrial
        ? { categoryIdentifier: NOTIFICATION_CATEGORIES.trial, subType: 'trial' }
        : { categoryIdentifier: NOTIFICATION_CATEGORIES.subscription, subType: 'subscription' };
    case 'pantry':
      return item.isLpgCylinder
        ? { categoryIdentifier: NOTIFICATION_CATEGORIES.lpgGas, subType: 'lpg' }
        : { categoryIdentifier: NOTIFICATION_CATEGORIES.pantrySupply, subType: 'pantry_supply' };
    case 'household':
      return {
        categoryIdentifier: NOTIFICATION_CATEGORIES.household,
        subType: 'household',
      };
    case 'vehicle':
      return {
        categoryIdentifier: NOTIFICATION_CATEGORIES.vehicle,
        subType: 'vehicle',
      };
    case 'celebration':
      return {
        categoryIdentifier: NOTIFICATION_CATEGORIES.birthdayCelebration,
        subType: item.celebrationType || 'birthday',
      };
    case 'general':
    default:
      return {
        categoryIdentifier: NOTIFICATION_CATEGORIES.appointment,
        subType: 'general',
      };
  }
}

export function resolveCategoryIdFromData(
  data?: Record<string, any>
): NotificationCategoryId {
  const explicit = data?.categoryIdentifier;
  if (typeof explicit === 'string' && VALID_NOTIFICATION_CATEGORY_IDS.has(explicit)) {
    return explicit as NotificationCategoryId;
  }
  if (data?.kind === 'routine' || data?.category === 'routine') {
    return NOTIFICATION_CATEGORIES.routine;
  }
  if (data?.category === 'subscription') {
    return data?.subType === 'trial'
      ? NOTIFICATION_CATEGORIES.trial
      : NOTIFICATION_CATEGORIES.subscription;
  }
  if (data?.category === 'pantry') {
    return data?.subType === 'lpg'
      ? NOTIFICATION_CATEGORIES.lpgGas
      : NOTIFICATION_CATEGORIES.pantrySupply;
  }
  if (data?.category === 'household') return NOTIFICATION_CATEGORIES.household;
  if (data?.category === 'vehicle') return NOTIFICATION_CATEGORIES.vehicle;
  if (data?.category === 'celebration') return NOTIFICATION_CATEGORIES.birthdayCelebration;
  return NOTIFICATION_CATEGORIES.appointment;
}

setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

let categoriesRegistered = false;
let androidChannelConfigured = false;
let setupInFlight: Promise<void> | null = null;

export async function registerNotificationCategories(force = false): Promise<void> {
  if (categoriesRegistered && !force) return;
  try {
    await Promise.all(
      LEGACY_CATEGORY_IDS.map((legacyId) =>
        deleteNotificationCategoryAsync(legacyId).catch(() => {})
      )
    );
    await Promise.all(
      NOTIFICATION_CATEGORY_DEFS.map((def) =>
        setNotificationCategoryAsync(def.id, def.actions)
      )
    );
    categoriesRegistered = true;
  } catch {
    categoriesRegistered = false;
  }
}

export async function ensureAndroidNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android' || androidChannelConfigured) return;
  try {
    await setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
      name: 'Daily Routines & Reminders',
      importance: AndroidImportance.HIGH,
    });
    await setNotificationChannelAsync(CONFIRMATION_CHANNEL_ID, {
      name: 'Action Confirmations',
      importance: AndroidImportance.DEFAULT,
      sound: null,
      enableVibrate: false,
    });
    androidChannelConfigured = true;
  } catch {
    androidChannelConfigured = false;
  }
}

export async function initNotificationSetup(forceCategories = false): Promise<void> {
  if (setupInFlight && !forceCategories) return setupInFlight;
  const run = (async () => {
    await ensureAndroidNotificationChannel();
    await registerNotificationCategories(forceCategories);
  })();
  setupInFlight = run;
  try {
    await run;
  } finally {
    if (setupInFlight === run) {
      setupInFlight = null;
    }
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  await initNotificationSetup();

  const { status: existingStatus } = await getPermissionsAsync();
  if (existingStatus === 'granted') return true;

  const { status } = await requestPermissionsAsync();
  return status === 'granted';
}

export async function hasOutdatedScheduledNotifications(): Promise<boolean> {
  try {
    const scheduled = await getAllScheduledNotificationsAsync();
    if (scheduled.length === 0) return false;
    return scheduled.some((req) => {
      const catId = req.content?.categoryIdentifier;
      return !catId || !VALID_NOTIFICATION_CATEGORY_IDS.has(catId);
    });
  } catch {
    return false;
  }
}

export async function scheduleDailyRoutineNotification(
  title: string,
  time24: string,
  routineId?: string,
  precheckedGrant?: boolean
): Promise<string | undefined> {
  try {
    const granted =
      precheckedGrant !== undefined ? precheckedGrant : await requestNotificationPermission();
    if (!granted) return undefined;

    await initNotificationSetup();

    const [hourStr, minStr] = (time24 || '09:00').split(':');
    const parsedHour = parseInt(hourStr || '9', 10);
    const parsedMin = parseInt(minStr || '0', 10);
    const hour = Math.max(0, Math.min(23, Number.isNaN(parsedHour) ? 9 : parsedHour));
    const minute = Math.max(0, Math.min(59, Number.isNaN(parsedMin) ? 0 : parsedMin));

    const id = await scheduleNotificationAsync({
      content: {
        title: 'EKEEP Routine',
        body: `Time for: ${title}`,
        sound: true,
        priority: AndroidNotificationPriority.HIGH,
        categoryIdentifier: NOTIFICATION_CATEGORIES.routine,
        data: {
          kind: 'routine',
          routineId,
          category: 'routine',
          subType: 'routine',
          categoryIdentifier: NOTIFICATION_CATEGORIES.routine,
          title,
        },
      },
      trigger: {
        type: SchedulableTriggerInputTypes.DAILY,
        channelId: REMINDER_CHANNEL_ID,
        hour,
        minute,
        delivery: 'alarmClock',
      },
    });
    return id;
  } catch {
    return undefined;
  }
}

function buildLocalDateTrigger(dateStr: string, hour = 9, minute = 0): Date | null {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, hour, minute, 0);
}

export async function scheduleItemNotifications(
  item: EKeepItem,
  precheckedGrant?: boolean
): Promise<string[]> {
  try {
    if (item.category === 'subscription' && item.noBillingDate) return [];

    const granted =
      precheckedGrant !== undefined ? precheckedGrant : await requestNotificationPermission();
    if (!granted) return [];

    await initNotificationSetup();

    const scheduledIds: string[] = [];
    const nowMs = Date.now();
    if (Array.isArray(item.reminderOffsets) && item.reminderOffsets.length === 0) {
      return [];
    }
    const sourceOffsets =
      item.reminderOffsets && item.reminderOffsets.length > 0 ? item.reminderOffsets : [1];
    const offsets = Array.from(new Set([0, ...sourceOffsets]));
    const { categoryIdentifier, subType } = resolveItemNotificationMeta(item);

    for (const offset of offsets) {
      const fireDateStr = offset === 0 ? item.targetDate : addDaysToDate(item.targetDate, -offset);
      let hour = 9;
      let minute = 0;

      if (offset === 0 && item.category === 'appointment' && item.time) {
        const [h, m] = item.time.split(':').map(Number);
        if (!isNaN(h) && h >= 0 && h <= 23) hour = h;
        if (!isNaN(m) && m >= 0 && m <= 59) minute = m;
      }

      const fireDate = buildLocalDateTrigger(fireDateStr, hour, minute);
      if (!fireDate || fireDate.getTime() <= nowMs + 5000) continue;

      const labelPrefix =
        item.category === 'subscription' && !item.isTrial && item.autoRenew === false
          ? offset === 0
            ? 'Pass ends today'
            : offset === 1
            ? 'Pass ends tomorrow'
            : `Pass ends in ${offset} days`
          : offset === 0
          ? 'Due today'
          : offset === 1
          ? 'Due tomorrow'
          : `In ${offset} days`;

      const notifId = await scheduleNotificationAsync({
        content: {
          title: `EKEEP · ${item.title}`,
          body: `${labelPrefix}${item.notes ? ` · ${item.notes}` : ''}`,
          sound: true,
          priority: AndroidNotificationPriority.HIGH,
          categoryIdentifier,
          data: {
            kind: 'item',
            itemId: item.id,
            category: item.category,
            subType,
            categoryIdentifier,
            title: item.title,
            ...(item.category === 'pantry' && item.quantity ? { quantity: item.quantity } : {}),
          },
        },
        trigger: {
          type: SchedulableTriggerInputTypes.DATE,
          channelId: REMINDER_CHANNEL_ID,
          date: fireDate,
        },
      });
      scheduledIds.push(notifId);
    }

    return scheduledIds;
  } catch {
    return [];
  }
}

export async function cancelScheduledNotification(id?: string): Promise<void> {
  if (!id) return;
  try {
    await cancelScheduledNotificationAsync(id);
  } catch {
    // Ignore if already fired or invalid
  }
}

export async function cancelScheduledNotifications(ids?: string[]): Promise<void> {
  if (!ids || ids.length === 0) return;
  await Promise.all(ids.map((id) => cancelScheduledNotification(id)));
}

export async function cancelAllScheduledNotifications(): Promise<void> {
  try {
    await cancelAllScheduledNotificationsAsync();
  } catch {
    // Ignore on runtimes without notification support
  }
}

export async function scheduleSnoozeNotification(
  title: string,
  body: string,
  data: Record<string, any>,
  seconds = 3600,
  categoryIdentifier?: string
): Promise<void> {
  try {
    const granted = await requestNotificationPermission();
    if (!granted) return;

    await initNotificationSetup();

    const resolvedCategoryId =
      categoryIdentifier && VALID_NOTIFICATION_CATEGORY_IDS.has(categoryIdentifier)
        ? (categoryIdentifier as NotificationCategoryId)
        : resolveCategoryIdFromData(data);

    const safeSeconds = Math.max(1, Math.round(seconds));
    const fireDate = new Date(Date.now() + safeSeconds * 1000);

    await scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        priority: AndroidNotificationPriority.HIGH,
        categoryIdentifier: resolvedCategoryId,
        data: {
          ...data,
          categoryIdentifier: resolvedCategoryId,
        },
      },
      trigger: {
        type: SchedulableTriggerInputTypes.DATE,
        channelId: REMINDER_CHANNEL_ID,
        date: fireDate,
      },
    });
  } catch {
    // Ignore errors
  }
}

export async function sendTestNotification(
  categoryId: NotificationCategoryId = NOTIFICATION_CATEGORIES.appointment
): Promise<boolean> {
  try {
    const granted = await requestNotificationPermission();
    if (!granted) return false;

    await initNotificationSetup();

    const def =
      getNotificationCategoryDef(categoryId) || NOTIFICATION_CATEGORY_DEFS[0];

    await scheduleNotificationAsync({
      content: {
        title: `Test · ${def.sampleTitle}`,
        body: `${def.sampleBody} (${def.label})`,
        sound: true,
        priority: AndroidNotificationPriority.HIGH,
        categoryIdentifier: def.id,
        data: {
          kind: 'test',
          category: def.dataCategory,
          subType: def.subType,
          categoryIdentifier: def.id,
          title: def.sampleTitle,
        },
      },
      trigger: {
        type: SchedulableTriggerInputTypes.TIME_INTERVAL,
        channelId: REMINDER_CHANNEL_ID,
        seconds: 5,
      },
    });
    return true;
  } catch {
    return false;
  }
}

export async function dismissNotification(identifier?: string): Promise<void> {
  if (!identifier) return;
  try {
    await dismissNotificationAsync(identifier);
  } catch {
    // Ignore if already dismissed
  }
}

export async function showActionConfirmationNotification(
  title: string,
  body: string
): Promise<void> {
  try {
    await ensureAndroidNotificationChannel();
    const confirmId = await scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: false,
        data: { kind: 'confirmation' },
      },
      trigger:
        Platform.OS === 'android'
          ? { channelId: CONFIRMATION_CHANNEL_ID }
          : null,
    });
    setTimeout(() => {
      dismissNotificationAsync(confirmId).catch(() => {});
    }, 4500);
  } catch {
    // Non-fatal confirmation banner
  }
}

export async function clearHandledNotificationResponse(): Promise<void> {
  try {
    await clearLastNotificationResponseAsync();
  } catch {
    // Ignore
  }
}
