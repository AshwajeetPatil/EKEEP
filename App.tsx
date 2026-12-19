// App.tsx
import React, {
  Component,
  ErrorInfo,
  ReactNode,
  memo,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AccessibilityInfo,
  Alert,
  Animated,
  BackHandler,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  Vibration,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Bike,
  BookOpen,
  Cake,
  CalendarClock,
  Home,
  LayoutGrid,
  MoreHorizontal,
  PartyPopper,
  Repeat,
  UtensilsCrossed,
  X,
} from 'lucide-react-native';
import { MainTabKey, TimelineScreen } from './src/screens/TimelineScreen';
import { OnboardingModal } from './src/components/OnboardingModal';
import { SplashScreen } from './src/components/SplashScreen';
import { TapPressable } from './src/components/TapPressable';
import {
  FLOATING_BAR_H_MARGIN,
  FLOATING_BAR_HEIGHT,
  FloatingTabBar,
  FloatingTabItem,
  TabBarViewRef,
} from './src/components/FloatingTabBar';
import { initDatabase } from './src/db/database';
import {
  completeVehicleStage,
  convertTrialToRecurring,
  extendTargetDate,
  getAppSetting,
  getItemById,
  getRoutines,
  getTimelineItems,
  markCycleCompleted,
  markLpgSpareBooked,
  markPantryBoughtFresh,
  markSubscriptionRenewed,
  setAppSetting,
  toggleRoutineForToday,
  updateItemNotificationIds,
  updatePantryStockState,
  updateRoutineNotificationId,
} from './src/db/repository';
import {
  ACTION_LABELS,
  HANDLED_ACTION_IDS,
  NOTIFICATION_ACTIONS,
  SNOOZE_CONFIG,
  cancelAllScheduledNotifications,
  cancelScheduledNotifications,
  clearHandledNotificationResponse,
  dismissNotification,
  getNotificationCategoryDef,
  hasOutdatedScheduledNotifications,
  initNotificationSetup,
  scheduleDailyRoutineNotification,
  scheduleItemNotifications,
  scheduleSnoozeNotification,
  showActionConfirmationNotification,
} from './src/utils/notifications';
import { HIT_SLOP } from './src/theme/tokens';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';

type PrimaryTabKey = 'timeline' | 'pantry' | 'household' | 'appointments' | 'more';

const PRIMARY_TABS: FloatingTabItem<PrimaryTabKey>[] = [
  {
    key: 'timeline',
    label: 'Timeline',
    testID: 'tab-timeline',
    flex: 1,
    renderIcon: (color, active) => (
      <LayoutGrid size={20} color={color} strokeWidth={active ? 2.25 : 1.85} />
    ),
  },
  {
    key: 'pantry',
    label: 'E-Pantry',
    testID: 'tab-pantry',
    flex: 1,
    renderIcon: (color, active) => (
      <UtensilsCrossed size={20} color={color} strokeWidth={active ? 2.25 : 1.85} />
    ),
  },
  {
    key: 'household',
    label: 'Household',
    testID: 'tab-household',
    flex: 1.04,
    renderIcon: (color, active) => (
      <Home size={20} color={color} strokeWidth={active ? 2.25 : 1.85} />
    ),
  },
  {
    key: 'appointments',
    label: 'Appointments',
    testID: 'tab-appointments',
    flex: 1.2,
    renderIcon: (color, active) => (
      <CalendarClock size={20} color={color} strokeWidth={active ? 2.25 : 1.85} />
    ),
  },
  {
    key: 'more',
    label: 'More',
    testID: 'tab-more',
    flex: 1,
    renderIcon: (color, active) => (
      <MoreHorizontal size={20} color={color} strokeWidth={active ? 2.25 : 1.85} />
    ),
  },
];

