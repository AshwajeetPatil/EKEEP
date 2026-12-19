// src/components/VehicleFormFields.tsx
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { ChevronDown, ChevronUp, Mic, Plus, Sparkles, Square, Trash2 } from 'lucide-react-native';
import { VehicleServiceStage, VehicleType } from '../types';
import { HIT_SLOP } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import { DatePickerField } from './DatePickerField';
import { TapPressable } from './TapPressable';
import { parseVehicleBookletText } from '../utils/vehicleUtils';
import { getSpeechRecognitionModule } from '../utils/speechRecognition';

const VEHICLE_TYPES: { key: VehicleType; label: string }[] = [
  { key: 'scooter', label: 'Scooter' },
  { key: 'bike', label: 'Bike' },
  { key: 'car', label: 'Car' },
  { key: 'other', label: 'Other' },
];

const STAGE_TIME_CHIPS = [
  { label: '30–60d', minDays: 30, maxDays: 60 },
  { label: '3 mo', minDays: undefined, maxDays: 90 },
  { label: '6 mo', minDays: undefined, maxDays: 180 },
  { label: '12 mo', minDays: undefined, maxDays: 365 },
];

interface VehicleFormFieldsProps {
  title: string;
  onChangeTitle: (val: string) => void;
  vehicleType: VehicleType;
  onChangeVehicleType: (val: VehicleType) => void;
  purchaseDate: string;
  onChangePurchaseDate: (val: string) => void;
  odometerText: string;
  onChangeOdometerText: (val: string) => void;
  serviceStages: VehicleServiceStage[];
  onChangeServiceStages: (stages: VehicleServiceStage[]) => void;
  trackAirCheck: boolean;
  onChangeTrackAirCheck: (val: boolean) => void;
  airCheckDays: string;
  onChangeAirCheckDays: (val: string) => void;
  trackPuc: boolean;
  onChangeTrackPuc: (val: boolean) => void;
  pucDueDate: string;
  onChangePucDueDate: (val: string) => void;
  trackInsurance: boolean;
  onChangeTrackInsurance: (val: boolean) => void;
  insuranceDueDate: string;
  onChangeInsuranceDueDate: (val: string) => void;
}

function getNextOrdinalLabel(stages: VehicleServiceStage[], isFree: boolean): string {
  const sameKindCount = stages.filter((s) => s.isFree === isFree).length + 1;
  if (!isFree) return `Paid Service ${sameKindCount}`;
  const suffix =
    sameKindCount === 1 ? 'st' : sameKindCount === 2 ? 'nd' : sameKindCount === 3 ? 'rd' : 'th';
  return `${sameKindCount}${suffix} Free Service`;
}

