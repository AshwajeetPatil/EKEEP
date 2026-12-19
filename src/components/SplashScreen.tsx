// src/components/SplashScreen.tsx
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from 'react-native';
import { EkeepLogo } from './EkeepLogo';
import { useTheme } from '../theme/ThemeContext';

interface SplashScreenProps {
  onFinish: () => void;
}

export function SplashScreen({ onFinish }: SplashScreenProps) {
  const { colors } = useTheme();
  const [opacity] = useState(() => new Animated.Value(1));
  const [scale] = useState(() => new Animated.Value(0.95));
  const onFinishRef = useRef(onFinish);

  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  useEffect(() => {
    let active = true;
    let settled = false;
    let reducedTimer: ReturnType<typeof setTimeout> | undefined;

    const finish = () => {
      if (!active || settled) return;
      settled = true;
      onFinishRef.current();
    };

    // Fail-safe ceiling guarantees the app never stays stuck on SplashScreen
    const fallbackTimer = setTimeout(finish, 1800);

    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (!active || settled) return;
        if (reduced) {
          opacity.setValue(1);
          scale.setValue(1);
          reducedTimer = setTimeout(finish, 500);
          return;
        }

        Animated.sequence([
          Animated.spring(scale, {
            toValue: 1,
            friction: 7,
            tension: 65,
            useNativeDriver: true,
          }),
          Animated.delay(550),
          Animated.timing(opacity, {
            toValue: 0,
            duration: 220,
            useNativeDriver: true,
          }),
        ]).start(finish);
      })
      .catch(finish);

    return () => {
      active = false;
      clearTimeout(fallbackTimer);
      if (reducedTimer) clearTimeout(reducedTimer);
    };
    // Mount-only splash animation; callback kept fresh via onFinishRef
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <Animated.View style={[styles.centerBox, { opacity, transform: [{ scale }] }]}>
        <EkeepLogo size={42} />
        <Text style={[styles.tagline, { color: colors.textMuted }]}>
          Make efforts and keep promises.
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBox: {
    alignItems: 'center',
    gap: 10,
  },
  tagline: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
});
