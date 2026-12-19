// src/components/TimePickerField.tsx
import React, { useMemo, useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Clock, X } from 'lucide-react-native';
import { HIT_SLOP } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import { formatTo12Hour } from '../utils/dateUtils';

interface TimePickerFieldProps {
  label: string;
  value: string; // 24-hr 'HH:MM'
  onChange: (time24: string) => void;
}

const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];

export function TimePickerField({ label, value, onChange }: TimePickerFieldProps) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);

  const parsed = useMemo(() => {
    const [hStr, mStr] = (value || '09:00').split(':');
    const h24 = parseInt(hStr || '9', 10);
    const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 || 12;
    const min = (mStr || '00').padStart(2, '0');
    return { h12, min, period };
  }, [value]);

  const [selHour, setSelHour] = useState(parsed.h12);
  const [selMin, setSelMin] = useState(parsed.min);
  const [selPeriod, setSelPeriod] = useState<'AM' | 'PM'>(parsed.period);

  const openPicker = () => {
    setSelHour(parsed.h12);
    setSelMin(parsed.min);
    setSelPeriod(parsed.period);
    setOpen(true);
  };

  const applyTime = () => {
    let h24 = selHour % 12;
    if (selPeriod === 'PM') h24 += 12;
    const formatted = `${String(h24).padStart(2, '0')}:${selMin}`;
    onChange(formatted);
    setOpen(false);
  };

  return (
    <View>
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      <TouchableOpacity
        activeOpacity={0.8}
        style={[styles.trigger, { backgroundColor: colors.surface, borderColor: colors.border }]}
        onPress={openPicker}
      >
        <Clock size={18} color={colors.primaryAccent} />
        <Text style={[styles.triggerText, { color: colors.textPrimary }]}>
          {formatTo12Hour(value)}
        </Text>
        <Text style={[styles.tapHint, { color: colors.primaryAccent }]}>Tap to pick</Text>
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        {open ? (
        <View style={styles.backdrop}>
          <View style={[styles.dialog, { backgroundColor: colors.surface }]}>
            <View style={styles.dialogHeader}>
              <Text style={[styles.dialogTitle, { color: colors.textPrimary }]}>
                Select Time (12-Hour)
              </Text>
              <TouchableOpacity
                onPress={() => setOpen(false)}
                hitSlop={HIT_SLOP}
                accessibilityLabel="Close time picker"
              >
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* AM / PM Toggle */}
            <View style={styles.periodRow}>
              {(['AM', 'PM'] as const).map((p) => {
                const active = selPeriod === p;
                return (
                  <TouchableOpacity
                    key={p}
                    style={[
                      styles.periodBtn,
                      { backgroundColor: active ? colors.primaryAccent : colors.bg },
                    ]}
                    onPress={() => setSelPeriod(p)}
                  >
                    <Text
                      style={[
                        styles.periodText,
                        { color: active ? '#FFFFFF' : colors.textPrimary },
                      ]}
                    >
                      {p}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.subLabel, { color: colors.textMuted }]}>Hour</Text>
            <View style={styles.grid}>
              {HOURS_12.map((h) => {
                const active = selHour === h;
                return (
                  <TouchableOpacity
                    key={h}
                    style={[
                      styles.cell,
                      { backgroundColor: active ? colors.primaryAccent : colors.bg },
                    ]}
                    onPress={() => setSelHour(h)}
                  >
                    <Text
                      style={[
                        styles.cellText,
                        { color: active ? '#FFFFFF' : colors.textPrimary },
                      ]}
                    >
                      {h}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.subLabel, { color: colors.textMuted }]}>Minute</Text>
            <View style={styles.grid}>
              {MINUTES.map((m) => {
                const active = selMin === m;
                return (
                  <TouchableOpacity
                    key={m}
                    style={[
                      styles.cell,
                      { backgroundColor: active ? colors.primaryAccent : colors.bg },
                    ]}
                    onPress={() => setSelMin(m)}
                  >
                    <Text
                      style={[
                        styles.cellText,
                        { color: active ? '#FFFFFF' : colors.textPrimary },
                      ]}
                    >
                      :{m}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              style={[styles.confirmBtn, { backgroundColor: colors.primaryAccent }]}
              onPress={applyTime}
            >
              <Text style={styles.confirmBtnText}>
                Set {selHour}:{selMin} {selPeriod}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
        ) : null}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '600', marginBottom: 6, marginTop: 12 },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  triggerText: { flex: 1, fontSize: 15, fontWeight: '600' },
  tapHint: { fontSize: 12, fontWeight: '600' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 17, 32, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  dialog: { borderRadius: 20, padding: 18 },
  dialogHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  dialogTitle: { fontSize: 16, fontWeight: '800' },
  periodRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  periodBtn: { flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: 'center' },
  periodText: { fontSize: 14, fontWeight: '800' },
  subLabel: { fontSize: 11, fontWeight: '700', marginTop: 8, marginBottom: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: {
    width: '22.5%',
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
  },
  cellText: { fontSize: 13, fontWeight: '700' },
  confirmBtn: {
    marginTop: 16,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  confirmBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
