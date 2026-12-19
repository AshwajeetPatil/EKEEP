// src/components/VoiceQuickModal.tsx
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RefreshCw, Sparkles, Trash2, X } from 'lucide-react-native';
import {
  BillingCycle,
  CurrencyCode,
  EKeepItem,
  ItemCategory,
  PantryItem,
  PantryPreset,
  RoutineItem,
  StockState,
} from '../types';
import { CATEGORY_META, getModalTopPadding, HIT_SLOP } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import { getPantryPresets } from '../db/repository';
import {
  buildEKeepItemFromDraft,
  buildRoutineFromDraft,
  ParsedDraft,
  parseQuickAddMulti,
} from '../utils/quickAddParser';
import { DatePickerField } from './DatePickerField';
import { TimePickerField } from './TimePickerField';
import { addDaysToDate, getTodayDateString } from '../utils/dateUtils';
import { TapPressable } from './TapPressable';

interface VoiceQuickModalProps {
  visible: boolean;
  initialTranscript?: string;
  existingPantry: PantryItem[];
  onClose: () => void;
  onSaveItems: (items: EKeepItem[]) => Promise<void>;
  onSaveRoutines: (routines: RoutineItem[]) => Promise<void>;
  onUpdatePantryStatus: (
    updates: { id: string; stockState: StockState; quantity?: string }[]
  ) => Promise<void>;
}

type DraftKindTag = ItemCategory | 'routine';

const CATEGORY_CHOICES: { key: DraftKindTag; label: string }[] = [
  { key: 'general', label: 'General' },
  { key: 'pantry', label: 'E-Pantry' },
  { key: 'celebration', label: 'Birthday/Event' },
  { key: 'appointment', label: 'Appointment' },
  { key: 'household', label: 'Household' },
  { key: 'vehicle', label: 'Vehicle' },
  { key: 'subscription', label: 'Subscription' },
  { key: 'routine', label: 'Daily Routine' },
];

const QUICK_EXAMPLES = [
  'Rice 5 kg, wheat 10 kg, toor dal 2 kg',
  'Activa 1st free 500 to 750 km or 30 to 60 days',
  'Kunal birthday 15 Aug, gift watch',
  'Dentist tomorrow at 5 pm at Apollo',
];

const QUICK_QTY = ['0.5 kg', '1 kg', '2 kg', '5 kg', '500 ml', '1 L', '1 Pack'];

export function VoiceQuickModal({
  visible,
  initialTranscript = '',
  existingPantry,
  onClose,
  onSaveItems,
  onSaveRoutines,
  onUpdatePantryStatus,
}: VoiceQuickModalProps) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {visible ? (
        <VoiceReviewContent
          key={initialTranscript || 'manual'}
          initialTranscript={initialTranscript}
          existingPantry={existingPantry}
          onClose={onClose}
          onSaveItems={onSaveItems}
          onSaveRoutines={onSaveRoutines}
          onUpdatePantryStatus={onUpdatePantryStatus}
        />
      ) : null}
    </Modal>
  );
}