const MORE_ITEMS: {
  key: MainTabKey;
  label: string;
  subtitle: string;
  color: string;
  bgColor: string;
  darkBgColor: string;
  renderIcon: (color: string) => React.ReactNode;
}[] = [
  {
    key: 'vehicle',
    label: 'Vehicle',
    subtitle: 'Service booklet, air check, PUC & insurance',
    color: '#0284C7',
    bgColor: '#E0F2FE',
    darkBgColor: '#0E2A3F',
    renderIcon: (color) => <Bike size={20} color={color} />,
  },
  {
    key: 'birthdays',
    label: 'Birthdays',
    subtitle: 'Jan–Dec birthday directory & gifts',
    color: '#7C3AED',
    bgColor: '#EDE9FE',
    darkBgColor: '#2B1E4A',
    renderIcon: (color) => <Cake size={20} color={color} />,
  },
  {
    key: 'celebrations',
    label: 'Celebrations',
    subtitle: 'Anniversaries & annual milestones',
    color: '#DB2777',
    bgColor: '#FCE7F3',
    darkBgColor: '#3B182E',
    renderIcon: (color) => <PartyPopper size={20} color={color} />,
  },
  {
    key: 'subscription',
    label: 'Subscriptions',
    subtitle: 'Free trials & recurring monthly spend',
    color: '#E14B5A',
    bgColor: '#FFE4E6',
    darkBgColor: '#3B1822',
    renderIcon: (color) => <Repeat size={20} color={color} />,
  },
  {
    key: 'routine',
    label: 'Routine',
    subtitle: 'Daily notebook & habit checklist',
    color: '#059669',
    bgColor: '#DCFCE7',
    darkBgColor: '#123326',
    renderIcon: (color) => <BookOpen size={20} color={color} />,
  },
];

const MoreFloatingTray = memo(function MoreFloatingTray({
  visible,
  mounted,
  activeTab,
  bottomOffset,
  isDark,
  colors,
  onSelectItem,
  onRequestClose,
  onExited,
}: {
  visible: boolean;
  mounted: boolean;
  activeTab: MainTabKey;
  bottomOffset: number;
  isDark: boolean;
  colors: ReturnType<typeof useTheme>['colors'];
  onSelectItem: (key: MainTabKey) => void;
  onRequestClose: () => void;
  onExited: () => void;
}) {
  const [progress] = useState(() => new Animated.Value(0));
  const [reduceMotion, setReduceMotion] = useState(false);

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

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      if (reduceMotion) {
        progress.setValue(1);
        return;
      }
      const anim = Animated.timing(progress, {
        toValue: 1,
        duration: 190,
        easing: Easing.bezier(0.23, 1, 0.32, 1),
        useNativeDriver: true,
      });
      anim.start();
      return () => anim.stop();
    } else {
      if (reduceMotion) {
        progress.setValue(0);
        onExited();
        return;
      }
      const anim = Animated.timing(progress, {
        toValue: 0,
        duration: 140,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      });
      anim.start(({ finished }) => {
        if (finished) onExited();
      });
      return () => anim.stop();
    }
  }, [mounted, onExited, progress, reduceMotion, visible]);

  const trayTranslateY = useMemo(
    () =>
      progress.interpolate({
        inputRange: [0, 1],
        outputRange: [18, 0],
      }),
    [progress]
  );

  const trayScale = useMemo(
    () =>
      progress.interpolate({
        inputRange: [0, 1],
        outputRange: [0.96, 1],
      }),
    [progress]
  );

  if (!mounted) return null;

  const topRow = MORE_ITEMS.slice(0, 3);
  const bottomRow = MORE_ITEMS.slice(3);

  const glassSurface = isDark ? 'rgba(22, 31, 51, 0.94)' : 'rgba(255, 255, 255, 0.94)';
  const glassBorder = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(19, 27, 46, 0.10)';
  const tileBg = isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(19, 27, 46, 0.035)';
  const tileBorder = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(19, 27, 46, 0.06)';
  const backdropColor = isDark ? 'rgba(4, 8, 18, 0.56)' : 'rgba(11, 17, 32, 0.34)';

  const renderTile = (item: (typeof MORE_ITEMS)[number], compact: boolean) => {
    const selected = activeTab === item.key;
    return (
      <TapPressable
        key={item.key}
        testID={`more-item-${item.key}`}
        accessibilityLabel={`${item.label}. ${item.subtitle}`}
        accessibilityState={{ selected }}
        style={[
          compact ? styles.moreTileCompact : styles.moreTileWide,
          {
            backgroundColor: selected ? colors.primaryAccentLight : tileBg,
            borderColor: selected ? colors.primaryAccent : tileBorder,
          },
        ]}
        onPress={() => onSelectItem(item.key)}
      >
        <View
          style={[
            styles.moreIconBox,
            { backgroundColor: isDark ? item.darkBgColor : item.bgColor },
          ]}
        >
          {item.renderIcon(item.color)}
        </View>
        <Text
          style={[
            compact ? styles.moreTileTitle : styles.moreTileTitleWide,
            { color: selected ? colors.primaryAccent : colors.textPrimary },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
        >
          {item.label}
        </Text>
      </TapPressable>
    );
  };

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onRequestClose}
    >
      <View style={styles.moreModalRoot}>
        <Animated.View
          style={[
            styles.moreBackdrop,
            { backgroundColor: backdropColor, opacity: progress },
          ]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={onRequestClose} />
        </Animated.View>

        <Animated.View
          testID="more-floating-tray"
          style={[
            styles.moreTray,
            isDark ? styles.moreTrayShadowDark : styles.moreTrayShadowLight,
            {
              bottom: bottomOffset,
              backgroundColor: glassSurface,
              borderColor: glassBorder,
              opacity: progress,
              transform: reduceMotion
                ? undefined
                : [{ translateY: trayTranslateY }, { scale: trayScale }],
            },
          ]}
        >
          <View style={styles.moreHeader}>
            <Text style={[styles.moreTitle, { color: colors.textPrimary }]}>More Sections</Text>
            <TapPressable
              onPress={onRequestClose}
              style={[styles.moreCloseBtn, { backgroundColor: tileBg }]}
              hitSlop={HIT_SLOP}
              accessibilityLabel="Close More sections"
            >
              <X size={17} color={colors.textSecondary} />
            </TapPressable>
          </View>

          <View style={styles.moreRow}>
            {topRow.map((item) => renderTile(item, true))}
          </View>
          <View style={styles.moreRow}>
            {bottomRow.map((item) => renderTile(item, false))}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
});

