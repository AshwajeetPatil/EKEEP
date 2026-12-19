// src/components/NextUpCard.tsx
import React, { memo } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import {
  ArrowUpRight,
  BellRing,
  Bike,
  CalendarClock,
  Car,
  CheckCircle2,
  Droplets,
  Flame,
  Gift,
  Package,
  StickyNote,
  Wrench,
} from 'lucide-react-native';
import { EKeepItem } from '../types';
import { CATEGORY_META, formatCurrency } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import { formatTo12Hour, getRelativeTimeStatus } from '../utils/dateUtils';
import { getBrandMeta, isSafeHttpUrl } from '../utils/presets';
import { computeVehicleNextTargetDate } from '../utils/vehicleUtils';
import { SubscriptionIcon } from './SubscriptionIcon';
import { TapPressable } from './TapPressable';

interface NextUpCardProps {
  dueTodayItems: EKeepItem[];
  nextUpcomingItem: EKeepItem | null;
  onCancelOrArchive: (id: string) => void;
  onKeepOrComplete: (item: EKeepItem) => void;
  onExtendLpg: (item: EKeepItem) => void;
  onSwapLpgSpare?: (item: EKeepItem) => void;
  onBookLpgSpare?: (item: EKeepItem) => void;
  onDeliverLpgSpare?: (item: EKeepItem) => void;
  onPantryLow: (item: EKeepItem) => void;
  onPantryBoughtFresh: (item: EKeepItem) => void;
  onOpenDetails: (item: EKeepItem) => void;
}

function getCardTheme(item: EKeepItem, isDark: boolean) {
  if (item.category === 'subscription') {
    const meta = CATEGORY_META.subscription;
    const brand = getBrandMeta(item.title);
    return {
      bg: isDark ? '#24141B' : '#FFF8F8',
      border: isDark ? '#4F2230' : '#FCE1E4',
      badgeBg: isDark ? brand.darkBg : brand.bg,
      accent: meta.color,
      badgeLabel: item.isTrial ? 'TRIAL ENDING' : item.autoRenew === false ? 'PASS ENDING' : 'BILL DUE',
      icon: <SubscriptionIcon title={item.title} size={18} />,
    };
  }
  if (item.category === 'pantry') {
    const meta = CATEGORY_META.pantry;
    return {
      bg: isDark ? '#241D11' : '#FFFDF7',
      border: isDark ? '#4D3918' : '#FDE68A',
      badgeBg: isDark ? meta.darkBgColor : meta.bgColor,
      accent: meta.color,
      badgeLabel: item.isLpgCylinder
        ? item.cylinderCount !== 1 && item.spareState === 'empty'
          ? 'BOOK SPARE CYLINDER'
          : item.cylinderCount !== 1 && item.spareState === 'booked'
          ? 'LPG DELIVERY PENDING'
          : 'LPG CHECK'
        : item.stockState === 'restock'
        ? 'OUT OF STOCK'
        : item.stockState === 'low'
        ? 'RUNNING LOW'
        : 'IS THIS OVER?',
      icon: item.isLpgCylinder ? (
        <Flame size={18} color={meta.color} />
      ) : (
        <Package size={18} color={meta.color} />
      ),
    };
  }
  if (item.category === 'celebration') {
    const meta = CATEGORY_META.celebration;
    return {
      bg: isDark ? '#1D1830' : '#FAF8FF',
      border: isDark ? '#3A2C63' : '#E9D5FF',
      badgeBg: isDark ? meta.darkBgColor : meta.bgColor,
      accent: meta.color,
      badgeLabel: item.celebrationType === 'birthday' ? 'BIRTHDAY' : 'CELEBRATION',
      icon: <Gift size={18} color={meta.color} />,
    };
  }
  if (item.category === 'household') {
    const meta = CATEGORY_META.household;
    return {
      bg: isDark ? '#10241D' : '#F7FDF9',
      border: isDark ? '#1D4738' : '#BBF7D0',
      badgeBg: isDark ? meta.darkBgColor : meta.bgColor,
      accent: meta.color,
      badgeLabel: 'UPKEEP DUE',
      icon: <Droplets size={18} color={meta.color} />,
    };
  }
  if (item.category === 'vehicle') {
    const meta = CATEGORY_META.vehicle;
    return {
      bg: isDark ? '#0D2234' : '#F4FAFF',
      border: isDark ? '#194568' : '#BAE6FD',
      badgeBg: isDark ? meta.darkBgColor : meta.bgColor,
      accent: meta.color,
      badgeLabel: 'VEHICLE UPKEEP',
      icon:
        item.vehicleType === 'car' ? (
          <Car size={18} color={meta.color} />
        ) : item.vehicleType === 'bike' || item.vehicleType === 'scooter' ? (
          <Bike size={18} color={meta.color} />
        ) : (
          <Wrench size={18} color={meta.color} />
        ),
    };
  }
  if (item.category === 'general') {
    const meta = CATEGORY_META.general;
    return {
      bg: isDark ? '#172033' : '#F8FAFC',
      border: isDark ? '#2B3A57' : '#E2E8F0',
      badgeBg: isDark ? meta.darkBgColor : meta.bgColor,
      accent: meta.color,
      badgeLabel: 'UNSORTED NOTE',
      icon: <StickyNote size={18} color={meta.color} />,
    };
  }
  const meta = CATEGORY_META.appointment;
  return {
    bg: isDark ? '#161B33' : '#F8F9FF',
    border: isDark ? '#2D3666' : '#C7D2FE',
    badgeBg: isDark ? meta.darkBgColor : meta.bgColor,
    accent: meta.color,
    badgeLabel: 'APPOINTMENT',
    icon: <CalendarClock size={18} color={meta.color} />,
  };
}