export function VehicleFormFields({
  title,
  onChangeTitle,
  vehicleType,
  onChangeVehicleType,
  purchaseDate,
  onChangePurchaseDate,
  odometerText,
  onChangeOdometerText,
  serviceStages,
  onChangeServiceStages,
  trackAirCheck,
  onChangeTrackAirCheck,
  airCheckDays,
  onChangeAirCheckDays,
  trackPuc,
  onChangeTrackPuc,
  pucDueDate,
  onChangePucDueDate,
  trackInsurance,
  onChangeTrackInsurance,
  insuranceDueDate,
  onChangeInsuranceDueDate,
}: VehicleFormFieldsProps) {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';
  const [bookletText, setBookletText] = useState('');
  const [dictateOpen, setDictateOpen] = useState(false);
  const [listeningBooklet, setListeningBooklet] = useState(false);
  const showDictate = dictateOpen || listeningBooklet || bookletText.trim().length > 0;
  const liveRef = useRef('');
  const addedStagesRef = useRef(false);
  const listeningRef = useRef(false);
  const stagesRef = useRef(serviceStages);
  const onChangeStagesRef = useRef(onChangeServiceStages);
  const nativeSpeech = getSpeechRecognitionModule();

  useEffect(() => {
    stagesRef.current = serviceStages;
    onChangeStagesRef.current = onChangeServiceStages;
  }, [serviceStages, onChangeServiceStages]);

  useEffect(() => {
    listeningRef.current = listeningBooklet;
  }, [listeningBooklet]);

  useEffect(() => {
    return () => {
      if (listeningRef.current) {
        try {
          nativeSpeech?.abort();
        } catch {
          // Ignore
        }
      }
    };
  }, [nativeSpeech]);

  const inputThemeStyle = {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    color: colors.textPrimary,
  };

  useEffect(() => {
    if (!listeningBooklet || !nativeSpeech) return;

    const resSub = nativeSpeech.addListener('result', (ev) => {
      const txt = ev.results?.[0]?.transcript || '';
      if (txt) {
        liveRef.current = txt;
        setBookletText(txt);
      }
    });
    const endSub = nativeSpeech.addListener('end', () => {
      setListeningBooklet(false);
      const finalTxt = liveRef.current.trim();
      if (finalTxt) {
        const parsed = parseVehicleBookletText(finalTxt);
        if (parsed.length > 0) {
          addedStagesRef.current = true;
          const currentStages = stagesRef.current;
          onChangeStagesRef.current(
            currentStages.length > 0 ? [...currentStages, ...parsed] : parsed
          );
        }
      }
    });
    const errSub = nativeSpeech.addListener('error', (ev) => {
      setListeningBooklet(false);
      if (ev.error !== 'aborted' && !addedStagesRef.current) {
        const msg =
          ev.error === 'no-speech'
            ? 'No speech heard. Try again or type your schedule above.'
            : ev.message || 'Could not capture speech. Try typing your schedule above.';
        Alert.alert('Voice Dictation', msg);
      }
    });

    return () => {
      resSub.remove();
      endSub.remove();
      errSub.remove();
    };
  }, [listeningBooklet, nativeSpeech]);

  const handleToggleDictate = async () => {
    if (listeningBooklet) {
      try {
        nativeSpeech?.stop();
      } catch {
        // Ignore
      }
      setListeningBooklet(false);
      return;
    }

    if (!nativeSpeech) {
      Alert.alert(
        'Voice Unavailable',
        'Type or paste your service schedule above and tap Build Stages.'
      );
      return;
    }

    try {
      const perm = await nativeSpeech.requestPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Microphone Needed', 'Allow microphone access to dictate your service booklet.');
        return;
      }
      liveRef.current = '';
      addedStagesRef.current = false;
      setBookletText('');
      setListeningBooklet(true);
      nativeSpeech.start({
        lang: 'en-IN',
        interimResults: true,
        addsPunctuation: true,
        contextualStrings: ['1st free', '2nd free', '3rd free', 'paid service', 'km', 'months'],
      });
    } catch {
      setListeningBooklet(false);
      Alert.alert(
        'Voice Unavailable',
        'Could not start voice dictation. Try typing your schedule above.'
      );
    }
  };

  const handleBuildFromText = () => {
    const parsed = parseVehicleBookletText(bookletText);
    if (parsed.length === 0) {
      Alert.alert(
        'Nothing to Parse',
        'Try: "1st free 500 to 750 km or 30 to 60 days, 2nd free 5500 to 6000 km or 6 months"'
      );
      return;
    }
    onChangeServiceStages(serviceStages.length > 0 ? [...serviceStages, ...parsed] : parsed);
    setBookletText('');
  };

  const handleAddStage = (isFree: boolean) => {
    const label = getNextOrdinalLabel(serviceStages, isFree);
    const defaultDays = isFree
      ? serviceStages.length === 0
        ? 60
        : serviceStages.length === 1
        ? 180
        : 365
      : 180;
    const newStage: VehicleServiceStage = {
      id: `stg_${Date.now()}_${serviceStages.length}`,
      label,
      isFree,
      minDays: isFree && serviceStages.length === 0 ? 30 : undefined,
      maxDays: defaultDays,
      fromPurchaseDate: isFree,
    };
    onChangeServiceStages([...serviceStages, newStage]);
  };

  const updateStage = (id: string, patch: Partial<VehicleServiceStage>) => {
    onChangeServiceStages(serviceStages.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const removeStage = (id: string) => {
    onChangeServiceStages(serviceStages.filter((s) => s.id !== id));
  };

  return (
    <View>
      <Text style={[styles.firstLabel, { color: colors.textSecondary }]}>Vehicle Type</Text>
      <View style={styles.typeRow}>
        {VEHICLE_TYPES.map((vt) => {
          const active = vehicleType === vt.key;
          return (
            <TapPressable
              key={vt.key}
              accessibilityState={{ selected: active }}
              style={[
                styles.typeChip,
                {
                  backgroundColor: active ? colors.primaryAccent : colors.surface,
                  borderColor: active ? colors.primaryAccent : colors.border,
                },
              ]}
              onPress={() => onChangeVehicleType(vt.key)}
            >
              <Text
                style={[
                  styles.typeChipText,
                  { color: active ? '#FFFFFF' : colors.textSecondary },
                ]}
              >
                {vt.label}
              </Text>
            </TapPressable>
          );
        })}
      </View>

      <Text style={[styles.label, { color: colors.textSecondary }]}>Vehicle Name / Model *</Text>
      <TextInput
        style={[styles.input, inputThemeStyle]}
        placeholder="e.g. Honda Activa, TVS Jupiter, Swift"
        placeholderTextColor={colors.textMuted}
        value={title}
        onChangeText={onChangeTitle}
        returnKeyType="done"
        accessibilityLabel="Vehicle name"
      />

      <DatePickerField
        label="Date of Purchase"
        value={purchaseDate}
        onChange={onChangePurchaseDate}
        quickOptions={[
          { label: 'Today', days: 0 },
          { label: '-1 Month', days: -30 },
          { label: '-6 Months', days: -180 },
          { label: '-1 Year', days: -365 },
        ]}
      />

      <Text style={[styles.label, { color: colors.textSecondary }]}>
        Current Odometer km (Optional)
      </Text>
      <TextInput
        style={[styles.input, inputThemeStyle]}
        keyboardType="numeric"
        placeholder="e.g. 31"
        placeholderTextColor={colors.textMuted}
        value={odometerText}
        onChangeText={onChangeOdometerText}
        returnKeyType="done"
        accessibilityLabel="Current odometer reading in km"
      />

      {/* Full Service Book Schedule */}
      <View
        style={[
          styles.groupCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <View style={styles.cardTopHeader}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Service Book Schedule ({serviceStages.length})
            </Text>
            <Text style={[styles.sectionHint, { color: colors.textMuted }]}>
              Free &amp; Paid service intervals
            </Text>
          </View>
          <TouchableOpacity
            activeOpacity={0.75}
            style={[styles.dictateTogglePill, { backgroundColor: colors.primaryAccentLight }]}
            onPress={() => setDictateOpen((v) => !v)}
          >
            <Sparkles size={13} color={colors.primaryAccent} />
            <Text style={[styles.dictateToggleText, { color: colors.primaryAccent }]}>
              Voice / Paste
            </Text>
            {showDictate ? (
              <ChevronUp size={13} color={colors.primaryAccent} />
            ) : (
              <ChevronDown size={13} color={colors.primaryAccent} />
            )}
          </TouchableOpacity>
        </View>

        {showDictate ? (
          <View
            style={[
              styles.dictateCard,
              {
                backgroundColor: colors.primaryAccentLight,
                borderColor: isDark ? '#32386E' : '#DDE0FF',
              },
            ]}
          >
            <TextInput
              style={[styles.dictateInput, inputThemeStyle]}
              multiline
              placeholder='e.g. "1st free 500 to 750 km or 30 to 60 days, 2nd free 5500 to 6000 km or 6 months"'
              placeholderTextColor={colors.textMuted}
              value={bookletText}
              onChangeText={setBookletText}
            />
            <View style={styles.dictateActions}>
              <TapPressable
                style={[
                  styles.micBtn,
                  {
                    backgroundColor: listeningBooklet ? colors.danger : colors.surface,
                    borderColor: listeningBooklet ? colors.danger : colors.primaryAccent,
                  },
                ]}
                onPress={handleToggleDictate}
              >
                {listeningBooklet ? (
                  <Square size={14} color="#FFFFFF" />
                ) : (
                  <Mic size={14} color={colors.primaryAccent} />
                )}
                <Text
                  style={[
                    styles.micBtnText,
                    { color: listeningBooklet ? '#FFFFFF' : colors.primaryAccent },
                  ]}
                >
                  {listeningBooklet ? 'Stop Listening' : 'Mic Dictate'}
                </Text>
              </TapPressable>

              <TapPressable
                style={[styles.buildBtn, { backgroundColor: colors.primaryAccent }]}
                onPress={handleBuildFromText}
              >
                <Text style={styles.buildBtnText}>Build Stages</Text>
              </TapPressable>
            </View>
          </View>
        ) : serviceStages.length === 0 ? (
          <Text style={[styles.emptyStageHint, { color: colors.textMuted }]}>
            No stages added yet — add below or tap Voice / Paste to import from your booklet.
          </Text>
        ) : null}

        {serviceStages.map((stage, idx) => (
          <View
            key={stage.id}
            style={[styles.stageCard, { backgroundColor: colors.bg, borderColor: colors.border }]}
          >
          <View style={styles.stageHeader}>
            <Text style={[styles.stageIdx, { color: colors.textMuted }]}>STAGE {idx + 1}</Text>
            <View style={styles.stageTopPills}>
              <TouchableOpacity
                style={[
                  styles.smallPill,
                  {
                    backgroundColor: stage.isFree ? colors.successBg : colors.warningBg,
                  },
                ]}
                onPress={() =>
                  updateStage(stage.id, {
                    isFree: !stage.isFree,
                    fromPurchaseDate: !stage.isFree,
                  })
                }
              >
                <Text
                  style={[
                    styles.smallPillText,
                    { color: stage.isFree ? colors.success : colors.warning },
                  ]}
                >
                  {stage.isFree ? 'Free' : 'Paid'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.smallPill, { backgroundColor: colors.surfaceMuted }]}
                onPress={() =>
                  updateStage(stage.id, { fromPurchaseDate: !stage.fromPurchaseDate })
                }
              >
                <Text style={[styles.smallPillText, { color: colors.textSecondary }]}>
                  {stage.fromPurchaseDate ? 'From Purchase' : 'From Prev Service'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                hitSlop={HIT_SLOP}
                accessibilityLabel={`Remove ${stage.label}`}
                onPress={() => removeStage(stage.id)}
              >
                <Trash2 size={15} color={colors.danger} />
              </TouchableOpacity>
            </View>
          </View>

          <TextInput
            style={[styles.stageTitleInput, inputThemeStyle]}
            value={stage.label}
            onChangeText={(txt) => updateStage(stage.id, { label: txt })}
            placeholder="Stage name (e.g. 1st Free Service)"
            placeholderTextColor={colors.textMuted}
          />

          <View style={styles.dualRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.miniLabel, { color: colors.textMuted }]}>Min km</Text>
              <TextInput
                style={[styles.miniInput, inputThemeStyle]}
                keyboardType="numeric"
                placeholder="500"
                placeholderTextColor={colors.textMuted}
                value={stage.minKm ? String(stage.minKm) : ''}
                onChangeText={(v) =>
                  updateStage(stage.id, { minKm: parseInt(v, 10) || undefined })
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.miniLabel, { color: colors.textMuted }]}>Max km</Text>
              <TextInput
                style={[styles.miniInput, inputThemeStyle]}
                keyboardType="numeric"
                placeholder="750"
                placeholderTextColor={colors.textMuted}
                value={stage.maxKm ? String(stage.maxKm) : ''}
                onChangeText={(v) =>
                  updateStage(stage.id, { maxKm: parseInt(v, 10) || undefined })
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.miniLabel, { color: colors.textMuted }]}>Min days</Text>
              <TextInput
                style={[styles.miniInput, inputThemeStyle]}
                keyboardType="numeric"
                placeholder="30"
                placeholderTextColor={colors.textMuted}
                value={stage.minDays ? String(stage.minDays) : ''}
                onChangeText={(v) =>
                  updateStage(stage.id, { minDays: parseInt(v, 10) || undefined })
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.miniLabel, { color: colors.textMuted }]}>Due days *</Text>
              <TextInput
                style={[styles.miniInput, inputThemeStyle]}
                keyboardType="numeric"
                placeholder="60"
                placeholderTextColor={colors.textMuted}
                value={stage.maxDays > 0 ? String(stage.maxDays) : ''}
                onChangeText={(v) => {
                  const n = parseInt(v, 10);
                  updateStage(stage.id, { maxDays: Number.isNaN(n) ? 0 : n });
                }}
                onBlur={() => {
                  if (!stage.maxDays || stage.maxDays <= 0) {
                    updateStage(stage.id, { maxDays: 60 });
                  }
                }}
              />
            </View>
          </View>

          <View style={styles.chipRow}>
            {STAGE_TIME_CHIPS.map((c) => {
              const active = stage.maxDays === c.maxDays && stage.minDays === c.minDays;
              return (
                <TouchableOpacity
                  key={c.label}
                  style={[
                    styles.timePresetChip,
                    { backgroundColor: active ? colors.primaryAccent : colors.surfaceMuted },
                  ]}
                  onPress={() =>
                    updateStage(stage.id, { minDays: c.minDays, maxDays: c.maxDays })
                  }
                >
                  <Text
                    style={[
                      styles.timePresetText,
                      { color: active ? '#FFFFFF' : colors.textSecondary },
                    ]}
                  >
                    {c.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ))}

        <View style={styles.addStagesRow}>
          <TapPressable
            style={[styles.addStageBtn, { backgroundColor: colors.successBg }]}
            onPress={() => handleAddStage(true)}
          >
            <Plus size={14} color={colors.success} />
            <Text style={[styles.addStageText, { color: colors.success }]}>Add Free Stage</Text>
          </TapPressable>
          <TapPressable
            style={[styles.addStageBtn, { backgroundColor: colors.primaryAccentLight }]}
            onPress={() => handleAddStage(false)}
          >
            <Plus size={14} color={colors.primaryAccent} />
            <Text style={[styles.addStageText, { color: colors.primaryAccent }]}>
              Add Paid Stage
            </Text>
          </TapPressable>
        </View>
      </View>

      {/* In-Vehicle Checks & Documents */}
      <View
        style={[
          styles.groupCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: colors.textPrimary, marginBottom: 4 }]}>
          Checks &amp; Documents
        </Text>

        <View style={styles.switchRow}>
          <Text style={[styles.switchLabel, { color: colors.textSecondary }]}>
            Track Tyre Air Pressure?
          </Text>
          <Switch value={trackAirCheck} onValueChange={onChangeTrackAirCheck} />
        </View>
        {trackAirCheck ? (
          <View style={styles.chipRow}>
            {[
              { label: 'Every 2 weeks (14d)', days: '14' },
              { label: 'Every 30 days', days: '30' },
            ].map((opt) => {
              const active = airCheckDays === opt.days;
              return (
                <TouchableOpacity
                  key={opt.days}
                  style={[
                    styles.timePresetChip,
                    { backgroundColor: active ? colors.primaryAccent : colors.surfaceMuted },
                  ]}
                  onPress={() => onChangeAirCheckDays(opt.days)}
                >
                  <Text
                    style={[
                      styles.timePresetText,
                      { color: active ? '#FFFFFF' : colors.textSecondary },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}

        <View style={[styles.docDivider, { backgroundColor: colors.border }]} />

        <View style={styles.switchRow}>
          <Text style={[styles.switchLabel, { color: colors.textSecondary }]}>
            Track PUC Expiry Date?
          </Text>
          <Switch value={trackPuc} onValueChange={onChangeTrackPuc} />
        </View>
        {trackPuc ? (
          <DatePickerField
            label="PUC Next Due Date"
            value={pucDueDate}
            onChange={onChangePucDueDate}
            quickOptions={[
              { label: '+6 Months', days: 180 },
              { label: '+1 Year', days: 365 },
            ]}
          />
        ) : null}

        <View style={[styles.docDivider, { backgroundColor: colors.border }]} />

        <View style={styles.switchRow}>
          <Text style={[styles.switchLabel, { color: colors.textSecondary }]}>
            Track Vehicle Insurance?
          </Text>
          <Switch value={trackInsurance} onValueChange={onChangeTrackInsurance} />
        </View>
        {trackInsurance ? (
          <DatePickerField
            label="Insurance Renewal Date"
            value={insuranceDueDate}
            onChange={onChangeInsuranceDueDate}
            quickOptions={[
              { label: '+6 Months', days: 180 },
              { label: '+1 Year', days: 365 },
            ]}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  firstLabel: { fontSize: 13, fontWeight: '600', marginBottom: 6, marginTop: 2 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 6, marginTop: 12 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
  },
  typeRow: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  typeChip: {
    flex: 1,
    minHeight: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  typeChipText: { fontSize: 13, fontWeight: '700' },
  groupCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginTop: 16,
  },
  cardTopHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
  },
  dictateTogglePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  dictateToggleText: { fontSize: 12, fontWeight: '700' },
  emptyStageHint: { fontSize: 12, lineHeight: 17, marginBottom: 10 },
  docDivider: { height: 1, marginTop: 12 },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  sectionHint: { fontSize: 12, fontWeight: '600', marginTop: 1 },
  dictateCard: { borderRadius: 12, padding: 11, borderWidth: 1, marginBottom: 12 },
  dictateInput: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    minHeight: 54,
    textAlignVertical: 'top',
  },
  dictateActions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  micBtn: {
    flex: 1,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
  },
  micBtnText: { fontSize: 13, fontWeight: '700' },
  buildBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  buildBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  stageCard: { borderRadius: 14, padding: 12, borderWidth: 1, marginBottom: 10 },
  stageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  stageIdx: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4 },
  stageTopPills: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  smallPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  smallPillText: { fontSize: 11, fontWeight: '700' },
  stageTitleInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  dualRow: { flexDirection: 'row', gap: 6 },
  miniLabel: { fontSize: 11, fontWeight: '600', marginBottom: 3 },
  miniInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 13,
    textAlign: 'center',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  timePresetChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  timePresetText: { fontSize: 11, fontWeight: '700' },
  addStagesRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  addStageBtn: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: 12,
    overflow: 'hidden',
  },
  addStageText: { fontSize: 13, fontWeight: '700' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  switchLabel: { fontSize: 13, fontWeight: '600' },
});
