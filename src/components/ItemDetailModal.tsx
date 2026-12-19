// src/components/ItemDetailModal.tsx
import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle2, Pencil, RotateCw, ShieldCheck, Trash2, Truck, Wind, X } from 'lucide-react-native';
import { EKeepItem, StockState } from '../types';
import { CATEGORY_META, formatCurrency, getModalTopPadding, HIT_SLOP } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import { addDaysToDate, formatHumanDate, formatTo12Hour, getRelativeTimeStatus, getTodayDateString } from '../utils/dateUtils';
import { formatStageRuleSummary, getNextPendingStage, getStageDueDate } from '../utils/vehicleUtils';
import { TapPressable } from './TapPressable';

interface ItemDetailModalProps {
  item: EKeepItem | null;
  onClose: () => void;
  onEdit: (item: EKeepItem) => void;
  onComplete: (id: string) => void;
  onConvertTrial?: (id: string) => void;
  onSetStockState?: (id: string, stockState: StockState) => Promise<void>;
  onPantryBoughtFresh?: (id: string) => Promise<void>;
  onSwapLpgSpare?: (id: string) => Promise<void>;
  onBookLpgSpare?: (id: string) => Promise<void>;
  onDeliverLpgSpare?: (id: string) => Promise<void>;
  onCompleteVehicleStage?: (id: string) => Promise<void>;
  onMarkVehicleAirChecked?: (id: string) => Promise<void>;
  onRenewVehicleDoc?: (id: string, docType: 'puc' | 'insurance', nextDate: string) => Promise<void>;
  onDelete: (id: string) => void;
}

