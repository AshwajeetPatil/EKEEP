// src/hooks/useTimeline.ts
import { useState, useEffect, useCallback, useMemo } from 'react';
import { EKeepItem, ItemCategory, PantryItem, StockState } from '../types';
import { initDatabase } from '../db/database';
import {
  getTimelineItems,
  getItemsByCategory,
  getItemById,
  insertItem,
  updateItem as updateItemInDb,
  updateItemNotificationIds,
  markCycleCompleted,
  convertTrialToRecurring,
  extendTargetDate,
  updatePantryStockState,
  updatePantryQuantity,
  markPantryItemsLow,
  markPantryBoughtFresh,
  swapLpgSpareCylinder,
  markLpgSpareBooked,
  markLpgSpareDelivered,
  finishShoppingItems,
  findActivePantryByTitle,
  upsertPantrySupplyItem,
  completeVehicleStage as completeVehicleStageInDb,
  markVehicleAirChecked as markVehicleAirCheckedInDb,
  renewVehicleDoc as renewVehicleDocInDb,
  updateVehicleOdometer as updateVehicleOdometerInDb,
  archiveItem,
} from '../db/repository';
import {
  cancelScheduledNotifications,
  requestNotificationPermission,
  scheduleItemNotifications,
} from '../utils/notifications';

