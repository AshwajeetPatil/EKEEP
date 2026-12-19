// src/screens/SubscriptionsScreen.tsx
import React, { memo, useMemo } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { ArrowUpRight } from 'lucide-react-native';
import { EKeepItem, SubscriptionItem } from '../types';
import { formatCurrency } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import { getRelativeTimeStatus } from '../utils/dateUtils';
import {
  formatCycleSuffix,
  getBrandMeta,
  isSafeHttpUrl,
  normalizeMonthlyCost,
} from '../utils/presets';
import { SubscriptionIcon } from '../components/SubscriptionIcon';
import { TimelineCard } from '../components/TimelineCard';
import { TapPressable } from '../components/TapPressable';

interface SubscriptionsScreenProps {
  items: EKeepItem[];
  onCancelTrial: (id: string) => void;
  onConvertTrial: (id: string) => void;
  onSelectItem: (item: EKeepItem) => void;
}

export const SubscriptionsScreen = memo(function SubscriptionsScreen({
  items,
  onCancelTrial,
  onConvertTrial,
  onSelectItem,
}: SubscriptionsScreenProps) {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';

  const { trials, passes, recurring, totalINR, totalUSD } = useMemo(() => {
    const subs = items.filter((i): i is SubscriptionItem => i.category === 'subscription');
    const t = subs.filter((s) => s.isTrial);
    const p = subs.filter((s) => !s.isTrial && s.autoRenew === false);
    const r = subs.filter((s) => !s.isTrial && s.autoRenew !== false);
    const inr = Math.round(
      r
        .filter((s) => (s.currency || 'INR') === 'INR')
        .reduce((sum, s) => sum + normalizeMonthlyCost(s.cost || 0, s.billingCycle), 0)
    );
    const usd = Number(
      r
        .filter((s) => s.currency === 'USD')
        .reduce((sum, s) => sum + normalizeMonthlyCost(s.cost || 0, s.billingCycle), 0)
        .toFixed(2)
    );
    return { trials: t, passes: p, recurring: r, totalINR: inr, totalUSD: usd };
  }, [items]);

  const burnDisplay =
    totalINR > 0 && totalUSD > 0
      ? `${formatCurrency(totalINR, 'INR')} + ${formatCurrency(totalUSD, 'USD')}`
      : totalUSD > 0
      ? formatCurrency(totalUSD, 'USD')
      : formatCurrency(totalINR, 'INR');

  return (
    <View>
      <View
        style={[
          styles.burnCard,
          { backgroundColor: isDark ? '#151E32' : '#131B2E', borderColor: colors.border },
          isDark && { borderWidth: 1 },
        ]}
      >
        <Text style={styles.burnLabel}>TOTAL MONTHLY BURN</Text>
        <Text style={styles.burnAmount} numberOfLines={1} adjustsFontSizeToFit>
          {burnDisplay}
        </Text>
        <View style={styles.burnDivider} />
        <View style={styles.burnFooter}>
          <Text style={styles.burnFooterLabel}>
            {totalINR > 0
              ? `≈ ${formatCurrency(totalINR * 12, 'INR')}/yr`
              : totalUSD > 0
              ? `≈ ${formatCurrency(Number((totalUSD * 12).toFixed(2)), 'USD')}/yr`
              : 'Active Free Trials'}
          </Text>
          <Text style={styles.burnFooterValue}>
            {String(trials.length).padStart(2, '0')} Trials
          </Text>
        </View>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Active free trials</Text>
          <Text style={[styles.sectionTag, { color: colors.textMuted }]}>ACTION REQUIRED</Text>
        </View>

        {trials.length === 0 ? (
          <View
            style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>No active free trials.</Text>
          </View>
        ) : (
          trials.map((trial) => {
            const status = getRelativeTimeStatus(trial.targetDate);
            const daysLeft = Math.max(0, status.daysRemaining);
            const ratio = Math.min(0.95, Math.max(0.2, (30 - daysLeft) / 30));
            const brand = getBrandMeta(trial.title);

            return (
              <View
                key={trial.id}
                style={[
                  styles.trialCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={styles.trialTopRow}>
                  <View
                    style={[
                      styles.brandBadge,
                      { backgroundColor: isDark ? brand.darkBg : brand.bg },
                    ]}
                  >
                    <SubscriptionIcon title={trial.title} size={16} />
                  </View>
                  <Text style={[styles.trialTitle, { color: colors.textPrimary }]}>
                    {trial.title}
                  </Text>
                  <View style={[styles.trialBadge, { backgroundColor: colors.dangerBg }]}>
                    <Text style={[styles.trialBadgeText, { color: colors.danger }]}>TRIAL</Text>
                  </View>
                </View>

                <Text style={[styles.trialSub, { color: colors.textMuted }]}>
                  {trial.cost > 0
                    ? `Auto-debit ${formatCurrency(trial.cost, trial.currency)}${formatCycleSuffix(
                        trial.billingCycle
                      )}${trial.paymentMethod ? ` on ${trial.paymentMethod}` : ''}`
                    : 'No payment required (Free trial)'}{' '}
                  · {status.label}
                </Text>

                <View
                  style={[
                    styles.progressTrack,
                    { backgroundColor: isDark ? '#3B1822' : '#F3D5D8' },
                  ]}
                >
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${Math.round(ratio * 100)}%`, backgroundColor: colors.danger },
                    ]}
                  />
                </View>

                <View style={styles.actionsRow}>
                  <TapPressable
                    accessibilityLabel={`Cancel trial for ${trial.title}`}
                    style={[styles.cancelBtn, { backgroundColor: colors.danger }]}
                    onPress={() => {
                      if (isSafeHttpUrl(trial.cancelUrl)) {
                        Linking.openURL(trial.cancelUrl.trim()).catch(() => onCancelTrial(trial.id));
                      } else {
                        onCancelTrial(trial.id);
                      }
                    }}
                  >
                    <Text style={styles.cancelBtnText}>Cancel trial</Text>
                    <ArrowUpRight size={13} color="#FFFFFF" />
                  </TapPressable>

                  <TapPressable
                    accessibilityLabel={`Keep and convert ${trial.title} to recurring`}
                    style={[styles.convertBtn, { backgroundColor: colors.primaryAccentLight }]}
                    onPress={() => onConvertTrial(trial.id)}
                  >
                    <Text style={[styles.convertBtnText, { color: colors.primaryAccent }]}>
                      Keep &amp; convert
                    </Text>
                  </TapPressable>
                </View>
              </View>
            );
          })
        )}
      </View>

      {passes.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Promo &amp; one-time passes
            </Text>
            <Text style={[styles.sectionTag, { color: colors.textMuted }]}>NO AUTO-RENEW</Text>
          </View>
          {passes.map((item) => (
            <TimelineCard key={item.id} item={item} onPress={onSelectItem} />
          ))}
        </View>
      ) : null}

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Recurring active</Text>
          <Text style={[styles.sectionTag, { color: colors.textMuted }]}>AUTO-RENEWING</Text>
        </View>

        {recurring.length === 0 ? (
          <View
            style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              No active recurring subscriptions.
            </Text>
          </View>
        ) : (
          recurring.map((item) => (
            <TimelineCard key={item.id} item={item} onPress={onSelectItem} />
          ))
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  burnCard: { borderRadius: 20, padding: 20, marginTop: 14 },
  burnLabel: { fontSize: 11, fontWeight: '700', color: '#94A3B8', letterSpacing: 0.8, marginBottom: 6 },
  burnAmount: { fontSize: 32, fontWeight: '800', color: '#FFFFFF', marginBottom: 16, fontVariant: ['tabular-nums'] },
  burnDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.12)', marginBottom: 12 },
  burnFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  burnFooterLabel: { fontSize: 12, color: '#94A3B8' },
  burnFooterValue: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  section: { marginTop: 22 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  sectionTag: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  trialCard: { borderRadius: 18, padding: 16, marginBottom: 12, borderWidth: 1 },
  trialTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginBottom: 4,
  },
  brandBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trialTitle: { fontSize: 16, fontWeight: '700', flex: 1 },
  trialBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  trialBadgeText: { fontSize: 11, fontWeight: '800' },
  trialSub: { fontSize: 12, marginBottom: 10 },
  progressTrack: { height: 5, borderRadius: 4, overflow: 'hidden', marginBottom: 14 },
  progressFill: { height: '100%', borderRadius: 4 },
  actionsRow: { flexDirection: 'row', gap: 10 },
  cancelBtn: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 10,
    borderRadius: 12,
    overflow: 'hidden',
  },
  cancelBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  convertBtn: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    overflow: 'hidden',
  },
  convertBtnText: { fontWeight: '700', fontSize: 13 },
  emptyCard: { borderRadius: 16, padding: 20, alignItems: 'center', borderWidth: 1 },
  emptyText: { fontSize: 13 },
});
