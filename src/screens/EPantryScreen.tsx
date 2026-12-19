// src/screens/EPantryScreen.tsx
import React, { memo, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Flame,
  Package,
  Plus,
  Share2,
  ShoppingBag,
  ShoppingCart,
  Truck,
  X,
} from 'lucide-react-native';
import { EKeepItem, PantryGroup, PantryItem, ShoppingExtraItem, StockState } from '../types';
import { CATEGORY_META, getModalTopPadding, HIT_SLOP } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import { formatHumanDate, getRelativeTimeStatus, getTodayDateString } from '../utils/dateUtils';
import {
  addShoppingExtra,
  deleteShoppingExtras,
  getAppSetting,
  getShoppingExtras,
  setAppSetting,
} from '../db/repository';
import { QuickPantryBagModal } from '../components/QuickPantryBagModal';
import { TapPressable } from '../components/TapPressable';

interface EPantryScreenProps {
  items: EKeepItem[];
  onResetCycle: (id: string) => Promise<void>;
  onExtendLpg: (id: string, days: number) => Promise<void>;
  onSwapLpgSpare: (id: string) => Promise<void>;
  onBookLpgSpare: (id: string) => Promise<void>;
  onDeliverLpgSpare: (id: string) => Promise<void>;
  onSetStockState: (id: string, stockState: StockState) => Promise<void>;
  onUpdateQuantity?: (id: string, quantity: string) => Promise<void>;
  onRepeatHaul?: (ids: string[]) => Promise<void>;
  onBoughtFresh: (id: string) => Promise<void>;
  onFinishShopping: (ids: string[]) => Promise<void>;
  onAddItemsBatch: (items: EKeepItem[]) => Promise<void>;
  onSelectItem: (item: EKeepItem) => void;
  onToast?: (msg: string, onUndo?: () => Promise<void> | void) => void;
}

const GROUPS: PantryGroup[] = [
  'Grains & Pulses',
  'Oils & Spices',
  'Dairy & Beverages',
  'Snacks & Packaged',
  'Other',
];

const SOLID_QTY_STEPS = ['250 g', '0.5 kg', '1 kg', '2 kg', '5 kg', '10 kg'];
const LIQUID_QTY_STEPS = ['250 ml', '500 ml', '1 L', '2 L', '5 L'];
const PACK_QTY_STEPS = ['1 Pack', '2 Packs', '3 Packs', '5 Packs'];

function stepQuantityValue(current: string | undefined, dir: 1 | -1): string {
  const val = (current || '1 kg').trim();
  const list = /ml|\bL\b/i.test(val)
    ? LIQUID_QTY_STEPS
    : /pack/i.test(val)
    ? PACK_QTY_STEPS
    : SOLID_QTY_STEPS;
  const idx = list.findIndex((q) => q.toLowerCase() === val.toLowerCase());
  if (idx === -1) return dir > 0 ? list[2] || list[0] : list[0];
  const nextIdx = (idx + dir + list.length) % list.length;
  return list[nextIdx];
}

function daysBetween(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number);
  const [y2, m2, d2] = toIso.split('-').map(Number);
  if (!y1 || !y2) return 0;
  const t1 = new Date(y1, m1 - 1, d1, 12, 0, 0).getTime();
  const t2 = new Date(y2, m2 - 1, d2, 12, 0, 0).getTime();
  return Math.max(0, Math.round((t2 - t1) / (1000 * 60 * 60 * 24)));
}

