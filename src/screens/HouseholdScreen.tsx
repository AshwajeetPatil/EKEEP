// src/screens/HouseholdScreen.tsx
import React, { memo, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Droplets,
  Home,
  Snowflake,
  Wrench,
  X,
} from 'lucide-react-native';
import { EKeepItem, HouseholdGroup, HouseholdItem } from '../types';
import { CATEGORY_META, HIT_SLOP } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import { formatHumanDate, getRelativeTimeStatus } from '../utils/dateUtils';
import { HOUSEHOLD_GROUPS, inferHouseholdGroup } from '../utils/presets';
import { TapPressable } from '../components/TapPressable';

interface HouseholdScreenProps {
  items: EKeepItem[];
  onMarkServiced: (id: string, note?: string) => Promise<void>;
  onSelectItem: (item: EKeepItem) => void;
}

function getGroupIcon(group: HouseholdGroup, color: string) {
  switch (group) {
    case 'Water & Kitchen':
      return <Droplets size={18} color={color} />;
    case 'Cooling & Appliances':
      return <Snowflake size={18} color={color} />;
    case 'Home Care':
      return <Home size={18} color={color} />;
    default:
      return <Wrench size={18} color={color} />;
  }
}

function formatCycleSummary(item: HouseholdItem): string {
  if (item.windowMaxDays && item.windowMaxDays > item.cycleDays) {
    return `${item.cycleDays}–${item.windowMaxDays}d window`;
  }
  return `${item.cycleDays}-day cycle`;
}

function HouseholdServiceSheet({
  item,
  onClose,
  onConfirm,
}: {
  item: HouseholdItem;
  onClose: () => void;
  onConfirm: (id: string, note?: string) => Promise<void>;
}) {
  const { colors } = useTheme();
  const [noteDraft, setNoteDraft] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    const note = noteDraft.trim() || undefined;
    try {
      await onConfirm(item.id, note);
      onClose();
    } catch (err: any) {
      setSaving(false);
      Alert.alert('Update Failed', err?.message || 'Could not mark item as serviced.');
    }
  };

  return (
    <Pressable style={styles.sheetBackdrop} onPress={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ width: '100%' }}
      >
        <Pressable
          style={[
            styles.sheetCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
          onPress={() => {}}
        >
          <View style={styles.sheetHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.sheetTitle, { color: colors.textPrimary }]}>{item.title}</Text>
              <Text style={[styles.sheetSub, { color: colors.textMuted }]}>
                Resets cycle starting today
              </Text>
            </View>
            <TapPressable
              hitSlop={HIT_SLOP}
              onPress={onClose}
              accessibilityLabel="Close mark serviced dialog"
            >
              <X size={20} color={colors.textSecondary} />
            </TapPressable>
          </View>

          <TapPressable
            style={[styles.primarySaveBtn, { backgroundColor: colors.primaryAccent }]}
            onPress={handleSave}
          >
            <Check size={16} color="#FFFFFF" />
            <Text style={styles.primarySaveText}>Save Done Today</Text>
          </TapPressable>

          <Text style={[styles.optHeading, { color: colors.textMuted }]}>
            OPTIONAL NOTE / COST
          </Text>
          <TextInput
            style={[
              styles.sheetInput,
              {
                backgroundColor: colors.bg,
                borderColor: colors.border,
                color: colors.textPrimary,
              },
            ]}
            placeholder="e.g. ₹850 · Replaced sediment candle"
            placeholderTextColor={colors.textMuted}
            value={noteDraft}
            onChangeText={setNoteDraft}
            returnKeyType="done"
            onSubmitEditing={handleSave}
          />
        </Pressable>
      </KeyboardAvoidingView>
    </Pressable>
  );
}

