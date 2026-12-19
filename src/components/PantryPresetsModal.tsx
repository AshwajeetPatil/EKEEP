// src/components/PantryPresetsModal.tsx
import React, { useEffect, useState } from 'react';
import {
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
import { Plus, Trash2, X } from 'lucide-react-native';
import { PantryGroup, PantryPreset } from '../types';
import { getModalTopPadding, HIT_SLOP } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import { addPantryPreset, deletePantryPreset, getPantryPresets } from '../db/repository';
import { TapPressable } from './TapPressable';

interface PantryPresetsModalProps {
  visible: boolean;
  onClose: () => void;
}

const GROUPS: PantryGroup[] = [
  'Grains & Pulses',
  'Oils & Spices',
  'Dairy & Beverages',
  'Snacks & Packaged',
  'Other',
];

export function PantryPresetsModal({ visible, onClose }: PantryPresetsModalProps) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {visible ? <PantryPresetsContent onClose={onClose} /> : null}
    </Modal>
  );
}

function PantryPresetsContent({ onClose }: { onClose: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [presets, setPresets] = useState<PantryPreset[]>([]);
  const [newName, setNewName] = useState('');
  const [newGroup, setNewGroup] = useState<PantryGroup>('Grains & Pulses');

  const load = async () => {
    const list = await getPantryPresets();
    setPresets(list);
  };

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

  const handleAdd = async () => {
    if (!newName.trim()) {
      Alert.alert('Enter a name', 'Please type an item name to add.');
      return;
    }
    await addPantryPreset(newName.trim(), newGroup);
    setNewName('');
    await load();
  };

  const handleDelete = (preset: PantryPreset) => {
    Alert.alert('Remove Staple', `Remove "${preset.name}" from your E-Pantry dropdown?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await deletePantryPreset(preset.id);
          await load();
        },
      },
    ]);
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
          <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>Manage Pantry Staples</Text>
          <TapPressable
            onPress={onClose}
            style={styles.closeBtn}
            hitSlop={HIT_SLOP}
            accessibilityLabel="Close manage pantry staples"
          >
            <X size={22} color={colors.textSecondary} />
          </TapPressable>
        </View>

        <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
          <View style={[styles.addCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Add New Staple</Text>
            <TextInput
              style={[
                styles.input,
                { backgroundColor: colors.bg, color: colors.textPrimary, borderColor: colors.border },
              ]}
              placeholder="e.g. Besan, Idli Rava, Paneer"
              placeholderTextColor={colors.textMuted}
              value={newName}
              onChangeText={setNewName}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.groupRow}>
              {GROUPS.map((g) => {
                const active = newGroup === g;
                return (
                  <TouchableOpacity
                    key={g}
                    style={[
                      styles.groupChip,
                      { backgroundColor: active ? colors.primaryAccent : colors.surfaceMuted },
                    ]}
                    onPress={() => setNewGroup(g)}
                  >
                    <Text
                      style={[
                        styles.groupChipText,
                        { color: active ? '#FFFFFF' : colors.textSecondary },
                      ]}
                    >
                      {g}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <TouchableOpacity
              style={[styles.addBtn, { backgroundColor: colors.primaryAccent }]}
              onPress={handleAdd}
            >
              <Plus size={16} color="#FFFFFF" />
              <Text style={styles.addBtnText}>Add to Dropdown</Text>
            </TouchableOpacity>
          </View>

          {GROUPS.map((g) => {
            const list = presets.filter((p) => p.group === g);
            if (list.length === 0) return null;
            return (
              <View key={g} style={styles.section}>
                <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>{g}</Text>
                {list.map((p) => (
                  <View
                    key={p.id}
                    style={[styles.rowCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                  >
                    <Text style={[styles.rowName, { color: colors.textPrimary }]}>{p.name}</Text>
                    <TouchableOpacity onPress={() => handleDelete(p)} style={styles.delBtn}>
                      <Trash2 size={16} color={colors.danger} />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            );
          })}
        </ScrollView>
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
    paddingVertical: 16,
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
  body: { flex: 1 },
  bodyContent: { padding: 20, paddingBottom: 40 },
  addCard: {
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    marginBottom: 20,
  },
  cardTitle: { fontSize: 15, fontWeight: '700', marginBottom: 10 },
  input: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    borderWidth: 1,
  },
  groupRow: { gap: 8, marginVertical: 12 },
  groupChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  groupChipText: { fontSize: 12, fontWeight: '600' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
  },
  addBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  section: { marginBottom: 18 },
  sectionTitle: { fontSize: 13, fontWeight: '800', marginBottom: 8 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 6,
    borderWidth: 1,
  },
  rowName: { fontSize: 14, fontWeight: '600' },
  delBtn: { padding: 4 },
});
