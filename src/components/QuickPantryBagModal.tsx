// src/components/QuickPantryBagModal.tsx
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, ShoppingBag, X } from 'lucide-react-native';
import { EKeepItem, PantryGroup, PantryPreset } from '../types';
import { getModalTopPadding, HIT_SLOP } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import { getPantryPresets } from '../db/repository';
import { addDaysToDate, getTodayDateString } from '../utils/dateUtils';
import { getDefaultDaysForPantryGroup, getSmartDefaultQuantity } from '../utils/presets';
import { TapPressable } from './TapPressable';

interface QuickPantryBagModalProps {
  visible: boolean;
  onClose: () => void;
  onSaveItems: (items: EKeepItem[]) => Promise<void>;
}

const GROUPS: PantryGroup[] = [
  'Grains & Pulses',
  'Oils & Spices',
  'Dairy & Beverages',
  'Snacks & Packaged',
  'Other',
];

const QTY_PILLS = ['0.5 kg', '1 kg', '2 kg', '5 kg', '500 ml', '1 L', '1 Pack'];

export function QuickPantryBagModal({
  visible,
  onClose,
  onSaveItems,
}: QuickPantryBagModalProps) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {visible ? <QuickPantryBagContent onClose={onClose} onSaveItems={onSaveItems} /> : null}
    </Modal>
  );
}

