// src/components/PantryItemPickerModal.tsx
import React, { useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Plus, X } from 'lucide-react-native';
import { PantryGroup, PantryPreset } from '../types';
import { getModalTopPadding, HIT_SLOP } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import { TapPressable } from './TapPressable';

const PANTRY_GROUPS: PantryGroup[] = [
  'Grains & Pulses',
  'Oils & Spices',
  'Dairy & Beverages',
  'Snacks & Packaged',
  'Other',
];

interface PantryItemPickerModalProps {
  visible: boolean;
  presets: PantryPreset[];
  defaultGroup: PantryGroup;
  onSelect: (name: string, group: PantryGroup, saveAsPreset?: boolean) => void;
  onClose: () => void;
}

export function PantryItemPickerModal({
  visible,
  presets,
  defaultGroup,
  onSelect,
  onClose,
}: PantryItemPickerModalProps) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {visible ? (
        <PantryItemPickerContent
          presets={presets}
          defaultGroup={defaultGroup}
          onSelect={onSelect}
          onClose={onClose}
        />
      ) : null}
    </Modal>
  );
}

function PantryItemPickerContent({
  presets,
  defaultGroup,
  onSelect,
  onClose,
}: Omit<PantryItemPickerModalProps, 'visible'>) {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';
  const insets = useSafeAreaInsets();
  const [itemSearch, setItemSearch] = useState('');
  const [customItemDraft, setCustomItemDraft] = useState('');
  const [pickerGroupFilter, setPickerGroupFilter] = useState<'All' | PantryGroup>('All');

  const sections = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    const filtered = presets.filter((p) => {
      const groupOk = pickerGroupFilter === 'All' || p.group === pickerGroupFilter;
      const searchOk =
        !q || p.name.toLowerCase().includes(q) || p.group.toLowerCase().includes(q);
      return groupOk && searchOk;
    });

    return PANTRY_GROUPS.map((g) => ({
      title: g,
      data: filtered.filter((p) => p.group === g),
    })).filter((sec) => sec.data.length > 0);
  }, [presets, itemSearch, pickerGroupFilter]);

  const handleClose = () => {
    setItemSearch('');
    setCustomItemDraft('');
    onClose();
  };

  const handleChoose = (name: string, group: PantryGroup, saveAsPreset = false) => {
    setItemSearch('');
    setCustomItemDraft('');
    onSelect(name, group, saveAsPreset);
  };

  const showDirectSearchAdd =
    itemSearch.trim().length > 0 &&
    !presets.some((p) => p.name.toLowerCase() === itemSearch.trim().toLowerCase());

  return (
      <View style={[styles.flex, { backgroundColor: colors.bg }]}>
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
          <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>Pick Item</Text>
          <TapPressable
            onPress={handleClose}
            style={styles.closeBtn}
            hitSlop={HIT_SLOP}
            accessibilityLabel="Close item picker"
          >
            <X size={22} color={colors.textSecondary} />
          </TapPressable>
        </View>

        <View
          style={[
            styles.pickerTop,
            { backgroundColor: colors.bg, borderBottomColor: colors.border },
          ]}
        >
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                color: colors.textPrimary,
              },
            ]}
            placeholder="Search atta, dal, rice, oil..."
            placeholderTextColor={colors.textMuted}
            value={itemSearch}
            onChangeText={setItemSearch}
            returnKeyType="search"
            accessibilityLabel="Search pantry staples"
          />

          <View style={styles.customBox}>
            {showDirectSearchAdd ? (
              <TapPressable
                style={[styles.directAddBtn, { backgroundColor: colors.primaryAccent }]}
                onPress={() =>
                  handleChoose(
                    itemSearch.trim(),
                    pickerGroupFilter === 'All' ? defaultGroup : pickerGroupFilter,
                    true
                  )
                }
              >
                <Plus size={16} color="#FFFFFF" />
                <Text style={styles.directAddText}>
                  Add &quot;{itemSearch.trim()}&quot; as custom item
                </Text>
              </TapPressable>
            ) : (
              <View style={styles.customInlineRow}>
                <TextInput
                  style={[
                    styles.customInlineInput,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      color: colors.textPrimary,
                    },
                  ]}
                  placeholder="Type item name (saves for reuse)..."
                  placeholderTextColor={colors.textMuted}
                  value={customItemDraft}
                  onChangeText={setCustomItemDraft}
                  returnKeyType="done"
                  accessibilityLabel="Add custom pantry item"
                  onSubmitEditing={() => {
                    if (customItemDraft.trim()) {
                      handleChoose(
                        customItemDraft.trim(),
                        pickerGroupFilter === 'All' ? defaultGroup : pickerGroupFilter,
                        true
                      );
                    }
                  }}
                />
                <TapPressable
                  style={[styles.customAddBtn, { backgroundColor: colors.primaryAccentLight }]}
                  onPress={() => {
                    if (!customItemDraft.trim()) return;
                    handleChoose(
                      customItemDraft.trim(),
                      pickerGroupFilter === 'All' ? defaultGroup : pickerGroupFilter,
                      true
                    );
                  }}
                >
                  <Text style={[styles.customAddBtnText, { color: colors.primaryAccent }]}>
                    Use
                  </Text>
                </TapPressable>
              </View>
            )}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterChipsRow}
          >
            {(['All', ...PANTRY_GROUPS] as const).map((g) => {
              const active = pickerGroupFilter === g;
              return (
                <TapPressable
                  key={g}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active
                        ? isDark
                          ? colors.primaryAccent
                          : colors.primary
                        : colors.surface,
                      borderColor: active
                        ? isDark
                          ? colors.primaryAccent
                          : colors.primary
                        : colors.border,
                    },
                  ]}
                  onPress={() => setPickerGroupFilter(g)}
                  accessibilityState={{ selected: active }}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      { color: active ? '#FFFFFF' : colors.textSecondary },
                    ]}
                  >
                    {g}
                  </Text>
                </TapPressable>
              );
            })}
          </ScrollView>
        </View>

        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={styles.pickerList}
          keyboardShouldPersistTaps="handled"
          renderSectionHeader={({ section }) => (
            <Text style={[styles.groupHeader, { color: colors.textMuted }]}>
              {section.title}
            </Text>
          )}
          renderItem={({ item }) => (
            <TapPressable
              style={[
                styles.presetRow,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
              onPress={() => handleChoose(item.name, item.group)}
            >
              <Text style={[styles.presetName, { color: colors.textPrimary }]}>
                {item.name}
              </Text>
              <Text style={[styles.presetSelect, { color: colors.primaryAccent }]}>Select</Text>
            </TapPressable>
          )}
        />
      </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 15,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 18, fontWeight: '700' },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -10,
  },
  pickerTop: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, borderBottomWidth: 1 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
  },
  customBox: { marginTop: 10 },
  directAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    paddingVertical: 11,
    borderRadius: 12,
  },
  directAddText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  customInlineRow: { flexDirection: 'row', gap: 8 },
  customInlineInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  customAddBtn: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 12,
    justifyContent: 'center',
  },
  customAddBtnText: { fontWeight: '700', fontSize: 13 },
  filterChipsRow: { gap: 8, paddingTop: 10, paddingBottom: 4 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
  },
  filterChipText: { fontSize: 12, fontWeight: '600' },
  pickerList: { padding: 16, paddingBottom: 40 },
  groupHeader: {
    fontSize: 12,
    fontWeight: '800',
    marginTop: 8,
    marginBottom: 8,
  },
  presetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    marginBottom: 6,
    borderWidth: 1,
    overflow: 'hidden',
  },
  presetName: { fontSize: 15, fontWeight: '600' },
  presetSelect: { fontSize: 12, fontWeight: '700' },
});
