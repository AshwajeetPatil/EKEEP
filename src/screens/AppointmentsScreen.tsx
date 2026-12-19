// src/screens/AppointmentsScreen.tsx
import React, { memo, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppointmentItem, EKeepItem } from '../types';
import { useTheme } from '../theme/ThemeContext';
import { TimelineCard } from '../components/TimelineCard';

interface AppointmentsScreenProps {
  items: EKeepItem[];
  onSelectItem: (item: EKeepItem) => void;
}

export const AppointmentsScreen = memo(function AppointmentsScreen({
  items,
  onSelectItem,
}: AppointmentsScreenProps) {
  const { colors } = useTheme();
  const appointments = useMemo(
    () => items.filter((i): i is AppointmentItem => i.category === 'appointment'),
    [items]
  );

  return (
    <View>
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Scheduled</Text>
          <Text style={[styles.sectionCount, { color: colors.textMuted }]}>
            {appointments.length} ITEMS
          </Text>
        </View>

        {appointments.length === 0 ? (
          <View
            style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              No appointments scheduled. Tap + to add one.
            </Text>
          </View>
        ) : (
          appointments.map((item) => (
            <TimelineCard key={item.id} item={item} onPress={onSelectItem} showExtraFooter />
          ))
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  section: { marginTop: 16 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  sectionCount: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  emptyCard: { borderRadius: 16, padding: 20, alignItems: 'center', borderWidth: 1 },
  emptyText: { fontSize: 13 },
});