export const NextUpCard = memo(function NextUpCard({
  dueTodayItems,
  nextUpcomingItem,
  onCancelOrArchive,
  onKeepOrComplete,
  onExtendLpg,
  onSwapLpgSpare,
  onBookLpgSpare,
  onDeliverLpgSpare,
  onPantryLow,
  onPantryBoughtFresh,
  onOpenDetails,
}: NextUpCardProps) {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';
  const hasDueToday = dueTodayItems.length > 0;
  const cardsToShow = hasDueToday
    ? dueTodayItems
    : nextUpcomingItem
    ? [nextUpcomingItem]
    : [];

  const renderSingleCard = (item: EKeepItem) => {
    const status = getRelativeTimeStatus(
      item.targetDate,
      item.category === 'appointment' ? item.time : undefined
    );
    const theme = getCardTheme(item, isDark);
    const isTrial = item.category === 'subscription' && item.isTrial;
    const isLpg = item.category === 'pantry' && item.isLpgCylinder;
    const isPantrySupply = item.category === 'pantry' && !item.isLpgCylinder;

    let subtitle = item.notes || `Scheduled for ${item.targetDate}`;
    if (isTrial) {
      subtitle =
        item.cost > 0
          ? 'Auto-debit soon unless you cancel.'
          : 'No payment required · Free trial ending';
    } else if (item.category === 'subscription' && item.autoRenew === false) {
      subtitle = 'Promo / one-time pass · no auto-renewal.';
    } else if (isLpg) {
      const spare = item.cylinderCount !== 1 ? item.spareState || 'full' : null;
      subtitle =
        spare === 'empty'
          ? 'Spare cylinder is empty — call to book refill'
          : spare === 'booked'
          ? `Spare booked${item.spareBookedDate ? ` on ${item.spareBookedDate}` : ''} · waiting delivery`
          : `Active burning · Expected ${item.expectedBurnDays || 45}-day burn`;
    } else if (isPantrySupply) {
      subtitle = item.quantity
        ? `${item.quantity} · ${
            item.stockState === 'low' || item.stockState === 'restock'
              ? 'On your E-Pantry Shopping List'
              : 'Check if running low or finished'
          }`
        : 'Check if running low or finished';
    } else if (item.category === 'appointment') {
      subtitle = `${formatTo12Hour(item.time)}${item.location ? ` · ${item.location}` : ''}`;
    } else if (item.category === 'household') {
      subtitle =
        item.windowMaxDays && item.windowMaxDays > item.cycleDays
          ? `${item.cycleDays}–${item.windowMaxDays}d flexible window`
          : `${item.cycleDays}-day maintenance cycle`;
    } else if (item.category === 'vehicle') {
      const next = computeVehicleNextTargetDate(item);
      subtitle = next.reason;
    } else if (item.category === 'general') {
      subtitle = item.notes || 'Voice / quick note · Tap Details to categorize later';
    }

    let highlight = status.label;
    if (item.category === 'subscription') {
      const isPass = !item.isTrial && item.autoRenew === false;
      highlight =
        item.isTrial && item.cost <= 0
          ? `${status.isOverdue ? status.label : `Ends ${status.label.toLowerCase()}`} (No payment required)`
          : isPass
          ? `${status.isOverdue ? status.label : `Valid till ${status.label.toLowerCase()}`}${
              item.cost > 0 ? ` (${formatCurrency(item.cost, item.currency)})` : ''
            }`
          : `${status.isOverdue ? status.label : `Renews ${status.label.toLowerCase()}`}${
              item.cost > 0 ? ` (${formatCurrency(item.cost, item.currency)})` : ''
            }`;
    }

    return (
      <TapPressable
        key={item.id}
        pressedOpacity={0.9}
        accessibilityLabel={`${item.title}. ${subtitle}. ${highlight}`}
        onPress={() => onOpenDetails(item)}
        style={[styles.card, { backgroundColor: theme.bg, borderColor: theme.border }]}
      >
        <View style={styles.topRow}>
          <View style={[styles.badge, { backgroundColor: theme.badgeBg }]}>
            <Text style={[styles.badgeText, { color: theme.accent }]}>{theme.badgeLabel}</Text>
          </View>
          {theme.icon || <BellRing size={18} color={theme.accent} />}
        </View>

        <Text style={[styles.title, { color: colors.textPrimary }]}>{item.title}</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
        <Text style={[styles.highlightText, { color: theme.accent }]}>{highlight}</Text>

        {isTrial ? (
          <View style={styles.actionsRow}>
            <TapPressable
              style={[styles.primaryBtn, { backgroundColor: theme.accent }]}
              onPress={() => {
                if (item.category === 'subscription' && isSafeHttpUrl(item.cancelUrl)) {
                  Linking.openURL(item.cancelUrl.trim()).catch(() => onCancelOrArchive(item.id));
                } else {
                  onCancelOrArchive(item.id);
                }
              }}
            >
              <Text style={styles.primaryBtnText}>Cancel trial</Text>
              <ArrowUpRight size={14} color="#FFFFFF" />
            </TapPressable>
            <TapPressable
              style={[styles.secondaryBtn, { backgroundColor: colors.primaryAccentLight }]}
              onPress={() => onKeepOrComplete(item)}
            >
              <Text style={[styles.secondaryBtnText, { color: colors.primaryAccent }]}>
                Keep &amp; convert
              </Text>
            </TapPressable>
          </View>
        ) : isLpg ? (
          <View style={styles.actionsRow}>
            {item.cylinderCount !== 1 && item.spareState === 'empty' && onBookLpgSpare ? (
              <TapPressable
                style={[styles.primaryBtn, { backgroundColor: colors.danger }]}
                onPress={() => onBookLpgSpare(item)}
              >
                <Text style={styles.primaryBtnText}>Mark Booked</Text>
              </TapPressable>
            ) : item.cylinderCount !== 1 && item.spareState === 'booked' && onDeliverLpgSpare ? (
              <TapPressable
                style={[styles.primaryBtn, { backgroundColor: colors.success }]}
                onPress={() => onDeliverLpgSpare(item)}
              >
                <Text style={styles.primaryBtnText}>Delivered ✓</Text>
              </TapPressable>
            ) : (
              <TapPressable
                style={[styles.primaryBtn, { backgroundColor: theme.accent }]}
                onPress={() =>
                  item.cylinderCount !== 1 && item.spareState === 'full' && onSwapLpgSpare
                    ? onSwapLpgSpare(item)
                    : onKeepOrComplete(item)
                }
              >
                <Text style={styles.primaryBtnText}>
                  {item.cylinderCount !== 1 && item.spareState === 'full'
                    ? 'Swap Spare'
                    : 'Log refill'}
                </Text>
              </TapPressable>
            )}
            <TapPressable
              style={[styles.secondaryBtn, { backgroundColor: colors.primaryAccentLight }]}
              onPress={() => onExtendLpg(item)}
            >
              <Text style={[styles.secondaryBtnText, { color: colors.primaryAccent }]}>+5 days</Text>
            </TapPressable>
          </View>
        ) : isPantrySupply ? (
          <View style={styles.actionsRow}>
            <TapPressable
              style={[styles.primaryBtn, { backgroundColor: theme.accent }]}
              onPress={() => onPantryLow(item)}
            >
              <Text style={styles.primaryBtnText}>Running Low</Text>
            </TapPressable>
            <TapPressable
              style={[styles.secondaryBtn, { backgroundColor: colors.primaryAccentLight }]}
              onPress={() => onPantryBoughtFresh(item)}
            >
              <Text style={[styles.secondaryBtnText, { color: colors.primaryAccent }]}>
                Bought Fresh
              </Text>
            </TapPressable>
          </View>
        ) : (
          <View style={styles.actionsRow}>
            <TapPressable
              style={[styles.secondaryBtn, { backgroundColor: colors.primaryAccentLight }]}
              onPress={() => onOpenDetails(item)}
            >
              <Text style={[styles.secondaryBtnText, { color: colors.primaryAccent }]}>
                {item.category === 'general' ? 'Categorize' : 'Details'}
              </Text>
            </TapPressable>
            <TapPressable
              style={[styles.primaryBtn, { backgroundColor: theme.accent }]}
              onPress={() => onKeepOrComplete(item)}
            >
              <Text style={styles.primaryBtnText}>
                {item.category === 'household' ? 'Mark Serviced' : 'Mark Done'}
              </Text>
            </TapPressable>
          </View>
        )}
      </TapPressable>
    );
  };

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Next up</Text>
        {hasDueToday ? (
          <View style={[styles.dueTodayBadge, { backgroundColor: colors.dangerBg }]}>
            <View style={[styles.redDot, { backgroundColor: colors.danger }]} />
            <Text style={[styles.dueTodayText, { color: colors.danger }]}>
              {dueTodayItems.length} DUE TODAY
            </Text>
          </View>
        ) : (
          <Text style={[styles.sectionTag, { color: colors.textMuted }]}>DON&apos;T MISS THIS</Text>
        )}
      </View>

      {!hasDueToday && (
        <View
          style={[
            styles.caughtUpCard,
            cardsToShow.length === 0 && { marginBottom: 0 },
            { backgroundColor: colors.successBg },
          ]}
        >
          <CheckCircle2 size={18} color={colors.success} />
          <Text style={[styles.caughtUpText, { color: colors.success }]}>
            All caught up for today
          </Text>
        </View>
      )}

      {cardsToShow.map(renderSingleCard)}
    </View>
  );
});

const styles = StyleSheet.create({
  section: { marginTop: 14 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  sectionTag: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  dueTodayBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
  },
  redDot: { width: 6, height: 6, borderRadius: 3 },
  dueTodayText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5, fontVariant: ['tabular-nums'] },
  caughtUpCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 10,
  },
  caughtUpText: { fontSize: 13, fontWeight: '700' },
  card: { borderRadius: 20, padding: 16, borderWidth: 1, marginBottom: 10, overflow: 'hidden' },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  badgeText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  title: { fontSize: 19, fontWeight: '800', marginBottom: 3 },
  subtitle: { fontSize: 13, marginBottom: 8 },
  highlightText: { fontSize: 15, fontWeight: '800', marginBottom: 12, fontVariant: ['tabular-nums'] },
  actionsRow: { flexDirection: 'row', gap: 10 },
  primaryBtn: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 11,
    borderRadius: 12,
    overflow: 'hidden',
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  secondaryBtn: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 12,
    overflow: 'hidden',
  },
  secondaryBtnText: { fontWeight: '700', fontSize: 13 },
});
