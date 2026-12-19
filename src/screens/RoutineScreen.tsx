// src/screens/RoutineScreen.tsx
import React, { memo, useCallback, useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Plus, Trash2, X } from 'lucide-react-native';
import { RoutineItem } from '../types';
import { COLORS, getModalTopPadding, HIT_SLOP } from '../theme/tokens';
import { formatTo12Hour, getTodayDateString } from '../utils/dateUtils';
import { TimePickerField } from '../components/TimePickerField';
import { useTheme } from '../theme/ThemeContext';
import { TapPressable } from '../components/TapPressable';
import {
  deleteRoutine,
  getRoutines,
  insertRoutine,
  toggleRoutineForToday,
} from '../db/repository';
import {
  cancelScheduledNotification,
  scheduleDailyRoutineNotification,
} from '../utils/notifications';

const QUICK_TIMES = ['07:00', '09:00', '10:00', '12:00', '15:00', '18:00', '21:00'];

interface RoutineScreenProps {
  addOpen?: boolean;
  onOpenAdd?: () => void;
  onCloseAdd?: () => void;
  refreshSignal?: number;
}

export const RoutineScreen = memo(function RoutineScreen({
  addOpen: controlledAddOpen,
  onOpenAdd,
  onCloseAdd,
  refreshSignal = 0,
}: RoutineScreenProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [routines, setRoutines] = useState<RoutineItem[]>([]);
  const [internalAddOpen, setInternalAddOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTime, setNewTime] = useState('10:00');
  const today = getTodayDateString();

  const addOpen = controlledAddOpen ?? internalAddOpen;
  const openAddModal = () => (onOpenAdd ? onOpenAdd() : setInternalAddOpen(true));
  const closeAddModal = () => {
    setNewTitle('');
    setNewTime('10:00');
    if (onCloseAdd) {
      onCloseAdd();
    } else {
      setInternalAddOpen(false);
    }
  };

  const loadRoutines = useCallback(async () => {
    const list = await getRoutines();
    setRoutines(list);
  }, []);

  useEffect(() => {
    let active = true;
    getRoutines()
      .then((list) => {
        if (active) setRoutines(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [refreshSignal]);

  const handleAdd = async () => {
    const trimmed = newTitle.trim();
    if (!trimmed) {
      Alert.alert('Write a task', 'Please enter a routine task name (e.g. Office, Workout).');
      return;
    }
    try {
      const cleanTime = /^\d{2}:\d{2}$/.test(newTime.trim()) ? newTime.trim() : '10:00';
      const routineId = `routine_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const notifId = await scheduleDailyRoutineNotification(trimmed, cleanTime, routineId);

      const item: RoutineItem = {
        id: routineId,
        title: trimmed,
        time: cleanTime,
        notificationId: notifId,
        createdAt: new Date().toISOString(),
      };

      await insertRoutine(item);
      setNewTitle('');
      setNewTime('10:00');
      closeAddModal();
      await loadRoutines();
    } catch (err: any) {
      Alert.alert('Save Failed', err?.message || 'Could not save routine.');
    }
  };

  const handleToggleScratch = async (item: RoutineItem) => {
    const isDoneToday = item.lastCompletedDate === today;
    await toggleRoutineForToday(item.id, !isDoneToday);
    await loadRoutines();
  };

  const handleDelete = (item: RoutineItem) => {
    Alert.alert('Erase Routine?', `Remove "${item.title}" from your daily notebook?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Erase',
        style: 'destructive',
        onPress: async () => {
          try {
            await cancelScheduledNotification(item.notificationId);
            await deleteRoutine(item.id);
            await loadRoutines();
          } catch (err: any) {
            Alert.alert('Erase Failed', err?.message || 'Could not erase routine.');
          }
        },
      },
    ]);
  };

  const completedCount = routines.filter((r) => r.lastCompletedDate === today).length;

  // Render at least 10 ruled lines so it always looks like a blank notebook page
  const blankLinesCount = Math.max(0, 10 - routines.length);

  return (
    <View>
      {/* Ruled Notebook Page */}
      <View style={styles.notebookPage}>
        {/* Red vertical margin line */}
        <View style={styles.marginLine} />

        {/* Page Header Strip */}
        <View style={styles.pageHeader}>
          <Text style={styles.pageDate} numberOfLines={1}>
            {completedCount}/{routines.length} scratched today
          </Text>
          <TapPressable
            style={styles.writeBtn}
            hitSlop={HIT_SLOP}
            accessibilityLabel="Write new daily routine"
            onPress={openAddModal}
          >
            <Plus size={14} color="#3A3832" />
            <Text style={styles.writeBtnText}>Write</Text>
          </TapPressable>
        </View>

        {/* Daily Progress Bar */}
        {routines.length > 0 ? (
          <View style={styles.progressBarWrap}>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${Math.round((completedCount / routines.length) * 100)}%`,
                    backgroundColor:
                      completedCount === routines.length ? '#059669' : COLORS.primaryAccent,
                  },
                ]}
              />
            </View>
          </View>
        ) : null}

        {/* Routine Lines */}
        {routines.map((item) => {
          const isScratched = item.lastCompletedDate === today;
          return (
            <TapPressable
              key={item.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isScratched }}
              accessibilityLabel={`${item.title} at ${formatTo12Hour(item.time)}`}
              style={styles.ruledLine}
              onPress={() => handleToggleScratch(item)}
            >
              <Text style={[styles.timeColumn, isScratched && styles.scratchedText]}>
                {formatTo12Hour(item.time)}
              </Text>

              <View style={styles.taskCol}>
                <Text
                  style={[styles.pencilText, isScratched && styles.scratchedText]}
                  numberOfLines={1}
                >
                  {item.title}
                </Text>
                {isScratched ? <View style={styles.pencilScratchLine} /> : null}
              </View>

              <TapPressable
                onPress={() => handleDelete(item)}
                style={styles.eraseBtn}
                disableRipple
                accessibilityLabel={`Erase ${item.title}`}
                hitSlop={HIT_SLOP}
              >
                <Trash2 size={15} color="#A8A295" />
              </TapPressable>
            </TapPressable>
          );
        })}

        {/* Blank Ruled Lines */}
        {Array.from({ length: blankLinesCount }).map((_, idx) => (
          <TouchableOpacity
            key={`blank_${idx}`}
            activeOpacity={0.8}
            style={styles.ruledLine}
            onPress={() => idx === 0 && openAddModal()}
          >
            <Text style={styles.blankHint}>
              {idx === 0 && routines.length === 0
                ? 'Tap here to write your first daily routine...'
                : ''}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Add Routine Modal */}
      <Modal
        visible={addOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={closeAddModal}
      >
        {addOpen ? (
          <KeyboardAvoidingView
            style={[styles.modalWrap, { backgroundColor: colors.bg }]}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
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
                Write Daily Routine
              </Text>
              <TapPressable
                onPress={closeAddModal}
                style={styles.modalCloseBtn}
                hitSlop={HIT_SLOP}
                accessibilityLabel="Close write daily routine"
              >
                <X size={22} color={colors.textSecondary} />
              </TapPressable>
            </View>

            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={styles.modalBody}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
            >
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Task *</Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    color: colors.textPrimary,
                  },
                ]}
                placeholder="e.g. Office, Drink Water, Read 15 mins"
                placeholderTextColor={colors.textMuted}
                value={newTitle}
                onChangeText={setNewTitle}
                returnKeyType="done"
                accessibilityLabel="Routine task name"
                autoFocus
              />

              <TimePickerField
                label="Daily Notification Time"
                value={newTime}
                onChange={setNewTime}
              />

              <View style={styles.quickTimeRow}>
                {QUICK_TIMES.map((t) => {
                  const active = newTime === t;
                  return (
                    <TouchableOpacity
                      key={t}
                      style={[
                        styles.timeChip,
                        { backgroundColor: active ? colors.primaryAccent : colors.surfaceMuted },
                      ]}
                      onPress={() => setNewTime(t)}
                    >
                      <Text
                        style={[
                          styles.timeChipText,
                          { color: active ? '#FFFFFF' : colors.textSecondary },
                        ]}
                      >
                        {formatTo12Hour(t)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TapPressable
                style={[styles.saveBtn, { backgroundColor: colors.primaryAccent }]}
                onPress={handleAdd}
              >
                <Text style={styles.saveBtnText}>Save &amp; Schedule Daily Alert</Text>
              </TapPressable>
            </ScrollView>
          </KeyboardAvoidingView>
        ) : null}
      </Modal>
    </View>
  );
});

const styles = StyleSheet.create({
  notebookPage: {
    marginTop: 14,
    backgroundColor: '#FDFBF4',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E6E1D3',
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  marginLine: {
    position: 'absolute',
    left: 78,
    top: 0,
    bottom: 0,
    width: 1.5,
    backgroundColor: '#F4A9A8',
    zIndex: 1,
  },
  pageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingLeft: 88,
    paddingRight: 14,
    paddingVertical: 12,
    borderBottomWidth: 1.5,
    borderBottomColor: '#DFD9C8',
  },
  progressBarWrap: {
    paddingLeft: 88,
    paddingRight: 14,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#EAE5D7',
  },
  progressTrack: {
    height: 4,
    borderRadius: 4,
    backgroundColor: '#EAE5D7',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  pageDate: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#7A7467',
    fontStyle: 'italic',
    marginRight: 8,
    fontVariant: ['tabular-nums'],
  },
  writeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 34,
    backgroundColor: '#EFECE1',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    overflow: 'hidden',
  },
  writeBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#3A3832',
  },
  ruledLine: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 46,
    paddingRight: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#EAE5D7',
  },
  timeColumn: {
    width: 78,
    paddingHorizontal: 8,
    fontSize: 12,
    fontWeight: '600',
    color: '#6B665B',
    textAlign: 'right',
    fontStyle: 'italic',
    fontVariant: ['tabular-nums'],
  },
  taskCol: {
    flex: 1,
    paddingLeft: 12,
    justifyContent: 'center',
    position: 'relative',
  },
  pencilText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#3A3832',
    letterSpacing: 0.2,
  },
  scratchedText: {
    color: '#A8A295',
    opacity: 0.75,
  },
  pencilScratchLine: {
    position: 'absolute',
    left: 10,
    right: 6,
    height: 2,
    backgroundColor: '#524F47',
    transform: [{ rotate: '-0.8deg' }],
  },
  eraseBtn: {
    paddingLeft: 8,
  },
  blankHint: {
    paddingLeft: 90,
    fontSize: 14,
    color: '#B5AFA0',
    fontStyle: 'italic',
  },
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
  modalCloseBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -10,
  },
  modalBody: { padding: 20, paddingBottom: 40 },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginBottom: 6,
    marginTop: 12,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  quickTimeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  timeChip: {
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  timeChipActive: { backgroundColor: COLORS.primaryAccent },
  timeChipText: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  timeChipTextActive: { color: '#FFFFFF' },
  saveBtn: {
    backgroundColor: COLORS.primaryAccent,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 24,
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
