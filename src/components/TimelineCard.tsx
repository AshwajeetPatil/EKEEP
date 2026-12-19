// src/components/TimelineCard.tsx
import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  ArrowRight,
  Bike,
  CalendarClock,
  Car,
  CreditCard,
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
import { formatCycleSuffix, getBrandMeta } from '../utils/presets';
import { computeVehicleNextTargetDate } from '../utils/vehicleUtils';
import { SubscriptionIcon } from './SubscriptionIcon';
import { TapPressable } from './TapPressable';

interface TimelineCardProps {
  item: EKeepItem;
  onPress: (item: EKeepItem) => void;
  showExtraFooter?: boolean;
}

function getCategoryIcon(item: EKeepItem, color: string) {
  switch (item.category) {
    case 'household':
      return <Droplets size={18} color={color} />;
    case 'vehicle':
      return item.vehicleType === 'car' ? (
        <Car size={18} color={color} />
      ) : item.vehicleType === 'bike' || item.vehicleType === 'scooter' ? (
        <Bike size={18} color={color} />
      ) : (
        <Wrench size={18} color={color} />
      );
    case 'pantry':
      return item.isLpgCylinder ? <Flame size={18} color={color} /> : <Package size={18} color={color} />;
    case 'subscription':
      return <CreditCard size={18} color={color} />;
    case 'celebration':
      return <Gift size={18} color={color} />;
    case 'appointment':
      return <CalendarClock size={18} color={color} />;
    case 'general':
    default:
      return <StickyNote size={18} color={color} />;
  }
}

function getSubtitle(item: EKeepItem, statusLabel: string): string {
  switch (item.category) {
    case 'pantry':
      return item.isLpgCylinder
        ? item.cylinderCount !== 1 && item.spareState === 'empty'
          ? 'Active burning · Spare empty (Book refill)'
          : item.cylinderCount !== 1 && item.spareState === 'booked'
          ? 'Active burning · Spare booked (Delivery pending)'
          : `Expected empty ${statusLabel.toLowerCase()}`
        : `${item.quantity ? `${item.quantity} · ` : ''}${
            item.trackExpiry
              ? `Check stock ${statusLabel.toLowerCase()}`
              : item.stockState === 'restock'
              ? 'Out — on Shopping List'
              : item.stockState === 'low'
              ? 'Running low — on Shopping List'
              : 'In stock'
          }`;
    case 'household':
      return item.windowMaxDays && item.windowMaxDays > item.cycleDays
        ? `Window ${item.cycleDays}–${item.windowMaxDays}d · ${statusLabel}`
        : `Replace ${statusLabel.toLowerCase()}`;
    case 'vehicle': {
      const next = computeVehicleNextTargetDate(item);
      return `${next.reason} · ${statusLabel.toLowerCase()}`;
    }
    case 'subscription': {
      const isPass = !item.isTrial && item.autoRenew === false;
      const priceStr =
        item.cost > 0
          ? ` · ${formatCurrency(item.cost, item.currency)}${
              item.isTrial || isPass ? '' : formatCycleSuffix(item.billingCycle)
            }`
          : '';
      if (item.noBillingDate) {
        return `${isPass ? 'Promo / offer pass' : 'Active subscription'} · no renewal date${priceStr}`;
      }
      if (isPass) {
        return `Promo pass · ends ${statusLabel.toLowerCase()}${priceStr}`;
      }
      return item.isTrial
        ? `Trial ends ${statusLabel.toLowerCase()}${priceStr}`
        : `Renews ${statusLabel.toLowerCase()}${priceStr}`;
    }
    case 'celebration': {
      let ageStr = '';
      if (item.originalYear) {
        const targetYear = Number(item.targetDate.split('-')[0]);
        const age = targetYear - item.originalYear;
        if (age > 0) ageStr = ` · turning ${age}`;
      }
      return `${statusLabel}${ageStr}`;
    }
    case 'appointment':
      return `${statusLabel} at ${formatTo12Hour(item.time)}`;
    case 'general':
    default:
      return item.notes ? `${item.notes}` : 'Unsorted · Tap to organize';
  }
}