function ShoppingExtraAddBar({
  freshCount,
  onAddExtra,
  onOpenPicker,
}: {
  freshCount: number;
  onAddExtra: (title: string) => Promise<void>;
  onOpenPicker: () => void;
}) {
  const { colors } = useTheme();
  const [extraDraft, setExtraDraft] = useState('');

  const handleSubmit = async () => {
    const trimmed = extraDraft.trim();
    if (!trimmed) return;
    setExtraDraft('');
    await onAddExtra(trimmed);
  };

  return (
    <View
      style={[
        styles.shopAddCard,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={styles.shopAddRow}>
        <TextInput
          style={[
            styles.shopInput,
            {
              backgroundColor: colors.bg,
              color: colors.textPrimary,
              borderColor: colors.border,
            },
          ]}
          placeholder="+ Add one-time item (e.g. Coriander)..."
          placeholderTextColor={colors.textMuted}
          value={extraDraft}
          onChangeText={setExtraDraft}
          onSubmitEditing={handleSubmit}
          returnKeyType="done"
        />
        <TouchableOpacity
          style={[styles.shopAddBtn, { backgroundColor: colors.primaryAccent }]}
          onPress={handleSubmit}
        >
          <Plus size={16} color="#FFFFFF" />
          <Text style={styles.shopAddBtnText}>Add</Text>
        </TouchableOpacity>
      </View>

      {freshCount > 0 ? (
        <TouchableOpacity
          style={[styles.fromPantryBtn, { backgroundColor: colors.primaryAccentLight }]}
          onPress={onOpenPicker}
        >
          <Plus size={14} color={colors.primaryAccent} />
          <Text style={[styles.fromPantryText, { color: colors.primaryAccent }]}>
            Add from Pantry ({freshCount} in stock)
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const SupplyCardRow = memo(function SupplyCardRow({
  item,
  today,
  onSelectItem,
  onSetStockState,
  onUpdateQuantity,
  onExtendLpg,
  onBoughtFresh,
  onToast,
}: {
  item: PantryItem;
  today: string;
  onSelectItem: (item: EKeepItem) => void;
  onSetStockState: (id: string, stockState: StockState) => Promise<void>;
  onUpdateQuantity?: (id: string, quantity: string) => Promise<void>;
  onExtendLpg: (id: string, days: number) => Promise<void>;
  onBoughtFresh: (id: string) => Promise<void>;
  onToast?: (msg: string, onUndo?: () => Promise<void> | void) => void;
}) {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';
  const status = getRelativeTimeStatus(item.targetDate);
  const state: StockState = item.stockState || (item.needsRestock ? 'restock' : 'fresh');
  const showLearnedPace =
    Boolean(item.lastCycleDays) &&
    !(item.installedDate === today && item.lastCycleDays === item.expectedBurnDays);
  const estDays = Math.max(1, item.expectedBurnDays || item.lastCycleDays || 30);
  const freshnessPct = status.isOverdue
    ? 8
    : Math.min(100, Math.max(10, Math.round((status.daysRemaining / estDays) * 100)));
  const freshnessColor =
    state === 'restock' || status.isOverdue || status.daysRemaining <= 2
      ? colors.danger
      : state === 'low' || status.daysRemaining <= 7
      ? colors.warning
      : colors.success;

  const handleStockTap = async (nextState: StockState) => {
    if (nextState === state) return;
    const prevState = state;
    try {
      await onSetStockState(item.id, nextState);
      const label =
        nextState === 'fresh' ? 'Fresh' : nextState === 'low' ? 'Running Low' : 'Out of Stock';
      onToast?.(`${item.title}: ${label}`, () => onSetStockState(item.id, prevState));
    } catch {
      Alert.alert('Update Failed', `Could not update ${item.title}. Please try again.`);
    }
  };

  return (
    <TapPressable
      accessibilityLabel={`${item.title}${item.quantity ? `, ${item.quantity}` : ''}, ${
        state === 'fresh' ? 'Fresh' : state === 'low' ? 'Running Low' : 'Out of Stock'
      }`}
      style={[styles.supplyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
      onPress={() => onSelectItem(item)}
    >
      <View style={styles.supplyRow}>
        <View style={[styles.supplyIcon, { backgroundColor: colors.warningBg }]}>
          <Package size={18} color={colors.warning} />
        </View>

        <View style={{ flex: 1 }}>
          <View style={styles.supplyTitleRow}>
            <Text style={[styles.supplyTitle, { color: colors.textPrimary }]} numberOfLines={1}>
              {item.title}
            </Text>
            {item.quantity ? (
              <TapPressable
                disableRipple
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                accessibilityLabel={`${item.title} quantity ${item.quantity}. Tap to step quantity`}
                style={[styles.qtyPill, { backgroundColor: colors.surfaceMuted }]}
                onPress={async () => {
                  if (!onUpdateQuantity) return;
                  const nextQty = stepQuantityValue(item.quantity, 1);
                  try {
                    await onUpdateQuantity(item.id, nextQty);
                    onToast?.(`${item.title}: ${nextQty}`);
                  } catch {
                    Alert.alert('Update Failed', `Could not update ${item.title} quantity.`);
                  }
                }}
              >
                <Text style={[styles.qtyText, { color: colors.textSecondary }]}>
                  {item.quantity}
                </Text>
              </TapPressable>
            ) : null}
          </View>
          {item.trackExpiry ? (
            <Text style={[styles.supplySub, { color: colors.textMuted }]}>
              {showLearnedPace ? `Avg pace: ~${item.lastCycleDays}d · ` : ''}
              Check {formatHumanDate(item.targetDate, false)} ({status.label})
            </Text>
          ) : showLearnedPace ? (
            <Text style={[styles.supplySub, { color: colors.textMuted }]}>
              Avg pace: ~{item.lastCycleDays} days
            </Text>
          ) : null}
        </View>
      </View>

      {item.trackExpiry ? (
        <View style={styles.freshTrackWrap}>
          <View style={[styles.freshTrack, { backgroundColor: colors.surfaceMuted }]}>
            <View
              style={[
                styles.freshFill,
                { width: `${freshnessPct}%`, backgroundColor: freshnessColor },
              ]}
            />
          </View>
        </View>
      ) : null}

      {item.trackExpiry && (status.isOverdue || status.daysRemaining === 0) && state === 'fresh' && (
        <View
          style={[
            styles.checkInBox,
            {
              backgroundColor: isDark ? '#241D11' : '#FFFBEB',
              borderColor: isDark ? '#4D3918' : '#FDE68A',
            },
          ]}
        >
          <Text style={[styles.checkInTitle, { color: isDark ? '#FBBF24' : '#92400E' }]}>
            Is {item.title} over?
          </Text>
          <View style={styles.checkInActions}>
            <TapPressable
              style={[
                styles.checkInBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
              onPress={async () => {
                try {
                  await onExtendLpg(item.id, 5);
                  onToast?.(`Extended ${item.title} +5 days`, () => onExtendLpg(item.id, -5));
                } catch {
                  Alert.alert('Update Failed', `Could not extend ${item.title}. Please try again.`);
                }
              }}
            >
              <Text style={[styles.checkInBtnText, { color: colors.textSecondary }]}>
                Still have (+5d)
              </Text>
            </TapPressable>
            <TapPressable
              style={[
                styles.checkInBtn,
                { backgroundColor: colors.warningBg, borderColor: 'transparent' },
              ]}
              onPress={() => handleStockTap('low')}
            >
              <Text style={[styles.checkInBtnText, { color: colors.warning }]}>Running Low</Text>
            </TapPressable>
            <TapPressable
              style={[
                styles.checkInBtn,
                { backgroundColor: colors.successBg, borderColor: 'transparent' },
              ]}
              onPress={async () => {
                try {
                  await onBoughtFresh(item.id);
                  onToast?.(`Restocked ${item.title} ✓`);
                } catch {
                  Alert.alert('Update Failed', `Could not restock ${item.title}. Please try again.`);
                }
              }}
            >
              <Text style={[styles.checkInBtnText, { color: colors.success }]}>Bought Fresh</Text>
            </TapPressable>
          </View>
        </View>
      )}

      <View style={[styles.supplyFooter, { borderTopColor: colors.surfaceMuted }]}>
        <View style={styles.stockPillsRow}>
          {(
            [
              { key: 'fresh', label: 'Fresh', bg: colors.successBg, fg: colors.success },
              { key: 'low', label: 'Running Low', bg: colors.warningBg, fg: colors.warning },
              { key: 'restock', label: 'Out', bg: colors.dangerBg, fg: colors.danger },
            ] as { key: StockState; label: string; bg: string; fg: string }[]
          ).map((opt) => {
            const active = state === opt.key;
            return (
              <TapPressable
                key={opt.key}
                hitSlop={{ top: 6, bottom: 6, left: 3, right: 3 }}
                accessibilityState={{ selected: active }}
                accessibilityLabel={`Mark ${item.title} as ${opt.label}`}
                style={[
                  styles.statePill,
                  {
                    backgroundColor: active ? opt.bg : colors.bg,
                    borderColor: active ? opt.fg : colors.border,
                  },
                ]}
                onPress={() => handleStockTap(opt.key)}
              >
                <Text
                  style={[
                    styles.statePillText,
                    { color: active ? opt.fg : colors.textMuted },
                  ]}
                >
                  {opt.label}
                </Text>
              </TapPressable>
            );
          })}
        </View>

        <Text style={[styles.detailsLink, { color: colors.primaryAccent }]}>Details →</Text>
      </View>
    </TapPressable>
  );
});

export const EPantryScreen = memo(function EPantryScreen({
  items,
  onResetCycle,
  onExtendLpg,
  onSwapLpgSpare,
  onBookLpgSpare,
  onDeliverLpgSpare,
  onSetStockState,
  onUpdateQuantity,
  onRepeatHaul,
  onBoughtFresh,
  onFinishShopping,
  onAddItemsBatch,
  onSelectItem,
  onToast,
}: EPantryScreenProps) {
  const { colors, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const isDark = mode === 'dark';
  const today = getTodayDateString();
  const [viewMode, setViewMode] = useState<'grouped' | 'shopping'>('grouped');
  const [shopFilter, setShopFilter] = useState<'all' | 'restock' | 'low' | 'quick'>('all');
  const [bagOpen, setBagOpen] = useState(false);
  const [pickForShopOpen, setPickForShopOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [checkedPantryIds, setCheckedPantryIds] = useState<Record<string, boolean>>({});
  const [checkedExtraIds, setCheckedExtraIds] = useState<Record<string, boolean>>({});
  const [extras, setExtras] = useState<ShoppingExtraItem[]>([]);
  const [lastHaulIds, setLastHaulIds] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([getShoppingExtras(), getAppSetting('last_shopping_haul')])
      .then(([list, haulJson]) => {
        if (!active) return;
        setExtras(list);
        if (haulJson) {
          try {
            const parsed = JSON.parse(haulJson);
            if (Array.isArray(parsed)) setLastHaulIds(parsed.filter((x) => typeof x === 'string'));
          } catch {
            // Ignore malformed haul cache
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const pantryItems = useMemo(
    () => items.filter((i): i is PantryItem => i.category === 'pantry'),
    [items]
  );

  const lpgItems = useMemo(() => pantryItems.filter((i) => i.isLpgCylinder), [pantryItems]);
  const supplyItems = useMemo(() => pantryItems.filter((i) => !i.isLpgCylinder), [pantryItems]);
  const shoppingPantryItems = useMemo(
    () =>
      supplyItems.filter(
        (i) => i.needsRestock || i.stockState === 'low' || i.stockState === 'restock'
      ),
    [supplyItems]
  );
  const freshSupplyItems = useMemo(
    () =>
      supplyItems.filter(
        (i) => !i.needsRestock && i.stockState !== 'low' && i.stockState !== 'restock'
      ),
    [supplyItems]
  );

  const totalShoppingCount = shoppingPantryItems.length + extras.length;

  const checkedPantryList = useMemo(
    () => shoppingPantryItems.filter((i) => checkedPantryIds[i.id]).map((i) => i.id),
    [shoppingPantryItems, checkedPantryIds]
  );

  const checkedExtraList = useMemo(
    () => extras.filter((e) => checkedExtraIds[e.id]).map((e) => e.id),
    [extras, checkedExtraIds]
  );

  const totalCheckedCount = checkedPantryList.length + checkedExtraList.length;

  const groupedSupplies = useMemo(() => {
    const map: Record<PantryGroup, PantryItem[]> = {
      'Grains & Pulses': [],
      'Oils & Spices': [],
      'Dairy & Beverages': [],
      'Snacks & Packaged': [],
      Other: [],
    };
    for (const item of supplyItems) {
      const grp = item.pantryGroup || 'Other';
      map[grp].push(item);
    }
    return map;
  }, [supplyItems]);

  const repeatableHaulIds = useMemo(() => {
    if (lastHaulIds.length === 0) return [];
    const freshSet = new Set(freshSupplyItems.map((i) => i.id));
    return lastHaulIds.filter((id) => freshSet.has(id));
  }, [lastHaulIds, freshSupplyItems]);

  const filteredShoppingPantry = useMemo(() => {
    if (shopFilter === 'quick') return [];
    if (shopFilter === 'restock') {
      return shoppingPantryItems.filter((i) => i.stockState === 'restock' || i.needsRestock);
    }
    if (shopFilter === 'low') {
      return shoppingPantryItems.filter((i) => i.stockState === 'low');
    }
    return shoppingPantryItems;
  }, [shoppingPantryItems, shopFilter]);

  const showExtrasInFilter = shopFilter === 'all' || shopFilter === 'quick';

  const handleRepeatLastHaul = async () => {
    if (!onRepeatHaul || repeatableHaulIds.length === 0) return;
    try {
      await onRepeatHaul(repeatableHaulIds);
      onToast?.(`Added ${repeatableHaulIds.length} staples from last haul ✓`);
    } catch {
      Alert.alert('Action Failed', 'Could not add items from your last haul.');
    }
  };

  const toggleGroupCollapsed = (groupName: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupName]: !prev[groupName] }));
  };

  const handleAddOneTimeItem = async (trimmed: string) => {
    try {
      const created = await addShoppingExtra(trimmed);
      setExtras((prev) => [created, ...prev]);
      onToast?.(`Added "${trimmed}" to Shopping List`);
    } catch {
      Alert.alert('Could Not Add Item', 'Please try again.');
    }
  };

  const handleStepQuantity = async (item: PantryItem, dir: 1 | -1) => {
    if (!onUpdateQuantity) return;
    try {
      await onUpdateQuantity(item.id, stepQuantityValue(item.quantity, dir));
    } catch {
      Alert.alert('Update Failed', `Could not update ${item.title} quantity.`);
    }
  };

  const handleSetPickStock = async (item: PantryItem, stockState: StockState) => {
    try {
      await onSetStockState(item.id, stockState);
    } catch {
      Alert.alert('Update Failed', `Could not update ${item.title}.`);
    }
  };

  const handleFinishShopping = async () => {
    if (totalCheckedCount === 0) return;
    const finishedTotal = totalCheckedCount;
    try {
      if (checkedPantryList.length > 0) {
        await onFinishShopping(checkedPantryList);
        await setAppSetting('last_shopping_haul', JSON.stringify(checkedPantryList)).catch(() => {});
        setLastHaulIds(checkedPantryList);
        setCheckedPantryIds((prev) => {
          const next = { ...prev };
          checkedPantryList.forEach((id) => delete next[id]);
          return next;
        });
      }
      if (checkedExtraList.length > 0) {
        await deleteShoppingExtras(checkedExtraList);
        setExtras((prev) => prev.filter((e) => !checkedExtraIds[e.id]));
        setCheckedExtraIds({});
      }
      onToast?.(`Restocked ${finishedTotal} ${finishedTotal === 1 ? 'item' : 'items'} ✓`);
    } catch {
      Alert.alert('Checkout Failed', 'Could not finish shopping. Please try again.');
    }
  };

  const handleShareShoppingList = async () => {
    if (totalShoppingCount === 0) return;
    const pantryLines = shoppingPantryItems.map(
      (i) =>
        `• ${i.title}${i.quantity ? ` (${i.quantity})` : ''} [${
          i.stockState === 'restock' ? 'Out' : 'Low'
        }]`
    );
    const extraLines = extras.map(
      (e) => `• ${e.title}${e.quantity ? ` (${e.quantity})` : ''}`
    );
    await Share.share({
      title: 'EKEEP Shopping List',
      message: `EKEEP Shopping List:\n\n${[...pantryLines, ...extraLines].join('\n')}`,
    }).catch(() => {});
  };

  const confirmSwapOrRefill = (lpg: PantryItem) => {
    const isTwoCyl = lpg.cylinderCount !== 1;
    const spareFull = isTwoCyl && (lpg.spareState || 'full') === 'full';
    Alert.alert(
      spareFull ? 'Connect Spare Cylinder?' : 'Log New Refill?',
      spareFull
        ? `Mark active "${lpg.title}" empty, connect your full spare cylinder today, and move the empty one to Spare (Needs Booking)?`
        : `Reset active burn timer for "${lpg.title}" starting today?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: spareFull ? 'Swap Spare' : 'Log Refill',
          onPress: async () => {
            try {
              if (isTwoCyl && spareFull) {
                await onSwapLpgSpare(lpg.id);
              } else {
                await onResetCycle(lpg.id);
              }
            } catch {
              Alert.alert('Update Failed', `Could not update ${lpg.title}. Please try again.`);
            }
          },
        },
      ]
    );
  };

  return (
    <View>
      <TapPressable
        style={[styles.quickBagBanner, { backgroundColor: colors.primaryAccentLight }]}
        onPress={() => setBagOpen(true)}
      >
        <ShoppingBag size={16} color={colors.primaryAccent} />
        <Text style={[styles.quickBagBannerText, { color: colors.primaryAccent }]}>
          Quick Bag · Tap multiple staples bought today
        </Text>
      </TapPressable>

      {/* Cooking gas / LPG (2-Cylinder Lifecycle) */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Cooking gas / LPG</Text>
          <Text style={[styles.sectionTag, { color: colors.textMuted }]}>CYLINDER RADAR</Text>
        </View>

        {lpgItems.length === 0 ? (
          <View
            style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              No LPG cylinders tracked. Tap + to add yours.
            </Text>
          </View>
        ) : (
          lpgItems.map((lpg) => {
            const status = getRelativeTimeStatus(lpg.targetDate);
            const burnDays = lpg.expectedBurnDays || 45;
            const daysLeft = Math.max(0, status.daysRemaining);
            const elapsed = Math.max(0, burnDays - daysLeft);
            const ratio = Math.min(0.95, Math.max(0.1, elapsed / burnDays));
            const showStillBurning = status.isOverdue || status.daysRemaining <= 7;

            const isTwoCyl = lpg.cylinderCount !== 1;
            const spareState = lpg.spareState || 'full';
            const bookedDaysAgo =
              spareState === 'booked' && lpg.spareBookedDate
                ? daysBetween(lpg.spareBookedDate, today)
                : 0;

            return (
              <View
                key={lpg.id}
                style={[
                  styles.lpgCard,
                  {
                    backgroundColor: isDark ? '#241D11' : '#FFFDF7',
                    borderColor: isDark ? '#4D3918' : '#FDE68A',
                  },
                ]}
              >
                <View style={styles.lpgTopRow}>
                  <View style={[styles.lpgBadge, { backgroundColor: colors.warningBg }]}>
                    <Flame size={12} color={colors.warning} />
                    <Text style={[styles.lpgBadgeText, { color: colors.warning }]}>
                      ACTIVE · IN USE
                    </Text>
                  </View>

                  <TapPressable
                    onPress={() => confirmSwapOrRefill(lpg)}
                    hitSlop={HIT_SLOP}
                    disableRipple
                  >
                    <Text style={[styles.refillLink, { color: colors.primaryAccent }]}>
                      {isTwoCyl && spareState === 'full' ? 'Empty · Swap Spare →' : 'Log Refill →'}
                    </Text>
                  </TapPressable>
                </View>

                <TapPressable
                  onPress={() => onSelectItem(lpg)}
                  disableRipple
                  accessibilityLabel={`${lpg.title}. ${
                    status.isOverdue ? status.label : `${daysLeft} days left on active cylinder`
                  }`}
                >
                  <Text style={[styles.lpgTitle, { color: colors.textPrimary }]}>{lpg.title}</Text>
                  <Text style={[styles.lpgSub, { color: colors.textSecondary }]}>
                    {lpg.installedDate
                      ? `Connected ${formatHumanDate(lpg.installedDate)} · ${burnDays}-day avg burn`
                      : `${burnDays}-day avg burn`}
                  </Text>

                  <Text style={[styles.lpgCountdown, { color: CATEGORY_META.pantry.color }]}>
                    {status.isOverdue
                      ? status.label
                      : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left on active cylinder`}
                  </Text>

                  <View
                    style={[
                      styles.progressTrack,
                      { backgroundColor: isDark ? '#3B2B11' : '#FEF3C7' },
                    ]}
                  >
                    <View style={[styles.progressFill, { width: `${Math.round(ratio * 100)}%` }]} />
                  </View>
                </TapPressable>

                {showStillBurning ? (
                  <View style={styles.lpgExtendRow}>
                    <TapPressable
                      style={[
                        styles.snoozeBtn,
                        { backgroundColor: isDark ? '#332712' : '#FEF9C3' },
                      ]}
                      onPress={async () => {
                        try {
                          await onExtendLpg(lpg.id, 5);
                          onToast?.(`Extended ${lpg.title} +5 days`, () => onExtendLpg(lpg.id, -5));
                        } catch {
                          Alert.alert('Update Failed', `Could not extend ${lpg.title}. Please try again.`);
                        }
                      }}
                    >
                      <Clock size={13} color={colors.textSecondary} />
                      <Text style={[styles.snoozeText, { color: colors.textSecondary }]}>
                        Still burning? +5 days
                      </Text>
                    </TapPressable>
                  </View>
                ) : null}

                {isTwoCyl ? (
                  <View
                    style={[
                      styles.spareSlot,
                      {
                        backgroundColor: colors.surface,
                        borderColor:
                          spareState === 'empty'
                            ? colors.danger
                            : spareState === 'booked'
                            ? colors.warning
                            : colors.border,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.spareLabel, { color: colors.textMuted }]}>
                        SPARE CYLINDER
                      </Text>
                      {spareState === 'full' ? (
                        <Text style={[styles.spareStatusText, { color: colors.success }]}>
                          Full &amp; Ready
                        </Text>
                      ) : spareState === 'empty' ? (
                        <Text style={[styles.spareStatusText, { color: colors.danger }]}>
                          Empty · Needs Booking
                        </Text>
                      ) : (
                        <Text style={[styles.spareStatusText, { color: colors.warning }]}>
                          Booked
                          {lpg.spareBookedDate
                            ? ` (${formatHumanDate(lpg.spareBookedDate, false)})`
                            : ''}
                          {bookedDaysAgo >= 5 ? ' · Delivery due' : ''}
                        </Text>
                      )}
                    </View>

                    {spareState === 'empty' ? (
                      <TapPressable
                        style={[styles.spareActionBtn, { backgroundColor: colors.danger }]}
                        onPress={async () => {
                          try {
                            await onBookLpgSpare(lpg.id);
                            onToast?.('Spare cylinder marked Booked ✓');
                          } catch {
                            Alert.alert('Update Failed', 'Could not mark spare cylinder as booked.');
                          }
                        }}
                      >
                        <Text style={styles.spareActionText}>Mark Booked</Text>
                      </TapPressable>
                    ) : spareState === 'booked' ? (
                      <TapPressable
                        style={[styles.spareActionBtn, { backgroundColor: colors.success }]}
                        onPress={async () => {
                          try {
                            await onDeliverLpgSpare(lpg.id);
                            onToast?.('Spare cylinder delivered & Full ✓');
                          } catch {
                            Alert.alert('Update Failed', 'Could not mark spare cylinder as delivered.');
                          }
                        }}
                      >
                        <Truck size={13} color="#FFFFFF" />
                        <Text style={styles.spareActionText}>Delivered ✓</Text>
                      </TapPressable>
                    ) : (
                      <View style={[styles.readyPill, { backgroundColor: colors.successBg }]}>
                        <Check size={12} color={colors.success} />
                        <Text style={[styles.readyPillText, { color: colors.success }]}>Backup OK</Text>
                      </View>
                    )}
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </View>

      {/* Pantry Supplies / Standalone Shopping Haul Toggle */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {viewMode === 'shopping' ? 'Shopping List' : 'Pantry supplies'}
          </Text>
          <View style={styles.toggleRow}>
            <TouchableOpacity
              style={[
                styles.togglePill,
                {
                  backgroundColor:
                    viewMode === 'grouped'
                      ? isDark
                        ? colors.primaryAccent
                        : colors.primary
                      : colors.surface,
                  borderColor:
                    viewMode === 'grouped'
                      ? isDark
                        ? colors.primaryAccent
                        : colors.primary
                      : colors.border,
                },
              ]}
              onPress={() => setViewMode('grouped')}
            >
              <Text
                style={[
                  styles.toggleText,
                  { color: viewMode === 'grouped' ? '#FFFFFF' : colors.textSecondary },
                ]}
              >
                Pantry ({supplyItems.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.togglePill,
                {
                  backgroundColor:
                    viewMode === 'shopping'
                      ? isDark
                        ? colors.primaryAccent
                        : colors.primary
                      : colors.surface,
                  borderColor:
                    viewMode === 'shopping'
                      ? isDark
                        ? colors.primaryAccent
                        : colors.primary
                      : colors.border,
                },
              ]}
              onPress={() => setViewMode('shopping')}
            >
              <Text
                style={[
                  styles.toggleText,
                  { color: viewMode === 'shopping' ? '#FFFFFF' : colors.textSecondary },
                ]}
              >
                Shopping ({totalShoppingCount})
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {viewMode === 'shopping' ? (
          <View>
            <ShoppingExtraAddBar
              freshCount={freshSupplyItems.length}
              onAddExtra={handleAddOneTimeItem}
              onOpenPicker={() => setPickForShopOpen(true)}
            />

            {repeatableHaulIds.length > 0 && onRepeatHaul ? (
              <TapPressable
                style={[styles.repeatHaulBtn, { backgroundColor: colors.primaryAccentLight }]}
                onPress={handleRepeatLastHaul}
              >
                <ShoppingBag size={14} color={colors.primaryAccent} />
                <Text style={[styles.repeatHaulText, { color: colors.primaryAccent }]}>
                  Repeat Last Haul ({repeatableHaulIds.length})
                </Text>
              </TapPressable>
            ) : null}

            {totalShoppingCount === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <ShoppingCart size={20} color={colors.textMuted} style={{ marginBottom: 6 }} />
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                  Your grocery haul list is empty. Add a quick item above or pick from Pantry.
                </Text>
              </View>
            ) : (
              <View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.shopFilterRow}
                >
                  {(
                    [
                      { key: 'all', label: `All (${totalShoppingCount})` },
                      {
                        key: 'restock',
                        label: `Out (${
                          shoppingPantryItems.filter(
                            (i) => i.stockState === 'restock' || i.needsRestock
                          ).length
                        })`,
                      },
                      {
                        key: 'low',
                        label: `Low (${
                          shoppingPantryItems.filter((i) => i.stockState === 'low').length
                        })`,
                      },
                      { key: 'quick', label: `Quick (${extras.length})` },
                    ] as const
                  ).map((f) => {
                    const active = shopFilter === f.key;
                    return (
                      <TouchableOpacity
                        key={f.key}
                        style={[
                          styles.shopFilterChip,
                          {
                            backgroundColor: active
                              ? isDark
                                ? colors.primaryAccent
                                : colors.primary
                              : colors.surface,
                            borderColor: active
                              ? isDark
                                ? colors.primaryAccent
                                : colors.primary
                              : colors.border,
                          },
                        ]}
                        onPress={() => setShopFilter(f.key)}
                      >
                        <Text
                          style={[
                            styles.shopFilterText,
                            { color: active ? '#FFFFFF' : colors.textSecondary },
                          ]}
                        >
                          {f.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                <View style={styles.shoppingTopActions}>
                  <Text style={[styles.shoppingHint, { color: colors.textMuted }]}>
                    Check off items as you put them in your cart
                  </Text>
                  <TouchableOpacity
                    style={[styles.shareBtn, { backgroundColor: colors.primaryAccentLight }]}
                    onPress={handleShareShoppingList}
                  >
                    <Share2 size={13} color={colors.primaryAccent} />
                    <Text style={[styles.shareBtnText, { color: colors.primaryAccent }]}>Share</Text>
                  </TouchableOpacity>
                </View>

                {filteredShoppingPantry.map((item) => {
                  const isChecked = Boolean(checkedPantryIds[item.id]);
                  const isOut = item.stockState === 'restock';
                  return (
                    <TapPressable
                      key={item.id}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: isChecked }}
                      accessibilityLabel={`${item.title}${item.quantity ? `, ${item.quantity}` : ''}`}
                      style={[
                        styles.shopRow,
                        {
                          backgroundColor: colors.surface,
                          borderColor: isChecked ? colors.success : colors.border,
                        },
                      ]}
                      onPress={() =>
                        setCheckedPantryIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                      }
                    >
                      <View
                        style={[
                          styles.shopCheck,
                          {
                            borderColor: isChecked ? colors.success : colors.border,
                            backgroundColor: isChecked ? colors.success : 'transparent',
                          },
                        ]}
                      >
                        {isChecked ? <Check size={14} color="#FFFFFF" /> : null}
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.shopName,
                            { color: colors.textPrimary },
                            isChecked && styles.shopNameChecked,
                          ]}
                        >
                          {item.title}
                        </Text>
                      </View>

                      {onUpdateQuantity ? (
                        <View style={styles.qtyStepperWrap}>
                          <TouchableOpacity
                            hitSlop={{ top: 8, bottom: 8, left: 6, right: 4 }}
                            style={[styles.qtyStepBtn, { backgroundColor: colors.surfaceMuted }]}
                            onPress={() => handleStepQuantity(item, -1)}
                          >
                            <Text style={[styles.qtyStepText, { color: colors.textPrimary }]}>−</Text>
                          </TouchableOpacity>
                          <Text style={[styles.qtyStepValue, { color: colors.textSecondary }]}>
                            {item.quantity || '1 kg'}
                          </Text>
                          <TouchableOpacity
                            hitSlop={{ top: 8, bottom: 8, left: 4, right: 6 }}
                            style={[styles.qtyStepBtn, { backgroundColor: colors.surfaceMuted }]}
                            onPress={() => handleStepQuantity(item, 1)}
                          >
                            <Text style={[styles.qtyStepText, { color: colors.textPrimary }]}>+</Text>
                          </TouchableOpacity>
                        </View>
                      ) : null}

                      <View
                        style={[
                          styles.shopTag,
                          { backgroundColor: isOut ? colors.dangerBg : colors.warningBg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.shopTagText,
                            { color: isOut ? colors.danger : colors.warning },
                          ]}
                        >
                          {isOut ? 'Out' : 'Low'}
                        </Text>
                      </View>
                    </TapPressable>
                  );
                })}

                {showExtrasInFilter && extras.map((extra) => {
                  const isChecked = Boolean(checkedExtraIds[extra.id]);
                  return (
                    <TapPressable
                      key={extra.id}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: isChecked }}
                      accessibilityLabel={`${extra.title}${extra.quantity ? `, ${extra.quantity}` : ''}`}
                      style={[
                        styles.shopRow,
                        {
                          backgroundColor: colors.surface,
                          borderColor: isChecked ? colors.success : colors.border,
                        },
                      ]}
                      onPress={() =>
                        setCheckedExtraIds((prev) => ({ ...prev, [extra.id]: !prev[extra.id] }))
                      }
                    >
                      <View
                        style={[
                          styles.shopCheck,
                          {
                            borderColor: isChecked ? colors.success : colors.border,
                            backgroundColor: isChecked ? colors.success : 'transparent',
                          },
                        ]}
                      >
                        {isChecked ? <Check size={14} color="#FFFFFF" /> : null}
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.shopName,
                            { color: colors.textPrimary },
                            isChecked && styles.shopNameChecked,
                          ]}
                        >
                          {extra.title}
                          {extra.quantity ? ` · ${extra.quantity}` : ''}
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.shopTag,
                          { backgroundColor: colors.primaryAccentLight },
                        ]}
                      >
                        <Text style={[styles.shopTagText, { color: colors.primaryAccent }]}>
                          Quick
                        </Text>
                      </View>
                    </TapPressable>
                  );
                })}

                {totalCheckedCount > 0 ? (
                  <TouchableOpacity
                    activeOpacity={0.85}
                    style={[styles.finishShopBtn, { backgroundColor: colors.success }]}
                    onPress={handleFinishShopping}
                  >
                    <Check size={16} color="#FFFFFF" />
                    <Text style={styles.finishShopText}>
                      Finish Shopping ({totalCheckedCount} Bought)
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            )}
          </View>
        ) : supplyItems.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Package size={20} color={colors.textMuted} style={{ marginBottom: 6 }} />
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              No pantry supplies yet. Tap Quick Bag, Mic, or + to add.
            </Text>
          </View>
        ) : (
          GROUPS.map((groupName) => {
            const list = groupedSupplies[groupName];
            if (list.length === 0) return null;
            const isCollapsed = Boolean(collapsedGroups[groupName]);
            return (
              <View key={groupName} style={styles.groupBlock}>
                <TapPressable
                  style={styles.groupHeaderRow}
                  disableRipple
                  accessibilityState={{ expanded: !isCollapsed }}
                  accessibilityLabel={`${groupName}, ${list.length} items`}
                  onPress={() => toggleGroupCollapsed(groupName)}
                >
                  <Text style={[styles.groupLabel, { color: colors.textMuted }]}>
                    {groupName} ({list.length})
                  </Text>
                  {isCollapsed ? (
                    <ChevronRight size={16} color={colors.textMuted} />
                  ) : (
                    <ChevronDown size={16} color={colors.textMuted} />
                  )}
                </TapPressable>
                {!isCollapsed
                  ? list.map((item) => (
                      <SupplyCardRow
                        key={item.id}
                        item={item}
                        today={today}
                        onSelectItem={onSelectItem}
                        onSetStockState={onSetStockState}
                        onUpdateQuantity={onUpdateQuantity}
                        onExtendLpg={onExtendLpg}
                        onBoughtFresh={onBoughtFresh}
                        onToast={onToast}
                      />
                    ))
                  : null}
              </View>
            );
          })
        )}
      </View>

      {bagOpen ? (
        <QuickPantryBagModal
          visible={bagOpen}
          onClose={() => setBagOpen(false)}
          onSaveItems={onAddItemsBatch}
        />
      ) : null}

      {/* Add From Pantry Modal for Shopping List */}
      <Modal
        visible={pickForShopOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setPickForShopOpen(false)}
      >
        {pickForShopOpen ? (
        <View style={[styles.modalContainer, { backgroundColor: colors.bg }]}>
          <View
            style={[
              styles.modalHeader,
              {
                backgroundColor: colors.surface,
                borderBottomColor: colors.border,
                paddingTop: getModalTopPadding(insets.top),
              },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              Add Pantry Items to Shopping
            </Text>
            <TapPressable
              onPress={() => setPickForShopOpen(false)}
              style={styles.modalCloseBtn}
              hitSlop={HIT_SLOP}
              accessibilityLabel="Close add from pantry"
            >
              <X size={22} color={colors.textSecondary} />
            </TapPressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalList}>
            {freshSupplyItems.map((item) => (
              <View
                key={item.id}
                style={[
                  styles.pickRow,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.pickTitle, { color: colors.textPrimary }]}>{item.title}</Text>
                  {item.quantity ? (
                    <Text style={[styles.pickSub, { color: colors.textMuted }]}>
                      {item.quantity}
                    </Text>
                  ) : null}
                </View>
                <TouchableOpacity
                  style={[styles.pickBtn, { backgroundColor: colors.warningBg }]}
                  onPress={() => handleSetPickStock(item, 'low')}
                >
                  <Text style={[styles.pickBtnText, { color: colors.warning }]}>+ Low</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.pickBtn, { backgroundColor: colors.dangerBg }]}
                  onPress={() => handleSetPickStock(item, 'restock')}
                >
                  <Text style={[styles.pickBtnText, { color: colors.danger }]}>+ Out</Text>
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        </View>
        ) : null}
      </Modal>
    </View>
  );
});

const styles = StyleSheet.create({
  quickBagBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 46,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 14,
    marginTop: 14,
    overflow: 'hidden',
  },
  quickBagBannerText: { fontSize: 13, fontWeight: '700' },
  section: { marginTop: 18 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  sectionTag: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  lpgCard: { borderRadius: 20, padding: 18, borderWidth: 1, marginBottom: 10 },
  lpgTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  lpgBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
  },
  lpgBadgeText: { fontSize: 11, fontWeight: '800' },
  refillLink: { fontSize: 12, fontWeight: '700' },
  lpgTitle: { fontSize: 19, fontWeight: '800', marginBottom: 4 },
  lpgSub: { fontSize: 12, marginBottom: 10 },
  lpgCountdown: { fontSize: 16, fontWeight: '800', marginBottom: 8, fontVariant: ['tabular-nums'] },
  progressTrack: { height: 6, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#F59E0B', borderRadius: 4 },
  lpgExtendRow: { marginTop: 10, flexDirection: 'row' },
  snoozeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    overflow: 'hidden',
  },
  snoozeText: { fontSize: 12, fontWeight: '700' },
  spareSlot: {
    marginTop: 12,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  spareLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  spareStatusText: { fontSize: 13, fontWeight: '700', marginTop: 2 },
  spareActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  spareActionText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  readyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 10,
  },
  readyPillText: { fontSize: 11, fontWeight: '700' },
  toggleRow: { flexDirection: 'row', gap: 6 },
  togglePill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, borderWidth: 1 },
  toggleText: { fontSize: 11, fontWeight: '600' },
  groupBlock: { marginBottom: 14 },
  groupHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 38,
    paddingVertical: 6,
    marginBottom: 4,
  },
  groupLabel: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  supplyCard: { borderRadius: 16, padding: 14, marginBottom: 8, borderWidth: 1, overflow: 'hidden' },
  supplyRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  supplyIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  supplyTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  supplyTitle: { fontSize: 15, fontWeight: '700', flex: 1 },
  qtyPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  qtyText: { fontSize: 11, fontWeight: '700' },
  supplySub: { fontSize: 12 },
  freshTrackWrap: { marginTop: 9 },
  freshTrack: { height: 4, borderRadius: 4, overflow: 'hidden' },
  freshFill: { height: '100%', borderRadius: 4 },
  supplyFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  stockPillsRow: { flexDirection: 'row', gap: 8 },
  statePill: {
    minHeight: 34,
    paddingHorizontal: 10,
    paddingVertical: 6,
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 1,
    overflow: 'hidden',
  },
  statePillText: { fontSize: 11, fontWeight: '700' },
  detailsLink: { fontSize: 12, fontWeight: '700' },
  emptyCard: { borderRadius: 16, padding: 20, alignItems: 'center', borderWidth: 1 },
  emptyText: { fontSize: 13, textAlign: 'center' },
  checkInBox: { marginTop: 10, borderRadius: 12, padding: 10, borderWidth: 1 },
  checkInTitle: { fontSize: 12, fontWeight: '700', marginBottom: 8 },
  checkInActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  checkInBtn: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
  checkInBtnText: { fontSize: 11, fontWeight: '700' },
  shopAddCard: {
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    marginBottom: 12,
    gap: 8,
  },
  shopAddRow: { flexDirection: 'row', gap: 8 },
  shopInput: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  shopAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  shopAddBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  fromPantryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: 10,
  },
  fromPantryText: { fontSize: 12, fontWeight: '700' },
  shoppingTopActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  shoppingHint: { fontSize: 12 },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  shareBtnText: { fontSize: 12, fontWeight: '700' },
  shopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    marginBottom: 8,
  },
  shopCheck: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shopName: { fontSize: 14, fontWeight: '700' },
  shopNameChecked: { textDecorationLine: 'line-through', opacity: 0.6 },
  shopTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  shopTagText: { fontSize: 11, fontWeight: '700' },
  repeatHaulBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 40,
    borderRadius: 12,
    marginBottom: 12,
    overflow: 'hidden',
  },
  repeatHaulText: { fontSize: 12, fontWeight: '800' },
  shopFilterRow: { gap: 7, marginBottom: 10 },
  shopFilterChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  shopFilterText: { fontSize: 11, fontWeight: '700' },
  qtyStepperWrap: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  qtyStepBtn: {
    width: 24,
    height: 24,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyStepText: { fontSize: 13, fontWeight: '800' },
  qtyStepValue: { fontSize: 11, fontWeight: '700', minWidth: 34, textAlign: 'center', fontVariant: ['tabular-nums'] },
  finishShopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 8,
  },
  finishShopText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  modalContainer: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 1,
  },
  modalCloseBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -10,
  },
  modalTitle: { fontSize: 17, fontWeight: '800' },
  modalList: { padding: 16, gap: 8 },
  pickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
  },
  pickTitle: { fontSize: 14, fontWeight: '700' },
  pickSub: { fontSize: 12 },
  pickBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  pickBtnText: { fontSize: 12, fontWeight: '700' },
});
