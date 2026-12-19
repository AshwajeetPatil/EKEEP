// src/components/TapPressable.tsx
import React from 'react';
import { Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

interface TapPressableProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  pressedOpacity?: number;
  disableRipple?: boolean;
  rippleColor?: string;
}

/**
 * Tactile Pressable wrapper:
 * - Provides Android ripple inside rounded containers without layout shift
 * - Consistent opacity feedback across iOS & Android
 * - Defaults to accessibilityRole="button" when interactive
 */
export function TapPressable({
  style,
  pressedOpacity = 0.78,
  disableRipple = false,
  rippleColor,
  accessibilityRole = 'button',
  android_ripple,
  ...rest
}: TapPressableProps) {
  const { mode } = useTheme();
  const defaultRipple =
    mode === 'dark' ? 'rgba(255, 255, 255, 0.12)' : 'rgba(19, 27, 46, 0.08)';

  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      android_ripple={
        disableRipple
          ? undefined
          : android_ripple || {
              color: rippleColor || defaultRipple,
              borderless: false,
            }
      }
      style={({ pressed }) => [style, pressed && { opacity: pressedOpacity }]}
      {...rest}
    />
  );
}
