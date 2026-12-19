// src/screens/CelebrationsScreen.tsx
import React, { memo, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CelebrationItem, EKeepItem } from '../types';
import { useTheme } from '../theme/ThemeContext';
import { TimelineCard } from '../components/TimelineCard';

interface CelebrationsScreenProps {
  items: EKeepItem[];
  onSelectItem: (item: EKeepItem) => void;
}

export const CelebrationsScreen = memo(function CelebrationsScreen({
  items,
  onSelectItem,
}: CelebrationsScreenProps) {
  const { colors } = useTheme();
  const celebrations = useMemo(
    () =>
      items.filter(
        (i): i is CelebrationItem =>
          i.category === 'celebration' && i.celebrationType !== 'birthday'
      ),
    [items]
  );

  return (
    <View>
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>All Celebrations</Text>
          <Text style={[styles.sectionCount, { color: colors.textMuted }]}>
            {celebrations.length} ITEMS
          </Text>
        </View>

        {celebrations.length === 0 ? (
          <View
            style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              No celebrations yet. Tap + to add one.
            </Text>
          </View>
        ) : (
          celebrations.map((item) => (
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