function getFooterSummary(item: EKeepItem): string | null {
  if (item.category === 'celebration') {
    const parts = [item.targetDate, item.celebrationType === 'anniversary' ? 'Anniversary' : 'Birthday'];
    if (item.notes) parts.push(item.notes);
    return parts.join(' · ');
  }
  if (item.category === 'appointment') {
    const parts = [item.targetDate, formatTo12Hour(item.time)];
    if (item.location) parts.push(item.location);
    return parts.join(' · ');
  }
  return item.notes || null;
}

export const TimelineCard = memo(function TimelineCard({
  item,
  onPress,
  showExtraFooter = false,
}: TimelineCardProps) {
  const { colors, mode } = useTheme();
  const meta = CATEGORY_META[item.category] || CATEGORY_META.general;
  const brand = item.category === 'subscription' ? getBrandMeta(item.title) : null;
  const badgeBg = brand
    ? mode === 'dark'
      ? brand.darkBg
      : brand.bg
    : mode === 'dark'
    ? meta.darkBgColor
    : meta.bgColor;
  const appointmentTime = item.category === 'appointment' ? item.time : undefined;
  const status = getRelativeTimeStatus(item.targetDate, appointmentTime);

  const pillLabel =
    item.category === 'subscription' && item.noBillingDate
      ? 'No end date'
      : item.category === 'general'
      ? 'Unsorted'
      : item.category === 'appointment' && !status.isOverdue
      ? formatTo12Hour(item.time)
      : status.label;

  const extraFooter = showExtraFooter ? getFooterSummary(item) : null;
  const subtitleText = getSubtitle(item, status.label);
  const isOverdueVisual =
    item.category === 'subscription' && item.noBillingDate ? false : status.isOverdue;

  return (
    <TapPressable
      accessibilityLabel={`${item.title}, ${subtitleText}, ${pillLabel}`}
      onPress={() => onPress(item)}
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      <View style={styles.mainRow}>
        <View style={[styles.iconBox, { backgroundColor: badgeBg }]}>
          {item.category === 'subscription' ? (
            <SubscriptionIcon title={item.title} size={18} />
          ) : (
            getCategoryIcon(item, meta.color)
          )}
        </View>

        <View style={styles.contentCol}>
          <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]} numberOfLines={1}>
            {subtitleText}
          </Text>

          <View style={styles.bottomRow}>
            <View
              style={[
                styles.statusPill,
                { backgroundColor: isOverdueVisual ? colors.dangerBg : badgeBg },
              ]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  { color: isOverdueVisual ? colors.danger : meta.color },
                ]}
              >
                {pillLabel}
              </Text>
            </View>

            <View style={styles.detailsLink}>
              <Text style={[styles.detailsText, { color: colors.primaryAccent }]}>
                {item.category === 'general' ? 'Organize' : 'Details'}
              </Text>
              <ArrowRight size={13} color={colors.primaryAccent} />
            </View>
          </View>
        </View>
      </View>

      {extraFooter ? (
        <Text
          style={[styles.extraFooter, { borderTopColor: colors.surfaceMuted, color: colors.textMuted }]}
          numberOfLines={2}
        >
          {extraFooter}
        </Text>
      ) : null}
    </TapPressable>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    padding: 15,
    marginBottom: 10,
    borderWidth: 1,
    overflow: 'hidden',
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  contentCol: { flex: 1 },
  title: { fontSize: 15, fontWeight: '700', marginBottom: 2 },
  subtitle: { fontSize: 13, marginBottom: 10 },
  bottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  statusPillText: { fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  detailsLink: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  detailsText: { fontSize: 12, fontWeight: '700' },
  extraFooter: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    fontSize: 12,
    lineHeight: 17,
  },
});
