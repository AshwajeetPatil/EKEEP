// src/components/FloatingTabBar.tsx
import React, { ComponentRef, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useTheme } from '../theme/ThemeContext';

export const FLOATING_BAR_HEIGHT = 64;
export const FLOATING_BAR_H_MARGIN = 12;
const PILL_RADIUS = 24;
const ROW_PADDING_H = 10;
const STROKE_INSET = 0.75;
const DIP_HALF_WIDTH = 23;
const DIP_DEPTH = 9.5;

export interface FloatingTabItem<T extends string = string> {
  key: T;
  label: string;
  renderIcon: (color: string, active: boolean) => React.ReactNode;
  flex?: number;
  testID?: string;
}

export type TabBarViewRef = ComponentRef<typeof View>;

interface FloatingTabBarProps<T extends string = string> {
  tabs: FloatingTabItem<T>[];
  activeKey: T;
  onSelectTab: (key: T) => void;
  onLayoutHeight?: (totalOccupiedHeight: number) => void;
  containerRef?: React.RefObject<TabBarViewRef | null>;
  tabRefs?: React.MutableRefObject<Partial<Record<T, TabBarViewRef | null>>>;
}

function getClampedDipMetrics(
  width: number,
  radius: number,
  rawCenterX: number
): {
  cx: number;
  halfW: number;
  xLeft: number;
  xRight: number;
  yTop: number;
  r: number;
} {
  const xLeft = STROKE_INSET;
  const xRight = Math.max(xLeft + 4, width - STROKE_INSET);
  const yTop = STROKE_INSET;
  const r = Math.min(radius, (xRight - xLeft) / 2);

  const minAnchor = xLeft + r;
  const maxAnchor = xRight - r;
  const safeMinCx = Math.min(minAnchor + 12, width / 2);
  const safeMaxCx = Math.max(maxAnchor - 12, width / 2);
  const cx = Math.max(safeMinCx, Math.min(safeMaxCx, rawCenterX));
  const cornerClearance = Math.min(cx - minAnchor, maxAnchor - cx);
  const halfW = Math.max(10, Math.min(DIP_HALF_WIDTH, cornerClearance));

  return { cx, halfW, xLeft, xRight, yTop, r };
}

function buildPillWithDipPath(
  width: number,
  height: number,
  radius: number,
  rawCenterX: number
): string {
  const yBottom = Math.max(STROKE_INSET + 4, height - STROKE_INSET);
  const { cx, halfW, xLeft, xRight, yTop, r: rawR } = getClampedDipMetrics(
    width,
    radius,
    rawCenterX
  );
  const r = Math.min(rawR, (yBottom - yTop) / 2);
  const dipStart = cx - halfW;
  const dipEnd = cx + halfW;
  const yDip = yTop + DIP_DEPTH;

  return [
    `M ${xLeft + r} ${yTop}`,
    `L ${dipStart} ${yTop}`,
    `C ${cx - halfW * 0.56} ${yTop} ${cx - halfW * 0.44} ${yDip} ${cx} ${yDip}`,
    `C ${cx + halfW * 0.44} ${yDip} ${cx + halfW * 0.56} ${yTop} ${dipEnd} ${yTop}`,
    `L ${xRight - r} ${yTop}`,
    `A ${r} ${r} 0 0 1 ${xRight} ${yTop + r}`,
    `L ${xRight} ${yBottom - r}`,
    `A ${r} ${r} 0 0 1 ${xRight - r} ${yBottom}`,
    `L ${xLeft + r} ${yBottom}`,
    `A ${r} ${r} 0 0 1 ${xLeft} ${yBottom - r}`,
    `L ${xLeft} ${yTop + r}`,
    `A ${r} ${r} 0 0 1 ${xLeft + r} ${yTop}`,
    'Z',
  ].join(' ');
}

function buildTopSheenPath(
  width: number,
  radius: number,
  rawCenterX: number
): string {
  const { cx, halfW, xLeft, xRight, yTop: baseTop, r } = getClampedDipMetrics(
    width,
    radius,
    rawCenterX
  );
  const yTop = baseTop + 1.1;
  const yDip = yTop + DIP_DEPTH;
  const dipStart = cx - halfW;
  const dipEnd = cx + halfW;

  return [
    `M ${xLeft + r} ${yTop}`,
    `L ${dipStart} ${yTop}`,
    `C ${cx - halfW * 0.56} ${yTop} ${cx - halfW * 0.44} ${yDip} ${cx} ${yDip}`,
    `C ${cx + halfW * 0.44} ${yDip} ${cx + halfW * 0.56} ${yTop} ${dipEnd} ${yTop}`,
    `L ${xRight - r} ${yTop}`,
  ].join(' ');
}

