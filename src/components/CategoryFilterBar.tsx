// src/components/CategoryFilterBar.tsx
import React, { memo } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

export type TimelineFilter =
  | 'all'
  | 'appointment'
  | 'birthday'
  | 'subscription'
  | 'household'
  | 'vehicle'
  | 'celebration'
  | 'general';

interface CategoryFilterBarProps {
  selected: TimelineFilter;
  onSelect: (filter: TimelineFilter) => void;
}

const FILTERS: { key: TimelineFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'appointment', label: 'Appointments' },
  { key: 'birthday', label: 'Birthdays' },
  { key: 'subscription', label: 'Trials & Subs' },
  { key: 'household', label: 'Household' },
  { key: 'vehicle', label: 'Vehicle' },
  { key: 'celebration', label: 'Celebrations' },
  { key: 'general', label: 'Unsorted' },
];

export const CategoryFilterBar = memo(function CategoryFilterBar({
  selected,
  onSelect,
}: CategoryFilterBarProps) {
  const { colors, mode } = useTheme();
  return (
    <View style={styles.wrapper}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {FILTERS.map((f) => {
          const isSelected = selected === f.key;
          return (
            <TouchableOpacity
              key={f.key}
              activeOpacity={0.75}
              onPress={() => onSelect(f.key)}
              style={[
                styles.pill,
                { backgroundColor: colors.surface, borderColor: colors.border },
                isSelected && {
                  backgroundColor: mode === 'dark' ? colors.primaryAccent : colors.primary,
                  borderColor: mode === 'dark' ? colors.primaryAccent : colors.primary,
                },
              ]}
            >
              <Text
                style={[
                  styles.pillText,
                  { color: colors.textSecondary },
                  isSelected && styles.pillTextSelected,
                ]}
              >
                {f.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 12,
  },
  scrollContent: {
    gap: 8,
  },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 13,
    fontWeight: '600',
  },
  pillTextSelected: {
    color: '#FFFFFF',
  },
});