export function ItemDetailModal({
  item,
  onClose,
  onEdit,
  onComplete,
  onConvertTrial,
  onSetStockState,
  onPantryBoughtFresh,
  onSwapLpgSpare,
  onBookLpgSpare,
  onDeliverLpgSpare,
  onCompleteVehicleStage,
  onMarkVehicleAirChecked,
  onRenewVehicleDoc,
  onDelete,
}: ItemDetailModalProps) {
  const { colors, mode } = useTheme();
  const insets = useSafeAreaInsets();
  if (!item) return null;

  const meta = CATEGORY_META[item.category] || CATEGORY_META.general;
  const badgeBg = mode === 'dark' ? meta.darkBgColor : meta.bgColor;
  const status = getRelativeTimeStatus(
    item.targetDate,
    item.category === 'appointment' ? item.time : undefined
  );
  const isPantrySupply = item.category === 'pantry' && !item.isLpgCylinder;
  const isLpg = item.category === 'pantry' && Boolean(item.isLpgCylinder);
  const isRecurring =
    item.category === 'household' ||
    item.category === 'celebration' ||
    isLpg;

  const pantryStock: StockState = isPantrySupply
    ? item.stockState || (item.needsRestock ? 'restock' : 'fresh')
    : 'fresh';

  const topSubtitle = isPantrySupply
    ? `${
        pantryStock === 'restock'
          ? 'Out of Stock · On Shopping List'
          : pantryStock === 'low'
          ? 'Running Low · On Shopping List'
          : 'In Stock (Fresh)'
      }${item.trackExpiry ? ` · Best before ${formatHumanDate(item.targetDate)}` : ''}`
    : item.category === 'subscription' && item.noBillingDate
    ? 'No renewal / end date scheduled'
    : `${status.label} · ${formatHumanDate(item.targetDate)}`;

  return (
    <Modal visible={Boolean(item)} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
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
          <View style={[styles.badge, { backgroundColor: badgeBg }]}>
            <Text style={[styles.badgeText, { color: meta.color }]}>{meta.label}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <TapPressable
              onPress={() => {
                onClose();
                onEdit(item);
              }}
              hitSlop={HIT_SLOP}
              accessibilityLabel={`Edit ${item.title}`}
              style={[styles.editPill, { backgroundColor: colors.primaryAccentLight }]}
            >
              <Pencil size={14} color={colors.primaryAccent} />
              <Text style={[styles.editPillText, { color: colors.primaryAccent }]}>Edit</Text>
            </TapPressable>
            <TapPressable
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={HIT_SLOP}
              accessibilityLabel="Close details"
            >
              <X size={22} color={colors.textSecondary} />
            </TapPressable>
          </View>
        </View>

        <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>{item.title}</Text>
          <Text
            style={[
              styles.statusLine,
              { color: colors.primaryAccent },
              status.isOverdue && !isPantrySupply && { color: colors.danger },
            ]}
          >
            {topSubtitle}
          </Text>

          <View style={[styles.infoCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {item.category === 'household' && (
              <>
                {item.householdGroup ? (
                  <DetailRow label="Area / Group" value={item.householdGroup} />
                ) : null}
                <DetailRow
                  label="Repeat Cycle"
                  value={
                    item.windowMaxDays && item.windowMaxDays > item.cycleDays
                      ? `Every ${item.cycleDays}–${item.windowMaxDays} days (Window)`
                      : `Every ${item.cycleDays} days`
                  }
                />
                <DetailRow
                  label="Last Serviced"
                  value={
                    item.lastServicedDate ? formatHumanDate(item.lastServicedDate) : 'Not recorded'
                  }
                />
                <View style={styles.detailRow}>
                  <Text style={[styles.detailLabel, { color: colors.textMuted }]}>
                    Service History
                  </Text>
                  {item.serviceHistory.length > 0 ? (
                    item.serviceHistory.slice(0, 8).map((entry, idx) => (
                      <Text
                        key={idx}
                        style={[styles.historyBullet, { color: colors.textPrimary }]}
                      >
                        • {entry}
                      </Text>
                    ))
                  ) : (
                    <Text style={[styles.detailValue, { color: colors.textMuted }]}>
                      No past services logged
                    </Text>
                  )}
                </View>
              </>
            )}

            {item.category === 'vehicle' && (
              <>
                <DetailRow
                  label="Vehicle"
                  value={`${item.vehicleType.charAt(0).toUpperCase() + item.vehicleType.slice(1)} · Purchased ${formatHumanDate(item.purchaseDate)}`}
                />
                {typeof item.odometerKm === 'number' ? (
                  <DetailRow label="Last Odometer" value={`${item.odometerKm.toLocaleString()} km`} />
                ) : null}
                {item.serviceStages.length > 0 ? (
                  <View style={styles.detailRow}>
                    <Text style={[styles.detailLabel, { color: colors.textMuted }]}>
                      Service Booklet ({item.serviceStages.filter((s) => s.completedDate).length}/
                      {item.serviceStages.length} done)
                    </Text>
                    {item.serviceStages.map((stg) => {
                      const due = getStageDueDate(item.purchaseDate, item.lastServiceDate, stg);
                      return (
                        <Text
                          key={stg.id}
                          style={[
                            styles.historyBullet,
                            { color: stg.completedDate ? colors.success : colors.textPrimary },
                          ]}
                        >
                          {stg.completedDate
                            ? `✓ ${stg.label} (${formatHumanDate(stg.completedDate)}${
                                typeof stg.completedKm === 'number' ? `, ${stg.completedKm} km` : ''
                              })`
                            : `• ${stg.label}: ${formatStageRuleSummary(stg)} · by ${formatHumanDate(due)}`}
                        </Text>
                      );
                    })}
                  </View>
                ) : null}
                {item.airCheckNextDate ? (
                  <DetailRow
                    label="Tyre Air Check"
                    value={`Every ${item.airCheckCycleDays || 14}d · Due ${formatHumanDate(item.airCheckNextDate)}`}
                  />
                ) : null}
                {item.pucDueDate ? (
                  <DetailRow label="PUC Expiry" value={formatHumanDate(item.pucDueDate)} />
                ) : null}
                {item.insuranceDueDate ? (
                  <DetailRow
                    label="Insurance Renewal"
                    value={formatHumanDate(item.insuranceDueDate)}
                  />
                ) : null}
                {item.serviceHistory.length > 0 ? (
                  <View style={styles.detailRow}>
                    <Text style={[styles.detailLabel, { color: colors.textMuted }]}>
                      Service History
                    </Text>
                    {item.serviceHistory.slice(0, 8).map((entry, idx) => (
                      <Text
                        key={idx}
                        style={[styles.historyBullet, { color: colors.textPrimary }]}
                      >
                        • {entry}
                      </Text>
                    ))}
                  </View>
                ) : null}
              </>
            )}

            {item.category === 'pantry' && (
              <>
                <DetailRow
                  label="Item Type"
                  value={item.isLpgCylinder ? 'LPG Gas Cylinder' : 'Pantry Supply'}
                />
                {item.quantity ? <DetailRow label="Quantity" value={item.quantity} /> : null}
                {!item.isLpgCylinder && item.pantryGroup ? (
                  <DetailRow label="Group" value={item.pantryGroup} />
                ) : null}
                {item.isLpgCylinder && (
                  <>
                    <DetailRow
                      label="Connected Date"
                      value={item.installedDate ? formatHumanDate(item.installedDate) : '—'}
                    />
                    <DetailRow
                      label="Expected Burn"
                      value={`${item.expectedBurnDays || 45} days`}
                    />
                    <DetailRow
                      label="Cylinder Setup"
                      value={item.cylinderCount === 1 ? '1 Cylinder' : '2 Cylinders (Active + Spare)'}
                    />
                    {item.cylinderCount !== 1 ? (
                      <DetailRow
                        label="Spare Status"
                        value={
                          item.spareState === 'empty'
                            ? 'Empty (Needs Booking)'
                            : item.spareState === 'booked'
                            ? `Booked${
                                item.spareBookedDate
                                  ? ` (${formatHumanDate(item.spareBookedDate)})`
                                  : ''
                              }`
                            : 'Full (Ready)'
                        }
                      />
                    ) : null}
                  </>
                )}
              </>
            )}

            {item.category === 'subscription' && (
              <>
                <DetailRow
                  label="Plan Type"
                  value={
                    item.isTrial
                      ? 'Free Trial'
                      : item.autoRenew === false
                      ? 'Promo / One-Time Pass (No Auto-Renew)'
                      : 'Recurring'
                  }
                />
                <DetailRow
                  label="Cost"
                  value={
                    item.cost > 0
                      ? formatCurrency(item.cost, item.currency)
                      : item.autoRenew === false
                      ? 'Free / Coins / Offer'
                      : 'Free'
                  }
                />
                {item.noBillingDate ? (
                  <DetailRow label="Renewal Date" value="None (No billing date)" />
                ) : !item.isTrial && item.autoRenew !== false ? (
                  <DetailRow
                    label="Billing Cycle"
                    value={
                      item.billingCycle === 'yearly'
                        ? 'Yearly'
                        : item.billingCycle === 'quarterly'
                        ? 'Quarterly'
                        : 'Monthly'
                    }
                  />
                ) : null}
                {item.paymentMethod ? (
                  <DetailRow label="Payment Method" value={item.paymentMethod} />
                ) : null}
              </>
            )}

            {item.category === 'general' && (
              <DetailRow
                label="Category"
                value="General (Tap Edit above to move to a category)"
              />
            )}

            {item.category === 'celebration' && (
              <>
                <DetailRow
                  label="Type"
                  value={item.celebrationType === 'anniversary' ? 'Anniversary' : 'Birthday'}
                />
                {item.originalYear ? (
                  <DetailRow label="Original Year" value={String(item.originalYear)} />
                ) : null}
              </>
            )}

            {item.category === 'appointment' && (
              <>
                <DetailRow label="Time" value={formatTo12Hour(item.time)} />
                <DetailRow label="Location" value={item.location || 'Not specified'} />
              </>
            )}

            {item.notes ? <DetailRow label="Notes" value={item.notes} /> : null}
          </View>

          <View style={styles.actionsCol}>
            {isPantrySupply ? (
              <>
                {onSetStockState ? (
                  <View style={styles.stockPickRow}>
                    {(
                      [
                        { key: 'fresh', label: 'Fresh', bg: colors.successBg, fg: colors.success },
                        { key: 'low', label: 'Running Low', bg: colors.warningBg, fg: colors.warning },
                        { key: 'restock', label: 'Out', bg: colors.dangerBg, fg: colors.danger },
                      ] as { key: StockState; label: string; bg: string; fg: string }[]
                    ).map((opt) => {
                      const active = pantryStock === opt.key;
                      return (
                        <TouchableOpacity
                          key={opt.key}
                          style={[
                            styles.stockBtn,
                            {
                              backgroundColor: active ? opt.bg : colors.surface,
                              borderColor: active ? opt.fg : colors.border,
                            },
                          ]}
                          onPress={async () => {
                            await onSetStockState(item.id, opt.key);
                            onClose();
                          }}
                        >
                          <Text style={[styles.stockBtnText, { color: active ? opt.fg : colors.textSecondary }]}>
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : null}

                {onPantryBoughtFresh ? (
                  <TouchableOpacity
                    style={[styles.completeBtn, { backgroundColor: colors.primaryAccent }]}
                    onPress={async () => {
                      await onPantryBoughtFresh(item.id);
                      onClose();
                    }}
                  >
                    <CheckCircle2 size={18} color="#FFFFFF" />
                    <Text style={styles.completeBtnText}>Bought Fresh (Restocked)</Text>
                  </TouchableOpacity>
                ) : null}
              </>
            ) : isLpg ? (
              <>
                {item.cylinderCount !== 1 && item.spareState === 'empty' && onBookLpgSpare ? (
                  <TouchableOpacity
                    style={[styles.completeBtn, { backgroundColor: colors.danger }]}
                    onPress={async () => {
                      await onBookLpgSpare(item.id);
                      onClose();
                    }}
                  >
                    <Text style={styles.completeBtnText}>Mark Spare Booked</Text>
                  </TouchableOpacity>
                ) : null}

                {item.cylinderCount !== 1 && item.spareState === 'booked' && onDeliverLpgSpare ? (
                  <TouchableOpacity
                    style={[styles.completeBtn, { backgroundColor: colors.success }]}
                    onPress={async () => {
                      await onDeliverLpgSpare(item.id);
                      onClose();
                    }}
                  >
                    <Truck size={18} color="#FFFFFF" />
                    <Text style={styles.completeBtnText}>Spare Delivered ✓</Text>
                  </TouchableOpacity>
                ) : null}

                <TouchableOpacity
                  style={[styles.completeBtn, { backgroundColor: colors.primaryAccent }]}
                  onPress={async () => {
                    if (item.cylinderCount !== 1 && item.spareState === 'full' && onSwapLpgSpare) {
                      await onSwapLpgSpare(item.id);
                    } else {
                      onComplete(item.id);
                    }
                    onClose();
                  }}
                >
                  <RotateCw size={18} color="#FFFFFF" />
                  <Text style={styles.completeBtnText}>
                    {item.cylinderCount !== 1 && item.spareState === 'full'
                      ? 'Active Empty · Swap Spare'
                      : 'Log Refill'}
                  </Text>
                </TouchableOpacity>
              </>
            ) : item.category === 'vehicle' ? (
              <>
                {getNextPendingStage(item) && onCompleteVehicleStage ? (
                  <TouchableOpacity
                    style={[styles.completeBtn, { backgroundColor: colors.primaryAccent }]}
                    onPress={async () => {
                      await onCompleteVehicleStage(item.id);
                      onClose();
                    }}
                  >
                    <CheckCircle2 size={18} color="#FFFFFF" />
                    <Text style={styles.completeBtnText}>
                      Complete {getNextPendingStage(item)?.label}
                    </Text>
                  </TouchableOpacity>
                ) : null}

                {item.airCheckNextDate && onMarkVehicleAirChecked ? (
                  <TouchableOpacity
                    style={[styles.convertBtn, { backgroundColor: colors.primaryAccentLight }]}
                    onPress={async () => {
                      await onMarkVehicleAirChecked(item.id);
                      onClose();
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Wind size={16} color={colors.primaryAccent} />
                      <Text style={[styles.convertBtnText, { color: colors.primaryAccent }]}>
                        Tyre Air Checked ✓
                      </Text>
                    </View>
                  </TouchableOpacity>
                ) : null}

                {item.pucDueDate && onRenewVehicleDoc ? (
                  <TouchableOpacity
                    style={[styles.convertBtn, { backgroundColor: colors.successBg }]}
                    onPress={async () => {
                      await onRenewVehicleDoc(item.id, 'puc', addDaysToDate(getTodayDateString(), 180));
                      onClose();
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <ShieldCheck size={16} color={colors.success} />
                      <Text style={[styles.convertBtnText, { color: colors.success }]}>
                        PUC Renewed (+6 Months)
                      </Text>
                    </View>
                  </TouchableOpacity>
                ) : null}

                {item.insuranceDueDate && onRenewVehicleDoc ? (
                  <TouchableOpacity
                    style={[styles.convertBtn, { backgroundColor: colors.successBg }]}
                    onPress={async () => {
                      await onRenewVehicleDoc(
                        item.id,
                        'insurance',
                        addDaysToDate(getTodayDateString(), 365)
                      );
                      onClose();
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <ShieldCheck size={16} color={colors.success} />
                      <Text style={[styles.convertBtnText, { color: colors.success }]}>
                        Insurance Renewed (+1 Year)
                      </Text>
                    </View>
                  </TouchableOpacity>
                ) : null}
              </>
            ) : (
              <>
                {item.category === 'subscription' && item.isTrial && onConvertTrial ? (
                  <TouchableOpacity
                    style={[styles.convertBtn, { backgroundColor: colors.primaryAccentLight }]}
                    onPress={() => {
                      onConvertTrial(item.id);
                      onClose();
                    }}
                  >
                    <Text style={[styles.convertBtnText, { color: colors.primaryAccent }]}>
                      Keep &amp; Convert to Recurring
                    </Text>
                  </TouchableOpacity>
                ) : null}

                <TouchableOpacity
                  style={[styles.completeBtn, { backgroundColor: colors.primaryAccent }]}
                  onPress={() => {
                    onComplete(item.id);
                    onClose();
                  }}
                >
                  {isRecurring ? (
                    <RotateCw size={18} color="#FFFFFF" />
                  ) : (
                    <CheckCircle2 size={18} color="#FFFFFF" />
                  )}
                  <Text style={styles.completeBtnText}>
                    {isRecurring ? 'Mark Done & Reset Cycle' : 'Mark Done'}
                  </Text>
                </TouchableOpacity>
              </>
            )}

            <TouchableOpacity
              style={[styles.deleteBtn, { backgroundColor: colors.dangerBg }]}
              onPress={() => {
                onDelete(item.id);
                onClose();
              }}
            >
              <Trash2 size={17} color={colors.danger} />
              <Text style={[styles.deleteBtnText, { color: colors.danger }]}>
                {item.category === 'pantry'
                  ? 'Remove from E-Pantry'
                  : item.category === 'vehicle'
                  ? 'Remove Vehicle'
                  : 'Remove from Timeline'}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.detailRow}>
      <Text style={[styles.detailLabel, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[styles.detailValue, { color: colors.textPrimary }]}>{value}</Text>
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
  badge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 12 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  editPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    overflow: 'hidden',
  },
  editPillText: { fontSize: 12, fontWeight: '700' },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -10,
  },
  body: { flex: 1 },
  bodyContent: { padding: 20 },
  title: { fontSize: 24, fontWeight: '800', marginBottom: 6 },
  statusLine: { fontSize: 14, fontWeight: '600', marginBottom: 20 },
  infoCard: {
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    gap: 14,
    marginBottom: 24,
  },
  detailRow: { gap: 4 },
  detailLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  detailValue: { fontSize: 15, fontWeight: '600' },
  historyBullet: { fontSize: 13, fontWeight: '600', lineHeight: 19, marginTop: 2 },
  actionsCol: { gap: 10 },
  stockPickRow: { flexDirection: 'row', gap: 8 },
  stockBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  stockBtnText: { fontSize: 13, fontWeight: '700' },
  convertBtn: {
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  convertBtnText: { fontSize: 15, fontWeight: '700' },
  completeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 15,
    borderRadius: 14,
  },
  completeBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
  },
  deleteBtnText: { fontSize: 14, fontWeight: '700' },
});