const handledResponseKeys = new Set<string>();
const inFlightResponseKeys = new Set<string>();

async function resyncItemNotificationsById(id: string): Promise<void> {
  const updated = await getItemById(id);
  if (!updated) return;
  await cancelScheduledNotifications(updated.notificationIds);
  const nextIds = await scheduleItemNotifications(updated);
  await updateItemNotificationIds(id, nextIds);
}

async function resyncScheduledNotificationsIfNeeded(): Promise<void> {
  try {
    await initDatabase();
    await initNotificationSetup();
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') return;

    const syncedFlag = await getAppSetting('notif_categories_v2_synced');
    const outdated = await hasOutdatedScheduledNotifications();
    if (syncedFlag === '1' && !outdated) return;

    await cancelAllScheduledNotifications();
    const [activeItems, routines] = await Promise.all([
      getTimelineItems(),
      getRoutines(),
    ]);

    await Promise.all([
      ...activeItems.map(async (item) => {
        const ids = await scheduleItemNotifications(item, true);
        await updateItemNotificationIds(item.id, ids);
      }),
      ...routines.map(async (r) => {
        const id = await scheduleDailyRoutineNotification(r.title, r.time, r.id, true);
        await updateRoutineNotificationId(r.id, id ?? null);
      }),
    ]);

    await setAppSetting('notif_categories_v2_synced', '1');
  } catch {
    // Non-fatal; will retry on next launch
  }
}

