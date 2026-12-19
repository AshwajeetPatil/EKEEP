// src/components/EmptyState.tsx
import React, { memo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BellRing } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';

interface EmptyStateProps {
  title: string;
  subtitle: string;
  onAddPress: () => void;
}

export const EmptyState = memo(function EmptyState({ title, subtitle, onAddPress }: EmptyStateProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.container}>
      <View style={[styles.iconCircle, { backgroundColor: colors.primaryAccentLight }]}>
        <BellRing size={32} color={colors.primaryAccent} />
      </View>
      <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>

      <TouchableOpacity
        activeOpacity={0.8}
        style={[styles.primaryBtn, { backgroundColor: colors.primaryAccent }]}
        onPress={onAddPress}
      >
        <Text style={styles.primaryBtnText}>Add Your First Item</Text>
      </TouchableOpacity>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 56,
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  primaryBtn: {
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: 14,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
});
