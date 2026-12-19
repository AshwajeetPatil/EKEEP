// src/components/EkeepLogo.tsx
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

interface EkeepLogoProps {
  size?: number;
}

export function EkeepLogo({ size = 24 }: EkeepLogoProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Text style={[styles.text, { fontSize: size, color: colors.logoRed }]}>E</Text>
      <Text style={[styles.text, { fontSize: size, color: colors.logoBlue }]}>KEEP</Text>
      <Text style={[styles.text, { fontSize: size, color: colors.logoDot }]}>.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  text: {
    fontWeight: '900',
    letterSpacing: -0.8,
  },
});