export function useTimeline(selectedCategory?: ItemCategory, externalRefreshSignal = 0) {
  const [items, setItems] = useState<EKeepItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadItems = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      const data = selectedCategory
        ? await getItemsByCategory(selectedCategory)
        : await getTimelineItems();

      setItems(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to load timeline items.');
    } finally {
      setIsLoading(false);
    }
  }, [selectedCategory]);

  useEffect(() => {
    let active = true;
    async function setup() {
      try {
        await initDatabase();
        const data = selectedCategory
          ? await getItemsByCategory(selectedCategory)
          : await getTimelineItems();
        if (!active) return;
        setItems(data);
        setError(null);
      } catch (err: any) {
        if (!active) return;
        setError(err?.message || 'Failed to initialize database.');
      } finally {
        if (active) setIsLoading(false);
      }
    }
    setup();
    return () => {
      active = false;
    };
  }, [selectedCategory, externalRefreshSignal]);

  const resyncNotificationsForId = useCallback(async (id: string, precheckedGrant?: boolean) => {
    const updated = await getItemById(id);
    if (!updated) return;
    await cancelScheduledNotifications(updated.notificationIds);
    const nextIds = await scheduleItemNotifications(updated, precheckedGrant);
    await updateItemNotificationIds(id, nextIds);
  }, []);

  const addItem = useCallback(
    async (item: EKeepItem) => {
      if (item.category === 'pantry' && !item.isLpgCylinder) {
        const existing = await findActivePantryByTitle(item.title);
        const targetItem = existing ? { ...item, id: existing.id } : item;
        const notificationIds = await scheduleItemNotifications(targetItem);
        const replacedIds = await upsertPantrySupplyItem({ ...targetItem, notificationIds });
        await cancelScheduledNotifications(replacedIds);
      } else {
        const notificationIds = await scheduleItemNotifications(item);
        await insertItem({ ...item, notificationIds });
      }
      await loadItems();
    },
    [loadItems]
  );

  const addItemsBatch = useCallback(
    async (newItems: EKeepItem[]) => {
      if (newItems.length === 0) return;
      const granted = await requestNotificationPermission();
      const staleIds: string[] = [];
      const seenBatchPantryIds = new Map<string, string>();
      const resolvedTargets: (
        | { item: Extract<EKeepItem, { category: 'pantry' }>; isPantrySupply: true }
        | { item: EKeepItem; isPantrySupply: false }
      )[] = [];

      for (const item of newItems) {
        if (item.category === 'pantry' && !item.isLpgCylinder) {
          const titleKey = item.title.trim().toLowerCase();
          const batchExistingId = seenBatchPantryIds.get(titleKey);
          const existing = batchExistingId ? null : await findActivePantryByTitle(item.title);
          const survivingId = batchExistingId || existing?.id || item.id;
          seenBatchPantryIds.set(titleKey, survivingId);
          resolvedTargets.push({
            item: survivingId === item.id ? item : { ...item, id: survivingId },
            isPantrySupply: true,
          });
        } else {
          resolvedTargets.push({ item, isPantrySupply: false });
        }
      }

      const scheduledLists = await Promise.all(
        resolvedTargets.map(({ item }) => scheduleItemNotifications(item, granted))
      );

      for (let i = 0; i < resolvedTargets.length; i++) {
        const target = resolvedTargets[i];
        const notificationIds = scheduledLists[i];
        if (target.isPantrySupply) {
          const prevIds = await upsertPantrySupplyItem({ ...target.item, notificationIds });
          if (prevIds.length > 0) staleIds.push(...prevIds);
        } else {
          await insertItem({ ...target.item, notificationIds });
        }
      }

      if (staleIds.length > 0) {
        await cancelScheduledNotifications(staleIds);
      }
      await loadItems();
    },
    [loadItems]
  );

  const editItem = useCallback(
    async (item: EKeepItem) => {
      const existing = await getItemById(item.id);
      await cancelScheduledNotifications(existing?.notificationIds);
      const notificationIds = await scheduleItemNotifications(item);
      await updateItemInDb({ ...item, notificationIds });
      await loadItems();
    },
    [loadItems]
  );

  const resetCycle = useCallback(
    async (id: string, note?: string) => {
      const existing = await getItemById(id);
      await cancelScheduledNotifications(existing?.notificationIds);
      await markCycleCompleted(id, note);
      await resyncNotificationsForId(id);
      await loadItems();
    },
    [loadItems, resyncNotificationsForId]
  );

  const completeVehicleStage = useCallback(
    async (id: string, odometerKm?: number, note?: string) => {
      const existing = await getItemById(id);
      await cancelScheduledNotifications(existing?.notificationIds);
      await completeVehicleStageInDb(id, odometerKm, note);
      await resyncNotificationsForId(id);
      await loadItems();
    },
    [loadItems, resyncNotificationsForId]
  );

  const markVehicleAirChecked = useCallback(
    async (id: string) => {
      await markVehicleAirCheckedInDb(id);
      await resyncNotificationsForId(id);
      await loadItems();
    },
    [loadItems, resyncNotificationsForId]
  );

  const renewVehicleDoc = useCallback(
    async (id: string, docType: 'puc' | 'insurance', nextDate: string) => {
      await renewVehicleDocInDb(id, docType, nextDate);
      await resyncNotificationsForId(id);
      await loadItems();
    },
    [loadItems, resyncNotificationsForId]
  );

  const updateVehicleOdometer = useCallback(
    async (id: string, odometerKm: number) => {
      await updateVehicleOdometerInDb(id, odometerKm);
      await loadItems();
    },
    [loadItems]
  );

  const convertTrial = useCallback(
    async (id: string) => {
      await convertTrialToRecurring(id);
      await resyncNotificationsForId(id);
      await loadItems();
    },
    [loadItems, resyncNotificationsForId]
  );

  const extendDate = useCallback(
    async (id: string, days: number) => {
      await extendTargetDate(id, days);
      await resyncNotificationsForId(id);
      await loadItems();
    },
    [loadItems, resyncNotificationsForId]
  );

  const setStockState = useCallback(
    async (id: string, stockState: StockState) => {
      await updatePantryStockState(id, stockState);
      await loadItems();
    },
    [loadItems]
  );

  const updateQuantity = useCallback(
    async (id: string, quantity: string) => {
      await updatePantryQuantity(id, quantity);
      await loadItems();
    },
    [loadItems]
  );

  const repeatPantryHaul = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      await markPantryItemsLow(ids);
      await loadItems();
    },
    [loadItems]
  );

  const boughtFresh = useCallback(
    async (id: string) => {
      await markPantryBoughtFresh(id);
      await resyncNotificationsForId(id);
      await loadItems();
    },
    [loadItems, resyncNotificationsForId]
  );

  const swapLpgSpare = useCallback(
    async (id: string) => {
      await swapLpgSpareCylinder(id);
      await resyncNotificationsForId(id);
      await loadItems();
    },
    [loadItems, resyncNotificationsForId]
  );

  const bookLpgSpare = useCallback(
    async (id: string) => {
      await markLpgSpareBooked(id);
      await loadItems();
    },
    [loadItems]
  );

  const deliverLpgSpare = useCallback(
    async (id: string) => {
      await markLpgSpareDelivered(id);
      await loadItems();
    },
    [loadItems]
  );

  const finishShopping = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      await finishShoppingItems(ids);
      const granted = await requestNotificationPermission();
      await Promise.all(ids.map((id) => resyncNotificationsForId(id, granted)));
      await loadItems();
    },
    [loadItems, resyncNotificationsForId]
  );

  const deleteItem = useCallback(
    async (id: string) => {
      const existing = await getItemById(id);
      await cancelScheduledNotifications(existing?.notificationIds);
      await archiveItem(id);
      await loadItems();
    },
    [loadItems]
  );

  const pantryItems = useMemo(
    () => items.filter((i): i is PantryItem => i.category === 'pantry' && !i.isLpgCylinder),
    [items]
  );

  return useMemo(
    () => ({
      items,
      pantryItems,
      isLoading,
      error,
      refresh: loadItems,
      addItem,
      addItemsBatch,
      editItem,
      resetCycle,
      convertTrial,
      extendDate,
      setStockState,
      updateQuantity,
      repeatPantryHaul,
      boughtFresh,
      swapLpgSpare,
      bookLpgSpare,
      deliverLpgSpare,
      finishShopping,
      completeVehicleStage,
      markVehicleAirChecked,
      renewVehicleDoc,
      updateVehicleOdometer,
      deleteItem,
    }),
    [
      items,
      pantryItems,
      isLoading,
      error,
      loadItems,
      addItem,
      addItemsBatch,
      editItem,
      resetCycle,
      convertTrial,
      extendDate,
      setStockState,
      updateQuantity,
      repeatPantryHaul,
      boughtFresh,
      swapLpgSpare,
      bookLpgSpare,
      deliverLpgSpare,
      finishShopping,
      completeVehicleStage,
      markVehicleAirChecked,
      renewVehicleDoc,
      updateVehicleOdometer,
      deleteItem,
    ]
  );
}
