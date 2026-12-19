// src/components/OnboardingModal.tsx
import React, { ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Mask, Path, Rect } from 'react-native-svg';
import { ArrowLeft, ArrowRight, Check, Moon, Sun } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { EkeepLogo } from './EkeepLogo';

export type OnboardingTabKey = 'timeline' | 'pantry' | 'household' | 'appointments';
export type OnboardingTargetNode = ComponentRef<typeof View>;
export type OnboardingTargetGetters = Partial<
  Record<number, () => OnboardingTargetNode | null>
>;

interface OnboardingModalProps {
  visible: boolean;
  initialName?: string;
  getTargetNode?: OnboardingTargetGetters;
  onSelectTab?: (tab: OnboardingTabKey) => void;
  onSkip: () => Promise<void> | void;
  onComplete: (trimmedName: string) => Promise<void> | void;
}

interface SpotlightRect {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
}

interface CoachStepCopy {
  title: string;
  renderBody: (strongColor: string) => React.ReactNode;
  spotPadding: number;
  spotRadius: number;
}

const TOTAL_STEPS = 5;
const CARD_MARGIN_H = 16;
const CARD_MAX_WIDTH = 360;
const CARD_RADIUS = 22;
const CARET_WIDTH = 16;
const CARET_HEIGHT = 9;
const SPOT_CARD_GAP = 14;
const DEFAULT_CARD_HEIGHT = 186;

const COACH_STEPS: Record<number, CoachStepCopy> = {
  1: {
    title: 'Voice & Quick Add',
    spotPadding: 8,
    spotRadius: 22,
    renderBody: (strongColor) => (
      <>
        Add anything in seconds — tap{' '}
        <Text style={[styles.strongText, { color: strongColor }]}>+</Text> to log manually or
        tap the <Text style={[styles.strongText, { color: strongColor }]}>Mic</Text> to speak
        multiple items, bills, or routines at once.
      </>
    ),
  },
  2: {
    title: 'E-Pantry',
    spotPadding: 6,
    spotRadius: 16,
    renderBody: () =>
      'Track daily groceries, learned restock pace, your 2-cylinder LPG gas radar, and a quick shopping list.',
  },
  3: {
    title: 'More Hub',
    spotPadding: 6,
    spotRadius: 16,
    renderBody: (strongColor) => (
      <>
        Open your <Text style={[styles.strongText, { color: strongColor }]}>More</Text> hub
        anytime for Vehicle service booklets, Subscriptions &amp; trials, Birthdays, Celebrations,
        and Daily Routines.
      </>
    ),
  },
  4: {
    title: 'Search & Settings',
    spotPadding: 8,
    spotRadius: 26,
    renderBody: (strongColor) => (
      <>
        Find any item instantly with{' '}
        <Text style={[styles.strongText, { color: strongColor }]}>Search</Text>, or open{' '}
        <Text style={[styles.strongText, { color: strongColor }]}>Settings</Text> for Light/Dark
        mode, JSON backups, notification tests, and to replay this guide.
      </>
    ),
  },
};

function measureNodeInWindow(
  node: OnboardingTargetNode
): Promise<{ x: number; y: number; width: number; height: number } | null> {
  return new Promise((resolve) => {
    try {
      node.measureInWindow((x, y, width, height) => {
        if (
          Number.isFinite(x) &&
          Number.isFinite(y) &&
          Number.isFinite(width) &&
          Number.isFinite(height)
        ) {
          resolve({ x, y, width, height });
        } else {
          resolve(null);
        }
      });
    } catch {
      resolve(null);
    }
  });
}

export function OnboardingModal({
  visible,
  initialName = '',
  getTargetNode,
  onSelectTab,
  onSkip,
  onComplete,
}: OnboardingModalProps) {
  if (!visible) return null;

  return (
    <OnboardingCoachmarkContent
      key={initialName}
      initialName={initialName}
      getTargetNode={getTargetNode}
      onSelectTab={onSelectTab}
      onSkip={onSkip}
      onComplete={onComplete}
    />
  );
}