export const HouseholdScreen = memo(function HouseholdScreen({ items, onMarkServiced, onSelectItem }: HouseholdScreenProps) {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [servicingItem, setServicingItem] = useState<HouseholdItem | null>(null);

  const householdItems = useMemo(
    () => items.filter((i): i is HouseholdItem => i.category === 'household'),
    [items]
  );

  const groupedItems = useMemo(() => {
    const map: Record<HouseholdGroup, HouseholdItem[]> = {
      'Water & Kitchen': [],
      'Cooling & Appliances': [],
      'Home Care': [],
      Other: [],
    };
    for (const item of householdItems) {
      const grp = item.householdGroup || inferHouseholdGroup(item.title);
      map[grp].push(item);
    }
    return map;
  }, [householdItems]);

  const meta = CATEGORY_META.household;
  const iconBg = isDark ? meta.darkBgColor : meta.bgColor;

  const toggleGroupCollapsed = (groupName: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupName]: !prev[groupName] }));
  };

  const renderItemCard = (item: HouseholdItem, group: HouseholdGroup) => {
    const status = getRelativeTimeStatus(item.targetDate);
    const hasWindow = Boolean(item.windowMaxDays && item.windowMaxDays > item.cycleDays);
    const windowSlack = hasWindow ? (item.windowMaxDays as number) - item.cycleDays : 0;
    const overdueDays = status.isOverdue
      ? Math.max(1, Math.abs(status.daysRemaining))
      : 0;
    const inFlexibleWindow =
      hasWindow && status.isOverdue && overdueDays <= windowSlack;

    const statusBadge = inFlexibleWindow
      ? { label: 'WINDOW OPEN', bg: colors.warningBg, fg: colors.warning }
      : status.isOverdue
      ? { label: 'OVERDUE', bg: colors.dangerBg, fg: colors.danger }
      : status.daysRemaining <= 7
      ? { label: 'DUE SOON', bg: colors.warningBg, fg: colors.warning }
      : { label: 'ON TRACK', bg: colors.successBg, fg: colors.success };

    return (
      <View
        key={item.id}
        style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        <View style={styles.topRow}>
          <View style={[styles.iconBox, { backgroundColor: iconBg }]}>
            {getGroupIcon(group, meta.color)}
          </View>
          <View style={styles.infoCol}>
            <View style={styles.titleRow}>
              <Text style={[styles.cardTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                {item.title}
              </Text>
              <View style={[styles.statusPill, { backgroundColor: statusBadge.bg }]}>
                <Text style={[styles.statusPillText, { color: statusBadge.fg }]}>
                  {statusBadge.label}
                </Text>
              </View>
            </View>
            <Text style={[styles.cardSub, { color: colors.textMuted }]}>
              {formatCycleSummary(item)} ·{' '}
              {inFlexibleWindow
                ? `${Math.max(0, windowSlack - overdueDays)}d left in window`
                : `Due ${formatHumanDate(item.targetDate, false)} (${status.label.toLowerCase()})`}
            </Text>
            {item.lastServicedDate ? (
              <Text style={[styles.lastServicedText, { color: colors.textSecondary }]}>
                Last serviced {formatHumanDate(item.lastServicedDate)}
              </Text>
            ) : null}
            <View style={styles.urgencyTrackWrap}>
              <View style={[styles.urgencyTrack, { backgroundColor: colors.surfaceMuted }]}>
                <View
                  style={[
                    styles.urgencyFill,
                    {
                      width: `${
                        status.isOverdue
                          ? 100
                          : Math.min(
                              100,
                              Math.max(
                                10,
                                Math.round(
                                  ((Math.max(1, item.cycleDays) - status.daysRemaining) /
                                    Math.max(1, item.cycleDays)) *
                                    100
                                )
                              )
                            )
                      }%`,
                      backgroundColor: statusBadge.fg,
                    },
                  ]}
                />
              </View>
            </View>
          </View>
        </View>

        <View style={styles.actionsRow}>
          <TapPressable
            accessibilityLabel={`Mark ${item.title} serviced today`}
            style={[styles.servicedBtn, { backgroundColor: colors.primaryAccentLight }]}
            onPress={() => setServicingItem(item)}
          >
            <Text style={[styles.servicedBtnText, { color: colors.primaryAccent }]}>
              Mark Serviced
            </Text>
          </TapPressable>

          <TapPressable
            disableRipple
            hitSlop={HIT_SLOP}
            accessibilityLabel={`View history log for ${item.title}`}
            style={styles.historyBtn}
            onPress={() => onSelectItem(item)}
          >
            <Text style={[styles.historyBtnText, { color: colors.textSecondary }]}>
              History Log →
            </Text>
          </TapPressable>
        </View>
      </View>
    );
  };

  return (
    <View>
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Home upkeep</Text>
          <Text style={[styles.sectionTag, { color: colors.textMuted }]}>
            {householdItems.length} {householdItems.length === 1 ? 'ITEM' : 'ITEMS'}
          </Text>
        </View>

        {householdItems.length === 0 ? (
          <View
            style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              No home upkeep cycles yet. Tap + to add RO filters, AC service, water tank, or tap
              Mic to dictate.
            </Text>
          </View>
        ) : (
          HOUSEHOLD_GROUPS.map((groupName) => {
            const list = groupedItems[groupName];
            if (list.length === 0) return null;
            const isCollapsed = Boolean(collapsedGroups[groupName]);
            return (
              <View key={groupName} style={styles.groupBlock}>
                <TapPressable
                  disableRipple
                  accessibilityState={{ expanded: !isCollapsed }}
                  accessibilityLabel={`${groupName}, ${list.length} items`}
                  style={styles.groupHeaderRow}
                  onPress={() => toggleGroupCollapsed(groupName)}
                >
                  <Text style={[styles.groupLabel, { color: colors.textMuted }]}>
                    {groupName} ({list.length})
                  </Text>
                  {isCollapsed ? (
                    <ChevronRight size={16} color={colors.textMuted} />
                  ) : (
                    <ChevronDown size={16} color={colors.textMuted} />
                  )}
                </TapPressable>
                {!isCollapsed ? list.map((item) => renderItemCard(item, groupName)) : null}
              </View>
            );
          })
        )}
      </View>

      {/* Lightweight Optional Service Completion Sheet */}
      <Modal
        visible={Boolean(servicingItem)}
        transparent
        animationType="fade"
        onRequestClose={() => setServicingItem(null)}
      >
        {servicingItem ? (
          <HouseholdServiceSheet
            key={servicingItem.id}
            item={servicingItem}
            onClose={() => setServicingItem(null)}
            onConfirm={onMarkServiced}
          />
        ) : null}
      </Modal>
    </View>
  );
});

