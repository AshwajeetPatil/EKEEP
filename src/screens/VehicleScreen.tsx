// src/screens/VehicleScreen.tsx
import React, { memo, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Bike, Car, Check, ShieldCheck, Wind, Wrench, X } from 'lucide-react-native';
import { EKeepItem, VehicleItem } from '../types';
import { CATEGORY_META, HIT_SLOP } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import { formatHumanDate, getRelativeTimeStatus, getTodayDateString } from '../utils/dateUtils';
import {
  formatStageRuleSummary,
  getNextPendingStage,
  getStageDueDate,
  getStageWindowStartDate,
} from '../utils/vehicleUtils';
import { TapPressable } from '../components/TapPressable';

interface VehicleScreenProps {
  items: EKeepItem[];
  onCompleteStage: (id: string, odometerKm?: number, note?: string) => Promise<void>;
  onAirChecked: (id: string) => Promise<void>;
  onUpdateOdometer?: (id: string, odometerKm: number) => Promise<void>;
  onSelectItem: (item: EKeepItem) => void;
  onToast?: (msg: string, onUndo?: () => Promise<void> | void) => void;
}

function daysBetweenIso(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number);
  const [y2, m2, d2] = toIso.split('-').map(Number);
  if (!y1 || !y2) return 0;
  const t1 = new Date(y1, m1 - 1, d1, 12, 0, 0).getTime();
  const t2 = new Date(y2, m2 - 1, d2, 12, 0, 0).getTime();
  return Math.max(0, Math.round((t2 - t1) / (1000 * 60 * 60 * 24)));
}

function getVehicleIcon(type: VehicleItem['vehicleType'], color: string) {
  if (type === 'car') return <Car size={20} color={color} />;
  if (type === 'bike' || type === 'scooter') return <Bike size={20} color={color} />;
  return <Wrench size={20} color={color} />;
}

