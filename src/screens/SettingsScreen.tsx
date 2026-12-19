// src/screens/SettingsScreen.tsx
import React, { memo, useEffect, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Linking,
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import {
  Bell,
  ChevronRight,
  ExternalLink,
  FileText,
  MessageSquare,
  Share2,
  Shield,
  ShoppingBasket,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react-native';
import appConfig from '../../app.json';
import { EkeepLogo } from '../components/EkeepLogo';
import {
  clearAllItems,
  exportAllDataAsJSON,
  getAppSetting,
  getTimelineItems,
  importDataFromJSON,
  setAppSetting,
  updateItemNotificationIds,
} from '../db/repository';
import { COLORS, getModalTopPadding, HIT_SLOP } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import { PantryPresetsModal } from '../components/PantryPresetsModal';
import {
  cancelAllScheduledNotifications,
  requestNotificationPermission,
  scheduleItemNotifications,
  sendTestNotification,
} from '../utils/notifications';
import { TapPressable } from '../components/TapPressable';

const GITHUB_REPO_URL = 'https://github.com/AshwajeetPatil/ekeep';
const GITHUB_ISSUES_URL = 'https://github.com/AshwajeetPatil/ekeep/issues';
const GITHUB_DISCUSSIONS_URL = 'https://github.com/AshwajeetPatil/ekeep/discussions';

export const SettingsScreen = memo(function SettingsScreen({
  onReplayTour,
  notificationToast,
}: {
  onReplayTour?: () => void;
  notificationToast?: { id: number; message: string } | null;
} = {}) {
  const { mode: themeMode, setMode: setThemeMode, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [exportPreview, setExportPreview] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [presetsOpen, setPresetsOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [contactOpen, setContactOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [alertsGranted, setAlertsGranted] = useState<boolean | null>(null);

  const [userName, setUserName] = useState('');
  const [nameSavedMsg, setNameSavedMsg] = useState(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const appVersion = appConfig.expo.version || '1.0.0';

  useEffect(() => {
    let active = true;
    const refreshPermissions = () => {
      Notifications.getPermissionsAsync()
        .then((perm) => {
          if (active) setAlertsGranted(Boolean(perm.granted));
        })
        .catch(() => {});
    };
    getAppSetting('user_name')
      .then((val) => {
        if (active && val) setUserName(val);
      })
      .catch(() => {});
    refreshPermissions();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshPermissions();
    });
    return () => {
      active = false;
      sub.remove();
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const handleSaveName = async () => {
    try {
      await setAppSetting('user_name', userName.trim());
      await setAppSetting('name_prompt_seen', '1');
      setNameSavedMsg(true);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => setNameSavedMsg(false), 2000);
    } catch (err: any) {
      Alert.alert('Save Failed', err?.message || 'Could not save your name.');
    }
  };

  const handleCopyOrShare = async () => {
    try {
      const json = await exportAllDataAsJSON();
      setExportPreview(json);
      setStatusMsg('JSON snapshot ready.');
      await Share.share({
        message: json,
        title: 'EKEEP Backup JSON',
      });
    } catch (err: any) {
      setStatusMsg(err?.message || 'Failed to export data.');
    }
  };

  const handlePreview = async () => {
    try {
      if (!exportPreview) {
        const json = await exportAllDataAsJSON();
        setExportPreview(json);
      }
      setShowPreview((prev) => !prev);
    } catch (err: any) {
      setStatusMsg(err?.message || 'Failed to load preview.');
    }
  };

  const openGitHubUrl = (url: string) => {
    Linking.openURL(url).catch(() => Alert.alert('Link', `Open in browser:\n${url}`));
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.eyebrow, { color: colors.textMuted }]}>PREFERENCES &amp; DATA</Text>
      <Text style={[styles.subtitle, { color: colors.textSecondary, marginTop: 4 }]}>
        Offline-first configuration, staples, and support.
      </Text>

      {/* Greeting Name Card */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Your Name (Optional)</Text>
        <Text style={[styles.cardDesc, { color: colors.textMuted }]}>
          Shown in your daily greeting on Today&apos;s Timeline.
        </Text>
        <View style={styles.nameRow}>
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
            value={userName}
            onChangeText={setUserName}
          />
          <TouchableOpacity
            activeOpacity={0.8}
            style={[styles.nameSaveBtn, { backgroundColor: colors.primaryAccent }]}
            onPress={handleSaveName}
          >
            <Text style={styles.primaryBtnText}>{nameSavedMsg ? 'Saved ✓' : 'Save'}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Pantry Staples Manager */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.rowTitleWrap}>
          <ShoppingBasket size={18} color={colors.primaryAccent} />
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
            E-Pantry Staples &amp; Categories
          </Text>
        </View>
        <Text style={[styles.cardDesc, { color: colors.textMuted }]}>
          Add or remove Indian kitchen staples shown in your E-Pantry dropdown.
        </Text>
        <TouchableOpacity
          activeOpacity={0.8}
          style={[styles.softBtn, { backgroundColor: colors.primaryAccentLight }]}
          onPress={() => setPresetsOpen(true)}
        >
          <Text style={[styles.softBtnText, { color: colors.primaryAccent }]}>
            Manage Pantry Staples →
          </Text>
        </TouchableOpacity>
      </View>

      {/* Appearance Card */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Appearance</Text>
        <Text style={[styles.cardDesc, { color: colors.textMuted }]}>Choose theme display</Text>
        <View style={styles.btnRow}>
          <TouchableOpacity
            activeOpacity={0.8}
            style={[
              styles.softBtn,
              { backgroundColor: colors.primaryAccentLight },
              themeMode === 'light' && styles.softBtnActive,
            ]}
            onPress={() => setThemeMode('light')}
          >
            <Text style={[styles.softBtnText, { color: colors.primaryAccent }]}>Light mode</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.8}
            style={[
              styles.softBtn,
              { backgroundColor: colors.primaryAccentLight },
              themeMode === 'dark' && styles.softBtnActive,
            ]}
            onPress={() => setThemeMode('dark')}
          >
            <Text style={[styles.softBtnText, { color: colors.primaryAccent }]}>Dark mode</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Offline Backup & Reset Card */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
          Backup &amp; Local Data
        </Text>
        <Text style={[styles.cardDesc, { color: colors.textMuted }]}>
          Export, restore, or clear your local SQLite database.
        </Text>
        <View style={styles.btnRow}>
          <TouchableOpacity
            activeOpacity={0.8}
            style={[styles.primaryBtn, { backgroundColor: colors.primaryAccent }]}
            onPress={handleCopyOrShare}
          >
            <Text style={styles.primaryBtnText}>Export JSON</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.8}
            style={[styles.softBtn, { backgroundColor: colors.primaryAccentLight }]}
            onPress={handlePreview}
          >
            <Text style={[styles.softBtnText, { color: colors.primaryAccent }]}>
              {showPreview ? 'Hide' : 'Preview'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.8}
            style={[styles.softBtnIcon, { backgroundColor: colors.primaryAccentLight }]}
            onPress={() => setImportOpen(true)}
          >
            <Upload size={14} color={colors.primaryAccent} />
            <Text style={[styles.softBtnText, { color: colors.primaryAccent }]}>Import</Text>
          </TouchableOpacity>
        </View>
        {statusMsg ? (
          <Text style={[styles.statusMsg, { color: colors.success }]}>{statusMsg}</Text>
        ) : null}
        <TouchableOpacity
          activeOpacity={0.8}
          style={[styles.dangerFullBtn, { backgroundColor: colors.dangerBg }]}
          onPress={() =>
            Alert.alert(
              'Clear All Data?',
              'This will permanently delete all timeline items, pantry records, and daily routines on this device.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Clear Everything',
                  style: 'destructive',
                  onPress: async () => {
                    await cancelAllScheduledNotifications();
                    await clearAllItems();
                    Alert.alert('Cleared', 'All items have been removed.');
                  },
                },
              ]
            )
          }
        >
          <Trash2 size={15} color={colors.danger} />
          <Text style={[styles.softBtnText, { color: colors.danger }]}>Clear All Local Data</Text>
        </TouchableOpacity>
      </View>

      {showPreview && exportPreview ? (
        <View style={styles.previewBox}>
          <Text style={styles.previewLabel}>JSON Snapshot</Text>
          <Text style={styles.previewCode} selectable>
            {exportPreview}
          </Text>
        </View>
      ) : null}

      {/* Notifications Status & Troubleshooting */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.rowBetween}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary, marginBottom: 0 }]}>
            Notifications
          </Text>
          {alertsGranted !== null ? (
            <View
              style={[
                styles.statusPill,
                { backgroundColor: alertsGranted ? colors.successBg : colors.warningBg },
              ]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  { color: alertsGranted ? colors.success : colors.warning },
                ]}
              >
                {alertsGranted ? 'ALLOWED' : 'BLOCKED'}
              </Text>
            </View>
          ) : null}
        </View>
        <Text style={[styles.cardDesc, { color: colors.textMuted, marginTop: 4 }]}>
          Send a quick test alert to confirm reminders work on your device, or adjust OS
          permissions.
        </Text>
        {notificationToast ? (
          <View
            accessibilityLiveRegion="polite"
            style={[
              styles.testFeedbackBanner,
              { backgroundColor: colors.successBg, borderColor: colors.success },
            ]}
          >
            <Text style={[styles.testFeedbackText, { color: colors.success }]}>
              {notificationToast.message}
            </Text>
          </View>
        ) : null}
        <View style={styles.btnRow}>
          <TouchableOpacity
            activeOpacity={0.8}
            style={[styles.softBtnIcon, { backgroundColor: colors.primaryAccentLight }]}
            onPress={async () => {
              const ok = await sendTestNotification();
              setAlertsGranted(ok);
              Alert.alert(
                ok ? 'Test Alert Scheduled' : 'Permission Needed',
                ok
                  ? 'A test alert will arrive in 5 seconds.'
                  : 'Notifications are disabled. Enable them in OS settings to receive alerts.'
              );
            }}
          >
            <Bell size={15} color={colors.primaryAccent} />
            <Text style={[styles.softBtnText, { color: colors.primaryAccent }]}>
              Check Alerts (5s)
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.8}
            style={[styles.softBtn, { backgroundColor: colors.surfaceMuted }]}
            onPress={() => Linking.openSettings().catch(() => {})}
          >
            <Text style={[styles.softBtnText, { color: colors.textSecondary }]}>OS Settings</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Support & Community */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
          Support &amp; Feedback
        </Text>
        <Text style={[styles.cardDesc, { color: colors.textMuted }]}>
          Share ideas, report issues, or invite friends to EKEEP.
        </Text>
        <View style={styles.btnRow}>
          <TouchableOpacity
            activeOpacity={0.8}
            style={[styles.softBtnIcon, { backgroundColor: colors.primaryAccentLight }]}
            onPress={() => openGitHubUrl(GITHUB_DISCUSSIONS_URL)}
          >
            <MessageSquare size={15} color={colors.primaryAccent} />
            <Text style={[styles.softBtnText, { color: colors.primaryAccent }]}>Ideas</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.8}
            style={[styles.softBtnIcon, { backgroundColor: colors.primaryAccentLight }]}
            onPress={() => setContactOpen(true)}
          >
            <ExternalLink size={15} color={colors.primaryAccent} />
            <Text style={[styles.softBtnText, { color: colors.primaryAccent }]}>Issues</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.8}
            style={[styles.softBtnIcon, { backgroundColor: colors.surfaceMuted }]}
            onPress={() =>
              Share.share({
                title: 'EKEEP — Home & Life Tracker',
                message: `Try EKEEP — an offline-first Android app for groceries, LPG cylinders, free trials, vehicle servicing, and daily routines.\n\n${GITHUB_REPO_URL}`,
              }).catch(() => {})
            }
          >
            <Share2 size={15} color={colors.textSecondary} />
            <Text style={[styles.softBtnText, { color: colors.textSecondary }]}>Share</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Legal & Privacy Card */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.eyebrow, { color: colors.textMuted, marginBottom: 8 }]}>
          LEGAL &amp; PRIVACY
        </Text>
        <TouchableOpacity
          activeOpacity={0.75}
          style={[styles.legalRow, { borderBottomColor: colors.border }]}
          onPress={() => setPrivacyOpen(true)}
        >
          <View style={[styles.legalIconBox, { backgroundColor: colors.primaryAccentLight }]}>
            <Shield size={16} color={colors.primaryAccent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.legalTitle, { color: colors.textPrimary }]}>Privacy Policy</Text>
            <Text style={[styles.legalSub, { color: colors.textMuted }]}>
              100% offline SQLite · Zero cloud tracking
            </Text>
          </View>
          <ChevronRight size={18} color={colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.75}
          style={[styles.legalRow, { borderBottomWidth: 0, paddingBottom: 2 }]}
          onPress={() => setTermsOpen(true)}
        >
          <View style={[styles.legalIconBox, { backgroundColor: colors.surfaceMuted }]}>
            <FileText size={16} color={colors.textSecondary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.legalTitle, { color: colors.textPrimary }]}>
              Terms &amp; Disclaimers
            </Text>
            <Text style={[styles.legalSub, { color: colors.textMuted }]}>
              Reminder delivery &amp; local data responsibility
            </Text>
          </View>
          <ChevronRight size={18} color={colors.textMuted} />
        </TouchableOpacity>
      </View>

      {/* About EKEEP Card */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.eyebrow, { color: colors.textMuted, marginBottom: 8 }]}>ABOUT</Text>
        <EkeepLogo size={28} />
        <Text style={[styles.privacyBody, { color: colors.textSecondary, marginTop: 8 }]}>
          Make efforts and keep promises.
        </Text>
        <Text style={[styles.cardDesc, { color: colors.textMuted, marginTop: 6, marginBottom: 0 }]}>
          Version {appVersion} · Local-First Offline Edition
        </Text>
        <View style={[styles.btnRow, { marginTop: 12 }]}>
          <TouchableOpacity
            activeOpacity={0.8}
            style={[styles.softBtnIcon, { backgroundColor: colors.surfaceMuted }]}
            onPress={() => openGitHubUrl(GITHUB_REPO_URL)}
          >
            <ExternalLink size={15} color={colors.textSecondary} />
            <Text style={[styles.softBtnText, { color: colors.textSecondary }]}>Source Code</Text>
          </TouchableOpacity>
          {onReplayTour ? (
            <TouchableOpacity
              activeOpacity={0.8}
              style={[styles.softBtnIcon, { backgroundColor: colors.primaryAccentLight }]}
              onPress={onReplayTour}
            >
              <Sparkles size={15} color={colors.primaryAccent} />
              <Text style={[styles.softBtnText, { color: colors.primaryAccent }]}>
                Walkthrough
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* Pantry Staples Manager Modal */}
      {presetsOpen ? (
        <PantryPresetsModal visible={presetsOpen} onClose={() => setPresetsOpen(false)} />
      ) : null}

      {/* Import JSON Modal */}
      <Modal
        visible={importOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setImportOpen(false)}
      >
        {importOpen ? (
        <View style={[styles.modalWrap, { backgroundColor: colors.bg }]}>
          <View
            style={[
              styles.modalHeader,
              {
                backgroundColor: colors.surface,
                borderBottomColor: colors.border,
                paddingTop: getModalTopPadding(insets.top),
              },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Import JSON Backup</Text>
            <TapPressable
              onPress={() => setImportOpen(false)}
              style={styles.closeBtn}
              hitSlop={HIT_SLOP}
              accessibilityLabel="Close import backup"
            >
              <X size={22} color={colors.textSecondary} />
            </TapPressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalContent} keyboardDismissMode="on-drag">
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              Paste your exported EKEEP JSON below:
            </Text>
            <TextInput
              style={[
                styles.textArea,
                { backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border },
              ]}
              multiline
              placeholder='{ "app": "EKEEP", "data": [ ... ] }'
              placeholderTextColor={colors.textMuted}
              value={importText}
              onChangeText={setImportText}
            />
            <TouchableOpacity
              style={[styles.sendBtn, { backgroundColor: colors.primaryAccent }]}
              onPress={async () => {
                try {
                  const count = await importDataFromJSON(importText);
                  await cancelAllScheduledNotifications();
                  const granted = await requestNotificationPermission();
                  if (granted) {
                    const activeItems = await getTimelineItems();
                    await Promise.all(
                      activeItems.map(async (item) => {
                        const ids = await scheduleItemNotifications(item, true);
                        await updateItemNotificationIds(item.id, ids);
                      })
                    );
                  }
                  setImportText('');
                  setImportOpen(false);
                  Alert.alert('Restored!', `Successfully imported ${count} items.`);
                } catch (err: any) {
                  Alert.alert('Import Failed', err?.message || 'Invalid JSON backup.');
                }
              }}
            >
              <Text style={styles.primaryBtnText}>Restore Items</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
        ) : null}
      </Modal>

      {/* Support & GitHub Links Modal */}
      <Modal
        visible={contactOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setContactOpen(false)}
      >
        {contactOpen ? (
        <View style={[styles.modalWrap, { backgroundColor: colors.bg }]}>
          <View
            style={[
              styles.modalHeader,
              {
                backgroundColor: colors.surface,
                borderBottomColor: colors.border,
                paddingTop: getModalTopPadding(insets.top),
              },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              Support &amp; GitHub
            </Text>
            <TapPressable
              onPress={() => setContactOpen(false)}
              style={styles.closeBtn}
              hitSlop={HIT_SLOP}
              accessibilityLabel="Close support and links"
            >
              <X size={22} color={colors.textSecondary} />
            </TapPressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalContent}>
            <View
              style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
                Community &amp; Support
              </Text>
              <Text style={[styles.privacyBody, { color: colors.textSecondary, marginBottom: 14 }]}>
                EKEEP is open on GitHub. Report bugs, suggest ideas, or inspect the source code
                anytime:
              </Text>

              <TouchableOpacity
                style={[styles.legalRow, { borderBottomColor: colors.border }]}
                onPress={() => openGitHubUrl(GITHUB_ISSUES_URL)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.legalTitle, { color: colors.textPrimary }]}>
                    Report a Bug / Issues
                  </Text>
                  <Text style={[styles.legalSub, { color: colors.textMuted }]}>
                    github.com/AshwajeetPatil/ekeep/issues
                  </Text>
                </View>
                <ExternalLink size={16} color={colors.primaryAccent} />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.legalRow, { borderBottomColor: colors.border }]}
                onPress={() => openGitHubUrl(GITHUB_DISCUSSIONS_URL)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.legalTitle, { color: colors.textPrimary }]}>
                    Feedback &amp; Ideas
                  </Text>
                  <Text style={[styles.legalSub, { color: colors.textMuted }]}>
                    github.com/AshwajeetPatil/ekeep/discussions
                  </Text>
                </View>
                <ExternalLink size={16} color={colors.primaryAccent} />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.legalRow, { borderBottomWidth: 0, paddingBottom: 2 }]}
                onPress={() => openGitHubUrl(GITHUB_REPO_URL)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.legalTitle, { color: colors.textPrimary }]}>
                    Source Code
                  </Text>
                  <Text style={[styles.legalSub, { color: colors.textMuted }]}>
                    github.com/AshwajeetPatil/ekeep
                  </Text>
                </View>
                <ExternalLink size={16} color={colors.primaryAccent} />
              </TouchableOpacity>
            </View>
            <View
              style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>App Version</Text>
              <Text style={[styles.cardDesc, { color: colors.textMuted }]}>
                EKEEP v{appVersion} · Local-First SQLite Edition
              </Text>
            </View>
          </ScrollView>
        </View>
        ) : null}
      </Modal>

      {/* Full Privacy Policy Modal */}
      <Modal
        visible={privacyOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setPrivacyOpen(false)}
      >
        {privacyOpen ? (
          <View style={[styles.modalWrap, { backgroundColor: colors.bg }]}>
            <View
              style={[
                styles.modalHeader,
                {
                  backgroundColor: colors.surface,
                  borderBottomColor: colors.border,
                  paddingTop: getModalTopPadding(insets.top),
                },
              ]}
            >
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Privacy Policy</Text>
              <TapPressable
                onPress={() => setPrivacyOpen(false)}
                style={styles.closeBtn}
                hitSlop={HIT_SLOP}
                accessibilityLabel="Close privacy policy"
              >
                <X size={22} color={colors.textSecondary} />
              </TapPressable>
            </View>
            <ScrollView contentContainerStyle={styles.modalContent}>
              <View
                style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Text style={[styles.legalSectionTitle, { color: colors.textPrimary }]}>
                  1. 100% Local On-Device Storage
                </Text>
                <Text style={[styles.legalBody, { color: colors.textSecondary }]}>
                  EKEEP is a local-first mobile application. All reminders, groceries, LPG cylinder
                  records, vehicle booklets, subscription logs, birthdays, and daily routines are
                  saved directly inside your phone&apos;s on-device SQLite storage. We do not collect,
                  upload, sell, or sync your personal data to remote servers.
                </Text>

                <Text style={[styles.legalSectionTitle, { color: colors.textPrimary }]}>
                  2. Permissions Used
                </Text>
                <Text style={[styles.legalBody, { color: colors.textSecondary }]}>
                  • Microphone &amp; Speech Recognition: Requested only when you tap voice quick-log
                  buttons to transcribe your spoken entries via your operating system&apos;s speech
                  recognizer. EKEEP does not record or store audio files.
                  {'\n'}• Local Notifications: Used strictly to schedule offline alerts on your device
                  for your saved deadlines and daily habits.
                </Text>

                <Text style={[styles.legalSectionTitle, { color: colors.textPrimary }]}>
                  3. Zero Ads, Trackers &amp; Accounts
                </Text>
                <Text style={[styles.legalBody, { color: colors.textSecondary }]}>
                  EKEEP requires no sign-up and contains zero third-party advertising SDKs, behavioral
                  telemetry, or analytics trackers.
                </Text>

                <Text style={[styles.legalSectionTitle, { color: colors.textPrimary }]}>
                  4. Your Data Control
                </Text>
                <Text style={[styles.legalBody, { color: colors.textSecondary }]}>
                  You can export a complete JSON copy of your records, restore from JSON backups, or
                  permanently delete all data anytime from Settings → Backup &amp; Local Data.
                </Text>

                <Text style={[styles.legalSectionTitle, { color: colors.textPrimary }]}>
                  5. Questions &amp; Issues
                </Text>
                <Text style={[styles.legalBody, { color: colors.textSecondary, marginBottom: 0 }]}>
                  Questions about privacy or local data? Open an issue on GitHub at{' '}
                  <Text
                    style={{ color: colors.primaryAccent, fontWeight: '700' }}
                    onPress={() => openGitHubUrl(GITHUB_ISSUES_URL)}
                  >
                    github.com/AshwajeetPatil/ekeep/issues
                  </Text>
                  .
                </Text>
              </View>
            </ScrollView>
          </View>
        ) : null}
      </Modal>

      {/* Terms of Use & Disclaimers Modal */}
      <Modal
        visible={termsOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setTermsOpen(false)}
      >
        {termsOpen ? (
          <View style={[styles.modalWrap, { backgroundColor: colors.bg }]}>
            <View
              style={[
                styles.modalHeader,
                {
                  backgroundColor: colors.surface,
                  borderBottomColor: colors.border,
                  paddingTop: getModalTopPadding(insets.top),
                },
              ]}
            >
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                Terms &amp; Disclaimers
              </Text>
              <TapPressable
                onPress={() => setTermsOpen(false)}
                style={styles.closeBtn}
                hitSlop={HIT_SLOP}
                accessibilityLabel="Close terms and disclaimers"
              >
                <X size={22} color={colors.textSecondary} />
              </TapPressable>
            </View>
            <ScrollView contentContainerStyle={styles.modalContent}>
              <View
                style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Text style={[styles.legalSectionTitle, { color: colors.textPrimary }]}>
                  Personal Organizer Notice
                </Text>
                <Text style={[styles.legalBody, { color: colors.textSecondary }]}>
                  EKEEP is provided &quot;as is&quot; as an offline personal reminder and tracking utility.
                </Text>

                <Text style={[styles.legalSectionTitle, { color: colors.textPrimary }]}>
                  Local Notifications &amp; Battery Rules
                </Text>
                <Text style={[styles.legalBody, { color: colors.textSecondary }]}>
                  Alert timing depends on your device&apos;s operating system, Do Not Disturb mode, and
                  manufacturer battery optimization settings. Use Settings → Notifications to verify
                  that alerts are permitted on your device.
                </Text>

                <Text style={[styles.legalSectionTitle, { color: colors.textPrimary }]}>
                  Verify Official Deadlines
                </Text>
                <Text style={[styles.legalBody, { color: colors.textSecondary, marginBottom: 0 }]}>
                  EKEEP does not connect to banks, subscription providers, LPG agencies, or vehicle
                  dealers. Always confirm free-trial cancellation cutoffs, auto-debits, gas booking
                  statuses, and warranty service deadlines directly with the respective service provider.
                </Text>
              </View>
            </ScrollView>
          </View>
        ) : null}
      </Modal>
    </ScrollView>
  );
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 40 },
  eyebrow: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted, letterSpacing: 0.7 },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: 4, marginBottom: 18 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 4 },
  cardDesc: { fontSize: 13, color: COLORS.textMuted, marginBottom: 14 },
  nameRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  nameInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 14,
  },
  nameSaveBtn: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  privacyBody: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 20, marginTop: 4 },
  btnRow: { flexDirection: 'row', gap: 10 },
  primaryBtn: {
    flex: 1,
    backgroundColor: COLORS.primaryAccent,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  softBtn: {
    flex: 1,
    backgroundColor: COLORS.primaryAccentLight,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  softBtnIcon: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    backgroundColor: COLORS.primaryAccentLight,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerFullBtn: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  testFeedbackBanner: {
    marginBottom: 10,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  testFeedbackText: { fontSize: 12, fontWeight: '700' },
  legalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  legalIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legalTitle: { fontSize: 14, fontWeight: '700' },
  legalSub: { fontSize: 12, marginTop: 1 },
  legalSectionTitle: { fontSize: 15, fontWeight: '800', marginBottom: 6, marginTop: 10 },
  legalBody: { fontSize: 13.5, lineHeight: 20, marginBottom: 14 },
  softBtnActive: { borderWidth: 1.5, borderColor: COLORS.primaryAccent },
  softBtnText: { color: COLORS.primaryAccent, fontWeight: '700', fontSize: 13 },
  statusMsg: { marginTop: 10, fontSize: 12, color: COLORS.success, fontWeight: '600' },
  previewBox: { backgroundColor: '#0F172A', borderRadius: 16, padding: 14, marginBottom: 14 },
  previewLabel: { color: '#94A3B8', fontSize: 11, fontWeight: '700', marginBottom: 8 },
  previewCode: { color: '#E2E8F0', fontSize: 11, fontFamily: 'monospace' },
  modalWrap: { flex: 1, backgroundColor: COLORS.bg },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: COLORS.textPrimary },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -10,
  },
  modalContent: { padding: 20 },
  fieldLabel: { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary, marginBottom: 8, marginTop: 12 },
  textArea: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    minHeight: 120,
    textAlignVertical: 'top',
    fontSize: 14,
    color: COLORS.textPrimary,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 16,
  },
  sendBtn: {
    backgroundColor: COLORS.primaryAccent,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 8,
  },
});