function QuickPantryBagContent({
  onClose,
  onSaveItems,
}: Omit<QuickPantryBagModalProps, 'visible'>) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [presets, setPresets] = useState<PantryPreset[]>([]);
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<PantryGroup | 'All'>('All');
  const [selectedMap, setSelectedMap] = useState<Record<string, { preset: PantryPreset; qty: string }>>({});
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getPantryPresets()
      .then((list) => {
        if (active) setPresets(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return presets.filter((p) => {
      const grpOk = groupFilter === 'All' || p.group === groupFilter;
      const txtOk = !q || p.name.toLowerCase().includes(q);
      return grpOk && txtOk;
    });
  }, [presets, search, groupFilter]);

  const toggleItem = (preset: PantryPreset) => {
    setSelectedMap((prev) => {
      if (prev[preset.id]) {
        const next = { ...prev };
        delete next[preset.id];
        return next;
      }
      const defaultQty = getSmartDefaultQuantity(preset.name, preset.group);
      return { ...prev, [preset.id]: { preset, qty: defaultQty } };
    });
  };

  const setQty = (presetId: string, qty: string) => {
    setSelectedMap((prev) => {
      const existing = prev[presetId];
      if (!existing) return prev;
      return { ...prev, [presetId]: { ...existing, qty } };
    });
  };

  const selectedEntries = Object.values(selectedMap);

  const handleSave = async () => {
    if (selectedEntries.length === 0) return;
    setIsSaving(true);
    try {
      const today = getTodayDateString();
      const now = new Date().toISOString();
      const itemsToCreate: EKeepItem[] = selectedEntries.map(({ preset, qty }, idx) => {
        const estDays = getDefaultDaysForPantryGroup(preset.group);
        return {
          id: `ekeep_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
          title: preset.name,
          category: 'pantry',
          targetDate: addDaysToDate(today, estDays),
          reminderOffsets: [],
          isLpgCylinder: false,
          installedDate: today,
          expectedBurnDays: estDays,
          pantryGroup: preset.group,
          quantity: qty,
          stockState: 'fresh',
          needsRestock: false,
          createdAt: now,
        };
      });

      await onSaveItems(itemsToCreate);
      onClose();
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err instanceof Error ? err.message : 'Could not save pantry items. Please try again.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        <View
          style={[
            styles.header,
            {
              backgroundColor: colors.surface,
              borderBottomColor: colors.border,
              paddingTop: getModalTopPadding(insets.top),
            },
          ]}
        >
          <View style={styles.headerLeft}>
            <ShoppingBag size={18} color={colors.primaryAccent} />
            <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>Quick Pantry Bag</Text>
          </View>
          <TapPressable
            onPress={onClose}
            style={styles.closeBtn}
            hitSlop={HIT_SLOP}
            accessibilityLabel="Close quick pantry bag"
          >
            <X size={22} color={colors.textSecondary} />
          </TapPressable>
        </View>

        <View style={[styles.topControls, { backgroundColor: colors.bg, borderBottomColor: colors.border }]}>
          <Text style={[styles.hintText, { color: colors.textSecondary }]}>
            Tap everything you bought today, pick quantities, and save once.
          </Text>
          <TextInput
            style={[
              styles.searchInput,
              { backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border },
            ]}
            placeholder="Search rice, dal, oil, milk..."
            placeholderTextColor={colors.textMuted}
            value={search}
            onChangeText={setSearch}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {(['All', ...GROUPS] as const).map((g) => {
              const active = groupFilter === g;
              return (
                <TouchableOpacity
                  key={g}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? colors.primaryAccent : colors.surface,
                      borderColor: active ? colors.primaryAccent : colors.border,
                    },
                  ]}
                  onPress={() => setGroupFilter(g)}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      { color: active ? '#FFFFFF' : colors.textSecondary },
                    ]}
                  >
                    {g}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <ScrollView contentContainerStyle={styles.listContent}>
          {GROUPS.map((g) => {
            const list = filtered.filter((p) => p.group === g);
            if (list.length === 0) return null;
            return (
              <View key={g} style={styles.groupWrap}>
                <Text style={[styles.groupTitle, { color: colors.textMuted }]}>{g}</Text>
                {list.map((preset) => {
                  const sel = selectedMap[preset.id];
                  return (
                    <View
                      key={preset.id}
                      style={[
                        styles.itemCard,
                        {
                          backgroundColor: colors.surface,
                          borderColor: sel ? colors.primaryAccent : colors.border,
                        },
                      ]}
                    >
                      <TouchableOpacity
                        activeOpacity={0.75}
                        style={styles.itemRow}
                        onPress={() => toggleItem(preset)}
                      >
                        <View
                          style={[
                            styles.checkbox,
                            {
                              borderColor: sel ? colors.primaryAccent : colors.border,
                              backgroundColor: sel ? colors.primaryAccent : 'transparent',
                            },
                          ]}
                        >
                          {sel ? <Check size={13} color="#FFFFFF" /> : null}
                        </View>
                        <Text style={[styles.itemName, { color: colors.textPrimary }]}>
                          {preset.name}
                        </Text>
                        {sel ? (
                          <Text style={[styles.selectedQty, { color: colors.primaryAccent }]}>
                            {sel.qty}
                          </Text>
                        ) : null}
                      </TouchableOpacity>

                      {sel ? (
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={styles.qtyRow}
                        >
                          {QTY_PILLS.map((q) => {
                            const active = sel.qty === q;
                            return (
                              <TouchableOpacity
                                key={q}
                                style={[
                                  styles.qtyPill,
                                  {
                                    backgroundColor: active
                                      ? colors.primaryAccent
                                      : colors.surfaceMuted,
                                  },
                                ]}
                                onPress={() => setQty(preset.id, q)}
                              >
                                <Text
                                  style={[
                                    styles.qtyPillText,
                                    { color: active ? '#FFFFFF' : colors.textSecondary },
                                  ]}
                                >
                                  {q}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </ScrollView>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            );
          })}
        </ScrollView>

        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <TapPressable
            disabled={selectedEntries.length === 0 || isSaving}
            accessibilityState={{ disabled: selectedEntries.length === 0 || isSaving, busy: isSaving }}
            style={[
              styles.saveBtn,
              {
                backgroundColor:
                  selectedEntries.length > 0 ? colors.primaryAccent : colors.surfaceMuted,
              },
            ]}
            onPress={handleSave}
          >
            {isSaving ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text
                style={[
                  styles.saveBtnText,
                  { color: selectedEntries.length > 0 ? '#FFFFFF' : colors.textMuted },
                ]}
              >
                {selectedEntries.length > 0
                  ? `Log ${selectedEntries.length} ${selectedEntries.length === 1 ? 'Item' : 'Items'} to E-Pantry`
                  : 'Select staples above'}
              </Text>
            )}
          </TapPressable>
        </View>
      </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 1,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerTitle: { fontSize: 18, fontWeight: '800' },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -10,
  },
  topControls: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10, borderBottomWidth: 1 },
  hintText: { fontSize: 12, marginBottom: 8 },
  searchInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  filterRow: { gap: 8, paddingTop: 10 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  filterChipText: { fontSize: 12, fontWeight: '600' },
  listContent: { padding: 16, paddingBottom: 36 },
  groupWrap: { marginBottom: 16 },
  groupTitle: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5, marginBottom: 8, textTransform: 'uppercase' },
  itemCard: {
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemName: { flex: 1, fontSize: 14, fontWeight: '700' },
  selectedQty: { fontSize: 12, fontWeight: '800' },
  qtyRow: { gap: 6, marginTop: 10, paddingLeft: 32 },
  qtyPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  qtyPillText: { fontSize: 11, fontWeight: '700' },
  footer: { paddingHorizontal: 18, paddingVertical: 12, borderTopWidth: 1 },
  saveBtn: {
    borderRadius: 14,
    minHeight: 48,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  saveBtnText: { fontSize: 15, fontWeight: '800' },
});