function MainAppContent() {
  const { mode, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const isDark = mode === 'dark';
  const [showSplash, setShowSplash] = useState(true);
  const [activeTab, setActiveTab] = useState<MainTabKey>('timeline');
  const [indicatorTab, setIndicatorTab] = useState<MainTabKey>('timeline');
  const [moreOpen, setMoreOpen] = useState(false);
  const [moreMounted, setMoreMounted] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourScrollSignal, setTourScrollSignal] = useState(0);
  const [userName, setUserName] = useState('');
  const [notificationRefreshSignal, setNotificationRefreshSignal] = useState(0);
  const [notificationToast, setNotificationToast] = useState<{
    id: number;
    message: string;
  } | null>(null);
  const notifToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const coldStartNotifCheckedRef = useRef(false);
  const [tabBarHeight, setTabBarHeight] = useState(
    () => FLOATING_BAR_HEIGHT + Math.max(insets.bottom, 10) + 6
  );
  const tabBarContainerRef = useRef<TabBarViewRef | null>(null);
  const tabItemRefs = useRef<Partial<Record<PrimaryTabKey, TabBarViewRef | null>>>({});
  const fabClusterRef = useRef<TabBarViewRef | null>(null);
  const headerActionsRef = useRef<TabBarViewRef | null>(null);

  const onboardingTargetGetters = useMemo(
    () => ({
      1: () => fabClusterRef.current,
      2: () => tabItemRefs.current.pantry ?? null,
      3: () => tabItemRefs.current.more ?? null,
      4: () => headerActionsRef.current,
    }),
    []
  );

  const selectTabSmoothly = useCallback((nextTab: MainTabKey) => {
    setIndicatorTab(nextTab);
    startTransition(() => {
      setActiveTab(nextTab);
    });
  }, []);

  const handleReplayTour = useCallback(() => {
    setMoreOpen(false);
    setMoreMounted(false);
    selectTabSmoothly('timeline');
    setTourScrollSignal((n) => n + 1);
    setTourOpen(true);
  }, [selectTabSmoothly]);

  const emitNotificationToast = useCallback((message: string) => {
    setNotificationToast({ id: Date.now(), message });
    if (notifToastTimerRef.current) clearTimeout(notifToastTimerRef.current);
    notifToastTimerRef.current = setTimeout(() => {
      setNotificationToast(null);
    }, 3400);
  }, []);

  const dismissNotificationToast = useCallback(() => {
    if (notifToastTimerRef.current) {
      clearTimeout(notifToastTimerRef.current);
      notifToastTimerRef.current = null;
    }
    setNotificationToast(null);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await initDatabase();
        await initNotificationSetup();
        await resyncScheduledNotificationsIfNeeded();
        const [savedName, onboardingSeen] = await Promise.all([
          getAppSetting('user_name'),
          getAppSetting('onboarding_seen'),
        ]);
        if (!active) return;
        if (savedName) setUserName(savedName);
        if (!onboardingSeen) setTourOpen(true);
      } catch {
        // Ignore boot setup errors
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Global notification action listener (handles foreground, background, and cold start)
  useEffect(() => {
    const handleResponse = async (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const actionId = response.actionIdentifier;
      if (actionId === Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      if (!HANDLED_ACTION_IDS.has(actionId)) return;

      const notifId = response.notification.request.identifier;
      const dedupeKey = `${notifId}_${actionId}_${response.notification.date}`;
      if (handledResponseKeys.has(dedupeKey) || inFlightResponseKeys.has(dedupeKey)) {
        return;
      }
      inFlightResponseKeys.add(dedupeKey);

      try {
        Vibration.vibrate(18);
      } catch {
        // Ignore on devices without vibration
      }

      try {
        await dismissNotification(notifId);
        await initDatabase();
        await initNotificationSetup();

        const content = response.notification.request.content;
        const data: Record<string, any> = (content.data as Record<string, any>) || {};
        const notifTitle = content.title || 'EKEEP Reminder';
        const notifBody = content.body || 'Reminder';
        const itemLabel = data.title || notifTitle;
        const catId =
          typeof content.categoryIdentifier === 'string' && content.categoryIdentifier
            ? content.categoryIdentifier
            : data.categoryIdentifier;

        // Synthetic test notification from Settings — never touch SQLite rows
        if (data.kind === 'test') {
          const def = getNotificationCategoryDef(catId);
          const actionLabel = ACTION_LABELS[actionId] || actionId;
          emitNotificationToast(
            `Test ✓ "${actionLabel}" works${def ? ` (${def.label})` : ''}`
          );
          await showActionConfirmationNotification(
            '✓ Test Action Worked',
            `"${actionLabel}" confirmed for ${def?.label || 'category'}`
          );
          handledResponseKeys.add(dedupeKey);
          return;
        }

        // Handle all Snooze actions across categories
        const snooze = SNOOZE_CONFIG[actionId];
        if (snooze) {
          await scheduleSnoozeNotification(notifTitle, notifBody, data, snooze.seconds, catId);
          emitNotificationToast(`Snoozed "${itemLabel}" for ${snooze.label}`);
          await showActionConfirmationNotification(
            `✓ Snoozed +${snooze.label}`,
            `${itemLabel} will remind you again in ${snooze.label}`
          );
          handledResponseKeys.add(dedupeKey);
          return;
        }

        // Routine completion
        if (data.kind === 'routine' && data.routineId) {
          const routines = await getRoutines();
          const exists = routines.some((r) => r.id === data.routineId);
          if (!exists) {
            emitNotificationToast(`Routine "${itemLabel}" no longer exists`);
          } else if (actionId === NOTIFICATION_ACTIONS.done) {
            await toggleRoutineForToday(data.routineId, true);
            setNotificationRefreshSignal((n) => n + 1);
            emitNotificationToast(`Routine done ✓ (${itemLabel})`);
            await showActionConfirmationNotification(
              '✓ Routine Done',
              `${itemLabel} scratched for today`
            );
          }
          handledResponseKeys.add(dedupeKey);
          return;
        }

        // Item actions
        if (data.kind === 'item' && data.itemId) {
          const item = await getItemById(data.itemId);
          if (!item) {
            emitNotificationToast(`"${itemLabel}" is no longer active`);
            handledResponseKeys.add(dedupeKey);
            return;
          }

          let feedback: string | null = null;
          let confirmTitle: string | null = null;
          let confirmBody: string | null = null;

          switch (actionId) {
            case NOTIFICATION_ACTIONS.done:
              await cancelScheduledNotifications(item.notificationIds);
              await markCycleCompleted(item.id);
              await resyncItemNotificationsById(item.id);
              feedback = `Marked done ✓ (${item.title})`;
              confirmTitle = '✓ Done';
              confirmBody = `${item.title} marked done`;
              break;
            case NOTIFICATION_ACTIONS.paidRenewed:
              await cancelScheduledNotifications(item.notificationIds);
              await markSubscriptionRenewed(item.id);
              await resyncItemNotificationsById(item.id);
              feedback = `Renewed ✓ (${item.title})`;
              confirmTitle = '✓ Renewed';
              confirmBody = `${item.title} advanced to next billing cycle`;
              break;
            case NOTIFICATION_ACTIONS.keepConvert:
              await cancelScheduledNotifications(item.notificationIds);
              await convertTrialToRecurring(item.id);
              await resyncItemNotificationsById(item.id);
              feedback = `Converted to recurring ✓ (${item.title})`;
              confirmTitle = '✓ Converted';
              confirmBody = `${item.title} moved to recurring subscriptions`;
              break;
            case NOTIFICATION_ACTIONS.restocked:
              await cancelScheduledNotifications(item.notificationIds);
              await markPantryBoughtFresh(item.id);
              await resyncItemNotificationsById(item.id);
              feedback = `Restocked ✓ (${item.title})`;
              confirmTitle = '✓ Restocked';
              confirmBody = `${item.title} updated in E-Pantry`;
              break;
            case NOTIFICATION_ACTIONS.addToList:
              await updatePantryStockState(item.id, 'restock');
              feedback = `Added to Shopping List (${item.title})`;
              confirmTitle = '✓ Added to List';
              confirmBody = `${item.title} added to your Shopping List`;
              break;
            case NOTIFICATION_ACTIONS.markBooked:
              await markLpgSpareBooked(item.id);
              feedback = `Spare cylinder booked ✓ (${item.title})`;
              confirmTitle = '✓ Booked';
              confirmBody = `${item.title} spare cylinder marked booked`;
              break;
            case NOTIFICATION_ACTIONS.extend5d:
              await extendTargetDate(item.id, 5);
              await resyncItemNotificationsById(item.id);
              feedback = `Extended +5 days (${item.title})`;
              confirmTitle = '✓ Extended +5d';
              confirmBody = `${item.title} extended by 5 days`;
              break;
            case NOTIFICATION_ACTIONS.markServiced:
              await cancelScheduledNotifications(item.notificationIds);
              await markCycleCompleted(item.id);
              await resyncItemNotificationsById(item.id);
              feedback = `Marked serviced ✓ (${item.title})`;
              confirmTitle = '✓ Serviced';
              confirmBody = `${item.title} logged as serviced`;
              break;
            case NOTIFICATION_ACTIONS.markDone:
              await cancelScheduledNotifications(item.notificationIds);
              if (item.category === 'vehicle') {
                await completeVehicleStage(item.id);
              } else {
                await markCycleCompleted(item.id);
              }
              await resyncItemNotificationsById(item.id);
              feedback = `Vehicle service logged ✓ (${item.title})`;
              confirmTitle = '✓ Done';
              confirmBody = `${item.title} service logged`;
              break;
            case NOTIFICATION_ACTIONS.wishedDone:
              await cancelScheduledNotifications(item.notificationIds);
              await markCycleCompleted(item.id);
              await resyncItemNotificationsById(item.id);
              feedback = `Wished ✓ (${item.title})`;
              confirmTitle = '✓ Wished';
              confirmBody = `${item.title} updated for next year`;
              break;
            default:
              break;
          }

          if (feedback) {
            setNotificationRefreshSignal((n) => n + 1);
            emitNotificationToast(feedback);
            if (confirmTitle && confirmBody) {
              await showActionConfirmationNotification(confirmTitle, confirmBody);
            }
          }
          handledResponseKeys.add(dedupeKey);
        }
      } catch (err: any) {
        await showActionConfirmationNotification(
          '⚠ Action Failed',
          'Could not update item. Open EKEEP to retry.'
        );
        Alert.alert('Notification Action Error', err?.message || 'Could not apply action.');
      } finally {
        inFlightResponseKeys.delete(dedupeKey);
        await clearHandledNotificationResponse();
      }
    };

    if (!coldStartNotifCheckedRef.current) {
      coldStartNotifCheckedRef.current = true;
      Notifications.getLastNotificationResponseAsync()
        .then((res) => handleResponse(res))
        .catch(() => {});
    }

    const sub = Notifications.addNotificationResponseReceivedListener((res) => {
      handleResponse(res);
    });

    return () => {
      sub.remove();
      if (notifToastTimerRef.current) clearTimeout(notifToastTimerRef.current);
    };
  }, [emitNotificationToast]);

  const handleSkipTour = useCallback(async () => {
    await setAppSetting('name_prompt_seen', '1');
    await setAppSetting('onboarding_seen', '1');
    setTourOpen(false);
    selectTabSmoothly('timeline');
  }, [selectTabSmoothly]);

  const handleCompleteTour = useCallback(async (trimmedName: string) => {
    if (trimmedName) {
      await setAppSetting('user_name', trimmedName);
      setUserName(trimmedName);
    }
    await setAppSetting('name_prompt_seen', '1');
    await setAppSetting('onboarding_seen', '1');
    setTourOpen(false);
    selectTabSmoothly('timeline');
  }, [selectTabSmoothly]);

  const handleSplashFinish = useCallback(() => {
    setShowSplash(false);
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (moreOpen) {
        setMoreOpen(false);
        return true;
      }
      if (indicatorTab !== 'timeline') {
        selectTabSmoothly('timeline');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [moreOpen, indicatorTab, selectTabSmoothly]);

  const handleSelectPrimaryTab = useCallback(
    (key: PrimaryTabKey) => {
      if (key === 'more') {
        setMoreMounted(true);
        setMoreOpen(true);
      } else {
        selectTabSmoothly(key);
      }
    },
    [selectTabSmoothly]
  );

  const handleCloseMore = useCallback(() => {
    setMoreOpen(false);
  }, []);

  const handleSelectMoreItem = useCallback(
    (key: MainTabKey) => {
      setMoreOpen(false);
      selectTabSmoothly(key);
    },
    [selectTabSmoothly]
  );

  const handleMoreExited = useCallback(() => {
    setMoreMounted(false);
  }, []);

  const handleTabBarHeight = useCallback((h: number) => {
    if (h > 0) setTabBarHeight(h);
  }, []);

  if (showSplash) {
    return (
      <>
        <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
        <SplashScreen onFinish={handleSplashFinish} />
      </>
    );
  }

  const isMoreTabActive =
    indicatorTab === 'vehicle' ||
    indicatorTab === 'birthdays' ||
    indicatorTab === 'celebrations' ||
    indicatorTab === 'subscription' ||
    indicatorTab === 'routine';

  const activePrimaryKey: PrimaryTabKey =
    isMoreTabActive || moreOpen ? 'more' : (indicatorTab as PrimaryTabKey);

  return (
    <View style={[styles.safeArea, { backgroundColor: colors.bg }]}>
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bg }]} edges={['top']}>
        <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
        <View style={[styles.content, { backgroundColor: colors.bg }]}>
          <TimelineScreen
            activeTab={activeTab}
            bottomInset={tabBarHeight}
            userName={userName}
            onUserNameChange={setUserName}
            onReplayTour={handleReplayTour}
            notificationRefreshSignal={notificationRefreshSignal}
            notificationToast={notificationToast}
            onDismissNotificationToast={dismissNotificationToast}
            fabClusterRef={fabClusterRef}
            headerActionsRef={headerActionsRef}
            scrollToTopSignal={tourScrollSignal}
          />
        </View>

        <FloatingTabBar
          tabs={PRIMARY_TABS}
          activeKey={activePrimaryKey}
          onSelectTab={handleSelectPrimaryTab}
          onLayoutHeight={handleTabBarHeight}
          containerRef={tabBarContainerRef}
          tabRefs={tabItemRefs}
        />

        {/* Floating Glass More Tray (lazy-mounted while preserving exit animation) */}
        {moreMounted ? (
          <MoreFloatingTray
            visible={moreOpen}
            mounted={moreMounted}
            activeTab={indicatorTab}
            bottomOffset={tabBarHeight + 10}
            isDark={isDark}
            colors={colors}
            onSelectItem={handleSelectMoreItem}
            onRequestClose={handleCloseMore}
            onExited={handleMoreExited}
          />
        ) : null}
      </SafeAreaView>

      {/* Root-level Interactive Coachmark Walkthrough Overlay (full screen incl. status bar) */}
      {tourOpen ? (
        <OnboardingModal
          visible={tourOpen}
          initialName={userName}
          getTargetNode={onboardingTargetGetters}
          onSelectTab={selectTabSmoothly}
          onSkip={handleSkipTour}
          onComplete={handleCompleteTour}
        />
      ) : null}
    </View>
  );
}

interface ErrorBoundaryState {
  error: Error | null;
}

class RootErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (__DEV__) {
      console.error('EKEEP RootErrorBoundary caught:', error, info.componentStack);
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorTitle}>EKEEP ran into an error</Text>
        <Text style={styles.errorSub}>
          Please screenshot this box if it keeps happening:
        </Text>
        <ScrollView style={styles.errorBox}>
          <Text selectable style={styles.errorMessage}>
            {this.state.error.name}: {this.state.error.message}
          </Text>
        </ScrollView>
        <Pressable
          style={styles.errorRetryBtn}
          onPress={() => this.setState({ error: null })}
        >
          <Text style={styles.errorRetryText}>Retry</Text>
        </Pressable>
      </View>
    );
  }
}

