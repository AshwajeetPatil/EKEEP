// src/screens/TimelineScreen.tsx
import React, { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  BackHandler,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight, ChevronDown, Keyboard, Mic, Plus, Search, Settings, X } from 'lucide-react-native';
import { useTimeline } from '../hooks/useTimeline';
import { EKeepItem, RoutineItem, StockState } from '../types';
import { getModalTopPadding, HIT_SLOP, TOP_SPACING } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import { CategoryFilterBar, TimelineFilter } from '../components/CategoryFilterBar';
import { TimelineCard } from '../components/TimelineCard';
import { NextUpCard } from '../components/NextUpCard';
import { SpendPulse } from '../components/SpendPulse';
import { EmptyState } from '../components/EmptyState';
import { TapPressable } from '../components/TapPressable';
import { AddFormCategory, AddItemModal } from '../components/AddItemModal';
import { ItemDetailModal } from '../components/ItemDetailModal';
import { VoiceQuickModal } from '../components/VoiceQuickModal';
import { EPantryScreen } from './EPantryScreen';
import { HouseholdScreen } from './HouseholdScreen';
import { VehicleScreen } from './VehicleScreen';
import { BirthdaysScreen } from './BirthdaysScreen';
import { CelebrationsScreen } from './CelebrationsScreen';
import { AppointmentsScreen } from './AppointmentsScreen';
import { SubscriptionsScreen } from './SubscriptionsScreen';
import { RoutineScreen } from './RoutineScreen';
import { SettingsScreen } from './SettingsScreen';
import { getRelativeTimeStatus, getTodayDateString } from '../utils/dateUtils';
import {
  getAppSetting,
  getPantryPresets,
  insertRoutine,
} from '../db/repository';
import { scheduleDailyRoutineNotification } from '../utils/notifications';
import { getSpeechRecognitionModule } from '../utils/speechRecognition';

