// src/components/DatePickerField.tsx
import React, { useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { HIT_SLOP } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import { addDaysToDate, addMonthsToDate, getTodayDateString } from '../utils/dateUtils';

export interface DateQuickOption {
  label: string;
  days?: number;
  months?: number;
  absolute?: boolean;
}

interface DatePickerFieldProps {
  label: string;
  value: string;
  onChange: (date: string) => void;
  quickOptions?: DateQuickOption[];
  hideYear?: boolean;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const YEARS_LIST = Array.from({ length: 96 }, (_, i) => 2035 - i); // 2035 down to 1940

function formatHumanDate(iso: string, hideYear = false): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return hideYear
    ? `${d} ${SHORT_MONTHS[m - 1] || ''}`
    : `${d} ${SHORT_MONTHS[m - 1] || ''} ${y}`;
}

const DEFAULT_QUICK_OPTIONS: DateQuickOption[] = [
  { label: '+1 Week', days: 7 },
  { label: '+1 Month', months: 1 },
  { label: '+3 Months', months: 3 },
  { label: '+6 Months', months: 6 },
  { label: '+1 Year', months: 12 },
];

function applyDateDelta(baseDate: string, opt: DateQuickOption): string {
  if (opt.months) return addMonthsToDate(baseDate, opt.months);
  return addDaysToDate(baseDate, opt.days || 0);
}

export function DatePickerField({
  label,
  value,
  onChange,
  quickOptions = DEFAULT_QUICK_OPTIONS,
  hideYear = false,
}: DatePickerFieldProps) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [pickerView, setPickerView] = useState<'days' | 'months' | 'years'>('days');
  const today = getTodayDateString();

  const parsed = useMemo(() => {
    const [y, m, d] = (value || today).split('-').map(Number);
    return {
      year: y || new Date().getFullYear(),
      month: (m || new Date().getMonth() + 1) - 1,
      day: d || new Date().getDate(),
    };
  }, [value, today]);

  const [viewYear, setViewYear] = useState(parsed.year);
  const [viewMonth, setViewMonth] = useState(parsed.month);

  const openModal = () => {
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
    setPickerView('days');
    setOpen(true);
  };

  const daysInMonth = useMemo(() => {
    return new Date(viewYear, viewMonth + 1, 0).getDate();
  }, [viewYear, viewMonth]);

  const firstDayOffset = useMemo(() => {
    return new Date(viewYear, viewMonth, 1).getDay();
  }, [viewYear, viewMonth]);

  const handleSelectDay = (day: number) => {
    const mm = String(viewMonth + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    onChange(`${viewYear}-${mm}-${dd}`);
    setOpen(false);
  };

  const shiftMonth = (delta: number) => {
    let nextM = viewMonth + delta;
    let nextY = viewYear;
    if (nextM < 0) {
      nextM = 11;
      nextY -= 1;
    } else if (nextM > 11) {
      nextM = 0;
      nextY += 1;
    }
    setViewMonth(nextM);
    setViewYear(nextY);
  };

  return (
    <View>
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      <TouchableOpacity
        activeOpacity={0.8}
        style={[styles.trigger, { backgroundColor: colors.surface, borderColor: colors.border }]}
        onPress={openModal}
      >
        <Calendar size={18} color={colors.primaryAccent} />
        <Text style={[styles.triggerText, { color: colors.textPrimary }]}>
          {formatHumanDate(value, hideYear)}
        </Text>
        <Text style={[styles.tapHint, { color: colors.primaryAccent }]}>Tap to pick</Text>
      </TouchableOpacity>

      {/* Quick Pre-Options with active pressed state */}
      {quickOptions.length > 0 && (
        <View style={styles.quickRow}>
          {value !== today && quickOptions.some((o) => !o.absolute) && !quickOptions.some((o) => o.absolute && o.days === 0) ? (
            <TouchableOpacity
              style={[styles.quickChip, { backgroundColor: colors.surfaceMuted }]}
              onPress={() => onChange(today)}
            >
              <Text style={[styles.quickChipText, { color: colors.primaryAccent }]}>Today</Text>
            </TouchableOpacity>
          ) : null}
          {quickOptions.map((opt) => {
            const targetFromToday = applyDateDelta(today, opt);
            const isActive = targetFromToday === value;
            const handleQuickPress = () => {
              if (opt.absolute) {
                onChange(targetFromToday);
              } else {
                const base = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : today;
                onChange(applyDateDelta(base, opt));
              }
            };
            return (
              <TouchableOpacity
                key={opt.label}
                style={[
                  styles.quickChip,
                  { backgroundColor: isActive ? colors.primaryAccent : colors.surfaceMuted },
                ]}
                onPress={handleQuickPress}
              >
                <Text
                  style={[
                    styles.quickChipText,
                    { color: isActive ? '#FFFFFF' : colors.textSecondary },
                  ]}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* Visual Calendar Modal */}
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        {open ? (
        <View style={styles.backdrop}>
          <View style={[styles.dialog, { backgroundColor: colors.surface }]}>
            <View style={styles.dialogHeader}>
              <Text style={[styles.dialogTitle, { color: colors.textPrimary }]}>
                {pickerView === 'years'
                  ? 'Select Year'
                  : pickerView === 'months'
                  ? 'Select Month'
                  : 'Select Date'}
              </Text>
              <TouchableOpacity
                onPress={() => setOpen(false)}
                style={styles.closeBtn}
                hitSlop={HIT_SLOP}
                accessibilityLabel="Close date picker"
              >
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Fast Year & Month Header */}
            {!hideYear && (
              <View style={[styles.navRow, { backgroundColor: colors.bg }]}>
                <TouchableOpacity onPress={() => setViewYear((y) => y - 1)} style={styles.navBtn}>
                  <ChevronLeft size={18} color={colors.textPrimary} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setPickerView((v) => (v === 'years' ? 'days' : 'years'))}
                  style={styles.tapHeaderBtn}
                >
                  <Text style={[styles.navLabel, { color: colors.primaryAccent }]}>
                    {viewYear} ▾
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setViewYear((y) => y + 1)} style={styles.navBtn}>
                  <ChevronRight size={18} color={colors.textPrimary} />
                </TouchableOpacity>
              </View>
            )}

            <View style={[styles.navRow, { backgroundColor: colors.bg }]}>
              <TouchableOpacity onPress={() => shiftMonth(-1)} style={styles.navBtn}>
                <ChevronLeft size={18} color={colors.textPrimary} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setPickerView((v) => (v === 'months' ? 'days' : 'months'))}
                style={styles.tapHeaderBtn}
              >
                <Text style={[styles.navLabel, { color: colors.primaryAccent }]}>
                  {MONTH_NAMES[viewMonth]} ▾
                </Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => shiftMonth(1)} style={styles.navBtn}>
                <ChevronRight size={18} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            {pickerView === 'years' ? (
              <ScrollView style={styles.fastScroll} contentContainerStyle={styles.fastGrid}>
                {YEARS_LIST.map((yr) => {
                  const selected = yr === viewYear;
                  return (
                    <TouchableOpacity
                      key={yr}
                      style={[
                        styles.fastCell,
                        { backgroundColor: selected ? colors.primaryAccent : colors.bg },
                      ]}
                      onPress={() => {
                        setViewYear(yr);
                        setPickerView('months');
                      }}
                    >
                      <Text
                        style={[
                          styles.fastCellText,
                          { color: selected ? '#FFFFFF' : colors.textPrimary },
                        ]}
                      >
                        {yr}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : pickerView === 'months' ? (
              <View style={styles.fastGrid}>
                {SHORT_MONTHS.map((mName, idx) => {
                  const selected = idx === viewMonth;
                  return (
                    <TouchableOpacity
                      key={mName}
                      style={[
                        styles.fastCell,
                        { backgroundColor: selected ? colors.primaryAccent : colors.bg },
                      ]}
                      onPress={() => {
                        setViewMonth(idx);
                        setPickerView('days');
                      }}
                    >
                      <Text
                        style={[
                          styles.fastCellText,
                          { color: selected ? '#FFFFFF' : colors.textPrimary },
                        ]}
                      >
                        {mName}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : (
              <>
                <View style={styles.weekRow}>
                  {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, idx) => (
                    <Text key={idx} style={[styles.weekCell, { color: colors.textMuted }]}>
                      {d}
                    </Text>
                  ))}
                </View>

                <View style={styles.grid}>
                  {Array.from({ length: firstDayOffset }).map((_, i) => (
                    <View key={`empty_${i}`} style={styles.dayCell} />
                  ))}
                  {Array.from({ length: daysInMonth }).map((_, idx) => {
                    const day = idx + 1;
                    const mm = String(viewMonth + 1).padStart(2, '0');
                    const dd = String(day).padStart(2, '0');
                    const iso = `${viewYear}-${mm}-${dd}`;
                    const isSelected = iso === value;
                    const isToday = iso === today;

                    return (
                      <TouchableOpacity
                        key={day}
                        style={[
                          styles.dayCell,
                          isSelected && { backgroundColor: colors.primaryAccent },
                          !isSelected && isToday && { borderWidth: 1, borderColor: colors.primaryAccent },
                        ]}
                        onPress={() => handleSelectDay(day)}
                      >
                        <Text
                          style={[
                            styles.dayText,
                            { color: colors.textPrimary },
                            isSelected && styles.dayTextSelected,
                            !isSelected && isToday && { color: colors.primaryAccent, fontWeight: '800' },
                          ]}
                        >
                          {day}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}
          </View>
        </View>
        ) : null}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 12,
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  triggerText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
  },
  tapHint: {
    fontSize: 12,
    fontWeight: '600',
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  quickChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 17, 32, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  dialog: {
    borderRadius: 20,
    padding: 18,
  },
  dialogHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  dialogTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  closeBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -8,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  navBtn: { padding: 4 },
  tapHeaderBtn: { paddingHorizontal: 12, paddingVertical: 2 },
  navLabel: { fontSize: 14, fontWeight: '700' },
  fastScroll: { maxHeight: 240 },
  fastGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 8,
    justifyContent: 'center',
  },
  fastCell: {
    width: '22%',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  fastCellText: {
    fontSize: 13,
    fontWeight: '700',
  },
  weekRow: {
    flexDirection: 'row',
    marginTop: 6,
    marginBottom: 4,
  },
  weekCell: {
    width: '14.28%',
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  dayText: {
    fontSize: 13,
    fontWeight: '600',
  },
  dayTextSelected: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
});