function OnboardingCoachmarkContent({
  initialName = '',
  getTargetNode,
  onSelectTab,
  onSkip,
  onComplete,
}: Omit<OnboardingModalProps, 'visible'>) {
  const { mode, setMode, colors } = useTheme();
  const isDark = mode === 'dark';
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();

  const overlayRootRef = useRef<OnboardingTargetNode | null>(null);
  const [bounds, setBounds] = useState({ width: win.width, height: win.height });
  const [step, setStep] = useState(0);
  const [nameDraft, setNameDraft] = useState(initialName);
  const [spotlightRect, setSpotlightRect] = useState<SpotlightRect | null>(null);
  const [cardHeight, setCardHeight] = useState(DEFAULT_CARD_HEIGHT);
  const [reduceMotion, setReduceMotion] = useState(false);

  const [cardOpacity] = useState(() => new Animated.Value(0));
  const [cardShift] = useState(() => new Animated.Value(6));

  const isLastStep = step === TOTAL_STEPS - 1;
  const scrimColor = isDark ? 'rgba(7, 10, 22, 0.76)' : 'rgba(15, 23, 42, 0.65)';
  const cardBg = isDark ? 'rgba(21, 30, 50, 0.96)' : 'rgba(255, 255, 255, 0.97)';
  const cardBorder = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(19, 27, 46, 0.10)';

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

  // Switch underlying tab so spotlighted regions match what the user sees
  useEffect(() => {
    if (!onSelectTab) return;
    if (step === 2) {
      onSelectTab('pantry');
    } else {
      onSelectTab('timeline');
    }
  }, [step, onSelectTab]);

  // Animate tooltip card transition cleanly on each step change
  useEffect(() => {
    if (reduceMotion) {
      cardOpacity.setValue(1);
      cardShift.setValue(0);
      return;
    }
    cardOpacity.setValue(0);
    cardShift.setValue(6);
    const anim = Animated.parallel([
      Animated.timing(cardOpacity, {
        toValue: 1,
        duration: 180,
        easing: Easing.bezier(0.23, 1, 0.32, 1),
        useNativeDriver: true,
      }),
      Animated.timing(cardShift, {
        toValue: 0,
        duration: 210,
        easing: Easing.bezier(0.23, 1, 0.32, 1),
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [cardOpacity, cardShift, reduceMotion, step]);

  // Measure target relative to overlayRootRef in window coordinates (zero hardcoded offsets)
  useEffect(() => {
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let raf1 = 0;
    let raf2 = 0;

    const runMeasurement = async (attempt: number) => {
      if (cancelled) return;
      if (step === 0) {
        setSpotlightRect(null);
        return;
      }

      const rootNode = overlayRootRef.current;
      const getter = getTargetNode?.[step];
      const targetNode = getter ? getter() : null;
      const copy = COACH_STEPS[step];

      if (!rootNode || !targetNode || !copy) {
        if (attempt < 4) {
          timers.push(setTimeout(() => runMeasurement(attempt + 1), attempt === 0 ? 60 : 120));
        } else {
          setSpotlightRect(null);
        }
        return;
      }

      const [rootRect, targetRect] = await Promise.all([
        measureNodeInWindow(rootNode),
        measureNodeInWindow(targetNode),
      ]);

      if (cancelled) return;

      if (!rootRect || !targetRect || targetRect.width <= 0 || targetRect.height <= 0) {
        if (attempt < 4) {
          timers.push(setTimeout(() => runMeasurement(attempt + 1), attempt === 0 ? 70 : 140));
        } else {
          setSpotlightRect(null);
        }
        return;
      }

      const pad = copy.spotPadding;
      const rawX = targetRect.x - rootRect.x - pad;
      const rawY = targetRect.y - rootRect.y - pad;
      const maxW = Math.max(rootRect.width, bounds.width);
      const maxH = Math.max(rootRect.height, bounds.height);
      const clampedX = Math.max(2, rawX);
      const clampedY = Math.max(2, rawY);
      const clampedW = Math.min(maxW - clampedX - 2, targetRect.width + pad * 2);
      const clampedH = Math.min(maxH - clampedY - 2, targetRect.height + pad * 2);

      if (clampedW <= 0 || clampedH <= 0) {
        setSpotlightRect(null);
        return;
      }

      setSpotlightRect({
        x: clampedX,
        y: clampedY,
        w: clampedW,
        h: clampedH,
        r: copy.spotRadius,
      });
    };

    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        runMeasurement(0);
      });
    });

    // Re-check once more after tab transition / modal dismissal settles
    timers.push(setTimeout(() => runMeasurement(2), 260));

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      timers.forEach((t) => clearTimeout(t));
    };
  }, [bounds.height, bounds.width, getTargetNode, step, win.height, win.width]);

  const handleNext = useCallback(() => {
    if (isLastStep) {
      onSelectTab?.('timeline');
      onComplete(nameDraft.trim());
    } else {
      setSpotlightRect(null);
      setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1));
    }
  }, [isLastStep, nameDraft, onComplete, onSelectTab]);

  const handleBack = useCallback(() => {
    setSpotlightRect(null);
    setStep((s) => Math.max(0, s - 1));
  }, []);

  const handleSkipPress = useCallback(() => {
    onSelectTab?.('timeline');
    onSkip();
  }, [onSelectTab, onSkip]);

  // Android hardware back steps back inside walkthrough or skips cleanly
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step > 0) {
        handleBack();
      } else {
        handleSkipPress();
      }
      return true;
    });
    return () => sub.remove();
  }, [handleBack, handleSkipPress, step]);

  const handleRootLayout = useCallback((e: { nativeEvent: { layout: { width: number; height: number } } }) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setBounds((prev) =>
        Math.abs(prev.width - width) < 0.5 && Math.abs(prev.height - height) < 0.5
          ? prev
          : { width, height }
      );
    }
  }, []);

  const coachCopy = step > 0 ? COACH_STEPS[step] : null;

  const tooltipLayout = useMemo(() => {
    if (!spotlightRect || bounds.width <= 0 || bounds.height <= 0) return null;

    const cardWidth = Math.min(Math.max(220, bounds.width - CARD_MARGIN_H * 2), CARD_MAX_WIDTH);
    const targetCenterX = spotlightRect.x + spotlightRect.w / 2;
    const targetCenterY = spotlightRect.y + spotlightRect.h / 2;
    const placeBelow = targetCenterY < bounds.height / 2;

    const idealLeft = targetCenterX - cardWidth / 2;
    const cardLeft = Math.max(
      CARD_MARGIN_H,
      Math.min(bounds.width - CARD_MARGIN_H - cardWidth, idealLeft)
    );

    const minTop = insets.top + 12;
    const maxTop = Math.max(minTop, bounds.height - insets.bottom - 12 - cardHeight);
    const rawTop = placeBelow
      ? spotlightRect.y + spotlightRect.h + SPOT_CARD_GAP
      : spotlightRect.y - SPOT_CARD_GAP - cardHeight;
    const cardTop = Math.max(minTop, Math.min(maxTop, rawTop));

    const caretCenterInCard = Math.max(
      CARD_RADIUS + 4,
      Math.min(cardWidth - CARD_RADIUS - 4, targetCenterX - cardLeft)
    );

    return {
      cardWidth,
      cardLeft,
      cardTop,
      placeBelow,
      caretCenterInCard,
    };
  }, [bounds.height, bounds.width, cardHeight, insets.bottom, insets.top, spotlightRect]);

  const navFooter = (
    <>
      <View style={styles.dotsRow}>
        {Array.from({ length: TOTAL_STEPS }).map((_, idx) => {
          const active = idx === step;
          return (
            <View
              key={idx}
              style={[
                styles.dot,
                {
                  backgroundColor: active ? colors.primaryAccent : colors.border,
                  width: active ? 20 : 7,
                },
              ]}
            />
          );
        })}
      </View>

      <View style={styles.actionsRow}>
        {step > 0 ? (
          <TouchableOpacity
            style={[styles.backBtn, { backgroundColor: colors.surfaceMuted }]}
            onPress={handleBack}
          >
            <ArrowLeft size={16} color={colors.textSecondary} />
            <Text style={[styles.backText, { color: colors.textSecondary }]}>Back</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.backBtn, { backgroundColor: colors.surfaceMuted }]}
            onPress={handleSkipPress}
          >
            <Text style={[styles.backText, { color: colors.textSecondary }]}>Skip</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[styles.nextBtn, { backgroundColor: colors.primaryAccent }]}
          onPress={handleNext}
        >
          <Text style={styles.nextText}>
            {step === 0 ? 'Start Tour' : isLastStep ? 'Get Started' : 'Next'}
          </Text>
          {isLastStep ? (
            <Check size={16} color="#FFFFFF" />
          ) : (
            <ArrowRight size={16} color="#FFFFFF" />
          )}
        </TouchableOpacity>
      </View>
    </>
  );

  const renderCoachCardContent = (copy: CoachStepCopy) => (
    <>
      <View style={styles.topRow}>
        <Text style={[styles.stepEyebrow, { color: colors.primaryAccent }]}>
          {step + 1} OF {TOTAL_STEPS}
        </Text>
        <TouchableOpacity
          onPress={handleSkipPress}
          hitSlop={{ top: 10, bottom: 10, left: 12, right: 12 }}
        >
          <Text style={[styles.skipTopText, { color: colors.textMuted }]}>Skip</Text>
        </TouchableOpacity>
      </View>
      <Text style={[styles.coachTitle, { color: colors.textPrimary }]}>{copy.title}</Text>
      <Text style={[styles.coachBody, { color: colors.textSecondary }]}>
        {copy.renderBody(colors.textPrimary)}
      </Text>
      {navFooter}
    </>
  );

  return (
    <View
      ref={overlayRootRef}
      collapsable={false}
      style={styles.overlayRoot}
      onLayout={handleRootLayout}
    >
      {/* True SVG Spotlight Cutout Overlay */}
      <Svg
        width={bounds.width}
        height={bounds.height}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      >
        {spotlightRect ? (
          <>
            <Defs>
              <Mask id="ekeepSpotlightMask">
                <Rect x={0} y={0} width={bounds.width} height={bounds.height} fill="#FFFFFF" />
                <Rect
                  x={spotlightRect.x}
                  y={spotlightRect.y}
                  width={spotlightRect.w}
                  height={spotlightRect.h}
                  rx={spotlightRect.r}
                  ry={spotlightRect.r}
                  fill="#000000"
                />
              </Mask>
            </Defs>
            <Rect
              x={0}
              y={0}
              width={bounds.width}
              height={bounds.height}
              fill={scrimColor}
              mask="url(#ekeepSpotlightMask)"
            />
            <Rect
              x={spotlightRect.x - 1}
              y={spotlightRect.y - 1}
              width={spotlightRect.w + 2}
              height={spotlightRect.h + 2}
              rx={spotlightRect.r + 1}
              ry={spotlightRect.r + 1}
              fill="none"
              stroke={colors.primaryAccent}
              strokeOpacity={0.34}
              strokeWidth={5}
            />
            <Rect
              x={spotlightRect.x}
              y={spotlightRect.y}
              width={spotlightRect.w}
              height={spotlightRect.h}
              rx={spotlightRect.r}
              ry={spotlightRect.r}
              fill="none"
              stroke={colors.primaryAccent}
              strokeWidth={1.5}
            />
          </>
        ) : (
          <Rect x={0} y={0} width={bounds.width} height={bounds.height} fill={scrimColor} />
        )}
      </Svg>

      {/* Block background taps; tapping inside spotlight advances */}
      <Pressable style={StyleSheet.absoluteFill} onPress={() => {}} />
      {spotlightRect ? (
        <Pressable
          onPress={handleNext}
          accessibilityLabel="Highlighted control, tap to continue tour"
          style={{
            position: 'absolute',
            left: spotlightRect.x,
            top: spotlightRect.y,
            width: spotlightRect.w,
            height: spotlightRect.h,
            borderRadius: spotlightRect.r,
          }}
        />
      ) : null}

      {/* Step 0: Centered Welcome + Optional Greeting Name */}
      {step === 0 ? (
        <KeyboardAvoidingView
          style={styles.centeredWrap}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Animated.View
            style={[
              styles.card,
              isDark ? styles.cardShadowDark : styles.cardShadowLight,
              {
                backgroundColor: cardBg,
                borderColor: cardBorder,
                opacity: cardOpacity,
                transform: [{ translateY: cardShift }],
              },
            ]}
          >
            <View style={styles.topRow}>
              <Text style={[styles.stepEyebrow, { color: colors.primaryAccent }]}>
                1 OF {TOTAL_STEPS}
              </Text>
              <TouchableOpacity
                onPress={handleSkipPress}
                hitSlop={{ top: 10, bottom: 10, left: 12, right: 12 }}
              >
                <Text style={[styles.skipTopText, { color: colors.textMuted }]}>Skip tour</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              bounces={false}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.logoWrap}>
                <EkeepLogo size={26} />
              </View>
              <Text style={[styles.title, { color: colors.textPrimary }]}>
                Welcome to EKEEP
              </Text>
              <Text style={[styles.body, { color: colors.textSecondary }]}>
                100% offline, private, and stored right on your phone.
              </Text>

              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                What should we call you? (Optional)
              </Text>
              <TextInput
                style={[
                  styles.nameInput,
                  {
                    backgroundColor: colors.bg,
                    color: colors.textPrimary,
                    borderColor: colors.border,
                  },
                ]}
                placeholder="e.g. Ash"
                placeholderTextColor={colors.textMuted}
                value={nameDraft}
                onChangeText={setNameDraft}
                returnKeyType="done"
              />
              <Text style={[styles.helperText, { color: colors.textMuted }]}>
                Shown in Today&apos;s Timeline greeting. Everything stays on your device.
              </Text>

              <Text style={[styles.inputLabel, { color: colors.textSecondary, marginTop: 14 }]}>
                Appearance
              </Text>
              <View style={styles.themeRow} accessibilityRole="radiogroup">
                <TouchableOpacity
                  activeOpacity={0.8}
                  accessibilityRole="radio"
                  accessibilityLabel="Dark mode"
                  accessibilityState={{ selected: mode === 'dark' }}
                  onPress={() => setMode('dark')}
                  style={[
                    styles.themePill,
                    {
                      backgroundColor:
                        mode === 'dark' ? colors.primaryAccentLight : colors.bg,
                      borderColor:
                        mode === 'dark' ? colors.primaryAccent : colors.border,
                    },
                  ]}
                >
                  <Moon
                    size={16}
                    color={mode === 'dark' ? colors.primaryAccent : colors.textSecondary}
                    strokeWidth={mode === 'dark' ? 2.25 : 1.9}
                  />
                  <Text
                    style={[
                      styles.themePillText,
                      {
                        color:
                          mode === 'dark' ? colors.primaryAccent : colors.textSecondary,
                      },
                      mode === 'dark' && styles.themePillTextActive,
                    ]}
                  >
                    Dark
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.8}
                  accessibilityRole="radio"
                  accessibilityLabel="Light mode"
                  accessibilityState={{ selected: mode === 'light' }}
                  onPress={() => setMode('light')}
                  style={[
                    styles.themePill,
                    {
                      backgroundColor:
                        mode === 'light' ? colors.primaryAccentLight : colors.bg,
                      borderColor:
                        mode === 'light' ? colors.primaryAccent : colors.border,
                    },
                  ]}
                >
                  <Sun
                    size={16}
                    color={mode === 'light' ? colors.primaryAccent : colors.textSecondary}
                    strokeWidth={mode === 'light' ? 2.25 : 1.9}
                  />
                  <Text
                    style={[
                      styles.themePillText,
                      {
                        color:
                          mode === 'light' ? colors.primaryAccent : colors.textSecondary,
                      },
                      mode === 'light' && styles.themePillTextActive,
                    ]}
                  >
                    Light
                  </Text>
                </TouchableOpacity>
              </View>
            </ScrollView>

            {navFooter}
          </Animated.View>
        </KeyboardAvoidingView>
      ) : null}

      {/* Steps 1..4: Anchored Coachmark Tooltip with Pointer Caret (or centered fallback) */}
      {step > 0 && coachCopy ? (
        tooltipLayout ? (
          <Animated.View
            onLayout={(e) => {
              const h = e.nativeEvent.layout.height;
              if (h > 0 && Math.abs(h - cardHeight) > 1) {
                setCardHeight(h);
              }
            }}
            style={[
              styles.coachCard,
              isDark ? styles.cardShadowDark : styles.cardShadowLight,
              {
                width: tooltipLayout.cardWidth,
                left: tooltipLayout.cardLeft,
                top: tooltipLayout.cardTop,
                backgroundColor: cardBg,
                borderColor: cardBorder,
                opacity: cardOpacity,
                transform: [{ translateY: cardShift }],
              },
            ]}
          >
            {/* Pointer Caret aligned precisely to spotlight center X */}
            <Svg
              width={CARET_WIDTH}
              height={CARET_HEIGHT}
              pointerEvents="none"
              style={[
                styles.caretSvg,
                tooltipLayout.placeBelow
                  ? { top: -CARET_HEIGHT + 1 }
                  : { bottom: -CARET_HEIGHT + 1 },
                { left: tooltipLayout.caretCenterInCard - CARET_WIDTH / 2 },
              ]}
            >
              {tooltipLayout.placeBelow ? (
                <>
                  <Path
                    d={`M 0 ${CARET_HEIGHT} L ${CARET_WIDTH / 2} 1 L ${CARET_WIDTH} ${CARET_HEIGHT} Z`}
                    fill={cardBg}
                  />
                  <Path
                    d={`M 0.5 ${CARET_HEIGHT} L ${CARET_WIDTH / 2} 1 L ${CARET_WIDTH - 0.5} ${CARET_HEIGHT}`}
                    fill="none"
                    stroke={cardBorder}
                    strokeWidth={1}
                  />
                </>
              ) : (
                <>
                  <Path
                    d={`M 0 0 L ${CARET_WIDTH / 2} ${CARET_HEIGHT - 1} L ${CARET_WIDTH} 0 Z`}
                    fill={cardBg}
                  />
                  <Path
                    d={`M 0.5 0 L ${CARET_WIDTH / 2} ${CARET_HEIGHT - 1} L ${CARET_WIDTH - 0.5} 0`}
                    fill="none"
                    stroke={cardBorder}
                    strokeWidth={1}
                  />
                </>
              )}
            </Svg>

            {renderCoachCardContent(coachCopy)}
          </Animated.View>
        ) : (
          <View style={styles.centeredWrap} pointerEvents="box-none">
            <Animated.View
              style={[
                styles.card,
                isDark ? styles.cardShadowDark : styles.cardShadowLight,
                {
                  backgroundColor: cardBg,
                  borderColor: cardBorder,
                  opacity: cardOpacity,
                  transform: [{ translateY: cardShift }],
                },
              ]}
            >
              {renderCoachCardContent(coachCopy)}
            </Animated.View>
          </View>
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  overlayRoot: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 100,
    elevation: 30,
  },
  centeredWrap: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: CARD_MARGIN_H,
  },
  card: {
    borderRadius: CARD_RADIUS,
    padding: 20,
    borderWidth: 1,
    maxHeight: '86%',
  },
  coachCard: {
    position: 'absolute',
    borderRadius: CARD_RADIUS,
    padding: 18,
    borderWidth: 1,
  },
  cardShadowLight: {
    boxShadow: '0px 14px 36px rgba(15, 23, 42, 0.22), 0px 2px 8px rgba(15, 23, 42, 0.10)',
  },
  cardShadowDark: {
    boxShadow: '0px 16px 40px rgba(0, 0, 0, 0.65), 0px 2px 10px rgba(0, 0, 0, 0.36)',
  },
  caretSvg: {
    position: 'absolute',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  stepEyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  skipTopText: {
    fontSize: 13,
    fontWeight: '600',
  },
  logoWrap: {
    marginBottom: 10,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
    marginBottom: 6,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
  },
  coachTitle: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
    marginBottom: 6,
  },
  coachBody: {
    fontSize: 13.5,
    lineHeight: 19.5,
  },
  strongText: {
    fontWeight: '700',
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  nameInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    marginBottom: 8,
  },
  helperText: {
    fontSize: 12,
    lineHeight: 17,
  },
  themeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  themePill: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  themePillText: {
    fontSize: 14,
    fontWeight: '600',
  },
  themePillTextActive: {
    fontWeight: '700',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 14,
    marginBottom: 12,
  },
  dot: {
    height: 7,
    borderRadius: 4,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 13,
  },
  backText: {
    fontSize: 14,
    fontWeight: '700',
  },
  nextBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 13,
  },
  nextText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