function VoiceReviewContent({
  initialTranscript = '',
  existingPantry,
  onClose,
  onSaveItems,
  onSaveRoutines,
  onUpdatePantryStatus,
}: Omit<VoiceQuickModalProps, 'visible'>) {
  const { colors, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const [transcript, setTranscript] = useState(initialTranscript);
  const [presets, setPresets] = useState<PantryPreset[]>([]);
  const [drafts, setDrafts] = useState<ParsedDraft[]>(() =>
    initialTranscript.trim() ? parseQuickAddMulti(initialTranscript, [], existingPantry) : []
  );
  const [isSaving, setIsSaving] = useState(false);
  const hasEditedRef = useRef(false);

  useEffect(() => {
    let active = true;
    getPantryPresets()
      .then((list) => {
        if (!active) return;
        setPresets(list);
        if (initialTranscript.trim() && !hasEditedRef.current) {
          setDrafts(parseQuickAddMulti(initialTranscript, list, existingPantry));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialTranscript, existingPantry]);

  const handleTranscriptChange = (next: string) => {
    hasEditedRef.current = true;
    setTranscript(next);
  };

  const handleParse = (sourceText?: string) => {
    hasEditedRef.current = true;
    const input = (sourceText ?? transcript).trim();
    if (!input) {
      Alert.alert('Speak or type first', 'Enter what you want to log, then tap Review.');
      return;
    }
    setDrafts(parseQuickAddMulti(input, presets, existingPantry));
  };

  const updateDraft = (draftId: string, updater: (d: ParsedDraft) => ParsedDraft) => {
    hasEditedRef.current = true;
    setDrafts((prev) => prev.map((d) => (d.draftId === draftId ? updater(d) : d)));
  };

  const changeDraftCategory = (draft: ParsedDraft, nextTag: DraftKindTag): ParsedDraft => {
    if (
      (draft.kind === 'routine' && nextTag === 'routine') ||
      (draft.kind === 'item' && draft.category === nextTag)
    ) {
      return draft;
    }

    if (nextTag === 'routine') {
      return {
        kind: 'routine',
        draftId: draft.draftId,
        title: draft.title,
        time: draft.kind === 'routine' ? draft.time : draft.kind === 'item' ? draft.time || '09:00' : '09:00',
      };
    }

    const today = getTodayDateString();
    let baseDate = draft.kind === 'item' ? draft.targetDate : today;
    if (
      nextTag === 'appointment' &&
      draft.kind === 'item' &&
      (baseDate === '2099-12-31' ||
        draft.noBillingDate ||
        draft.category === 'pantry' ||
        (draft.category === 'household' && baseDate === addDaysToDate(today, draft.cycleDays || 90)) ||
        (draft.category === 'subscription' &&
          baseDate === addDaysToDate(today, draft.isTrial ? 7 : 30)) ||
        (draft.category === 'general' && baseDate === addDaysToDate(today, 30)))
    ) {
      baseDate = today;
    }
    return {
      kind: 'item',
      draftId: draft.draftId,
      title: draft.title,
      category: nextTag,
      targetDate: baseDate,
      notes: draft.kind === 'item' ? draft.notes : undefined,
      celebrationType: nextTag === 'celebration' ? 'birthday' : undefined,
      cycleDays: nextTag === 'household' ? 90 : undefined,
      vehicleType:
        nextTag === 'vehicle'
          ? (draft.kind === 'item' && draft.vehicleType) || 'scooter'
          : undefined,
      purchaseDate:
        nextTag === 'vehicle'
          ? (draft.kind === 'item' && draft.purchaseDate) || today
          : undefined,
      odometerKm:
        nextTag === 'vehicle' && draft.kind === 'item' ? draft.odometerKm : undefined,
      serviceStages:
        nextTag === 'vehicle'
          ? draft.kind === 'item'
            ? draft.serviceStages || []
            : []
          : undefined,
      airCheckCycleDays:
        nextTag === 'vehicle' && draft.kind === 'item' ? draft.airCheckCycleDays : undefined,
      pucDueDate:
        nextTag === 'vehicle' && draft.kind === 'item' ? draft.pucDueDate : undefined,
      insuranceDueDate:
        nextTag === 'vehicle' && draft.kind === 'item' ? draft.insuranceDueDate : undefined,
      pantryGroup: nextTag === 'pantry' ? 'Grains & Pulses' : undefined,
      quantity:
        nextTag === 'pantry'
          ? draft.kind === 'item'
            ? draft.quantity || '1 kg'
            : draft.kind === 'pantry_update'
            ? draft.quantity || '1 kg'
            : '1 kg'
          : undefined,
      expectedBurnDays: nextTag === 'pantry' ? 30 : undefined,
      isTrial: nextTag === 'subscription' ? false : undefined,
      autoRenew: nextTag === 'subscription' ? true : undefined,
      noBillingDate: nextTag === 'subscription' ? false : undefined,
      cost: nextTag === 'subscription' ? 0 : undefined,
      currency: nextTag === 'subscription' ? 'INR' : undefined,
      billingCycle: nextTag === 'subscription' ? 'monthly' : undefined,
      time:
        nextTag === 'appointment'
          ? draft.kind === 'routine'
            ? draft.time
            : (draft.kind === 'item' && draft.time) || '09:00'
          : undefined,
    };
  };

  const removeDraft = (draftId: string) => {
    hasEditedRef.current = true;
    setDrafts((prev) => prev.filter((d) => d.draftId !== draftId));
  };

  const handleSaveAll = async () => {
    if (drafts.length === 0) return;
    try {
      setIsSaving(true);
      const itemsToSave: EKeepItem[] = [];
      const routinesToSave: RoutineItem[] = [];
      const pantryUpdates: { id: string; stockState: StockState; quantity?: string }[] = [];

      for (const d of drafts) {
        if (d.kind === 'routine') {
          routinesToSave.push(buildRoutineFromDraft(d));
        } else if (d.kind === 'pantry_update') {
          pantryUpdates.push({
            id: d.targetItemId,
            stockState: d.nextStockState,
            quantity: d.quantity,
          });
        } else {
          itemsToSave.push(buildEKeepItemFromDraft(d));
        }
      }

      if (itemsToSave.length > 0) await onSaveItems(itemsToSave);
      if (routinesToSave.length > 0) await onSaveRoutines(routinesToSave);
      if (pantryUpdates.length > 0) await onUpdatePantryStatus(pantryUpdates);

      onClose();
    } catch (err: any) {
      Alert.alert('Save Failed', err?.message || 'Could not save parsed items.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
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
          <Sparkles size={18} color={colors.primaryAccent} />
          <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>Review &amp; Save</Text>
        </View>
        <TapPressable
          onPress={onClose}
          style={styles.closeBtn}
          hitSlop={HIT_SLOP}
          accessibilityLabel="Close review modal"
        >
          <X size={22} color={colors.textSecondary} />
        </TapPressable>
      </View>

      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* Editable Spoken Text Card */}
        <View style={[styles.transcriptCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.sectionEyebrow, { color: colors.textMuted }]}>
            HEARD / QUICK INPUT
          </Text>
          <TextInput
            style={[
              styles.transcriptInput,
              { backgroundColor: colors.bg, color: colors.textPrimary, borderColor: colors.border },
            ]}
            multiline
            placeholder='Try: "Rice 5 kg, wheat 10 kg, toor dal 2 kg" or "Rice is running low"'
            placeholderTextColor={colors.textMuted}
            value={transcript}
            onChangeText={handleTranscriptChange}
          />
          <View style={styles.inputActions}>
            {transcript.length > 0 ? (
              <TouchableOpacity
                style={[styles.clearBtn, { backgroundColor: colors.surfaceMuted }]}
                onPress={() => {
                  handleTranscriptChange('');
                  setDrafts([]);
                }}
              >
                <Text style={[styles.clearBtnText, { color: colors.textSecondary }]}>Clear</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              style={[styles.parseBtn, { backgroundColor: colors.primaryAccent }]}
              onPress={() => handleParse()}
            >
              <Text style={styles.parseBtnText}>
                {drafts.length > 0 ? 'Re-parse Text' : 'Parse Items →'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {drafts.length === 0 ? (
          <View style={styles.examplesWrap}>
            <Text style={[styles.sectionEyebrow, { color: colors.textMuted }]}>
              TAP AN EXAMPLE TO TRY
            </Text>
            {QUICK_EXAMPLES.map((ex) => (
              <TouchableOpacity
                key={ex}
                style={[
                  styles.exampleChip,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
                onPress={() => {
                  handleTranscriptChange(ex);
                  handleParse(ex);
                }}
              >
                <Text style={[styles.exampleText, { color: colors.textSecondary }]}>
                  &quot;{ex}&quot;
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : (
          <View style={styles.reviewSection}>
            <View style={styles.reviewHeader}>
              <Text style={[styles.sectionEyebrow, { color: colors.textMuted }]}>
                PARSED ITEMS ({drafts.length})
              </Text>
              <Text style={[styles.reviewHint, { color: colors.primaryAccent }]}>
                Tap any field to fix
              </Text>
            </View>

            {drafts.map((draft) => {
              if (draft.kind === 'pantry_update') {
                return (
                  <View
                    key={draft.draftId}
                    style={[
                      styles.draftCard,
                      { backgroundColor: colors.surface, borderColor: colors.primaryAccent },
                    ]}
                  >
                    <View style={styles.draftTop}>
                      <View style={[styles.catBadge, { backgroundColor: colors.primaryAccentLight }]}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                          <RefreshCw size={11} color={colors.primaryAccent} />
                          <Text style={[styles.catBadgeText, { color: colors.primaryAccent }]}>
                            UPDATE EXISTING E-PANTRY
                          </Text>
                        </View>
                      </View>
                      <TouchableOpacity onPress={() => removeDraft(draft.draftId)} style={styles.delBtn}>
                        <Trash2 size={16} color={colors.danger} />
                      </TouchableOpacity>
                    </View>

                    <Text style={[styles.updateTitle, { color: colors.textPrimary }]}>
                      {draft.title}
                    </Text>

                    <View style={styles.stockRow}>
                      {(
                        [
                          { key: 'fresh', label: 'Bought Fresh' },
                          { key: 'low', label: 'Running Low' },
                          { key: 'restock', label: 'Out (Shopping List)' },
                        ] as { key: StockState; label: string }[]
                      ).map((opt) => {
                        const active = draft.nextStockState === opt.key;
                        return (
                          <TouchableOpacity
                            key={opt.key}
                            style={[
                              styles.miniChip,
                              {
                                backgroundColor: active
                                  ? colors.primaryAccent
                                  : colors.surfaceMuted,
                              },
                            ]}
                            onPress={() =>
                              updateDraft(draft.draftId, (d) =>
                                d.kind === 'pantry_update'
                                  ? { ...d, nextStockState: opt.key }
                                  : d
                              )
                            }
                          >
                            <Text
                              style={[
                                styles.miniChipText,
                                { color: active ? '#FFFFFF' : colors.textSecondary },
                              ]}
                            >
                              {opt.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <View style={{ marginTop: 10 }}>
                      <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
                        Quantity{draft.quantity ? ` · ${draft.quantity}` : ''}
                      </Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={[styles.catChipRow, { marginTop: 2 }]}
                      >
                        {QUICK_QTY.map((q) => {
                          const selected = draft.quantity === q;
                          return (
                            <TouchableOpacity
                              key={q}
                              style={[
                                styles.miniChip,
                                {
                                  backgroundColor: selected
                                    ? colors.primaryAccent
                                    : colors.surfaceMuted,
                                },
                              ]}
                              onPress={() =>
                                updateDraft(draft.draftId, (d) =>
                                  d.kind === 'pantry_update' ? { ...d, quantity: q } : d
                                )
                              }
                            >
                              <Text
                                style={[
                                  styles.miniChipText,
                                  { color: selected ? '#FFFFFF' : colors.textSecondary },
                                ]}
                              >
                                {q}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </ScrollView>
                      <TextInput
                        style={[
                          styles.editInput,
                          {
                            marginTop: 6,
                            backgroundColor: colors.bg,
                            color: colors.textPrimary,
                            borderColor: colors.border,
                          },
                        ]}
                        placeholder="Quantity (e.g. 5 kg, optional)"
                        placeholderTextColor={colors.textMuted}
                        value={draft.quantity || ''}
                        onChangeText={(txt) =>
                          updateDraft(draft.draftId, (d) =>
                            d.kind === 'pantry_update' ? { ...d, quantity: txt } : d
                          )
                        }
                      />
                    </View>
                  </View>
                );
              }

              const activeTag: DraftKindTag =
                draft.kind === 'routine' ? 'routine' : draft.category;
              const badgeMeta =
                draft.kind === 'routine'
                  ? {
                      label: 'Daily Routine',
                      color: '#059669',
                      bg: mode === 'dark' ? '#123326' : '#DCFCE7',
                    }
                  : {
                      label: CATEGORY_META[draft.category].label,
                      color: CATEGORY_META[draft.category].color,
                      bg:
                        mode === 'dark'
                          ? CATEGORY_META[draft.category].darkBgColor
                          : CATEGORY_META[draft.category].bgColor,
                    };

              return (
                <View
                  key={draft.draftId}
                  style={[
                    styles.draftCard,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <View style={styles.draftTop}>
                    <View style={[styles.catBadge, { backgroundColor: badgeMeta.bg }]}>
                      <Text style={[styles.catBadgeText, { color: badgeMeta.color }]}>
                        {badgeMeta.label}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => removeDraft(draft.draftId)} style={styles.delBtn}>
                      <Trash2 size={16} color={colors.danger} />
                    </TouchableOpacity>
                  </View>

                  <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Title / Name</Text>
                  <TextInput
                    style={[
                      styles.editInput,
                      { backgroundColor: colors.bg, color: colors.textPrimary, borderColor: colors.border },
                    ]}
                    value={draft.title}
                    onChangeText={(txt) =>
                      updateDraft(draft.draftId, (d) => ({ ...d, title: txt }))
                    }
                  />

                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.catChipRow}
                  >
                    {CATEGORY_CHOICES.map((c) => {
                      const selected = activeTag === c.key;
                      return (
                        <TouchableOpacity
                          key={c.key}
                          style={[
                            styles.miniChip,
                            {
                              backgroundColor: selected ? colors.primaryAccent : colors.surfaceMuted,
                            },
                          ]}
                          onPress={() =>
                            updateDraft(draft.draftId, (d) => changeDraftCategory(d, c.key))
                          }
                        >
                          <Text
                            style={[
                              styles.miniChipText,
                              { color: selected ? '#FFFFFF' : colors.textSecondary },
                            ]}
                          >
                            {c.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  {draft.kind === 'routine' ? (
                    <TimePickerField
                      label="Daily Notification Time"
                      value={draft.time}
                      onChange={(val) =>
                        updateDraft(draft.draftId, (d) =>
                          d.kind === 'routine' ? { ...d, time: val } : d
                        )
                      }
                    />
                  ) : (
                    <>
                      {draft.category !== 'pantry' &&
                      !(draft.category === 'subscription' && draft.noBillingDate) ? (
                        <DatePickerField
                          label={draft.category === 'celebration' ? 'Event Date' : 'Date'}
                          value={draft.targetDate}
                          onChange={(val) =>
                            updateDraft(draft.draftId, (d) =>
                              d.kind === 'item' ? { ...d, targetDate: val } : d
                            )
                          }
                          quickOptions={[]}
                        />
                      ) : null}

                      {draft.category === 'pantry' ? (
                        <View style={{ marginTop: 8 }}>
                          <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
                            Quantity
                          </Text>
                          <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.catChipRow}
                          >
                            {QUICK_QTY.map((q) => {
                              const selected = draft.quantity === q;
                              return (
                                <TouchableOpacity
                                  key={q}
                                  style={[
                                    styles.miniChip,
                                    {
                                      backgroundColor: selected
                                        ? colors.primaryAccent
                                        : colors.surfaceMuted,
                                    },
                                  ]}
                                  onPress={() =>
                                    updateDraft(draft.draftId, (d) =>
                                      d.kind === 'item' ? { ...d, quantity: q } : d
                                    )
                                  }
                                >
                                  <Text
                                    style={[
                                      styles.miniChipText,
                                      { color: selected ? '#FFFFFF' : colors.textSecondary },
                                    ]}
                                  >
                                    {q}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </ScrollView>
                          <TextInput
                            style={[
                              styles.editInput,
                              {
                                marginTop: 6,
                                backgroundColor: colors.bg,
                                color: colors.textPrimary,
                                borderColor: colors.border,
                              },
                            ]}
                            placeholder="Custom quantity (e.g. 5 kg)"
                            placeholderTextColor={colors.textMuted}
                            value={draft.quantity || ''}
                            onChangeText={(txt) =>
                              updateDraft(draft.draftId, (d) =>
                                d.kind === 'item' ? { ...d, quantity: txt } : d
                              )
                            }
                          />
                        </View>
                      ) : null}

                      {draft.category === 'appointment' ? (
                        <>
                          <TimePickerField
                            label="Time"
                            value={draft.time || '09:00'}
                            onChange={(val) =>
                              updateDraft(draft.draftId, (d) =>
                                d.kind === 'item' ? { ...d, time: val } : d
                              )
                            }
                          />
                          <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
                            Location
                          </Text>
                          <TextInput
                            style={[
                              styles.editInput,
                              {
                                backgroundColor: colors.bg,
                                color: colors.textPrimary,
                                borderColor: colors.border,
                              },
                            ]}
                            placeholder="Optional location"
                            placeholderTextColor={colors.textMuted}
                            value={draft.location || ''}
                            onChangeText={(txt) =>
                              updateDraft(draft.draftId, (d) =>
                                d.kind === 'item' ? { ...d, location: txt } : d
                              )
                            }
                          />
                        </>
                      ) : null}

                      {draft.category === 'subscription' ? (
                        <View style={{ marginTop: 8 }}>
                          <View style={[styles.stockRow, { marginBottom: 8 }]}>
                            {(
                              [
                                { key: 'recurring', label: 'Recurring' },
                                { key: 'trial', label: 'Free Trial' },
                                { key: 'pass', label: 'Promo / Pass' },
                              ] as const
                            ).map((opt) => {
                              const active =
                                opt.key === 'trial'
                                  ? Boolean(draft.isTrial)
                                  : opt.key === 'pass'
                                  ? !draft.isTrial && draft.autoRenew === false
                                  : !draft.isTrial && draft.autoRenew !== false;
                              return (
                                <TouchableOpacity
                                  key={opt.key}
                                  style={[
                                    styles.miniChip,
                                    {
                                      backgroundColor: active
                                        ? colors.primaryAccent
                                        : colors.surfaceMuted,
                                    },
                                  ]}
                                  onPress={() =>
                                    updateDraft(draft.draftId, (d) =>
                                      d.kind !== 'item'
                                        ? d
                                        : opt.key === 'trial'
                                        ? { ...d, isTrial: true, autoRenew: true, noBillingDate: false }
                                        : opt.key === 'pass'
                                        ? { ...d, isTrial: false, autoRenew: false }
                                        : { ...d, isTrial: false, autoRenew: true }
                                    )
                                  }
                                >
                                  <Text
                                    style={[
                                      styles.miniChipText,
                                      { color: active ? '#FFFFFF' : colors.textSecondary },
                                    ]}
                                  >
                                    {opt.label}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                          {!draft.isTrial ? (
                            <View style={styles.inlineRow}>
                              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
                                No end / billing date
                              </Text>
                              <Switch
                                value={Boolean(draft.noBillingDate)}
                                onValueChange={(v) =>
                                  updateDraft(draft.draftId, (d) =>
                                    d.kind === 'item'
                                      ? {
                                          ...d,
                                          noBillingDate: v,
                                          targetDate: v ? '2099-12-31' : getTodayDateString(),
                                        }
                                      : d
                                  )
                                }
                              />
                            </View>
                          ) : null}
                          <View style={styles.costRow}>
                            <TextInput
                              style={[
                                styles.editInput,
                                {
                                  flex: 1,
                                  backgroundColor: colors.bg,
                                  color: colors.textPrimary,
                                  borderColor: colors.border,
                                },
                              ]}
                              keyboardType="decimal-pad"
                              placeholder="Cost (0 if free)"
                              placeholderTextColor={colors.textMuted}
                              value={draft.cost ? String(draft.cost) : ''}
                              onChangeText={(txt) =>
                                updateDraft(draft.draftId, (d) =>
                                  d.kind === 'item'
                                    ? { ...d, cost: parseFloat(txt) || 0 }
                                    : d
                                )
                              }
                            />
                            {(['INR', 'USD'] as CurrencyCode[]).map((cur) => {
                              const active = (draft.currency || 'INR') === cur;
                              return (
                                <TouchableOpacity
                                  key={cur}
                                  style={[
                                    styles.curChip,
                                    {
                                      backgroundColor: active
                                        ? colors.primaryAccent
                                        : colors.surfaceMuted,
                                    },
                                  ]}
                                  onPress={() =>
                                    updateDraft(draft.draftId, (d) =>
                                      d.kind === 'item' ? { ...d, currency: cur } : d
                                    )
                                  }
                                >
                                  <Text
                                    style={[
                                      styles.miniChipText,
                                      { color: active ? '#FFFFFF' : colors.textSecondary },
                                    ]}
                                  >
                                    {cur === 'INR' ? '₹ INR' : '$ USD'}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                          <View style={[styles.stockRow, { marginTop: 8 }]}>
                            {(
                              [
                                { key: 'monthly', label: 'Monthly' },
                                { key: 'quarterly', label: 'Quarterly' },
                                { key: 'yearly', label: 'Yearly' },
                              ] as { key: BillingCycle; label: string }[]
                            ).map((cy) => {
                              const active = (draft.billingCycle || 'monthly') === cy.key;
                              return (
                                <TouchableOpacity
                                  key={cy.key}
                                  style={[
                                    styles.miniChip,
                                    {
                                      backgroundColor: active
                                        ? colors.primaryAccent
                                        : colors.surfaceMuted,
                                    },
                                  ]}
                                  onPress={() =>
                                    updateDraft(draft.draftId, (d) =>
                                      d.kind === 'item' ? { ...d, billingCycle: cy.key } : d
                                    )
                                  }
                                >
                                  <Text
                                    style={[
                                      styles.miniChipText,
                                      { color: active ? '#FFFFFF' : colors.textSecondary },
                                    ]}
                                  >
                                    {cy.label}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                        </View>
                      ) : null}

                      {draft.category === 'celebration' || draft.category === 'general' ? (
                        <View style={{ marginTop: 8 }}>
                          <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
                            Note / Gift Idea
                          </Text>
                          <TextInput
                            style={[
                              styles.editInput,
                              {
                                backgroundColor: colors.bg,
                                color: colors.textPrimary,
                                borderColor: colors.border,
                              },
                            ]}
                            placeholder="Optional note or gift idea"
                            placeholderTextColor={colors.textMuted}
                            value={draft.notes || ''}
                            onChangeText={(txt) =>
                              updateDraft(draft.draftId, (d) =>
                                d.kind === 'item' ? { ...d, notes: txt } : d
                              )
                            }
                          />
                        </View>
                      ) : null}
                    </>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {drafts.length > 0 ? (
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
            style={[
              styles.saveAllBtn,
              { backgroundColor: colors.primaryAccent },
              isSaving && { opacity: 0.65 },
            ]}
            onPress={handleSaveAll}
            disabled={isSaving}
            accessibilityState={{ disabled: isSaving, busy: isSaving }}
          >
            {isSaving ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.saveAllText}>
                {`Save ${drafts.length === 1 ? 'Change' : `All (${drafts.length})`}`}
              </Text>
            )}
          </TapPressable>
        </View>
      ) : null}
    </KeyboardAvoidingView>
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
  body: { flex: 1 },
  bodyContent: { padding: 18, paddingBottom: 40 },
  transcriptCard: {
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    marginBottom: 16,
  },
  transcriptInput: {
    width: '100%',
    minHeight: 62,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginTop: 6,
    textAlignVertical: 'top',
  },
  inputActions: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 10 },
  clearBtn: { paddingHorizontal: 16, paddingVertical: 11, borderRadius: 12, justifyContent: 'center' },
  clearBtnText: { fontSize: 13, fontWeight: '700' },
  parseBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
  parseBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  examplesWrap: { gap: 8 },
  sectionEyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6, marginBottom: 4 },
  exampleChip: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, borderWidth: 1 },
  exampleText: { fontSize: 13, fontWeight: '600' },
  reviewSection: { gap: 12 },
  reviewHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  reviewHint: { fontSize: 11, fontWeight: '700' },
  draftCard: { borderRadius: 18, padding: 15, borderWidth: 1 },
  draftTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  catBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  catBadgeText: { fontSize: 11, fontWeight: '800' },
  delBtn: { padding: 4 },
  updateTitle: { fontSize: 17, fontWeight: '800', marginBottom: 10 },
  stockRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  fieldLabel: { fontSize: 11, fontWeight: '700', marginBottom: 4, marginTop: 6 },
  editInput: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    fontWeight: '600',
  },
  catChipRow: { gap: 6, marginTop: 10, paddingBottom: 2 },
  miniChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14 },
  miniChipText: { fontSize: 11, fontWeight: '700' },
  inlineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  costRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  curChip: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10 },
  footer: { paddingHorizontal: 18, paddingVertical: 12, borderTopWidth: 1 },
  saveAllBtn: {
    borderRadius: 14,
    minHeight: 48,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  saveAllText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
