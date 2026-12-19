// src/components/SpendPulse.tsx
import React, { memo, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { EKeepItem, SubscriptionItem } from '../types';
import { formatCurrency, HIT_SLOP } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import { getRelativeTimeStatus } from '../utils/dateUtils';
import { formatCycleSuffix, getBrandMeta, normalizeMonthlyCost } from '../utils/presets';
import { SubscriptionIcon } from './SubscriptionIcon';
import { TapPressable } from './TapPressable';

interface SpendPulseProps {
  items: EKeepItem[];
  onSelectItem?: (item: EKeepItem) => void;
}

export const SpendPulse = memo(function SpendPulse({ items, onSelectItem }: SpendPulseProps) {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';
  const [showAll, setShowAll] = useState(false);

  const { allSubs, totalINR, totalUSD, activeTrialsCount, endingSoonCount, recurringCount } =
    useMemo(() => {
      const subs = items
        .filter((i): i is SubscriptionItem => i.category === 'subscription')
        .sort((a, b) => {
          if (a.isTrial !== b.isTrial) return a.isTrial ? -1 : 1;
          if (Boolean(a.noBillingDate) !== Boolean(b.noBillingDate)) {
            return a.noBillingDate ? 1 : -1;
          }
          return a.targetDate.localeCompare(b.targetDate);
        });
      const recurring = subs.filter((s) => !s.isTrial && s.autoRenew !== false);
      const trials = subs.filter((s) => s.isTrial);

      const inr = Math.round(
        recurring
          .filter((s) => (s.currency || 'INR') === 'INR')
          .reduce((sum, s) => sum + normalizeMonthlyCost(s.cost || 0, s.billingCycle), 0)
      );
      const usd = Number(
        recurring
          .filter((s) => s.currency === 'USD')
          .reduce((sum, s) => sum + normalizeMonthlyCost(s.cost || 0, s.billingCycle), 0)
          .toFixed(2)
      );

      const endingSoon = trials.filter((t) => {
        const st = getRelativeTimeStatus(t.targetDate);
        return st.isOverdue || st.daysRemaining <= 3;
      }).length;

      return {
        allSubs: subs,
        totalINR: inr,
        totalUSD: usd,
        activeTrialsCount: trials.length,
        endingSoonCount: endingSoon,
        recurringCount: recurring.length,
      };
    }, [items]);

  const spendDisplay =
    totalINR > 0 && totalUSD > 0
      ? `${formatCurrency(totalINR, 'INR')} + ${formatCurrency(totalUSD, 'USD')}`
      : totalUSD > 0
      ? formatCurrency(totalUSD, 'USD')
      : formatCurrency(totalINR, 'INR');

  const visibleSubs = showAll ? allSubs : allSubs.slice(0, 3);

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Subscription &amp; Trials</Text>
        {allSubs.length > 3 ? (
          <TapPressable
            onPress={() => setShowAll((prev) => !prev)}
            hitSlop={HIT_SLOP}
            disableRipple
            accessibilityLabel={showAll ? 'Show fewer subscriptions' : `View all ${allSubs.length} subscriptions`}
          >
            <Text style={[styles.viewAllText, { color: colors.primaryAccent }]}>
              {showAll ? 'Show less' : `View all (${allSubs.length})`}
            </Text>
          </TapPressable>
        ) : (
          <Text style={[styles.tag, { color: colors.textMuted }]}>MONTHLY OVERVIEW</Text>
        )}
      </View>

      {/* Upcoming Trials & Subscriptions List */}
      {visibleSubs.length > 0 ? (
        <View style={styles.subList}>
          {visibleSubs.map((sub) => {
            const st = getRelativeTimeStatus(sub.targetDate);
            const brand = getBrandMeta(sub.title);
            const badgeBg = isDark ? brand.darkBg : brand.bg;
            const isPass = !sub.isTrial && sub.autoRenew === false;
            const cycleTag = sub.isTrial || isPass ? '' : formatCycleSuffix(sub.billingCycle);
            const priceLabel =
              sub.cost > 0
                ? `${formatCurrency(sub.cost, sub.currency)}${cycleTag}`
                : sub.noBillingDate
                ? 'No date'
                : sub.isTrial
                ? 'No payment'
                : isPass
                ? 'Offer / Coins'
                : 'Free';
            const metaLine = sub.noBillingDate
              ? `${isPass ? 'Offer pass' : 'Active'} · No end date`
              : sub.isTrial
              ? `Free Trial · ${st.label}`
              : isPass
              ? `Offer pass · ${st.label}`
              : `Recurring · ${st.label}`;

            return (
              <TapPressable
                key={sub.id}
                accessibilityLabel={`${sub.title}, ${metaLine}, ${priceLabel}`}
                style={[
                  styles.subRowCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
                onPress={() => onSelectItem?.(sub)}
              >
                <View style={[styles.subIconBox, { backgroundColor: badgeBg }]}>
                  <SubscriptionIcon title={sub.title} size={17} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.subRowTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                    {sub.title}
                  </Text>
                  <Text style={[styles.subRowMeta, { color: colors.textMuted }]} numberOfLines={1}>
                    {metaLine}
                  </Text>
                </View>
                <View style={[styles.pricePill, { backgroundColor: colors.surfaceMuted }]}>
                  <Text style={[styles.pricePillText, { color: colors.textPrimary }]}>
                    {priceLabel}
                  </Text>
                </View>
              </TapPressable>
            );
          })}
        </View>
      ) : null}

      {/* Spend Summary Cards Beneath */}
      <View style={styles.grid}>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardLabel, { color: colors.textMuted }]}>MONTHLY RECURRING</Text>
          <Text
            style={[styles.cardValue, { color: colors.textPrimary }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {spendDisplay}
          </Text>
          <Text style={[styles.cardSub, { color: colors.textMuted }]} numberOfLines={1}>
            {recurringCount > 0
              ? `${recurringCount} active ${recurringCount === 1 ? 'subscription' : 'subscriptions'}`
              : 'No paid subs yet'}
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardLabel, { color: colors.textMuted }]}>ACTIVE TRIALS</Text>
          <Text style={[styles.cardValue, { color: colors.textPrimary }]}>
            {String(activeTrialsCount).padStart(2, '0')}
          </Text>
          <Text style={[styles.cardSub, { color: colors.textMuted }]} numberOfLines={1}>
            {endingSoonCount > 0
              ? `${endingSoonCount} ending soon`
              : activeTrialsCount > 0
              ? 'None ending soon'
              : 'All clear'}
          </Text>
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  section: { marginTop: 20 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  title: { fontSize: 16, fontWeight: '700' },
  tag: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  viewAllText: { fontSize: 12, fontWeight: '700' },
  subList: { gap: 8, marginBottom: 10 },
  subRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderWidth: 1,
    overflow: 'hidden',
  },
  subIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subRowTitle: { fontSize: 14, fontWeight: '700' },
  subRowMeta: { fontSize: 12, marginTop: 1 },
  pricePill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  pricePillText: { fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  grid: { flexDirection: 'row', gap: 12, alignItems: 'stretch' },
  card: {
    flex: 1,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    justifyContent: 'space-between',
  },
  cardLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6, marginBottom: 8 },
  cardValue: { fontSize: 22, fontWeight: '800', marginBottom: 4, fontVariant: ['tabular-nums'] },
  cardSub: { fontSize: 11 },
});