function getFormattedTodayLabel(): string {
  const now = new Date();
  const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${weekdays[now.getDay()]}, ${now.getDate()} ${months[now.getMonth()]}`;
}

function getGreetingEyebrow(userName: string): string {
  const hour = new Date().getHours();
  const base =
    hour < 12 ? 'GOOD MORNING' : hour < 17 ? 'GOOD AFTERNOON' : 'GOOD EVENING';
  const trimmed = userName.trim();
  return trimmed ? `${base}, ${trimmed.toUpperCase()}!` : base;
}

type UpcomingWindow = 7 | 14 | 30 | 'all';

export type MainTabKey =
  | 'timeline'
  | 'routine'
  | 'pantry'
  | 'household'
  | 'vehicle'
  | 'birthdays'
  | 'celebrations'
  | 'appointments'
  | 'subscription';

interface TimelineScreenProps {
  activeTab: MainTabKey;
  bottomInset?: number;
  userName?: string;
  onUserNameChange?: (name: string) => void;
  onReplayTour?: () => void;
  notificationRefreshSignal?: number;
  notificationToast?: { id: number; message: string } | null;
  onDismissNotificationToast?: () => void;
  fabClusterRef?: React.RefObject<React.ComponentRef<typeof View> | null>;
  headerActionsRef?: React.RefObject<React.ComponentRef<typeof View> | null>;
  scrollToTopSignal?: number;
}

const WAVE_MULTIPLIERS = [0.45, 0.75, 1.0, 0.65, 0.95, 0.7, 0.45];

const DEFAULT_CONTEXTUAL_STRINGS = [
  'toor dal',
  'moong dal',
  'atta',
  'basmati rice',
  'running low',
  'YouTube Premium',
  'Spotify',
  'scooter',
  'Activa',
  '1st free service',
  'PUC',
  'tyre air check',
  'RO filter',
];

function InlineListeningDock({
  contextualStrings,
  reduceMotion,
  bottomOffset,
  onComplete,
  onCancel,
  onToast,
}: {
  contextualStrings: string[];
  reduceMotion: boolean;
  bottomOffset: number;
  onComplete: (transcript: string) => void;
  onCancel: () => void;
  onToast: (msg: string) => void;
}) {
  const { colors } = useTheme();
  const [liveTranscript, setLiveTranscript] = useState('');
  const liveTranscriptRef = useRef('');
  const cancelledRef = useRef(false);
  const finishingRef = useRef(false);
  const settledRef = useRef(false);
  const finishTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [waveBars] = useState(() => WAVE_MULTIPLIERS.map(() => new Animated.Value(8)));
  const nativeSpeech = getSpeechRecognitionModule();

  const onCompleteRef = useRef(onComplete);
  const onCancelRef = useRef(onCancel);
  const onToastRef = useRef(onToast);
  useEffect(() => {
    onCompleteRef.current = onComplete;
    onCancelRef.current = onCancel;
    onToastRef.current = onToast;
  }, [onComplete, onCancel, onToast]);

  const clearFinishTimer = useCallback(() => {
    if (finishTimerRef.current) {
      clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
  }, []);

  const settleWithTranscript = useCallback(() => {
    if (settledRef.current) return;
    settledRef.current = true;
    clearFinishTimer();
    const spoken = liveTranscriptRef.current.trim();
    if (spoken) {
      onCompleteRef.current(spoken);
    } else {
      onCancelRef.current();
      onToastRef.current("Didn't catch anything — tap Mic to try again");
    }
  }, [clearFinishTimer]);

  const handleCancel = useCallback(() => {
    if (settledRef.current) return;
    settledRef.current = true;
    cancelledRef.current = true;
    clearFinishTimer();
    try {
      nativeSpeech?.abort();
    } catch {
      // Ignore
    }
    onCancelRef.current();
  }, [clearFinishTimer, nativeSpeech]);

  const handleFinish = useCallback(() => {
    if (finishingRef.current || settledRef.current) return;
    finishingRef.current = true;
    try {
      nativeSpeech?.stop();
    } catch {
      // Ignore
    }
    if (!nativeSpeech) {
      settleWithTranscript();
      return;
    }
    clearFinishTimer();
    finishTimerRef.current = setTimeout(() => {
      settleWithTranscript();
    }, 350);
  }, [clearFinishTimer, nativeSpeech, settleWithTranscript]);

  const handleTypeInstead = useCallback(() => {
    if (settledRef.current) return;
    settledRef.current = true;
    cancelledRef.current = true;
    clearFinishTimer();
    try {
      nativeSpeech?.abort();
    } catch {
      // Ignore
    }
    onCompleteRef.current(liveTranscriptRef.current.trim());
  }, [clearFinishTimer, nativeSpeech]);

  useEffect(() => {
    const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
      handleCancel();
      return true;
    });
    return () => backSub.remove();
  }, [handleCancel]);

  useEffect(() => {
    if (!nativeSpeech) return;

    const animateWaveLevel = (level01: number) => {
      const clamped = Math.max(0.15, Math.min(1, level01));
      if (reduceMotion) {
        waveBars.forEach((val, idx) => {
          val.setValue(Math.round(8 + clamped * 26 * WAVE_MULTIPLIERS[idx]));
        });
        return;
      }
      Animated.parallel(
        waveBars.map((val, idx) =>
          Animated.timing(val, {
            toValue: Math.round(8 + clamped * 26 * WAVE_MULTIPLIERS[idx]),
            duration: 95,
            useNativeDriver: false,
          })
        )
      ).start();
    };

    const resultSub = nativeSpeech.addListener('result', (event) => {
      const text = event.results?.[0]?.transcript || '';
      if (text) {
        liveTranscriptRef.current = text;
        setLiveTranscript(text);
      }
    });

    const volSub = nativeSpeech.addListener('volumechange', (event) => {
      animateWaveLevel((event.value + 2) / 12);
    });

    const endSub = nativeSpeech.addListener('end', () => {
      if (settledRef.current) return;
      if (cancelledRef.current) {
        settledRef.current = true;
        clearFinishTimer();
        cancelledRef.current = false;
        onCancelRef.current();
        return;
      }
      settleWithTranscript();
    });

    const errorSub = nativeSpeech.addListener('error', (event) => {
      if (settledRef.current) return;
      settledRef.current = true;
      clearFinishTimer();
      if (event.error === 'aborted' || cancelledRef.current) {
        cancelledRef.current = false;
        onCancelRef.current();
        return;
      }
      const spoken = liveTranscriptRef.current.trim();
      if (spoken) {
        onCompleteRef.current(spoken);
      } else {
        onCancelRef.current();
        onToastRef.current(
          event.error !== 'no-speech'
            ? event.message || 'Speech recognition unavailable'
            : 'No speech heard — try again or tap Type'
        );
      }
    });

    try {
      nativeSpeech.start({
        lang: 'en-IN',
        interimResults: true,
        addsPunctuation: true,
        contextualStrings,
        volumeChangeEventOptions: { enabled: true, intervalMillis: 100 },
      });
    } catch {
      settledRef.current = true;
      clearFinishTimer();
      onCompleteRef.current('');
    }

    return () => {
      clearFinishTimer();
      resultSub.remove();
      volSub.remove();
      endSub.remove();
      errorSub.remove();
    };
  }, [clearFinishTimer, contextualStrings, nativeSpeech, reduceMotion, settleWithTranscript, waveBars]);

  return (
    <View
      style={[
        styles.listeningDock,
        {
          bottom: bottomOffset,
          backgroundColor: colors.surface,
          borderColor: colors.primaryAccent,
        },
      ]}
    >
      <View style={styles.listeningTopRow}>
        <View style={styles.waveRow}>
          {waveBars.map((barHeight, idx) => (
            <Animated.View
              key={idx}
              style={[
                styles.waveBar,
                { height: barHeight, backgroundColor: colors.primaryAccent },
              ]}
            />
          ))}
        </View>
        <Text style={[styles.listeningLabel, { color: colors.primaryAccent }]}>
          Listening...
        </Text>
        <TapPressable
          onPress={handleTypeInstead}
          hitSlop={HIT_SLOP}
          accessibilityLabel="Type instead of speaking"
          style={[styles.dockIconBtn, { backgroundColor: colors.surfaceMuted }]}
        >
          <Keyboard size={16} color={colors.textSecondary} />
        </TapPressable>
        <TapPressable
          onPress={handleCancel}
          hitSlop={HIT_SLOP}
          accessibilityLabel="Cancel voice listening"
          style={[styles.dockIconBtn, { backgroundColor: colors.dangerBg }]}
        >
          <X size={16} color={colors.danger} />
        </TapPressable>
      </View>

      <Text style={[styles.liveWordsText, { color: colors.textPrimary }]} numberOfLines={2}>
        {liveTranscript || 'Say something like "Rice 5 kg, wheat 10 kg"...'}
      </Text>

      <TouchableOpacity
        activeOpacity={0.85}
        style={[styles.stopReviewBtn, { backgroundColor: colors.primaryAccent }]}
        onPress={handleFinish}
      >
        <Text style={styles.stopReviewText}>Done · Review</Text>
        <ArrowRight size={15} color="#FFFFFF" />
      </TouchableOpacity>
    </View>
  );
}

const SnackbarBanner = memo(function SnackbarBanner({
  toast,
  notificationToast,
  bottomOffset,
  isDark,
  primaryAccent,
  primaryAccentLight,
  borderColor,
  onUndo,
  onDismissNotification,
}: {
  toast: { message: string; onUndo?: () => Promise<void> | void } | null;
  notificationToast: { id: number; message: string } | null;
  bottomOffset: number;
  isDark: boolean;
  primaryAccent: string;
  primaryAccentLight: string;
  borderColor: string;
  onUndo: () => void;
  onDismissNotification?: () => void;
}) {
  if (!toast && !notificationToast) return null;
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        styles.snackbarWrap,
        {
          bottom: bottomOffset,
          backgroundColor: isDark ? '#1E293B' : '#131B2E',
          borderColor: isDark ? '#334155' : borderColor,
        },
      ]}
    >
      <Text style={styles.snackbarText} numberOfLines={2}>
        {toast ? toast.message : notificationToast?.message}
      </Text>
      {toast?.onUndo ? (
        <TapPressable
          hitSlop={HIT_SLOP}
          style={[styles.snackbarUndoBtn, { backgroundColor: primaryAccentLight }]}
          onPress={onUndo}
        >
          <Text style={[styles.snackbarUndoText, { color: primaryAccent }]}>Undo</Text>
        </TapPressable>
      ) : !toast && onDismissNotification ? (
        <TapPressable
          hitSlop={HIT_SLOP}
          style={styles.snackbarDismissBtn}
          accessibilityLabel="Dismiss notification status"
          onPress={onDismissNotification}
        >
          <X size={14} color="#CBD5E1" />
        </TapPressable>
      ) : null}
    </View>
  );
});

export const TimelineScreen = memo(function TimelineScreen({
  activeTab,
  bottomInset = 88,
  userName = '',
  onUserNameChange,
  onReplayTour,
  notificationRefreshSignal = 0,
  notificationToast = null,
  onDismissNotificationToast,
  fabClusterRef,
  headerActionsRef,
  scrollToTopSignal = 0,
}: TimelineScreenProps) {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';
  const insets = useSafeAreaInsets();
  const [selectedFilter, setSelectedFilter] = useState<TimelineFilter>('all');
  const [upcomingWindow, setUpcomingWindow] = useState<UpcomingWindow>(7);
  const [windowMenuOpen, setWindowMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [voiceReviewText, setVoiceReviewText] = useState('');
  const [editingItem, setEditingItem] = useState<EKeepItem | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<EKeepItem | null>(null);
  const [routineAddOpen, setRoutineAddOpen] = useState(false);
  const [routineRefreshSignal, setRoutineRefreshSignal] = useState(0);
  const [toast, setToast] = useState<{
    message: string;
    onUndo?: () => Promise<void> | void;
  } | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [todayKey, setTodayKey] = useState(() => getTodayDateString());
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mainScrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);

  useEffect(() => {
    if (scrollToTopSignal > 0) {
      mainScrollRef.current?.scrollTo({ y: 0, animated: false });
    }
  }, [scrollToTopSignal]);

  // Inline listening state (handled inside InlineListeningDock to keep parent isolated)
  const [isListeningInline, setIsListeningInline] = useState(false);
  const [speechContextStrings, setSpeechContextStrings] = useState<string[]>(
    DEFAULT_CONTEXTUAL_STRINGS
  );

  const nativeSpeech = getSpeechRecognitionModule();

  const {
    items,
    pantryItems,
    isLoading,
    error,
    refresh,
    addItem,
    addItemsBatch,
    editItem,
    resetCycle,
    convertTrial,
    extendDate,
    setStockState,
    updateQuantity,
    repeatPantryHaul,
    boughtFresh,
    swapLpgSpare,
    bookLpgSpare,
    deliverLpgSpare,
    finishShopping,
    completeVehicleStage,
    markVehicleAirChecked,
    renewVehicleDoc,
    updateVehicleOdometer,
    deleteItem,
  } = useTimeline(undefined, notificationRefreshSignal);

  const showToast = useCallback((msg: string, onUndo?: () => Promise<void> | void) => {
    setToast({ message: msg, onUndo });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, onUndo ? 4200 : 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduceMotion)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (windowMenuOpen) {
        setWindowMenuOpen(false);
        return true;
      }
      if (searchOpen) {
        setSearchOpen(false);
        setSearchQuery('');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [windowMenuOpen, searchOpen]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        const nextToday = getTodayDateString();
        setTodayKey((prev) => (prev === nextToday ? prev : nextToday));
      }
    });
    return () => sub.remove();
  }, []);

  const handleMicPress = async () => {
    if (!nativeSpeech) {
      setVoiceReviewText('');
      setIsVoiceModalOpen(true);
      return;
    }

    try {
      const perm = await nativeSpeech.requestPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Microphone Permission Needed',
          'Allow microphone access in your phone settings to use voice logging.'
        );
        return;
      }

      const presets = await getPantryPresets().catch(() => []);
      setSpeechContextStrings([
        ...presets.slice(0, 35).map((p) => p.name),
        ...DEFAULT_CONTEXTUAL_STRINGS,
      ]);
      setIsListeningInline(true);
    } catch {
      setIsListeningInline(false);
      setVoiceReviewText('');
      setIsVoiceModalOpen(true);
    }
  };

  const handleInlineSpeechComplete = useCallback((spoken: string) => {
    setIsListeningInline(false);
    setVoiceReviewText(spoken);
    setIsVoiceModalOpen(true);
  }, []);

  const handleInlineSpeechCancel = useCallback(() => {
    setIsListeningInline(false);
  }, []);

  const deferredSearchQuery = useDeferredValue(searchQuery);

  const searchedItems = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        (i.notes && i.notes.toLowerCase().includes(q)) ||
        i.category.toLowerCase().includes(q)
    );
  }, [items, deferredSearchQuery]);

  const timelineEligibleItems = useMemo(
    () =>
      searchedItems.filter(
        (i) =>
          !(i.category === 'pantry' && !i.isLpgCylinder) &&
          !(i.category === 'subscription' && i.noBillingDate)
      ),
    [searchedItems]
  );

  // Exclude subscriptions from Next up (handled by Subscription & Trials section below)
  const nextUpEligibleItems = useMemo(
    () => timelineEligibleItems.filter((i) => i.category !== 'subscription'),
    [timelineEligibleItems]
  );

  const dueTodayItems = useMemo(() => {
    const today = todayKey;
    return nextUpEligibleItems.filter((i) => {
      if (i.category === 'pantry' && i.isLpgCylinder) {
        const st = getRelativeTimeStatus(i.targetDate);
        let bookedDue = false;
        if (i.cylinderCount !== 1 && i.spareState === 'booked' && i.spareBookedDate) {
          const [y1, m1, d1] = i.spareBookedDate.split('-').map(Number);
          const [y2, m2, d2] = today.split('-').map(Number);
          if (y1 && y2) {
            const daysSince = Math.round(
              (new Date(y2, m2 - 1, d2, 12).getTime() - new Date(y1, m1 - 1, d1, 12).getTime()) /
                (1000 * 60 * 60 * 24)
            );
            bookedDue = daysSince >= 5;
          }
        }
        const spareEmpty = i.cylinderCount !== 1 && i.spareState === 'empty';
        return st.isOverdue || st.daysRemaining === 0 || spareEmpty || bookedDue;
      }
      const st = getRelativeTimeStatus(
        i.targetDate,
        i.category === 'appointment' ? i.time : undefined
      );
      return st.isOverdue || st.daysRemaining === 0;
    });
  }, [nextUpEligibleItems, todayKey]);

  const upcomingItemsAll = useMemo(() => {
    const featuredIds = new Set(dueTodayItems.map((i) => i.id));

    const base = timelineEligibleItems.filter((i) => !featuredIds.has(i.id));
    if (selectedFilter === 'all') return base;
    if (selectedFilter === 'birthday') {
      return base.filter((i) => i.category === 'celebration' && i.celebrationType === 'birthday');
    }
    if (selectedFilter === 'celebration') {
      return base.filter((i) => i.category === 'celebration' && i.celebrationType !== 'birthday');
    }
    return base.filter((i) => i.category === selectedFilter);
  }, [timelineEligibleItems, dueTodayItems, selectedFilter]);

  const upcomingItems = useMemo(() => {
    if (upcomingWindow === 'all' || deferredSearchQuery.trim()) return upcomingItemsAll;
    return upcomingItemsAll.filter((i) => {
      const st = getRelativeTimeStatus(i.targetDate);
      return st.daysRemaining >= 0 && st.daysRemaining <= upcomingWindow;
    });
  }, [upcomingItemsAll, upcomingWindow, deferredSearchQuery]);

  const defaultAddCategory: AddFormCategory =
    activeTab === 'pantry'
      ? 'pantry'
      : activeTab === 'household'
      ? 'household'
      : activeTab === 'vehicle'
      ? 'vehicle'
      : activeTab === 'birthdays'
      ? 'birthday'
      : activeTab === 'celebrations'
      ? 'celebration'
      : activeTab === 'appointments'
      ? 'appointment'
      : activeTab === 'subscription'
      ? 'subscription'
      : 'appointment';

  const handleDelete = useCallback(
    (id: string) => {
      Alert.alert('Remove Item', 'Archive this reminder from your timeline?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteItem(id);
            } catch (err: any) {
              Alert.alert('Error', err?.message || 'Failed to remove item.');
            }
          },
        },
      ]);
    },
    [deleteItem]
  );

  const confirmResetCycle = useCallback(
    (id: string, label = 'Mark this item as done?') => {
      Alert.alert('Confirm Action', label, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Yes, Confirm',
          onPress: async () => {
            try {
              await resetCycle(id);
            } catch (err: any) {
              Alert.alert('Error', err?.message || 'Action failed.');
            }
          },
        },
      ]);
    },
    [resetCycle]
  );

  const confirmConvertTrial = useCallback(
    (id: string) => {
      Alert.alert('Keep & Convert?', 'Convert this free trial into a recurring subscription?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Convert',
          onPress: async () => {
            try {
              await convertTrial(id);
            } catch (err: any) {
              Alert.alert('Error', err?.message || 'Could not convert trial.');
            }
          },
        },
      ]);
    },
    [convertTrial]
  );

  const handleKeepOrComplete = useCallback(
    async (item: EKeepItem) => {
      if (item.category === 'subscription' && item.isTrial) {
        confirmConvertTrial(item.id);
      } else if (item.category === 'household') {
        try {
          await resetCycle(item.id);
          showToast(`${item.title} marked serviced ✓`);
        } catch (err: any) {
          Alert.alert('Error', err?.message || 'Failed to mark item as serviced.');
        }
      } else {
        confirmResetCycle(item.id, `Mark "${item.title}" as done?`);
      }
    },
    [confirmConvertTrial, confirmResetCycle, resetCycle, showToast]
  );

  const handleNextUpExtendLpg = useCallback(
    async (item: EKeepItem) => {
      try {
        await extendDate(item.id, 5);
        showToast(`Pushed "${item.title}" +5 days`, async () => {
          try {
            await extendDate(item.id, -5);
          } catch (err: any) {
            Alert.alert('Error', err?.message || 'Failed to undo date extension.');
          }
        });
      } catch (err: any) {
        Alert.alert('Error', err?.message || 'Failed to extend LPG date.');
      }
    },
    [extendDate, showToast]
  );

  const handleNextUpSwapLpg = useCallback(
    (item: EKeepItem) => {
      Alert.alert(
        'Connect Spare Cylinder?',
        `Swap in your full spare cylinder for "${item.title}" and mark the empty one as Needs Booking?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Swap Spare',
            onPress: async () => {
              try {
                await swapLpgSpare(item.id);
                showToast('Spare connected · Book refill for empty cylinder');
              } catch (err: any) {
                Alert.alert('Error', err?.message || 'Failed to swap spare cylinder.');
              }
            },
          },
        ]
      );
    },
    [swapLpgSpare, showToast]
  );

  const handleNextUpBookLpg = useCallback(
    async (item: EKeepItem) => {
      try {
        await bookLpgSpare(item.id);
        showToast('Spare marked Booked ✓');
      } catch (err: any) {
        Alert.alert('Error', err?.message || 'Failed to mark spare cylinder as booked.');
      }
    },
    [bookLpgSpare, showToast]
  );

  const handleNextUpDeliverLpg = useCallback(
    async (item: EKeepItem) => {
      try {
        await deliverLpgSpare(item.id);
        showToast('Spare cylinder delivered & Full ✓');
      } catch (err: any) {
        Alert.alert('Error', err?.message || 'Failed to mark spare cylinder delivered.');
      }
    },
    [deliverLpgSpare, showToast]
  );

  const handleNextUpPantryLow = useCallback(
    async (item: EKeepItem) => {
      try {
        const prevState = item.category === 'pantry' ? item.stockState || 'fresh' : 'fresh';
        await setStockState(item.id, 'low');
        showToast(`${item.title} added to Shopping List`, async () => {
          try {
            await setStockState(item.id, prevState);
          } catch (err: any) {
            Alert.alert('Error', err?.message || 'Failed to undo stock update.');
          }
        });
      } catch (err: any) {
        Alert.alert('Error', err?.message || 'Failed to update stock status.');
      }
    },
    [setStockState, showToast]
  );

  const handleNextUpPantryFresh = useCallback(
    async (item: EKeepItem) => {
      try {
        await boughtFresh(item.id);
        showToast(`Restocked ${item.title} ✓`);
      } catch (err: any) {
        Alert.alert('Error', err?.message || 'Failed to mark item restocked.');
      }
    },
    [boughtFresh, showToast]
  );

  const handleHouseholdServiced = useCallback(
    async (id: string, note?: string) => {
      await resetCycle(id, note);
      showToast('Marked serviced ✓');
    },
    [resetCycle, showToast]
  );

  const handleCloseSettings = useCallback(() => {
    setIsSettingsOpen(false);
    getAppSetting('user_name')
      .then((val) => onUserNameChange?.(val || ''))
      .catch(() => {});
    refresh();
    setRoutineRefreshSignal((n) => n + 1);
  }, [onUserNameChange, refresh]);

  const handleSaveRoutinesFromVoice = useCallback(async (routines: RoutineItem[]) => {
    try {
      for (const r of routines) {
        const notifId = await scheduleDailyRoutineNotification(r.title, r.time, r.id);
        await insertRoutine({ ...r, notificationId: notifId });
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not save daily routines.');
    } finally {
      setRoutineRefreshSignal((n) => n + 1);
    }
  }, []);

  const handleUpdatePantryFromVoice = useCallback(
    async (updates: { id: string; stockState: StockState; quantity?: string }[]) => {
      for (const u of updates) {
        if (u.stockState === 'fresh') {
          await boughtFresh(u.id);
        } else {
          await setStockState(u.id, u.stockState);
        }
        const trimmedQty = u.quantity?.trim();
        if (trimmedQty) {
          await updateQuantity(u.id, trimmedQty);
        }
      }
    },
    [boughtFresh, setStockState, updateQuantity]
  );

  const handlePlusPress = useCallback(() => {
    if (activeTab === 'routine') {
      setRoutineAddOpen(true);
    } else {
      setIsAddModalOpen(true);
    }
  }, [activeTab]);

  const handleOpenRoutineAdd = useCallback(() => setRoutineAddOpen(true), []);
  const handleCloseRoutineAdd = useCallback(() => setRoutineAddOpen(false), []);
  const handleOpenAddModal = useCallback(() => setIsAddModalOpen(true), []);
  const handleCloseVoiceModal = useCallback(() => {
    setIsVoiceModalOpen(false);
    setVoiceReviewText('');
  }, []);
  const handleCloseAddModal = useCallback(() => {
    setIsAddModalOpen(false);
    setEditingItem(null);
  }, []);
  const handleSaveAddModal = useCallback(
    async (item: EKeepItem) => {
      if (editingItem) {
        await editItem(item);
      } else {
        await addItem(item);
      }
    },
    [addItem, editItem, editingItem]
  );
  const handleCloseDetailModal = useCallback(() => setSelectedItem(null), []);
  const handleConfirmDetailComplete = useCallback(
    (id: string) => confirmResetCycle(id, 'Mark this item as done?'),
    [confirmResetCycle]
  );
  const handleDetailCompleteVehicle = useCallback(
    async (id: string) => {
      const target = items.find((i) => i.id === id);
      await completeVehicleStage(id);
      showToast(`${target?.title || 'Vehicle'} service logged ✓`);
    },
    [completeVehicleStage, items, showToast]
  );
  const handleDetailAirChecked = useCallback(
    async (id: string) => {
      const target = items.find((i) => i.id === id);
      await markVehicleAirChecked(id);
      showToast(`${target?.title || 'Vehicle'}: Tyre air checked ✓`);
    },
    [items, markVehicleAirChecked, showToast]
  );
  const handleDetailRenewVehicleDoc = useCallback(
    async (id: string, docType: 'puc' | 'insurance', nextDate: string) => {
      await renewVehicleDoc(id, docType, nextDate);
      showToast(`${docType === 'puc' ? 'PUC' : 'Insurance'} renewed ✓`);
    },
    [renewVehicleDoc, showToast]
  );
  const handleUndoToast = useCallback(async () => {
    const undoFn = toast?.onUndo;
    setToast(null);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    if (undoFn) await undoFn();
  }, [toast]);
  const handleReplayFromSettings = useCallback(() => {
    if (!onReplayTour) return;
    setIsSettingsOpen(false);
    setSearchOpen(false);
    setSearchQuery('');
    setWindowMenuOpen(false);
    mainScrollRef.current?.scrollTo({ y: 0, animated: false });
    onReplayTour();
  }, [onReplayTour]);

  const todayLabel = useMemo(() => {
    void todayKey;
    return getFormattedTodayLabel();
  }, [todayKey]);

  const pageHeaderInfo: { eyebrow: string; title: string; subtitle: string | null } = useMemo(() => {
    switch (activeTab) {
      case 'pantry':
        return {
          eyebrow: 'YOUR KITCHEN & CONSUMABLES',
          title: 'E-Pantry',
          subtitle: null,
        };
      case 'household':
        return {
          eyebrow: 'TAKE CARE OF YOUR SPACE',
          title: 'Household',
          subtitle: null,
        };
      case 'vehicle':
        return {
          eyebrow: 'GARAGE & SERVICE BOOKLET',
          title: 'Vehicle',
          subtitle: null,
        };
      case 'appointments':
        return {
          eyebrow: 'TIMED SCHEDULE',
          title: 'Appointments',
          subtitle: null,
        };
      case 'birthdays':
        return {
          eyebrow: 'BIRTHDAY DIRECTORY',
          title: 'Birthdays',
          subtitle: null,
        };
      case 'celebrations':
        return {
          eyebrow: 'SPECIAL MILESTONES',
          title: 'Celebrations',
          subtitle: null,
        };
      case 'subscription':
        return {
          eyebrow: 'YOUR MONEY, IN VIEW',
          title: 'Subscriptions',
          subtitle: null,
        };
      case 'routine':
        return {
          eyebrow: 'DAILY HABITS & ALERTS',
          title: 'Routine',
          subtitle: null,
        };
      case 'timeline':
      default:
        return {
          eyebrow: getGreetingEyebrow(userName),
          title: "Today's Timeline",
          subtitle: todayLabel,
        };
    }
  }, [activeTab, todayLabel, userName]);

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      {/* Unified Top Header: Screen Title on Left + Search/Settings on Right */}
      <View
        style={[
          styles.topHeaderBar,
          { backgroundColor: colors.surface, borderBottomColor: colors.border },
        ]}
      >
        <View style={{ flex: 1, paddingRight: 12 }}>
          {pageHeaderInfo.eyebrow ? (
            <Text style={[styles.eyebrow, { color: colors.textMuted }]}>
              {pageHeaderInfo.eyebrow}
            </Text>
          ) : null}
          <Text style={[styles.heroTitle, { color: colors.textPrimary }]}>
            {pageHeaderInfo.title}
          </Text>
          {pageHeaderInfo.subtitle ? (
            <Text style={[styles.heroSubtitle, { color: colors.textSecondary }]}>
              {pageHeaderInfo.subtitle}
            </Text>
          ) : null}
        </View>

        <View ref={headerActionsRef} collapsable={false} style={styles.topActions}>
          <TapPressable
            style={[
              styles.iconCircle,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            hitSlop={HIT_SLOP}
            accessibilityLabel={searchOpen ? 'Close search' : 'Search items'}
            onPress={() => {
              setSearchOpen((prev) => !prev);
              if (searchOpen) setSearchQuery('');
            }}
          >
            {searchOpen ? (
              <X size={19} color={colors.textPrimary} />
            ) : (
              <Search size={19} color={colors.textPrimary} />
            )}
          </TapPressable>
          <TapPressable
            style={[
              styles.iconCircle,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            hitSlop={HIT_SLOP}
            accessibilityLabel="Open settings"
            onPress={() => setIsSettingsOpen(true)}
          >
            <Settings size={19} color={colors.textPrimary} />
          </TapPressable>
        </View>
      </View>

      {searchOpen ? (
        <View style={styles.searchBarWrap}>
          <View style={styles.searchInputRow}>
            <TextInput
              style={[
                styles.searchInput,
                {
                  backgroundColor: colors.surface,
                  color: colors.textPrimary,
                  borderColor: colors.border,
                },
              ]}
              placeholder="Search reminders, trials, birthdays..."
              placeholderTextColor={colors.textMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              returnKeyType="search"
              accessibilityLabel="Search reminders"
              autoFocus
            />
            {searchQuery.length > 0 ? (
              <TapPressable
                style={[styles.clearSearchBtn, { backgroundColor: colors.surfaceMuted }]}
                onPress={() => setSearchQuery('')}
                accessibilityLabel="Clear search text"
              >
                <Text style={[styles.clearSearchText, { color: colors.textSecondary }]}>Clear</Text>
              </TapPressable>
            ) : null}
          </View>
        </View>
      ) : null}

      <ScrollView
        ref={mainScrollRef}
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: bottomInset + 148 },
        ]}
        removeClippedSubviews={Platform.OS === 'android'}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refresh} />}
        showsVerticalScrollIndicator={false}
      >
        {error ? (
          <View style={[styles.errorBanner, { backgroundColor: colors.dangerBg }]}>
            <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
          </View>
        ) : null}

        {isLoading && items.length === 0 && activeTab !== 'routine' ? (
          <View style={styles.loaderBox}>
            <ActivityIndicator size="large" color={colors.primaryAccent} />
          </View>
        ) : activeTab === 'routine' ? (
          <RoutineScreen
            addOpen={routineAddOpen}
            onOpenAdd={handleOpenRoutineAdd}
            onCloseAdd={handleCloseRoutineAdd}
            refreshSignal={routineRefreshSignal + notificationRefreshSignal}
          />
        ) : items.length === 0 && activeTab === 'timeline' ? (
          <EmptyState
            title="Nothing on your radar yet"
            subtitle="Tap the Mic to speak groceries, birthdays, or tasks—or tap + to add manually."
            onAddPress={handleOpenAddModal}
          />
        ) : activeTab === 'pantry' ? (
          <EPantryScreen
            items={searchedItems}
            onResetCycle={resetCycle}
            onExtendLpg={extendDate}
            onSwapLpgSpare={swapLpgSpare}
            onBookLpgSpare={bookLpgSpare}
            onDeliverLpgSpare={deliverLpgSpare}
            onSetStockState={setStockState}
            onUpdateQuantity={updateQuantity}
            onRepeatHaul={repeatPantryHaul}
            onBoughtFresh={boughtFresh}
            onFinishShopping={finishShopping}
            onAddItemsBatch={addItemsBatch}
            onSelectItem={setSelectedItem}
            onToast={showToast}
          />
        ) : activeTab === 'household' ? (
          <HouseholdScreen
            items={searchedItems}
            onMarkServiced={handleHouseholdServiced}
            onSelectItem={setSelectedItem}
          />
        ) : activeTab === 'vehicle' ? (
          <VehicleScreen
            items={searchedItems}
            onCompleteStage={completeVehicleStage}
            onAirChecked={markVehicleAirChecked}
            onUpdateOdometer={updateVehicleOdometer}
            onSelectItem={setSelectedItem}
            onToast={showToast}
          />
        ) : activeTab === 'birthdays' ? (
          <BirthdaysScreen items={searchedItems} onSelectItem={setSelectedItem} />
        ) : activeTab === 'celebrations' ? (
          <CelebrationsScreen items={searchedItems} onSelectItem={setSelectedItem} />
        ) : activeTab === 'appointments' ? (
          <AppointmentsScreen items={searchedItems} onSelectItem={setSelectedItem} />
        ) : activeTab === 'subscription' ? (
          <SubscriptionsScreen
            items={searchedItems}
            onCancelTrial={handleDelete}
            onConvertTrial={confirmConvertTrial}
            onSelectItem={setSelectedItem}
          />
        ) : (
          <>
            {!deferredSearchQuery.trim() && (
              <NextUpCard
                dueTodayItems={dueTodayItems}
                nextUpcomingItem={null}
                onCancelOrArchive={handleDelete}
                onKeepOrComplete={handleKeepOrComplete}
                onExtendLpg={handleNextUpExtendLpg}
                onSwapLpgSpare={handleNextUpSwapLpg}
                onBookLpgSpare={handleNextUpBookLpg}
                onDeliverLpgSpare={handleNextUpDeliverLpg}
                onPantryLow={handleNextUpPantryLow}
                onPantryBoughtFresh={handleNextUpPantryFresh}
                onOpenDetails={setSelectedItem}
              />
            )}

            {/* Subscription & Trials Section (After Next Up) */}
            {!deferredSearchQuery.trim() ? (
              <SpendPulse items={items} onSelectItem={setSelectedItem} />
            ) : null}

            {/* Upcoming Timeline (7-day default, at the bottom) */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                  Upcoming timeline
                </Text>
                <TapPressable
                  style={[
                    styles.windowDropdownBtn,
                    { backgroundColor: colors.primaryAccentLight },
                  ]}
                  hitSlop={HIT_SLOP}
                  accessibilityLabel="Filter upcoming days window"
                  accessibilityState={{ expanded: windowMenuOpen }}
                  onPress={() => setWindowMenuOpen((prev) => !prev)}
                >
                  <Text style={[styles.toggleWindowText, { color: colors.primaryAccent }]}>
                    {upcomingWindow === 'all'
                      ? `All (${upcomingItemsAll.length})`
                      : `Next ${upcomingWindow}d`}
                  </Text>
                  <ChevronDown size={13} color={colors.primaryAccent} />
                </TapPressable>
              </View>

              {windowMenuOpen ? (
                <View
                  style={[
                    styles.windowMenu,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  {(
                    [
                      { key: 7, label: 'Next 7 days' },
                      { key: 14, label: 'Next 14 days' },
                      { key: 30, label: 'Next 30 days' },
                      { key: 'all', label: `All (${upcomingItemsAll.length})` },
                    ] as { key: UpcomingWindow; label: string }[]
                  ).map((opt) => {
                    const active = upcomingWindow === opt.key;
                    return (
                      <TouchableOpacity
                        key={String(opt.key)}
                        style={[
                          styles.windowMenuItem,
                          active && { backgroundColor: colors.primaryAccentLight },
                        ]}
                        onPress={() => {
                          setUpcomingWindow(opt.key);
                          setWindowMenuOpen(false);
                        }}
                      >
                        <Text
                          style={[
                            styles.windowMenuText,
                            { color: active ? colors.primaryAccent : colors.textPrimary },
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : null}

              <CategoryFilterBar selected={selectedFilter} onSelect={setSelectedFilter} />

              {upcomingItems.length === 0 ? (
                <View
                  style={[
                    styles.emptyMini,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.emptyMiniText, { color: colors.textMuted }]}>
                    {searchQuery.trim()
                      ? `No reminders match "${searchQuery.trim()}".`
                      : upcomingWindow === 'all'
                      ? 'No upcoming items match this filter.'
                      : `Nothing due in the next ${upcomingWindow} days. Switch dropdown to see more.`}
                  </Text>
                  {searchQuery.trim() ? (
                    <TapPressable
                      style={[styles.emptyResetBtn, { backgroundColor: colors.primaryAccentLight }]}
                      onPress={() => setSearchQuery('')}
                    >
                      <Text style={[styles.emptyResetText, { color: colors.primaryAccent }]}>
                        Clear Search
                      </Text>
                    </TapPressable>
                  ) : null}
                </View>
              ) : (
                upcomingItems.map((item) => (
                  <TimelineCard key={item.id} item={item} onPress={setSelectedItem} />
                ))
              )}
            </View>
          </>
        )}
      </ScrollView>

      {/* Inline Floating Listening Bar (stays on current page until done) */}
      {isListeningInline ? (
        <InlineListeningDock
          contextualStrings={speechContextStrings}
          reduceMotion={reduceMotion}
          bottomOffset={bottomInset + 12}
          onComplete={handleInlineSpeechComplete}
          onCancel={handleInlineSpeechCancel}
          onToast={showToast}
        />
      ) : (
        /* Cohesive Vertical FAB Stack: Mic cleanly above + */
        <View
          ref={fabClusterRef}
          collapsable={false}
          style={[styles.fabCluster, { bottom: bottomInset + 14 }]}
        >
          <TouchableOpacity
            activeOpacity={0.85}
            style={[
              styles.micFab,
              { backgroundColor: colors.primaryAccentLight, borderColor: colors.primaryAccent },
            ]}
            onPress={handleMicPress}
            accessibilityLabel="Voice quick log"
          >
            <Mic size={22} color={colors.primaryAccent} />
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            style={[styles.fab, { backgroundColor: colors.primaryAccent }]}
            onPress={handlePlusPress}
            accessibilityLabel="Add new item"
          >
            <Plus size={26} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      )}

      {!isListeningInline ? (
        <SnackbarBanner
          toast={toast}
          notificationToast={notificationToast}
          bottomOffset={bottomInset + 16}
          isDark={isDark}
          primaryAccent={colors.primaryAccent}
          primaryAccentLight={colors.primaryAccentLight}
          borderColor={colors.border}
          onUndo={handleUndoToast}
          onDismissNotification={onDismissNotificationToast}
        />
      ) : null}

      {isVoiceModalOpen ? (
        <VoiceQuickModal
          visible={isVoiceModalOpen}
          initialTranscript={voiceReviewText}
          existingPantry={pantryItems}
          onClose={handleCloseVoiceModal}
          onSaveItems={addItemsBatch}
          onSaveRoutines={handleSaveRoutinesFromVoice}
          onUpdatePantryStatus={handleUpdatePantryFromVoice}
        />
      ) : null}

      {isAddModalOpen || editingItem ? (
        <AddItemModal
          visible={isAddModalOpen || Boolean(editingItem)}
          onClose={handleCloseAddModal}
          onSave={handleSaveAddModal}
          initialCategory={defaultAddCategory}
          lockCategory={activeTab !== 'timeline' && editingItem?.category !== 'general'}
          editingItem={editingItem}
        />
      ) : null}

      {selectedItem ? (
        <ItemDetailModal
          item={selectedItem}
          onClose={handleCloseDetailModal}
          onEdit={setEditingItem}
          onComplete={handleConfirmDetailComplete}
          onConvertTrial={confirmConvertTrial}
          onSetStockState={setStockState}
          onPantryBoughtFresh={boughtFresh}
          onSwapLpgSpare={swapLpgSpare}
          onBookLpgSpare={bookLpgSpare}
          onDeliverLpgSpare={deliverLpgSpare}
          onCompleteVehicleStage={handleDetailCompleteVehicle}
          onMarkVehicleAirChecked={handleDetailAirChecked}
          onRenewVehicleDoc={handleDetailRenewVehicleDoc}
          onDelete={handleDelete}
        />
      ) : null}

      <Modal
        visible={isSettingsOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={handleCloseSettings}
      >
        {isSettingsOpen ? (
          <View style={[styles.settingsModalWrap, { backgroundColor: colors.bg }]}>
            <View
              style={[
                styles.settingsModalHeader,
                {
                  backgroundColor: colors.surface,
                  borderBottomColor: colors.border,
                  paddingTop: getModalTopPadding(insets.top),
                },
              ]}
            >
              <Text style={[styles.settingsHeaderTitle, { color: colors.textPrimary }]}>
                Settings
              </Text>
              <TapPressable
                onPress={handleCloseSettings}
                hitSlop={HIT_SLOP}
                accessibilityLabel="Close settings"
                style={styles.closeBtn}
              >
                <X size={22} color={colors.textSecondary} />
              </TapPressable>
            </View>
            <SettingsScreen
              notificationToast={notificationToast}
              onReplayTour={onReplayTour ? handleReplayFromSettings : undefined}
            />
          </View>
        ) : null}
      </Modal>
    </View>
  );
});

const styles = StyleSheet.create({
  container: { flex: 1 },
  topHeaderBar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: TOP_SPACING.screenTopPadding,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 0.7, marginBottom: 2 },
  heroTitle: { fontSize: 27, fontWeight: '800', letterSpacing: -0.6, lineHeight: 32 },
  heroSubtitle: { fontSize: 13, marginTop: 3 },
  topActions: { flexDirection: 'row', gap: 10, paddingTop: 2 },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  searchBarWrap: { paddingHorizontal: 20, paddingBottom: 8 },
  searchInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: {
    flex: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    borderWidth: 1,
  },
  clearSearchBtn: {
    paddingHorizontal: 12,
    minHeight: 42,
    borderRadius: 12,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  clearSearchText: { fontSize: 12, fontWeight: '700' },
  snackbarWrap: {
    position: 'absolute',
    left: 16,
    right: 88,
    bottom: 20,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  snackbarText: { flex: 1, color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  snackbarUndoBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    overflow: 'hidden',
  },
  snackbarUndoText: { fontSize: 12, fontWeight: '800' },
  snackbarDismissBtn: {
    padding: 4,
    borderRadius: 6,
  },
  emptyResetBtn: {
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    overflow: 'hidden',
  },
  emptyResetText: { fontSize: 12, fontWeight: '700' },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 150 },
  section: { marginTop: 22 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  windowDropdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  toggleWindowText: { fontSize: 12, fontWeight: '700' },
  windowMenu: {
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
    overflow: 'hidden',
  },
  windowMenuItem: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  windowMenuText: { fontSize: 13, fontWeight: '600' },
  emptyMini: { borderRadius: 16, padding: 20, alignItems: 'center', borderWidth: 1 },
  emptyMiniText: { fontSize: 13 },
  loaderBox: { paddingVertical: 80, alignItems: 'center' },
  errorBanner: { marginTop: 10, padding: 12, borderRadius: 12 },
  errorText: { fontSize: 13, fontWeight: '600' },
  fabCluster: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    flexDirection: 'column',
    alignItems: 'center',
    gap: 10,
  },
  micFab: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#5B4EF5',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  fab: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#5B4EF5',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  listeningDock: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 14,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  listeningTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  waveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 34,
  },
  waveBar: { width: 4, borderRadius: 2 },
  listeningLabel: { flex: 1, fontSize: 13, fontWeight: '800', marginLeft: 4 },
  dockIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  liveWordsText: { fontSize: 14, fontWeight: '600', marginBottom: 10, lineHeight: 20 },
  stopReviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
  },
  stopReviewText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  settingsModalWrap: { flex: 1 },
  settingsModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  settingsHeaderTitle: { fontSize: 18, fontWeight: '800' },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -10,
  },
});