const styles = StyleSheet.create({
  section: { marginTop: 16 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  sectionTag: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  groupBlock: { marginBottom: 12 },
  groupHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 36,
    paddingVertical: 5,
    marginBottom: 4,
  },
  groupLabel: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  card: { borderRadius: 18, padding: 15, marginBottom: 10, borderWidth: 1 },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 12 },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  infoCol: { flex: 1 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 3,
  },
  cardTitle: { flex: 1, fontSize: 15, fontWeight: '700' },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  statusPillText: { fontSize: 11, fontWeight: '800' },
  cardSub: { fontSize: 12, fontVariant: ['tabular-nums'] },
  lastServicedText: { fontSize: 11, marginTop: 3 },
  urgencyTrackWrap: { marginTop: 8 },
  urgencyTrack: { height: 4, borderRadius: 4, overflow: 'hidden' },
  urgencyFill: { height: '100%', borderRadius: 4 },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  servicedBtn: {
    flex: 1,
    minHeight: 44,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  servicedBtnText: { fontSize: 13, fontWeight: '700' },
  historyBtn: { paddingVertical: 10, paddingHorizontal: 6 },
  historyBtnText: { fontSize: 12, fontWeight: '700' },
  emptyCard: { borderRadius: 16, padding: 20, alignItems: 'center', borderWidth: 1 },
  emptyText: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 17, 32, 0.5)',
    justifyContent: 'flex-end',
    padding: 16,
  },
  sheetCard: { borderRadius: 22, padding: 18, borderWidth: 1 },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sheetTitle: { fontSize: 17, fontWeight: '800' },
  sheetSub: { fontSize: 12, marginTop: 2 },
  primarySaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 48,
    borderRadius: 14,
    marginBottom: 16,
    overflow: 'hidden',
  },
  primarySaveText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  optHeading: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5, marginBottom: 8 },
  sheetInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 14,
  },
});
