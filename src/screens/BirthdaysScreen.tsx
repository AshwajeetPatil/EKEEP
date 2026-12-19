// src/screens/BirthdaysScreen.tsx
import React, { memo, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Gift } from 'lucide-react-native';
import { CelebrationItem, EKeepItem } from '../types';
import { CATEGORY_META } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import { TapPressable } from '../components/TapPressable';

interface BirthdaysScreenProps {
  items: EKeepItem[];
  onSelectItem: (item: EKeepItem) => void;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const BirthdaysScreen = memo(function BirthdaysScreen({ items, onSelectItem }: BirthdaysScreenProps) {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';
  const [selectedMonth, setSelectedMonth] = useState<number | 'all'>('all');

  const birthdays = useMemo(
    () =>
      items.filter(
        (i): i is CelebrationItem =>
          i.category === 'celebration' && i.celebrationType === 'birthday'
      ),
    [items]
  );

  const groupedByMonth = useMemo(() => {
    const map: Record<number, CelebrationItem[]> = {};
    for (let m = 0; m < 12; m++) map[m] = [];

    for (const b of birthdays) {
      const parts = b.targetDate.split('-');
      const monthIdx = Math.max(0, Math.min(11, parseInt(parts[1] || '1', 10) - 1));
      map[monthIdx].push(b);
    }

    for (let m = 0; m < 12; m++) {
      map[m].sort((a, b) => a.targetDate.slice(8, 10).localeCompare(b.targetDate.slice(8, 10)));
    }

    return map;
  }, [birthdays]);

  const monthsToRender = useMemo(() => {
    if (selectedMonth === 'all') {
      return MONTHS.map((_, idx) => idx).filter((idx) => groupedByMonth[idx].length > 0);
    }
    return [selectedMonth];
  }, [selectedMonth, groupedByMonth]);

  const currentYear = new Date().getFullYear();
  const celebMeta = CATEGORY_META.celebration;

  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.monthStrip}
        contentContainerStyle={styles.monthStripContent}
      >
        <TouchableOpacity
          style={[
            styles.monthPill,
            {
              backgroundColor:
                selectedMonth === 'all'
                  ? isDark
                    ? colors.primaryAccent
                    : colors.primary
                  : colors.surface,
              borderColor:
                selectedMonth === 'all'
                  ? isDark
                    ? colors.primaryAccent
                    : colors.primary
                  : colors.border,
            },
          ]}
          onPress={() => setSelectedMonth('all')}
        >
          <Text
            style={[
              styles.monthPillText,
              { color: selectedMonth === 'all' ? '#FFFFFF' : colors.textSecondary },
            ]}
          >
            All ({birthdays.length})
          </Text>
        </TouchableOpacity>
        {SHORT_MONTHS.map((label, idx) => {
          const count = groupedByMonth[idx].length;
          const active = selectedMonth === idx;
          return (
            <TouchableOpacity
              key={label}
              style={[
                styles.monthPill,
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
              onPress={() => setSelectedMonth(idx)}
            >
              <Text
                style={[
                  styles.monthPillText,
                  { color: active ? '#FFFFFF' : colors.textSecondary },
                ]}
              >
                {label}
                {count > 0 ? ` (${count})` : ''}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View style={styles.listWrap}>
        {selectedMonth === 'all' && monthsToRender.length === 0 ? (
          <View
            style={[
              styles.emptyMonthCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.emptyMonthText, { color: colors.textMuted }]}>
              No birthdays saved yet. Tap + to add one.
            </Text>
          </View>
        ) : (
          monthsToRender.map((monthIdx) => {
            const list = groupedByMonth[monthIdx];
            return (
              <View key={MONTHS[monthIdx]} style={styles.monthSection}>
                <View style={styles.monthHeader}>
                  <Text style={[styles.monthTitle, { color: colors.textPrimary }]}>
                    {MONTHS[monthIdx]}
                  </Text>
                  <Text style={[styles.monthCount, { color: colors.textMuted }]}>
                    {list.length} {list.length === 1 ? 'BIRTHDAY' : 'BIRTHDAYS'}
                  </Text>
                </View>

                {list.length === 0 ? (
                  <View
                    style={[
                      styles.emptyMonthCard,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.emptyMonthText, { color: colors.textMuted }]}>
                      No birthdays in {MONTHS[monthIdx]}
                    </Text>
                  </View>
                ) : (
                  list.map((b) => {
                    const day = parseInt(b.targetDate.split('-')[2] || '1', 10);
                    const age = b.originalYear ? currentYear - b.originalYear : null;

                    return (
                      <TapPressable
                        key={b.id}
                        accessibilityLabel={`${b.title} birthday on ${day} ${SHORT_MONTHS[monthIdx]}`}
                        style={[
                          styles.card,
                          { backgroundColor: colors.surface, borderColor: colors.border },
                        ]}
                        onPress={() => onSelectItem(b)}
                      >
                        <View
                          style={[
                            styles.dateBox,
                            { backgroundColor: isDark ? celebMeta.darkBgColor : celebMeta.bgColor },
                          ]}
                        >
                          <Text style={[styles.dateMonth, { color: celebMeta.color }]}>
                            {SHORT_MONTHS[monthIdx]}
                          </Text>
                          <Text
                            style={[
                              styles.dateDay,
                              { color: isDark ? '#DDD6FE' : '#5B21B6' },
                            ]}
                          >
                            {day}
                          </Text>
                        </View>

                        <View style={styles.infoCol}>
                          <View style={styles.nameRow}>
                            <Text
                              style={[styles.nameText, { color: colors.textPrimary }]}
                              numberOfLines={1}
                            >
                              {b.title}
                            </Text>
                            {age !== null && age > 0 ? (
                              <View
                                style={[
                                  styles.agePill,
                                  { backgroundColor: colors.primaryAccentLight },
                                ]}
                              >
                                <Text style={[styles.agePillText, { color: colors.primaryAccent }]}>
                                  Age {age}
                                </Text>
                              </View>
                            ) : null}
                          </View>

                          {b.notes ? (
                            <View style={styles.noteRow}>
                              <Gift size={12} color={colors.primaryAccent} />
                              <Text
                                style={[styles.noteText, { color: colors.textSecondary }]}
                                numberOfLines={1}
                              >
                                {b.notes}
                              </Text>
                            </View>
                          ) : (
                            <Text style={[styles.dateFull, { color: colors.textMuted }]}>
                              {b.targetDate}
                            </Text>
                          )}
                        </View>
                      </TapPressable>
                    );
                  })
                )}
              </View>
            );
          })
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  monthStrip: { marginTop: 14 },
  monthStripContent: { gap: 8 },
  monthPill: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 18, borderWidth: 1 },
  monthPillText: { fontSize: 12, fontWeight: '600' },
  listWrap: { marginTop: 18 },
  monthSection: { marginBottom: 18 },
  monthHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  monthTitle: { fontSize: 15, fontWeight: '800' },
  monthCount: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  emptyMonthCard: {
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
  },
  emptyMonthText: { fontSize: 12 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    padding: 13,
    marginBottom: 8,
    borderWidth: 1,
    overflow: 'hidden',
  },
  dateBox: {
    width: 46,
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateMonth: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  dateDay: { fontSize: 17, fontWeight: '800', lineHeight: 20, fontVariant: ['tabular-nums'] },
  infoCol: { flex: 1 },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 3,
  },
  nameText: { fontSize: 15, fontWeight: '700', flex: 1 },
  agePill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  agePillText: { fontSize: 11, fontWeight: '700' },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  noteText: { fontSize: 12, flex: 1 },
  dateFull: { fontSize: 12 },
});