interface TabButtonProps<T extends string> {
  tabKey: T;
  label: string;
  active: boolean;
  color: string;
  flex: number;
  reduceMotion: boolean;
  testID?: string;
  onSelect: (key: T) => void;
  onTabLayout: (key: T, e: LayoutChangeEvent) => void;
  onRegisterTabRef?: (key: T, node: TabBarViewRef | null) => void;
  renderIcon: (color: string, active: boolean) => React.ReactNode;
}

const FloatingTabButtonInner = memo(function FloatingTabButton<T extends string>({
  tabKey,
  label,
  active,
  color,
  flex,
  reduceMotion,
  testID,
  onSelect,
  onTabLayout,
  onRegisterTabRef,
  renderIcon,
}: TabButtonProps<T>) {
  const [activeAnim] = useState(() => new Animated.Value(active ? 1 : 0));
  const [pressAnim] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (reduceMotion) {
      activeAnim.setValue(active ? 1 : 0);
      return;
    }
    const anim = Animated.spring(activeAnim, {
      toValue: active ? 1 : 0,
      tension: 150,
      friction: 17,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [active, activeAnim, reduceMotion]);

  const handlePressIn = useCallback(() => {
    if (reduceMotion) return;
    Animated.timing(pressAnim, {
      toValue: 0.93,
      duration: 95,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [pressAnim, reduceMotion]);

  const handlePressOut = useCallback(() => {
    if (reduceMotion) return;
    Animated.timing(pressAnim, {
      toValue: 1,
      duration: 140,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [pressAnim, reduceMotion]);

  const iconTranslateY = useMemo(
    () =>
      activeAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [0, -2.5],
      }),
    [activeAnim]
  );

  const iconScale = useMemo(
    () =>
      activeAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [1, 1.09],
      }),
    [activeAnim]
  );

  const combinedScale = useMemo(
    () => Animated.multiply(iconScale, pressAnim),
    [iconScale, pressAnim]
  );

  const handlePress = useCallback(() => {
    onSelect(tabKey);
  }, [onSelect, tabKey]);

  const handleLayout = useCallback(
    (e: LayoutChangeEvent) => {
      onTabLayout(tabKey, e);
    },
    [onTabLayout, tabKey]
  );

  const handleRef = useCallback(
    (node: TabBarViewRef | null) => {
      onRegisterTabRef?.(tabKey, node);
    },
    [onRegisterTabRef, tabKey]
  );

  return (
    <Pressable
      ref={handleRef}
      collapsable={false}
      testID={testID}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onLayout={handleLayout}
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      pressRetentionOffset={{ top: 10, bottom: 10, left: 6, right: 6 }}
      style={[styles.tabItem, { flex }]}
    >
      <Animated.View
        style={[
          styles.tabInner,
          {
            transform: [
              { translateY: reduceMotion ? 0 : iconTranslateY },
              { scale: reduceMotion ? 1 : combinedScale },
            ],
          },
        ]}
      >
        <View style={styles.iconWrap}>{renderIcon(color, active)}</View>
      </Animated.View>
      <Text
        style={[
          styles.tabLabel,
          { color },
          active && styles.tabLabelActive,
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
      >
        {label}
      </Text>
    </Pressable>
  );
}) as <T extends string>(props: TabButtonProps<T>) => React.ReactElement;

export const FloatingTabBar = memo(function FloatingTabBar<T extends string = string>({
  tabs,
  activeKey,
  onSelectTab,
  onLayoutHeight,
  containerRef,
  tabRefs,
}: FloatingTabBarProps<T>) {
  const { mode, colors } = useTheme();
  const isDark = mode === 'dark';
  const insets = useSafeAreaInsets();
  const [reduceMotion, setReduceMotion] = useState(false);
  const [barWidth, setBarWidth] = useState(0);
  const [svgSeed, setSvgSeed] = useState({ width: 0, cx: 0 });
  const [tabCenters, setTabCenters] = useState<Partial<Record<T, number>>>({});

  const fillPathRef = useRef<Path>(null);
  const sheenPathRef = useRef<Path>(null);
  const [dipX] = useState(() => new Animated.Value(0));
  const hasInitializedDipRef = useRef(false);
  const barWidthRef = useRef(0);
  const lastDipXRef = useRef(0);

  const barBottomOffset = Math.max(insets.bottom, 10) + 6;
  const totalOccupiedHeight = FLOATING_BAR_HEIGHT + barBottomOffset;

  useEffect(() => {
    onLayoutHeight?.(totalOccupiedHeight);
  }, [onLayoutHeight, totalOccupiedHeight]);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduceMotion(enabled);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  const totalFlex = useMemo(
    () => tabs.reduce((sum, t) => sum + (t.flex ?? 1), 0),
    [tabs]
  );

  const fallbackCenterForKey = useCallback(
    (key: T, width: number) => {
      if (width <= 0 || totalFlex <= 0) return 0;
      const usable = Math.max(1, width - ROW_PADDING_H * 2);
      let cursor = ROW_PADDING_H;
      for (const tab of tabs) {
        const w = (usable * (tab.flex ?? 1)) / totalFlex;
        if (tab.key === key) {
          return cursor + w / 2;
        }
        cursor += w;
      }
      return width / 2;
    },
    [tabs, totalFlex]
  );

  const targetCenterX = useMemo(() => {
    if (barWidth <= 0) return 0;
    const measured = tabCenters[activeKey];
    if (typeof measured === 'number' && measured > 0) {
      return measured;
    }
    return fallbackCenterForKey(activeKey, barWidth);
  }, [activeKey, barWidth, fallbackCenterForKey, tabCenters]);

  const applyDipGeometry = useCallback((width: number, cx: number) => {
    if (width <= 0) return;
    fillPathRef.current?.setNativeProps({
      d: buildPillWithDipPath(width, FLOATING_BAR_HEIGHT, PILL_RADIUS, cx),
    });
    sheenPathRef.current?.setNativeProps({
      d: buildTopSheenPath(width, PILL_RADIUS, cx),
    });
  }, []);

  useEffect(() => {
    barWidthRef.current = barWidth;
  }, [barWidth]);

  // Drive native SVG path & accent indicator synchronously without React re-renders
  useEffect(() => {
    const listenerId = dipX.addListener(({ value }) => {
      lastDipXRef.current = value;
      applyDipGeometry(barWidthRef.current, value);
    });
    return () => {
      dipX.removeListener(listenerId);
    };
  }, [applyDipGeometry, dipX]);

  // Re-apply current dip path immediately after theme changes
  useEffect(() => {
    if (barWidthRef.current > 0 && lastDipXRef.current > 0) {
      applyDipGeometry(barWidthRef.current, lastDipXRef.current);
    }
  }, [applyDipGeometry, isDark]);

  // Snap on first layout; smoothly glide on subsequent tab changes
  useEffect(() => {
    if (barWidth <= 0 || targetCenterX <= 0) return;

    if (!hasInitializedDipRef.current) {
      hasInitializedDipRef.current = true;
      lastDipXRef.current = targetCenterX;
      dipX.setValue(targetCenterX);
      applyDipGeometry(barWidth, targetCenterX);
      return;
    }

    if (reduceMotion) {
      const anim = Animated.timing(dipX, {
        toValue: targetCenterX,
        duration: 120,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      });
      anim.start();
      return () => anim.stop();
    }

    const anim = Animated.spring(dipX, {
      toValue: targetCenterX,
      tension: 125,
      friction: 18,
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [applyDipGeometry, barWidth, dipX, reduceMotion, targetCenterX]);

  const handleContainerLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const w = e.nativeEvent.layout.width;
      if (w > 0 && Math.abs(w - barWidthRef.current) > 0.5) {
        const seedCx = fallbackCenterForKey(activeKey, w);
        barWidthRef.current = w;
        lastDipXRef.current = seedCx;
        setBarWidth(w);
        setSvgSeed({ width: w, cx: seedCx });
        // Reset measured centers when width changes so new layouts stay aligned
        setTabCenters({});
        hasInitializedDipRef.current = false;
      }
    },
    [activeKey, fallbackCenterForKey]
  );

  const handleTabLayout = useCallback((key: T, e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    if (width <= 0) return;
    const center = x + width / 2;
    setTabCenters((prev) => {
      const prevVal = prev[key];
      if (typeof prevVal === 'number' && Math.abs(prevVal - center) < 0.5) {
        return prev;
      }
      return { ...prev, [key]: center };
    });
  }, []);

  const handleRegisterTabRef = useCallback(
    (key: T, node: TabBarViewRef | null) => {
      if (tabRefs) {
        tabRefs.current[key] = node;
      }
    },
    [tabRefs]
  );

  // Freeze initial SVG props per barWidth so tab switches never jump for a frame
  const initialFillPath = useMemo(() => {
    if (svgSeed.width <= 0) return '';
    return buildPillWithDipPath(
      svgSeed.width,
      FLOATING_BAR_HEIGHT,
      PILL_RADIUS,
      svgSeed.cx || svgSeed.width / 2
    );
  }, [svgSeed]);

  const initialSheenPath = useMemo(() => {
    if (svgSeed.width <= 0) return '';
    return buildTopSheenPath(
      svgSeed.width,
      PILL_RADIUS,
      svgSeed.cx || svgSeed.width / 2
    );
  }, [svgSeed]);

  const shadowStyle = isDark ? styles.shadowDark : styles.shadowLight;

  const glassTop = isDark ? 'rgba(26, 36, 58, 0.91)' : 'rgba(255, 255, 255, 0.92)';
  const glassBottom = isDark ? 'rgba(16, 23, 39, 0.88)' : 'rgba(244, 246, 252, 0.85)';
  const borderTop = isDark ? 'rgba(255, 255, 255, 0.24)' : 'rgba(19, 27, 46, 0.11)';
  const borderBottom = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(19, 27, 46, 0.09)';
  const sheenColor = isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(255, 255, 255, 0.88)';

  return (
    <View
      ref={containerRef}
      testID="floating-tab-bar"
      onLayout={handleContainerLayout}
      style={[
        styles.outerWrap,
        shadowStyle,
        { bottom: barBottomOffset },
      ]}
    >
      {barWidth > 0 ? (
        <Svg
          width={barWidth}
          height={FLOATING_BAR_HEIGHT}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        >
          <Defs>
            <LinearGradient id="ekeepGlassFill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={glassTop} />
              <Stop offset="1" stopColor={glassBottom} />
            </LinearGradient>
            <LinearGradient id="ekeepGlassBorder" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={borderTop} />
              <Stop offset="1" stopColor={borderBottom} />
            </LinearGradient>
          </Defs>
          <Path
            ref={fillPathRef}
            d={initialFillPath}
            fill="url(#ekeepGlassFill)"
            stroke="url(#ekeepGlassBorder)"
            strokeWidth={1}
          />
          <Path
            ref={sheenPathRef}
            d={initialSheenPath}
            fill="none"
            stroke={sheenColor}
            strokeWidth={1}
          />
        </Svg>
      ) : null}

      <View style={styles.row}>
        {tabs.map((tab) => {
          const active = tab.key === activeKey;
          const color = active ? colors.primaryAccent : colors.textMuted;
          return (
            <FloatingTabButtonInner
              key={tab.key}
              tabKey={tab.key}
              label={tab.label}
              active={active}
              color={color}
              flex={tab.flex ?? 1}
              reduceMotion={reduceMotion}
              testID={tab.testID}
              onSelect={onSelectTab}
              onTabLayout={handleTabLayout}
              onRegisterTabRef={handleRegisterTabRef}
              renderIcon={tab.renderIcon}
            />
          );
        })}
      </View>
    </View>
  );
}) as <T extends string = string>(props: FloatingTabBarProps<T>) => React.ReactElement;

const styles = StyleSheet.create({
  outerWrap: {
    position: 'absolute',
    left: FLOATING_BAR_H_MARGIN,
    right: FLOATING_BAR_H_MARGIN,
    height: FLOATING_BAR_HEIGHT,
    borderRadius: PILL_RADIUS,
    zIndex: 20,
  },
  shadowLight: {
    boxShadow: '0px 10px 26px rgba(19, 27, 46, 0.14), 0px 2px 6px rgba(19, 27, 46, 0.06)',
  },
  shadowDark: {
    boxShadow: '0px 12px 30px rgba(0, 0, 0, 0.56), 0px 2px 8px rgba(0, 0, 0, 0.34)',
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: ROW_PADDING_H,
  },
  tabItem: {
    height: FLOATING_BAR_HEIGHT,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingTop: 12,
    paddingBottom: 10,
    paddingHorizontal: 2,
  },
  tabInner: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  iconWrap: {
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '600',
    textAlign: 'center',
    letterSpacing: -0.1,
  },
  tabLabelActive: {
    fontWeight: '700',
  },
});