export default function App() {
  return (
    <RootErrorBoundary>
      <ThemeProvider>
        <SafeAreaProvider>
          <MainAppContent />
        </SafeAreaProvider>
      </ThemeProvider>
    </RootErrorBoundary>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { flex: 1 },
  moreModalRoot: {
    flex: 1,
  },
  moreBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  moreTray: {
    position: 'absolute',
    left: FLOATING_BAR_H_MARGIN,
    right: FLOATING_BAR_H_MARGIN,
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 14,
    gap: 10,
  },
  moreTrayShadowLight: {
    boxShadow: '0px 14px 32px rgba(19, 27, 46, 0.16), 0px 2px 8px rgba(19, 27, 46, 0.06)',
  },
  moreTrayShadowDark: {
    boxShadow: '0px 16px 36px rgba(0, 0, 0, 0.62), 0px 2px 10px rgba(0, 0, 0, 0.36)',
  },
  moreHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginBottom: 2,
  },
  moreTitle: { fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  moreCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  moreRow: {
    flexDirection: 'row',
    gap: 10,
  },
  moreTileCompact: {
    flex: 1,
    minHeight: 82,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 6,
    gap: 8,
    overflow: 'hidden',
  },
  moreTileWide: {
    flex: 1,
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 10,
    overflow: 'hidden',
  },
  moreIconBox: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreTileTitle: { fontSize: 12, fontWeight: '700', textAlign: 'center' },
  moreTileTitleWide: { flex: 1, fontSize: 13, fontWeight: '700' },
  errorContainer: {
    flex: 1,
    backgroundColor: '#F5F6FA',
    padding: 24,
    justifyContent: 'center',
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 6,
  },
  errorSub: {
    fontSize: 13,
    color: '#6B7280',
    marginBottom: 14,
  },
  errorBox: {
    maxHeight: 220,
    backgroundColor: '#FEE2E2',
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  errorMessage: {
    fontSize: 13,
    color: '#991B1B',
    fontWeight: '600',
  },
  errorRetryBtn: {
    backgroundColor: '#5B4EF5',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  errorRetryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