function VehicleServiceSheet({
  vehicle,
  onClose,
  onConfirm,
}: {
  vehicle: VehicleItem;
  onClose: () => void;
  onConfirm: (vehicle: VehicleItem, km?: number, note?: string) => Promise<void>;
}) {
  const { colors } = useTheme();
  const [odoDraft, setOdoDraft] = useState(
    typeof vehicle.odometerKm === 'number' ? String(vehicle.odometerKm) : ''
  );
  const [noteDraft, setNoteDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const pendingStage = getNextPendingStage(vehicle);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    const km = odoDraft.trim() ? parseInt(odoDraft.trim(), 10) || undefined : undefined;
    const note = noteDraft.trim() || undefined;
    try {
      await onConfirm(vehicle, km, note);
      onClose();
    } catch (err: any) {
      setSaving(false);
      Alert.alert('Save Failed', err?.message || 'Could not log vehicle service.');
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
              <Text style={[styles.sheetTitle, { color: colors.textPrimary }]}>
                Log Service Done
              </Text>
              <Text style={[styles.sheetSub, { color: colors.textMuted }]}>
                {vehicle.title}
                {pendingStage ? ` · ${pendingStage.label}` : ''}
              </Text>
            </View>
            <TapPressable
              hitSlop={HIT_SLOP}
              onPress={onClose}
              accessibilityLabel="Close service log sheet"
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
            OPTIONAL SERVICE DETAILS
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
            keyboardType="numeric"
            placeholder="Odometer reading km (optional)"
            placeholderTextColor={colors.textMuted}
            value={odoDraft}
            onChangeText={setOdoDraft}
          />
          <TextInput
            style={[
              styles.sheetInput,
              {
                backgroundColor: colors.bg,
                borderColor: colors.border,
                color: colors.textPrimary,
              },
            ]}
            placeholder="Job card no., ₹ cost, or parts changed (optional)"
            placeholderTextColor={colors.textMuted}
            value={noteDraft}
            onChangeText={setNoteDraft}
          />
        </Pressable>
      </KeyboardAvoidingView>
    </Pressable>
  );
}

function VehicleOdoSheet({
  vehicle,
  onClose,
  onSave,
}: {
  vehicle: VehicleItem;
  onClose: () => void;
  onSave: (vehicle: VehicleItem, km: number) => Promise<void>;
}) {
  const { colors } = useTheme();
  const [kmDraft, setKmDraft] = useState(
    typeof vehicle.odometerKm === 'number' ? String(vehicle.odometerKm) : ''
  );
  const [saving, setSaving] = useState(false);

  const handleApply = async () => {
    if (saving) return;
    const parsed = parseInt(kmDraft.trim(), 10);
    if (isNaN(parsed) || parsed < 0) return;
    setSaving(true);
    try {
      await onSave(vehicle, parsed);
      onClose();
    } catch (err: any) {
      setSaving(false);
      Alert.alert('Save Failed', err?.message || 'Could not update odometer.');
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
              <Text style={[styles.sheetTitle, { color: colors.textPrimary }]}>
                Update Odometer
              </Text>
              <Text style={[styles.sheetSub, { color: colors.textMuted }]}>
                {vehicle.title}
              </Text>
            </View>
            <TapPressable
              hitSlop={HIT_SLOP}
              onPress={onClose}
              accessibilityLabel="Close odometer update sheet"
            >
              <X size={20} color={colors.textSecondary} />
            </TapPressable>
          </View>

          <TextInput
            style={[
              styles.sheetInput,
              {
                backgroundColor: colors.bg,
                borderColor: colors.border,
                color: colors.textPrimary,
              },
            ]}
            keyboardType="numeric"
            placeholder="Current odometer reading (km)"
            placeholderTextColor={colors.textMuted}
            value={kmDraft}
            onChangeText={setKmDraft}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={handleApply}
          />

          <TapPressable
            style={[styles.primarySaveBtn, { backgroundColor: colors.primaryAccent, marginBottom: 0 }]}
            onPress={handleApply}
          >
            <Check size={16} color="#FFFFFF" />
            <Text style={styles.primarySaveText}>Save Reading</Text>
          </TapPressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Pressable>
  );
}

export const VehicleScreen = memo(function VehicleScreen({
  items,
  onCompleteStage,
  onAirChecked,
  onUpdateOdometer,
  onSelectItem,
  onToast,
}: VehicleScreenProps) {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';
  const today = getTodayDateString();

  const vehicles = useMemo(
    () => items.filter((i): i is VehicleItem => i.category === 'vehicle'),
    [items]
  );

  const [completingVehicle, setCompletingVehicle] = useState<VehicleItem | null>(null);
  const [updatingOdoVehicle, setUpdatingOdoVehicle] = useState<VehicleItem | null>(null);

  const meta = CATEGORY_META.vehicle;
  const iconBg = isDark ? meta.darkBgColor : meta.bgColor;

  const handleConfirmComplete = async (target: VehicleItem, km?: number, note?: string) => {
    await onCompleteStage(target.id, km, note);
    onToast?.(`${target.title} service logged ✓`);
  };

  const handleSaveOdo = async (target: VehicleItem, km: number) => {
    if (!onUpdateOdometer) return;
    await onUpdateOdometer(target.id, km);
    onToast?.(`${target.title}: ${km.toLocaleString()} km saved ✓`);
  };

  return (
    <View>
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Your garage</Text>
          <Text style={[styles.sectionTag, { color: colors.textMuted }]}>
            {vehicles.length} {vehicles.length === 1 ? 'VEHICLE' : 'VEHICLES'}
          </Text>
        </View>

        {vehicles.length === 0 ? (
          <View
            style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Bike size={22} color={meta.color} style={{ marginBottom: 8 }} />
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
              No vehicles added yet
            </Text>
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              Tap + to log your scooter, bike, or car service booklet (or tap Mic to dictate it),
              along with tyre air checks, PUC &amp; insurance.
            </Text>
          </View>
        ) : (
          vehicles.map((v) => {
            const nextStage = getNextPendingStage(v);
            const stageDueDate = nextStage
              ? getStageDueDate(v.purchaseDate, v.lastServiceDate, nextStage)
              : null;
            const stageWinStart = nextStage
              ? getStageWindowStartDate(v.purchaseDate, v.lastServiceDate, nextStage)
              : null;
            const stageStatus = stageDueDate ? getRelativeTimeStatus(stageDueDate) : null;
            const windowOpen =
              Boolean(stageWinStart && stageWinStart <= today) &&
              Boolean(stageStatus && !stageStatus.isOverdue);

            const airStatus = v.airCheckNextDate
              ? getRelativeTimeStatus(v.airCheckNextDate)
              : null;
            const pucStatus = v.pucDueDate ? getRelativeTimeStatus(v.pucDueDate) : null;
            const insStatus = v.insuranceDueDate
              ? getRelativeTimeStatus(v.insuranceDueDate)
              : null;

            return (
              <View
                key={v.id}
                style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                {/* Header */}
                <View style={styles.cardHeaderRow}>
                  <TapPressable
                    disableRipple
                    onPress={() => onSelectItem(v)}
                    accessibilityLabel={`Open ${v.title} service booklet details`}
                    style={[styles.iconBox, { backgroundColor: iconBg }]}
                  >
                    {getVehicleIcon(v.vehicleType, meta.color)}
                  </TapPressable>
                  <View style={{ flex: 1 }}>
                    <View style={styles.vehicleTopRow}>
                      <TapPressable
                        disableRipple
                        style={{ flex: 1 }}
                        onPress={() => onSelectItem(v)}
                        accessibilityLabel={`Open ${v.title} service booklet details`}
                      >
                        <Text
                          style={[styles.vehicleName, { color: colors.textPrimary }]}
                          numberOfLines={1}
                        >
                          {v.title}
                        </Text>
                      </TapPressable>
                      {onUpdateOdometer ? (
                        <TapPressable
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          accessibilityLabel={`Update odometer reading for ${v.title}`}
                          style={[
                            styles.odoBadge,
                            {
                              backgroundColor:
                                typeof v.odometerKm === 'number'
                                  ? colors.surfaceMuted
                                  : colors.primaryAccentLight,
                            },
                          ]}
                          onPress={() => setUpdatingOdoVehicle(v)}
                        >
                          <Text
                            style={[
                              styles.odoText,
                              {
                                color:
                                  typeof v.odometerKm === 'number'
                                    ? colors.textSecondary
                                    : colors.primaryAccent,
                              },
                            ]}
                          >
                            {typeof v.odometerKm === 'number'
                              ? `${v.odometerKm.toLocaleString()} km`
                              : '+ Log km'}
                          </Text>
                        </TapPressable>
                      ) : typeof v.odometerKm === 'number' ? (
                        <View style={[styles.odoBadge, { backgroundColor: colors.surfaceMuted }]}>
                          <Text style={[styles.odoText, { color: colors.textSecondary }]}>
                            {v.odometerKm.toLocaleString()} km
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <TapPressable disableRipple onPress={() => onSelectItem(v)}>
                      <Text
                        style={[styles.vehicleMeta, { color: colors.textMuted }]}
                        numberOfLines={1}
                      >
                        {v.vehicleType.charAt(0).toUpperCase() + v.vehicleType.slice(1)} · Purchased{' '}
                        {formatHumanDate(v.purchaseDate)}
                      </Text>
                    </TapPressable>
                  </View>
                </View>

                {/* Next Service Stage */}
                {nextStage && stageDueDate && stageStatus ? (
                  <View
                    style={[
                      styles.stageBox,
                      {
                        backgroundColor: colors.bg,
                        borderColor: stageStatus.isOverdue
                          ? colors.danger
                          : windowOpen
                          ? colors.warning
                          : colors.border,
                      },
                    ]}
                  >
                    <View style={styles.stageBoxTop}>
                      <View
                        style={[
                          styles.stageTypePill,
                          { backgroundColor: nextStage.isFree ? colors.successBg : iconBg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.stageTypeText,
                            { color: nextStage.isFree ? colors.success : meta.color },
                          ]}
                        >
                          {nextStage.isFree ? 'FREE SERVICE' : 'PAID SERVICE'}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.stageStatusText,
                          {
                            color: stageStatus.isOverdue
                              ? colors.danger
                              : windowOpen
                              ? colors.warning
                              : colors.textSecondary,
                          },
                        ]}
                      >
                        {windowOpen ? 'Window open' : stageStatus.label}
                      </Text>
                    </View>

                    <Text style={[styles.stageTitle, { color: colors.textPrimary }]}>
                      {nextStage.label}
                    </Text>
                    <Text style={[styles.stageRule, { color: colors.textSecondary }]}>
                      {formatStageRuleSummary(nextStage)} · Due by {formatHumanDate(stageDueDate)}
                    </Text>

                    {/* Dual Trigger Progress Bars: Days + Km (whichever comes first) */}
                    {(() => {
                      const anchor = nextStage.fromPurchaseDate
                        ? v.purchaseDate
                        : v.lastServiceDate || v.purchaseDate;
                      const elapsedDays = daysBetweenIso(anchor, today);
                      const maxDays = Math.max(1, nextStage.maxDays || 90);
                      const dayPct = stageStatus.isOverdue
                        ? 100
                        : Math.min(100, Math.max(8, Math.round((elapsedDays / maxDays) * 100)));
                      const dayBarColor = stageStatus.isOverdue
                        ? colors.danger
                        : windowOpen || dayPct >= 75
                        ? colors.warning
                        : colors.success;

                      const hasKm = Boolean(nextStage.maxKm && typeof v.odometerKm === 'number');
                      const kmMax = nextStage.maxKm || 1;
                      const currentKm = typeof v.odometerKm === 'number' ? v.odometerKm : 0;
                      const kmPct = Math.min(100, Math.max(8, Math.round((currentKm / kmMax) * 100)));
                      const kmInWin = Boolean(nextStage.minKm && currentKm >= nextStage.minKm);
                      const kmBarColor =
                        currentKm >= kmMax
                          ? colors.danger
                          : kmInWin || kmPct >= 75
                          ? colors.warning
                          : colors.success;

                      return (
                        <View style={styles.dualBarsWrap}>
                          <View style={styles.dualBarRow}>
                            <View style={styles.dualBarLabels}>
                              <Text style={[styles.dualBarTitle, { color: colors.textMuted }]}>
                                Time elapsed
                              </Text>
                              <Text style={[styles.dualBarVal, { color: dayBarColor }]}>
                                {elapsedDays} / {maxDays}d
                              </Text>
                            </View>
                            <View style={[styles.dualTrack, { backgroundColor: colors.surfaceMuted }]}>
                              <View
                                style={[
                                  styles.dualFill,
                                  { width: `${dayPct}%`, backgroundColor: dayBarColor },
                                ]}
                              />
                            </View>
                          </View>

                          {hasKm ? (
                            <View style={styles.dualBarRow}>
                              <View style={styles.dualBarLabels}>
                                <Text style={[styles.dualBarTitle, { color: colors.textMuted }]}>
                                  Odometer
                                </Text>
                                <Text style={[styles.dualBarVal, { color: kmBarColor }]}>
                                  {currentKm.toLocaleString()} / {kmMax.toLocaleString()} km
                                </Text>
                              </View>
                              <View style={[styles.dualTrack, { backgroundColor: colors.surfaceMuted }]}>
                                <View
                                  style={[
                                    styles.dualFill,
                                    { width: `${kmPct}%`, backgroundColor: kmBarColor },
                                  ]}
                                />
                              </View>
                            </View>
                          ) : null}
                        </View>
                      );
                    })()}

                    {/* Mini progress strip */}
                    {v.serviceStages.length > 1 ? (
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.progressChipsRow}
                      >
                        {v.serviceStages.map((stg, idx) => {
                          const done = Boolean(stg.completedDate);
                          const isNext = stg.id === nextStage.id;
                          return (
                            <View
                              key={stg.id}
                              style={[
                                styles.progressChip,
                                {
                                  backgroundColor: done
                                    ? colors.successBg
                                    : isNext
                                    ? colors.primaryAccentLight
                                    : colors.surface,
                                  borderColor: isNext ? colors.primaryAccent : colors.border,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.progressChipText,
                                  {
                                    color: done
                                      ? colors.success
                                      : isNext
                                      ? colors.primaryAccent
                                      : colors.textMuted,
                                  },
                                ]}
                              >
                                {done ? '✓ ' : `${idx + 1}. `}
                                {stg.label.replace(/\s*Service$/i, '')}
                              </Text>
                            </View>
                          );
                        })}
                      </ScrollView>
                    ) : null}

                    <TapPressable
                      style={[styles.completeStageBtn, { backgroundColor: colors.primaryAccent }]}
                      onPress={() => setCompletingVehicle(v)}
                    >
                      <Check size={15} color="#FFFFFF" />
                      <Text style={styles.completeStageText}>Mark Service Done</Text>
                    </TapPressable>
                  </View>
                ) : v.serviceStages.length > 0 ? (
                  <View style={[styles.allDoneBanner, { backgroundColor: colors.successBg }]}>
                    <Check size={15} color={colors.success} />
                    <Text style={[styles.allDoneText, { color: colors.success }]}>
                      All {v.serviceStages.length} scheduled booklet services completed
                    </Text>
                  </View>
                ) : null}

                {/* Built-in Tyre Air Check / PUC / Insurance */}
                {(v.airCheckNextDate || v.pucDueDate || v.insuranceDueDate) && (
                  <View style={[styles.checksCol, { borderTopColor: colors.surfaceMuted }]}>
                    {v.airCheckNextDate && airStatus ? (
                      <View style={styles.checkRow}>
                        <Wind size={15} color={airStatus.isOverdue ? colors.danger : meta.color} />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.checkTitle, { color: colors.textPrimary }]}>
                            Tyre Air Check · every {v.airCheckCycleDays || 14}d
                          </Text>
                          <Text
                            style={[
                              styles.checkSub,
                              { color: airStatus.isOverdue ? colors.danger : colors.textMuted },
                            ]}
                          >
                            {airStatus.label} ({formatHumanDate(v.airCheckNextDate, false)})
                          </Text>
                        </View>
                        <TapPressable
                          style={[styles.checkPillBtn, { backgroundColor: colors.primaryAccentLight }]}
                          onPress={async () => {
                            try {
                              await onAirChecked(v.id);
                              onToast?.(`${v.title}: Tyre air checked ✓`);
                            } catch (err: any) {
                              Alert.alert(
                                'Update Failed',
                                err?.message || 'Could not update tyre air check.'
                              );
                            }
                          }}
                        >
                          <Text style={[styles.checkPillText, { color: colors.primaryAccent }]}>
                            Checked ✓
                          </Text>
                        </TapPressable>
                      </View>
                    ) : null}

                    {v.pucDueDate && pucStatus ? (
                      <View style={styles.checkRow}>
                        <ShieldCheck
                          size={15}
                          color={
                            pucStatus.isOverdue || pucStatus.daysRemaining <= 14
                              ? colors.warning
                              : colors.success
                          }
                        />
                        <Text style={[styles.docLine, { color: colors.textSecondary }]}>
                          PUC valid till {formatHumanDate(v.pucDueDate)} ({pucStatus.label})
                        </Text>
                      </View>
                    ) : null}

                    {v.insuranceDueDate && insStatus ? (
                      <View style={styles.checkRow}>
                        <ShieldCheck
                          size={15}
                          color={
                            insStatus.isOverdue || insStatus.daysRemaining <= 30
                              ? colors.warning
                              : colors.success
                          }
                        />
                        <Text style={[styles.docLine, { color: colors.textSecondary }]}>
                          Insurance renews {formatHumanDate(v.insuranceDueDate)} ({insStatus.label})
                        </Text>
                      </View>
                    ) : null}
                  </View>
                )}

                <View style={styles.footerRow}>
                  <TapPressable
                    disableRipple
                    hitSlop={HIT_SLOP}
                    onPress={() => onSelectItem(v)}
                  >
                    <Text style={[styles.detailsLink, { color: colors.primaryAccent }]}>
                      Full Book &amp; History →
                    </Text>
                  </TapPressable>
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* Optional Compact Service Completion Sheet */}
      <Modal
        visible={Boolean(completingVehicle)}
        transparent
        animationType="fade"
        onRequestClose={() => setCompletingVehicle(null)}
      >
        {completingVehicle ? (
          <VehicleServiceSheet
            key={completingVehicle.id}
            vehicle={completingVehicle}
            onClose={() => setCompletingVehicle(null)}
            onConfirm={handleConfirmComplete}
          />
        ) : null}
      </Modal>

      {/* Quick Odometer Update Sheet */}
      <Modal
        visible={Boolean(updatingOdoVehicle)}
        transparent
        animationType="fade"
        onRequestClose={() => setUpdatingOdoVehicle(null)}
      >
        {updatingOdoVehicle ? (
          <VehicleOdoSheet
            key={updatingOdoVehicle.id}
            vehicle={updatingOdoVehicle}
            onClose={() => setUpdatingOdoVehicle(null)}
            onSave={handleSaveOdo}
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
  emptyCard: { borderRadius: 18, padding: 24, alignItems: 'center', borderWidth: 1 },
  emptyTitle: { fontSize: 15, fontWeight: '700', marginBottom: 4 },
  emptyText: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  card: { borderRadius: 20, padding: 16, marginBottom: 14, borderWidth: 1 },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  vehicleTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 2,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vehicleName: { fontSize: 16, fontWeight: '800' },
  vehicleMeta: { fontSize: 12 },
  odoBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  odoText: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  stageBox: { borderRadius: 14, padding: 13, borderWidth: 1 },
  stageBoxTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  stageTypePill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  stageTypeText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4 },
  stageStatusText: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  stageTitle: { fontSize: 16, fontWeight: '800', marginBottom: 2 },
  stageRule: { fontSize: 12, marginBottom: 10, fontVariant: ['tabular-nums'] },
  dualBarsWrap: { gap: 8, marginBottom: 12 },
  dualBarRow: { gap: 4 },
  dualBarLabels: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dualBarTitle: { fontSize: 11, fontWeight: '600' },
  dualBarVal: { fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums'] },
  dualTrack: { height: 4, borderRadius: 4, overflow: 'hidden' },
  dualFill: { height: '100%', borderRadius: 4 },
  progressChipsRow: { gap: 6, marginBottom: 10 },
  progressChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  progressChipText: { fontSize: 11, fontWeight: '700' },
  completeStageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    borderRadius: 12,
    overflow: 'hidden',
  },
  completeStageText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  allDoneBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  allDoneText: { fontSize: 12, fontWeight: '700' },
  checksCol: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, gap: 10 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  checkTitle: { fontSize: 13, fontWeight: '700' },
  checkSub: { fontSize: 12, marginTop: 1, fontVariant: ['tabular-nums'] },
  checkPillBtn: {
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  checkPillText: { fontSize: 12, fontWeight: '700' },
  docLine: { flex: 1, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 12,
  },
  detailsLink: { fontSize: 12, fontWeight: '700' },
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
    marginBottom: 10,
  },
});
