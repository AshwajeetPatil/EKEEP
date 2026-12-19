// src/components/AddItemModal.tsx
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
import { ChevronDown, ChevronUp, Sparkles, X } from 'lucide-react-native';
import {
  BillingCycle,
  CurrencyCode,
  EKeepItem,
  HouseholdGroup,
  PantryGroup,
  PantryPreset,
  SpareCylinderState,
  VehicleServiceStage,
  VehicleType,
} from '../types';
import { getModalTopPadding, HIT_SLOP } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';
import { addDaysToDate, getNextAnnualDate, getTodayDateString } from '../utils/dateUtils';
import { parseQuickAddText } from '../utils/quickAddParser';
import { addPantryPreset, getLastCycleForPantryTitle, getPantryPresets } from '../db/repository';
import {
  APPOINTMENT_LOCATIONS,
  getDefaultDaysForPantryGroup,
  HOUSEHOLD_GROUPS,
  HOUSEHOLD_PRESETS,
  inferHouseholdGroup,
  PAYMENT_METHOD_CHIPS,
  SUBSCRIPTION_PRESETS,
} from '../utils/presets';
import { computeVehicleNextTargetDate } from '../utils/vehicleUtils';
import { DatePickerField } from './DatePickerField';
import { TimePickerField } from './TimePickerField';
import { InlineDropdown } from './InlineDropdown';
import { PantryItemPickerModal } from './PantryItemPickerModal';
import { TapPressable } from './TapPressable';
import { VehicleFormFields } from './VehicleFormFields';

export type AddFormCategory =
  | 'birthday'
  | 'celebration'
  | 'appointment'
  | 'pantry'
  | 'household'
  | 'vehicle'
  | 'subscription'
  | 'general';

interface AddItemModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: (item: EKeepItem) => Promise<void>;
  initialCategory?: AddFormCategory;
  lockCategory?: boolean;
  editingItem?: EKeepItem | null;
}

const FORM_CATEGORIES: { key: AddFormCategory; label: string; color: string }[] = [
  { key: 'appointment', label: 'Appointment', color: '#4F46E5' },
  { key: 'pantry', label: 'E-Pantry', color: '#D97706' },
  { key: 'household', label: 'Household', color: '#059669' },
  { key: 'vehicle', label: 'Vehicle', color: '#0284C7' },
  { key: 'subscription', label: 'Subscription', color: '#E14B5A' },
  { key: 'birthday', label: 'Birthday', color: '#7C3AED' },
  { key: 'celebration', label: 'Celebration', color: '#DB2777' },
  { key: 'general', label: 'General', color: '#64748B' },
];

const PANTRY_GROUPS: PantryGroup[] = [
  'Grains & Pulses',
  'Oils & Spices',
  'Dairy & Beverages',
  'Snacks & Packaged',
  'Other',
];

const QUANTITY_OPTIONS = [
  { label: '250 g', value: '250 g' },
  { label: '0.5 kg (Half kg)', value: '0.5 kg' },
  { label: '1 kg', value: '1 kg' },
  { label: '2 kg', value: '2 kg' },
  { label: '5 kg', value: '5 kg' },
  { label: '500 ml', value: '500 ml' },
  { label: '1 L', value: '1 L' },
  { label: '1 Pack', value: '1 Pack' },
];

const REMINDER_OPTIONS = [
  { label: 'On the due day only', value: '0' },
  { label: '1 day before', value: '1' },
  { label: '3 days before', value: '3' },
  { label: '5 days before', value: '5' },
  { label: '7 days before', value: '7' },
  { label: '14 days before', value: '14' },
  { label: 'Off (No notification)', value: 'off' },
];

function getDefaultReminderLead(cat: AddFormCategory, isTrialSub = false): string {
  if (cat === 'subscription') return isTrialSub ? '7' : '3';
  if (cat === 'household' || cat === 'vehicle' || cat === 'pantry') return '5';
  return '1';
}

function getInitialReminderLead(
  initialCategory: AddFormCategory,
  editingItem: EKeepItem | null
): string {
  if (editingItem && Array.isArray(editingItem.reminderOffsets)) {
    if (editingItem.reminderOffsets.length === 0) return 'off';
    if (typeof editingItem.reminderOffsets[0] === 'number') {
      return String(editingItem.reminderOffsets[0]);
    }
  }
  const startCat = getInitialFormCategory(initialCategory, editingItem);
  return getDefaultReminderLead(
    startCat,
    editingItem?.category === 'subscription' ? editingItem.isTrial : false
  );
}

function buildReminderOffsets(
  leadStr: string,
  cat: AddFormCategory,
  isTrialSub: boolean,
  noBillDate: boolean,
  pantryLpg: boolean,
  pantryTrackExp: boolean
): number[] {
  if ((cat === 'pantry' && !pantryLpg && !pantryTrackExp) || (cat === 'subscription' && noBillDate)) {
    return [];
  }
  if (leadStr === 'off') return [];
  const parsed = parseInt(leadStr, 10);
  const lead = isNaN(parsed) ? 1 : Math.max(0, parsed);
  if (lead === 0) return [0];
  if (cat === 'subscription' && isTrialSub && lead === 7) return [7, 3, 1];
  return lead > 1 ? [lead, 1] : [1];
}

const BURN_OPTIONS = [
  { label: '30 days (1 month)', value: '30' },
  { label: '45 days (1.5 months)', value: '45' },
  { label: '60 days (2 months)', value: '60' },
];

const LPG_BRAND_OPTIONS = [
  { label: 'HP Gas Cylinder', value: 'HP Gas Cylinder' },
  { label: 'Indane Gas Cylinder', value: 'Indane Gas Cylinder' },
  { label: 'Bharat Gas Cylinder', value: 'Bharat Gas Cylinder' },
];

export function AddItemModal({
  visible,
  onClose,
  onSave,
  initialCategory = 'appointment',
  lockCategory = false,
  editingItem = null,
}: AddItemModalProps) {
  const dirtyRef = useRef(false);

  const handleRequestClose = () => {
    if (!dirtyRef.current) {
      onClose();
      return;
    }
    Alert.alert('Discard Changes?', 'You have unsaved details. Leave without saving?', [
      { text: 'Keep Editing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          dirtyRef.current = false;
          onClose();
        },
      },
    ]);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleRequestClose}
    >
      {visible ? (
        <AddItemForm
          key={editingItem?.id || `new_${initialCategory}`}
          onClose={onClose}
          onRequestClose={handleRequestClose}
          dirtyRef={dirtyRef}
          onSave={onSave}
          initialCategory={initialCategory}
          lockCategory={lockCategory}
          editingItem={editingItem}
        />
      ) : null}
    </Modal>
  );
}

function getInitialFormCategory(
  initialCategory: AddFormCategory,
  editingItem: EKeepItem | null
): AddFormCategory {
  if (!editingItem) return initialCategory;
  if (editingItem.category === 'celebration') {
    return editingItem.celebrationType === 'birthday' ? 'birthday' : 'celebration';
  }
  return editingItem.category;
}

function AddItemForm({
  onClose,
  onRequestClose,
  dirtyRef,
  onSave,
  initialCategory = 'appointment',
  lockCategory = false,
  editingItem = null,
}: Omit<AddItemModalProps, 'visible'> & {
  onRequestClose: () => void;
  dirtyRef: React.MutableRefObject<boolean>;
}) {
  const { colors, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const isDark = mode === 'dark';
  const today = getTodayDateString();

  const [quickText, setQuickText] = useState('');
  const [formCat, setFormCat] = useState<AddFormCategory>(() =>
    getInitialFormCategory(initialCategory, editingItem)
  );

  // Shared / per-category fields
  const [title, setTitle] = useState(editingItem?.title || '');
  const [targetDate, setTargetDate] = useState(() => {
    if (
      editingItem?.category === 'celebration' &&
      editingItem.celebrationType === 'birthday' &&
      editingItem.originalYear
    ) {
      return `${editingItem.originalYear}-${editingItem.targetDate.slice(5)}`;
    }
    return editingItem?.targetDate || today;
  });
  const [notes, setNotes] = useState(editingItem?.notes || '');
  const [knowBirthYear, setKnowBirthYear] = useState(() =>
    editingItem?.category === 'celebration' ? Boolean(editingItem.originalYear) : true
  );
  const [time, setTime] = useState(
    editingItem?.category === 'appointment' ? editingItem.time : '09:00'
  );
  const [location, setLocation] = useState(
    editingItem?.category === 'appointment' ? editingItem.location || '' : ''
  );
  const [cycleDays, setCycleDays] = useState(
    editingItem?.category === 'household' ? String(editingItem.cycleDays) : '90'
  );
  const [windowMaxDays, setWindowMaxDays] = useState(
    editingItem?.category === 'household' && editingItem.windowMaxDays
      ? String(editingItem.windowMaxDays)
      : ''
  );
  const [householdGroup, setHouseholdGroup] = useState<HouseholdGroup>(
    editingItem?.category === 'household'
      ? editingItem.householdGroup || 'Water & Kitchen'
      : 'Water & Kitchen'
  );
  const [householdMoreOpen, setHouseholdMoreOpen] = useState(
    editingItem?.category === 'household' && Boolean(editingItem.windowMaxDays)
  );

  // Vehicle
  const [vehicleType, setVehicleType] = useState<VehicleType>(
    editingItem?.category === 'vehicle' ? editingItem.vehicleType : 'scooter'
  );
  const [purchaseDate, setPurchaseDate] = useState(
    editingItem?.category === 'vehicle' ? editingItem.purchaseDate : today
  );
  const [odometerText, setOdometerText] = useState(
    editingItem?.category === 'vehicle' && typeof editingItem.odometerKm === 'number'
      ? String(editingItem.odometerKm)
      : ''
  );
  const [serviceStages, setServiceStages] = useState<VehicleServiceStage[]>(
    editingItem?.category === 'vehicle' ? editingItem.serviceStages || [] : []
  );
  const [trackAirCheck, setTrackAirCheck] = useState(
    editingItem?.category === 'vehicle' ? Boolean(editingItem.airCheckCycleDays) : true
  );
  const [airCheckDays, setAirCheckDays] = useState(
    editingItem?.category === 'vehicle' && editingItem.airCheckCycleDays
      ? String(editingItem.airCheckCycleDays)
      : '14'
  );
  const [trackPuc, setTrackPuc] = useState(
    editingItem?.category === 'vehicle' ? Boolean(editingItem.pucDueDate) : false
  );
  const [pucDueDate, setPucDueDate] = useState(
    editingItem?.category === 'vehicle' && editingItem.pucDueDate
      ? editingItem.pucDueDate
      : addDaysToDate(today, 365)
  );
  const [trackInsurance, setTrackInsurance] = useState(
    editingItem?.category === 'vehicle' ? Boolean(editingItem.insuranceDueDate) : false
  );
  const [insuranceDueDate, setInsuranceDueDate] = useState(
    editingItem?.category === 'vehicle' && editingItem.insuranceDueDate
      ? editingItem.insuranceDueDate
      : addDaysToDate(today, 365)
  );

  // Pantry & LPG
  const [isLpg, setIsLpg] = useState(
    editingItem?.category === 'pantry' ? Boolean(editingItem.isLpgCylinder) : false
  );
  const [burnDays, setBurnDays] = useState(
    editingItem?.category === 'pantry' ? String(editingItem.expectedBurnDays || 45) : '45'
  );
  const [twoCylinderSetup, setTwoCylinderSetup] = useState(
    editingItem?.category === 'pantry' ? editingItem.cylinderCount !== 1 : true
  );
  const [spareState, setSpareState] = useState<SpareCylinderState>(
    editingItem?.category === 'pantry' ? editingItem.spareState || 'full' : 'full'
  );
  const [trackExpiry, setTrackExpiry] = useState(
    editingItem?.category === 'pantry' ? Boolean(editingItem.trackExpiry) : false
  );
  const [pantryGroup, setPantryGroup] = useState<PantryGroup>(
    editingItem?.category === 'pantry' ? editingItem.pantryGroup || 'Grains & Pulses' : 'Grains & Pulses'
  );
  const [quantity, setQuantity] = useState(
    editingItem?.category === 'pantry' ? editingItem.quantity || '1 kg' : '1 kg'
  );
  const [pantryEstDays, setPantryEstDays] = useState(
    editingItem?.category === 'pantry' ? String(editingItem.expectedBurnDays || 30) : '30'
  );
  const [rememberedCycleHint, setRememberedCycleHint] = useState<number | null>(
    editingItem?.category === 'pantry' ? editingItem.lastCycleDays ?? null : null
  );
  const [reminderLeadDays, setReminderLeadDays] = useState(() =>
    getInitialReminderLead(initialCategory, editingItem)
  );
  const [reminderTouched, setReminderTouched] = useState(Boolean(editingItem));
  const [presets, setPresets] = useState<PantryPreset[]>([]);
  const [itemPickerOpen, setItemPickerOpen] = useState(false);

  // Subscription
  const [isTrial, setIsTrial] = useState(
    editingItem?.category === 'subscription' ? editingItem.isTrial : false
  );
  const effectiveReminderLead = reminderTouched
    ? reminderLeadDays
    : getDefaultReminderLead(formCat, formCat === 'subscription' ? isTrial : false);
  const [autoRenew, setAutoRenew] = useState(
    editingItem?.category === 'subscription' ? editingItem.autoRenew !== false : true
  );
  const [noBillingDate, setNoBillingDate] = useState(
    editingItem?.category === 'subscription' ? Boolean(editingItem.noBillingDate) : false
  );
  const [cost, setCost] = useState(
    editingItem?.category === 'subscription' && editingItem.cost > 0 ? String(editingItem.cost) : ''
  );
  const [currency, setCurrency] = useState<CurrencyCode>(
    editingItem?.category === 'subscription' ? editingItem.currency || 'INR' : 'INR'
  );
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(
    editingItem?.category === 'subscription' ? editingItem.billingCycle || 'monthly' : 'monthly'
  );
  const [paymentMethod, setPaymentMethod] = useState(
    editingItem?.category === 'subscription' ? editingItem.paymentMethod || '' : ''
  );

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const initialNotesVal = editingItem?.notes || '';
  const initialTitleVal = editingItem?.title || '';
  const initialCostVal =
    editingItem?.category === 'subscription' && editingItem.cost > 0 ? String(editingItem.cost) : '';
  const initialLocVal = editingItem?.category === 'appointment' ? editingItem.location || '' : '';

  useEffect(() => {
    dirtyRef.current =
      title !== initialTitleVal ||
      notes !== initialNotesVal ||
      quickText.trim().length > 0 ||
      cost !== initialCostVal ||
      location !== initialLocVal;
  }, [
    dirtyRef,
    title,
    notes,
    quickText,
    cost,
    location,
    initialTitleVal,
    initialNotesVal,
    initialCostVal,
    initialLocVal,
  ]);

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (errorMsg) setErrorMsg(null);
  };

  useEffect(() => {
    if (formCat !== 'pantry' || presets.length > 0) return;
    let active = true;
    getPantryPresets()
      .then((list) => {
        if (active) setPresets(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [formCat, presets.length]);

  const resetForm = () => {
    setQuickText('');
    setTitle('');
    setTargetDate(getTodayDateString());
    setNotes('');
    setKnowBirthYear(true);
    setTime('09:00');
    setLocation('');
    setCycleDays('90');
    setWindowMaxDays('');
    setHouseholdGroup('Water & Kitchen');
    setVehicleType('scooter');
    setPurchaseDate(today);
    setOdometerText('');
    setServiceStages([]);
    setTrackAirCheck(true);
    setAirCheckDays('14');
    setTrackPuc(false);
    setPucDueDate(addDaysToDate(today, 365));
    setTrackInsurance(false);
    setInsuranceDueDate(addDaysToDate(today, 365));
    setIsLpg(false);
    setBurnDays('45');
    setTwoCylinderSetup(true);
    setSpareState('full');
    setTrackExpiry(false);
    setPantryGroup('Grains & Pulses');
    setQuantity('1 kg');
    setReminderLeadDays(getDefaultReminderLead(formCat, false));
    setReminderTouched(false);
    setIsTrial(false);
    setAutoRenew(true);
    setNoBillingDate(false);
    setCost('');
    setCurrency('INR');
    setBillingCycle('monthly');
    setPaymentMethod('');
    setErrorMsg(null);
  };

  const handleSelectPantryItem = async (name: string, group: PantryGroup, saveAsPreset = false) => {
    handleTitleChange(name);
    setPantryGroup(group);
    const defaultDays = getDefaultDaysForPantryGroup(group);
    const lastDays = await getLastCycleForPantryTitle(name).catch(() => null);
    const chosenDays = lastDays || defaultDays;
    setRememberedCycleHint(lastDays);
    setPantryEstDays(String(chosenDays));
    setTargetDate(addDaysToDate(today, chosenDays));
    if (saveAsPreset) {
      addPantryPreset(name, group)
        .then((created) => setPresets((prev) => [...prev, created]))
        .catch(() => {});
    }
    setItemPickerOpen(false);
  };

  const handleSelectSubPreset = (serviceName: string) => {
    setTitle(serviceName);
    const preset = SUBSCRIPTION_PRESETS.find((s) => s.name === serviceName);
    if (preset && isTrial) {
      setTargetDate(addDaysToDate(today, preset.defaultTrialDays));
    }
  };

  const handleSwitchCurrency = (nextCurrency: CurrencyCode) => {
    setCurrency(nextCurrency);
  };

  const handleSelectHouseholdPreset = (itemName: string) => {
    handleTitleChange(itemName);
    const preset = HOUSEHOLD_PRESETS.find((h) => h.name === itemName);
    if (preset) {
      setCycleDays(String(preset.cycleDays));
      setWindowMaxDays(preset.windowMaxDays ? String(preset.windowMaxDays) : '');
      setHouseholdGroup(preset.group);
      setTargetDate(addDaysToDate(today, preset.cycleDays));
    } else {
      setHouseholdGroup(inferHouseholdGroup(itemName));
    }
  };

  const handleSmartParse = () => {
    if (!quickText.trim()) {
      Alert.alert(
        'Type something first',
        'Enter a sentence like "Dentist tomorrow at 4:30 pm" or "RO filter every 180 days", then tap Fill.'
      );
      return;
    }
    const parsed = parseQuickAddText(quickText);
    handleTitleChange(parsed.title);
    setTargetDate(parsed.targetDate);
    const parsedCat: AddFormCategory =
      parsed.category === 'celebration'
        ? parsed.celebrationType === 'anniversary'
          ? 'celebration'
          : 'birthday'
        : parsed.category;
    setFormCat(parsedCat);
    if (parsed.category === 'celebration') {
      setKnowBirthYear(Boolean(parsed.originalYear));
    }
    if (parsed.cycleDays) setCycleDays(String(parsed.cycleDays));
    if (parsed.windowMaxDays) setWindowMaxDays(String(parsed.windowMaxDays));
    if (parsed.householdGroup) setHouseholdGroup(parsed.householdGroup);
    if (parsed.vehicleType) setVehicleType(parsed.vehicleType);
    if (parsed.purchaseDate) setPurchaseDate(parsed.purchaseDate);
    if (parsed.serviceStages) setServiceStages(parsed.serviceStages);
    if (parsed.airCheckCycleDays) {
      setTrackAirCheck(true);
      setAirCheckDays(String(parsed.airCheckCycleDays));
    }
    if (parsed.pucDueDate) {
      setTrackPuc(true);
      setPucDueDate(parsed.pucDueDate);
    }
    if (parsed.insuranceDueDate) {
      setTrackInsurance(true);
      setInsuranceDueDate(parsed.insuranceDueDate);
    }
    if (typeof parsed.isLpgCylinder === 'boolean') setIsLpg(parsed.isLpgCylinder);
    if (parsed.expectedBurnDays) setBurnDays(String(parsed.expectedBurnDays));
    if (typeof parsed.isTrial === 'boolean') {
      setIsTrial(parsed.isTrial);
      if (parsed.isTrial) {
        setAutoRenew(true);
        setNoBillingDate(false);
      }
    }
    if (typeof parsed.autoRenew === 'boolean') setAutoRenew(parsed.autoRenew);
    if (typeof parsed.noBillingDate === 'boolean') setNoBillingDate(parsed.noBillingDate);
    if (typeof parsed.cost === 'number') setCost(String(parsed.cost));
    if (parsed.currency) setCurrency(parsed.currency);
    if (parsed.billingCycle) setBillingCycle(parsed.billingCycle);
    if (parsed.paymentMethod) setPaymentMethod(parsed.paymentMethod);
    if (parsed.time) setTime(parsed.time);
    if (parsed.location) setLocation(parsed.location);
    if (parsed.quantity) setQuantity(parsed.quantity);
    if (parsed.pantryGroup) setPantryGroup(parsed.pantryGroup);
    if (parsed.notes) setNotes(parsed.notes);
    setErrorMsg(null);
  };

  const handleSave = async () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMsg(formCat === 'birthday' ? 'Please enter a name.' : 'Please select or enter an item.');
      return;
    }

    const parsedBurnDays = Math.max(1, parseInt(burnDays, 10) || 45);
    const editingPantry = editingItem?.category === 'pantry' ? editingItem : null;
    const lpgBurnDaysChanged =
      !editingPantry ||
      !editingPantry.isLpgCylinder ||
      parsedBurnDays !== (editingPantry.expectedBurnDays || 45);

    const effectiveDate =
      formCat === 'subscription' && noBillingDate
        ? '2099-12-31'
        : formCat === 'pantry' && isLpg
        ? lpgBurnDaysChanged
          ? addDaysToDate(editingPantry?.installedDate || today, parsedBurnDays)
          : editingPantry?.targetDate || targetDate.trim()
        : formCat === 'pantry' && !trackExpiry
        ? editingPantry
          ? editingPantry.targetDate
          : addDaysToDate(today, getDefaultDaysForPantryGroup(pantryGroup))
        : formCat === 'household' && !editingItem && targetDate === today
        ? addDaysToDate(today, Math.max(1, parseInt(cycleDays, 10) || 90))
        : targetDate.trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) {
      setErrorMsg('Please select a valid date.');
      return;
    }

    const now = editingItem ? editingItem.createdAt : new Date().toISOString();
    const id = editingItem
      ? editingItem.id
      : `ekeep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const base = {
      id,
      title: trimmedTitle,
      targetDate:
        formCat === 'birthday' || formCat === 'celebration'
          ? getNextAnnualDate(effectiveDate)
          : effectiveDate,
      reminderOffsets: buildReminderOffsets(
        effectiveReminderLead,
        formCat,
        isTrial,
        noBillingDate,
        isLpg,
        trackExpiry
      ),
      notes: notes.trim() || undefined,
      notificationIds: editingItem?.notificationIds,
      createdAt: now,
    };

    let item: EKeepItem;
    switch (formCat) {
      case 'birthday': {
        const birthYear = parseInt(effectiveDate.split('-')[0], 10);
        const currentYear = new Date().getFullYear();
        const isExistingBirthYear =
          editingItem?.category === 'celebration' && birthYear === editingItem.originalYear;
        const originalYear =
          knowBirthYear && !isNaN(birthYear) && (birthYear < currentYear || isExistingBirthYear)
            ? birthYear
            : undefined;
        item = {
          ...base,
          category: 'celebration',
          celebrationType: 'birthday',
          originalYear,
        };
        break;
      }
      case 'celebration':
        item = {
          ...base,
          category: 'celebration',
          celebrationType: 'anniversary',
        };
        break;
      case 'appointment':
        item = {
          ...base,
          category: 'appointment',
          time: /^\d{2}:\d{2}$/.test(time.trim()) ? time.trim() : '09:00',
          location: location.trim() || undefined,
        };
        break;
      case 'pantry':
        item = {
          ...base,
          category: 'pantry',
          isLpgCylinder: isLpg,
          installedDate: editingPantry?.installedDate || today,
          expectedBurnDays: isLpg
            ? parsedBurnDays
            : Math.max(1, parseInt(pantryEstDays, 10) || getDefaultDaysForPantryGroup(pantryGroup)),
          cylinderCount: isLpg ? (twoCylinderSetup ? 2 : 1) : 2,
          spareState: isLpg && twoCylinderSetup ? spareState : 'full',
          spareBookedDate:
            isLpg && twoCylinderSetup && spareState === 'booked'
              ? editingPantry?.spareBookedDate || today
              : undefined,
          hasBackup: isLpg ? twoCylinderSetup && spareState === 'full' : false,
          trackExpiry: isLpg ? true : trackExpiry,
          pantryGroup: isLpg ? 'Other' : pantryGroup,
          quantity: isLpg ? undefined : quantity,
          needsRestock: editingPantry ? Boolean(editingPantry.needsRestock) : false,
          stockState: editingPantry?.stockState || 'fresh',
          lastCycleDays: rememberedCycleHint || undefined,
        };
        break;
      case 'household': {
        const minC = Math.max(1, parseInt(cycleDays, 10) || 90);
        const maxC = parseInt(windowMaxDays, 10);
        item = {
          ...base,
          category: 'household',
          cycleDays: minC,
          windowMaxDays: maxC > minC ? maxC : undefined,
          householdGroup,
          lastServicedDate: editingItem?.category === 'household' ? editingItem.lastServicedDate : undefined,
          serviceHistory: editingItem?.category === 'household' ? editingItem.serviceHistory : [],
        };
        break;
      }
      case 'vehicle': {
        const parsedAirCycle = trackAirCheck ? Math.max(1, parseInt(airCheckDays, 10) || 14) : undefined;
        const prevAirNext =
          editingItem?.category === 'vehicle' ? editingItem.airCheckNextDate : undefined;
        const airNext = parsedAirCycle
          ? prevAirNext || addDaysToDate(today, parsedAirCycle)
          : undefined;
        const nextPuc = trackPuc ? pucDueDate : undefined;
        const nextIns = trackInsurance ? insuranceDueDate : undefined;
        const computed = computeVehicleNextTargetDate({
          purchaseDate,
          lastServiceDate: editingItem?.category === 'vehicle' ? editingItem.lastServiceDate : undefined,
          serviceStages,
          airCheckNextDate: airNext,
          pucDueDate: nextPuc,
          insuranceDueDate: nextIns,
          targetDate: effectiveDate,
        });
        item = {
          ...base,
          targetDate: computed.date,
          category: 'vehicle',
          vehicleType,
          purchaseDate,
          odometerKm: odometerText.trim() ? parseInt(odometerText, 10) || undefined : undefined,
          lastServiceDate:
            editingItem?.category === 'vehicle' ? editingItem.lastServiceDate : undefined,
          serviceStages,
          airCheckCycleDays: parsedAirCycle,
          airCheckNextDate: airNext,
          pucDueDate: nextPuc,
          insuranceDueDate: nextIns,
          serviceHistory: editingItem?.category === 'vehicle' ? editingItem.serviceHistory : [],
        };
        break;
      }
      case 'general':
        item = {
          ...base,
          category: 'general',
        };
        break;
      case 'subscription':
      default:
        item = {
          ...base,
          category: 'subscription',
          isTrial,
          autoRenew: isTrial ? true : autoRenew,
          noBillingDate: isTrial ? false : noBillingDate,
          cost: parseFloat(cost) || 0,
          currency,
          billingCycle: isTrial || autoRenew ? billingCycle : 'monthly',
          paymentMethod: paymentMethod.trim() || undefined,
          cancelUrl: editingItem?.category === 'subscription' ? editingItem.cancelUrl : undefined,
        };
        break;
    }

    try {
      setIsSaving(true);
      await onSave(item);
      dirtyRef.current = false;
      resetForm();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not save item.');
    } finally {
      setIsSaving(false);
    }
  };

  const inputThemeStyle = {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    color: colors.textPrimary,
  };

  return (
    <>
      <KeyboardAvoidingView
        style={[styles.flex, { backgroundColor: colors.bg }]}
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
          <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
            {editingItem ? 'Edit' : 'Add'} {FORM_CATEGORIES.find((c) => c.key === formCat)?.label}
          </Text>
          <TapPressable
            onPress={onRequestClose}
            style={styles.closeBtn}
            hitSlop={HIT_SLOP}
            accessibilityLabel="Close form"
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
          {!lockCategory && (
            <>
              <View
                style={[
                  styles.quickBox,
                  {
                    backgroundColor: colors.primaryAccentLight,
                    borderColor: isDark ? '#32386E' : '#DDE0FF',
                  },
                ]}
              >
                <View style={styles.quickHeader}>
                  <Sparkles size={15} color={colors.primaryAccent} />
                  <Text style={[styles.quickLabel, { color: colors.primaryAccent }]}>
                    Smart Quick-Add (type or dictate first)
                  </Text>
                </View>
                <View style={styles.quickRow}>
                  <TextInput
                    style={[
                      styles.quickInput,
                      {
                        backgroundColor: colors.surface,
                        color: colors.textPrimary,
                        borderColor: colors.border,
                      },
                    ]}
                    placeholder='e.g. "Dentist tomorrow at 4:30 pm"'
                    placeholderTextColor={colors.textMuted}
                    value={quickText}
                    onChangeText={setQuickText}
                    onSubmitEditing={handleSmartParse}
                    returnKeyType="done"
                  />
                  <TouchableOpacity
                    style={[styles.quickBtn, { backgroundColor: colors.primaryAccent }]}
                    onPress={handleSmartParse}
                  >
                    <Text style={styles.quickBtnText}>Fill</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.catDropdownWrap}>
                <InlineDropdown
                  label="Category"
                  value={formCat}
                  options={FORM_CATEGORIES.map((c) => ({ label: c.label, value: c.key }))}
                  onSelect={(val) => {
                    const nextCat = val as AddFormCategory;
                    setFormCat(nextCat);
                    if (!reminderTouched) {
                      setReminderLeadDays(
                        getDefaultReminderLead(nextCat, nextCat === 'subscription' ? isTrial : false)
                      );
                    }
                    setErrorMsg(null);
                  }}
                />
              </View>
            </>
          )}

          {/* 1. BIRTHDAY FORM */}
          {formCat === 'birthday' && (
            <>
              <Text style={[styles.firstLabel, { color: colors.textSecondary }]}>Name *</Text>
              <TextInput
                style={[styles.input, inputThemeStyle]}
                placeholder="e.g. Rohit"
                placeholderTextColor={colors.textMuted}
                value={title}
                onChangeText={handleTitleChange}
                returnKeyType="done"
                accessibilityLabel="Person name"
              />

              <View style={styles.switchRow}>
                <Text style={[styles.switchLabel, { color: colors.textSecondary }]}>
                  Know their birth year?
                </Text>
                <Switch value={knowBirthYear} onValueChange={setKnowBirthYear} />
              </View>

              <DatePickerField
                label={knowBirthYear ? 'Birthdate *' : 'Birthday (Day & Month) *'}
                value={targetDate}
                onChange={setTargetDate}
                hideYear={!knowBirthYear}
                quickOptions={[]}
              />

              {knowBirthYear &&
                (() => {
                  const y = parseInt(targetDate.split('-')[0], 10);
                  const curr = new Date().getFullYear();
                  const isExistingBirthYear =
                    editingItem?.category === 'celebration' && y === editingItem.originalYear;
                  if (!isNaN(y) && (y < curr || isExistingBirthYear)) {
                    return (
                      <Text style={[styles.autoAgeHint, { color: colors.primaryAccent }]}>
                        Calculated age: {curr - y} years old
                      </Text>
                    );
                  }
                  return null;
                })()}

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Gift Idea / Note (Optional)
              </Text>
              <TextInput
                style={[styles.input, styles.notesInput, inputThemeStyle]}
                multiline
                placeholder="e.g. A good pair of headphones"
                placeholderTextColor={colors.textMuted}
                value={notes}
                onChangeText={setNotes}
              />
            </>
          )}

          {/* 2. CELEBRATION FORM */}
          {formCat === 'celebration' && (
            <>
              <Text style={[styles.firstLabel, { color: colors.textSecondary }]}>
                Occasion / Title *
              </Text>
              <TextInput
                style={[styles.input, inputThemeStyle]}
                placeholder="e.g. Maya & Arjun's 5th Anniversary"
                placeholderTextColor={colors.textMuted}
                value={title}
                onChangeText={handleTitleChange}
                returnKeyType="done"
                accessibilityLabel="Occasion title"
              />

              <DatePickerField label="Date *" value={targetDate} onChange={setTargetDate} />

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Note / Plan (Optional)
              </Text>
              <TextInput
                style={[styles.input, styles.notesInput, inputThemeStyle]}
                multiline
                placeholder="e.g. Book dining table in advance"
                placeholderTextColor={colors.textMuted}
                value={notes}
                onChangeText={setNotes}
              />
            </>
          )}

          {/* 3. APPOINTMENT FORM */}
          {formCat === 'appointment' && (
            <>
              <Text style={[styles.firstLabel, { color: colors.textSecondary }]}>
                Appointment Title *
              </Text>
              <TextInput
                style={[styles.input, inputThemeStyle]}
                placeholder="e.g. Dentist Appointment"
                placeholderTextColor={colors.textMuted}
                value={title}
                onChangeText={handleTitleChange}
                returnKeyType="done"
                accessibilityLabel="Appointment title"
              />

              <DatePickerField
                label="Date *"
                value={targetDate}
                onChange={setTargetDate}
                quickOptions={[
                  { label: 'Today', days: 0, absolute: true },
                  { label: 'Tomorrow', days: 1, absolute: true },
                  { label: '+1 Week', days: 7 },
                  { label: '+1 Month', months: 1 },
                ]}
              />

              <TimePickerField label="Time (12-Hour)" value={time} onChange={setTime} />

              <Text style={[styles.label, { color: colors.textSecondary }]}>Location (Optional)</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.quickChipsRow}
              >
                {APPOINTMENT_LOCATIONS.map((loc) => {
                  const active = location === loc;
                  return (
                    <TouchableOpacity
                      key={loc}
                      style={[
                        styles.presetPill,
                        {
                          backgroundColor: active ? colors.primaryAccent : colors.surfaceMuted,
                        },
                      ]}
                      onPress={() => setLocation(loc)}
                    >
                      <Text
                        style={[
                          styles.presetPillText,
                          { color: active ? '#FFFFFF' : colors.textSecondary },
                        ]}
                      >
                        {loc}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              <TextInput
                style={[styles.input, inputThemeStyle]}
                placeholder="e.g. City Dental Clinic"
                placeholderTextColor={colors.textMuted}
                value={location}
                onChangeText={setLocation}
              />
            </>
          )}

          {/* 4. E-PANTRY & LPG FORM */}
          {formCat === 'pantry' && (
            <>
              <View
                style={[
                  styles.pillToggleWrap,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <TouchableOpacity
                  style={[
                    styles.pillToggleBtn,
                    !isLpg && { backgroundColor: colors.primaryAccentLight },
                  ]}
                  onPress={() => {
                    setIsLpg(false);
                    if (title.includes('Gas Cylinder')) setTitle('');
                  }}
                >
                  <Text
                    style={[
                      styles.pillToggleText,
                      { color: !isLpg ? colors.primaryAccent : colors.textMuted },
                      !isLpg && styles.pillToggleTextActive,
                    ]}
                  >
                    Pantry Supply
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.pillToggleBtn,
                    isLpg && { backgroundColor: colors.primaryAccentLight },
                  ]}
                  onPress={() => {
                    setIsLpg(true);
                    if (!title) setTitle('HP Gas Cylinder');
                  }}
                >
                  <Text
                    style={[
                      styles.pillToggleText,
                      { color: isLpg ? colors.primaryAccent : colors.textMuted },
                      isLpg && styles.pillToggleTextActive,
                    ]}
                  >
                    LPG Cylinder
                  </Text>
                </TouchableOpacity>
              </View>

              {isLpg ? (
                <>
                  <InlineDropdown
                    label="Cylinder Name *"
                    value={title || 'HP Gas Cylinder'}
                    options={LPG_BRAND_OPTIONS}
                    onSelect={setTitle}
                    allowCustom
                    customPlaceholder="e.g. Kitchen Spare Cylinder"
                  />

                  <InlineDropdown
                    label="Expected Burn Duration"
                    value={burnDays}
                    options={BURN_OPTIONS}
                    onSelect={setBurnDays}
                    allowCustom
                    customPlaceholder="Days (e.g. 50)"
                    customKeyboardType="numeric"
                  />

                  <View style={styles.switchRow}>
                    <Text style={[styles.switchLabel, { color: colors.textSecondary }]}>
                      2-Cylinder Setup (Active + Spare)?
                    </Text>
                    <Switch value={twoCylinderSetup} onValueChange={setTwoCylinderSetup} />
                  </View>

                  {twoCylinderSetup ? (
                    <View style={{ marginTop: 10 }}>
                      <Text style={[styles.label, { color: colors.textSecondary, marginTop: 4 }]}>
                        Spare Cylinder Status Right Now
                      </Text>
                      <View style={styles.quickChipsRow}>
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={{ gap: 8 }}
                        >
                          {(
                            [
                              { key: 'full', label: 'Full (Ready)' },
                              { key: 'empty', label: 'Empty (Needs Booking)' },
                              { key: 'booked', label: 'Booked (Waiting)' },
                            ] as { key: SpareCylinderState; label: string }[]
                          ).map((opt) => {
                            const active = spareState === opt.key;
                            return (
                              <TouchableOpacity
                                key={opt.key}
                                style={[
                                  styles.presetPill,
                                  {
                                    backgroundColor: active
                                      ? colors.primaryAccent
                                      : colors.surfaceMuted,
                                  },
                                ]}
                                onPress={() => setSpareState(opt.key)}
                              >
                                <Text
                                  style={[
                                    styles.presetPillText,
                                    { color: active ? '#FFFFFF' : colors.textSecondary },
                                  ]}
                                >
                                  {opt.label}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </ScrollView>
                      </View>
                    </View>
                  ) : null}
                </>
              ) : (
                <>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>Select Item *</Text>
                  <TouchableOpacity
                    style={[
                      styles.dropdownTrigger,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                    onPress={() => setItemPickerOpen(true)}
                  >
                    <Text
                      style={[
                        styles.dropdownText,
                        { color: title ? colors.textPrimary : colors.textMuted },
                      ]}
                    >
                      {title || 'Select item from staples or add custom...'}
                    </Text>
                    <ChevronDown size={18} color={colors.textSecondary} />
                  </TouchableOpacity>

                  <InlineDropdown
                    label="Group"
                    value={pantryGroup}
                    options={PANTRY_GROUPS.map((g) => ({ label: g, value: g }))}
                    onSelect={(val) => setPantryGroup(val as PantryGroup)}
                  />

                  <InlineDropdown
                    label="Quantity"
                    value={quantity}
                    options={QUANTITY_OPTIONS}
                    onSelect={setQuantity}
                    allowCustom
                    customPlaceholder="e.g. 750 g, 3 packs"
                  />

                  <View style={styles.switchRow}>
                    <Text style={[styles.switchLabel, { color: colors.textSecondary }]}>
                      Track expiry / run-out date? (Optional)
                    </Text>
                    <Switch value={trackExpiry} onValueChange={setTrackExpiry} />
                  </View>

                  {trackExpiry ? (
                    <>
                      <InlineDropdown
                        label={
                          rememberedCycleHint
                            ? `Usually Finishes In (Last time: ${rememberedCycleHint} days)`
                            : 'Usually Finishes In (Estimated Run-Out)'
                        }
                        value={pantryEstDays}
                        options={[
                          { label: '15 days', value: '15' },
                          { label: '30 days (1 month)', value: '30' },
                          { label: '45 days (1.5 months)', value: '45' },
                          { label: '60 days (2 months)', value: '60' },
                          { label: '90 days (3 months)', value: '90' },
                        ]}
                        onSelect={(val) => {
                          setPantryEstDays(val);
                          const d = parseInt(val, 10);
                          if (d > 0) setTargetDate(addDaysToDate(today, d));
                        }}
                        allowCustom
                        customPlaceholder="Days (e.g. 40)"
                        customKeyboardType="numeric"
                      />

                      <DatePickerField
                        label="Estimated Over / Best Before Date"
                        value={targetDate}
                        onChange={setTargetDate}
                        quickOptions={[
                          { label: '+1 Week', days: 7 },
                          { label: '+1 Month', months: 1 },
                          { label: '+3 Months', months: 3 },
                          { label: '+6 Months', months: 6 },
                          { label: '+1 Year', months: 12 },
                        ]}
                      />
                    </>
                  ) : null}
                </>
              )}
            </>
          )}

          {/* 5. HOUSEHOLD FORM */}
          {formCat === 'household' && (
            <>
              <InlineDropdown
                label="Appliance / Upkeep Item *"
                value={title}
                options={HOUSEHOLD_PRESETS.map((h) => ({
                  label: `${h.name} (${h.windowMaxDays ? `${h.cycleDays}–${h.windowMaxDays}d` : `${h.cycleDays}d`})`,
                  value: h.name,
                }))}
                onSelect={handleSelectHouseholdPreset}
                allowCustom
                customPlaceholder="e.g. Geyser Check, Water Softener"
              />

              <InlineDropdown
                label="Repeat Every"
                value={cycleDays}
                options={[
                  { label: '30 days (Monthly)', value: '30' },
                  { label: '60 days (2 Months)', value: '60' },
                  { label: '90 days (3 Months)', value: '90' },
                  { label: '180 days (6 Months)', value: '180' },
                  { label: '365 days (Yearly)', value: '365' },
                ]}
                onSelect={(val) => {
                  setCycleDays(val);
                  const num = parseInt(val, 10);
                  if (num > 0) setTargetDate(addDaysToDate(today, num));
                }}
                allowCustom
                customPlaceholder="Days (e.g. 90)"
                customKeyboardType="numeric"
              />

              <DatePickerField label="Next Due Date" value={targetDate} onChange={setTargetDate} />

              <TouchableOpacity
                activeOpacity={0.75}
                style={[
                  styles.optionalAccordionBtn,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
                onPress={() => setHouseholdMoreOpen((v) => !v)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.optionalAccordionTitle, { color: colors.textSecondary }]}>
                    Group &amp; Flexible Window (Optional)
                  </Text>
                  <Text
                    style={[styles.optionalAccordionSub, { color: colors.textMuted }]}
                    numberOfLines={1}
                  >
                    {householdGroup}
                    {windowMaxDays ? ` · up to ${windowMaxDays}d window` : ' · Exact cycle'}
                  </Text>
                </View>
                {householdMoreOpen ? (
                  <ChevronUp size={18} color={colors.textMuted} />
                ) : (
                  <ChevronDown size={18} color={colors.textMuted} />
                )}
              </TouchableOpacity>

              {householdMoreOpen ? (
                <View
                  style={[
                    styles.optionalPanel,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <InlineDropdown
                    label="Area / Group"
                    value={householdGroup}
                    options={HOUSEHOLD_GROUPS.map((grp) => ({ label: grp, value: grp }))}
                    onSelect={(grp) => setHouseholdGroup(grp as HouseholdGroup)}
                  />

                  <Text style={[styles.label, { color: colors.textSecondary }]}>
                    Flexible Range Upper Bound (e.g. 3–4 months)
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.quickChipsRow}
                  >
                    {[
                      { label: 'Exact cycle', val: '' },
                      { label: '2–3 mo (90d)', val: '90', min: '60' },
                      { label: '3–4 mo (120d)', val: '120', min: '90' },
                      { label: '6–8 mo (240d)', val: '240', min: '180' },
                    ].map((opt) => {
                      const active =
                        windowMaxDays === opt.val && (!opt.min || cycleDays === opt.min);
                      return (
                        <TouchableOpacity
                          key={opt.label}
                          style={[
                            styles.presetPill,
                            {
                              backgroundColor: active
                                ? colors.primaryAccent
                                : colors.surfaceMuted,
                            },
                          ]}
                          onPress={() => {
                            setWindowMaxDays(opt.val);
                            if (opt.min) {
                              setCycleDays(opt.min);
                              setTargetDate(addDaysToDate(today, parseInt(opt.min, 10)));
                            }
                          }}
                        >
                          <Text
                            style={[
                              styles.presetPillText,
                              { color: active ? '#FFFFFF' : colors.textSecondary },
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                  <TextInput
                    style={[styles.input, inputThemeStyle]}
                    keyboardType="numeric"
                    placeholder="Optional max window days (e.g. 120)"
                    placeholderTextColor={colors.textMuted}
                    value={windowMaxDays}
                    onChangeText={setWindowMaxDays}
                  />
                </View>
              ) : null}

              <Text style={[styles.label, { color: colors.textSecondary }]}>Note (Optional)</Text>
              <TextInput
                style={[styles.input, inputThemeStyle]}
                placeholder="e.g. Technician number or filter model"
                placeholderTextColor={colors.textMuted}
                value={notes}
                onChangeText={setNotes}
              />
            </>
          )}

          {/* 5b. VEHICLE FORM */}
          {formCat === 'vehicle' && (
            <>
              <VehicleFormFields
                title={title}
                onChangeTitle={handleTitleChange}
                vehicleType={vehicleType}
                onChangeVehicleType={setVehicleType}
                purchaseDate={purchaseDate}
                onChangePurchaseDate={setPurchaseDate}
                odometerText={odometerText}
                onChangeOdometerText={setOdometerText}
                serviceStages={serviceStages}
                onChangeServiceStages={setServiceStages}
                trackAirCheck={trackAirCheck}
                onChangeTrackAirCheck={setTrackAirCheck}
                airCheckDays={airCheckDays}
                onChangeAirCheckDays={setAirCheckDays}
                trackPuc={trackPuc}
                onChangeTrackPuc={setTrackPuc}
                pucDueDate={pucDueDate}
                onChangePucDueDate={setPucDueDate}
                trackInsurance={trackInsurance}
                onChangeTrackInsurance={setTrackInsurance}
                insuranceDueDate={insuranceDueDate}
                onChangeInsuranceDueDate={setInsuranceDueDate}
              />

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Vehicle Notes / Plate / Dealer (Optional)
              </Text>
              <TextInput
                style={[styles.input, inputThemeStyle]}
                placeholder="e.g. MH 12 AB 1234 · Authorized service center"
                placeholderTextColor={colors.textMuted}
                value={notes}
                onChangeText={setNotes}
              />
            </>
          )}

          {/* 6. SUBSCRIPTION / TRIAL FORM */}
          {formCat === 'subscription' && (
            <>
              <Text style={[styles.firstLabel, { color: colors.textSecondary }]}>Plan Type</Text>
              <View style={styles.costCurrencyRow}>
                {(
                  [
                    { key: 'recurring', label: 'Recurring' },
                    { key: 'trial', label: 'Free Trial' },
                    { key: 'pass', label: 'Promo / Pass' },
                  ] as const
                ).map((opt) => {
                  const active =
                    opt.key === 'trial'
                      ? isTrial
                      : opt.key === 'pass'
                      ? !isTrial && !autoRenew
                      : !isTrial && autoRenew;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      style={[
                        styles.currencyBtn,
                        {
                          flex: 1,
                          alignItems: 'center',
                          backgroundColor: active ? colors.primaryAccent : colors.surface,
                          borderColor: active ? colors.primaryAccent : colors.border,
                        },
                      ]}
                      onPress={() => {
                        if (opt.key === 'trial') {
                          setIsTrial(true);
                          setAutoRenew(true);
                          setNoBillingDate(false);
                        } else if (opt.key === 'pass') {
                          setIsTrial(false);
                          setAutoRenew(false);
                        } else {
                          setIsTrial(false);
                          setAutoRenew(true);
                        }
                      }}
                    >
                      <Text
                        style={[
                          styles.currencyBtnText,
                          { color: active ? '#FFFFFF' : colors.textSecondary },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <InlineDropdown
                label="Service Name *"
                value={title}
                options={SUBSCRIPTION_PRESETS.map((s) => ({
                  label: s.name,
                  value: s.name,
                }))}
                onSelect={handleSelectSubPreset}
                allowCustom
                customPlaceholder="e.g. Notion, Crunchyroll, Domain"
              />

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Cost &amp; Currency
              </Text>
              <View style={styles.costCurrencyRow}>
                <TextInput
                  style={[styles.input, inputThemeStyle, { flex: 1 }]}
                  keyboardType="decimal-pad"
                  placeholder={currency === 'USD' ? 'e.g. 9.99' : 'e.g. 149 or 1 (offer)'}
                  placeholderTextColor={colors.textMuted}
                  value={cost}
                  onChangeText={setCost}
                />
                {(['INR', 'USD'] as CurrencyCode[]).map((cur) => {
                  const active = currency === cur;
                  return (
                    <TouchableOpacity
                      key={cur}
                      style={[
                        styles.currencyBtn,
                        {
                          backgroundColor: active ? colors.primaryAccent : colors.surface,
                          borderColor: active ? colors.primaryAccent : colors.border,
                        },
                      ]}
                      onPress={() => handleSwitchCurrency(cur)}
                    >
                      <Text
                        style={[
                          styles.currencyBtnText,
                          { color: active ? '#FFFFFF' : colors.textSecondary },
                        ]}
                      >
                        {cur === 'INR' ? '₹ INR' : '$ USD'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {isTrial || autoRenew ? (
                <>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>
                    {isTrial ? 'Then Renews Every' : 'Billing Cycle'}
                  </Text>
                  <View style={styles.costCurrencyRow}>
                    {(
                      [
                        { key: 'monthly', label: 'Monthly' },
                        { key: 'quarterly', label: 'Quarterly' },
                        { key: 'yearly', label: 'Yearly' },
                      ] as { key: BillingCycle; label: string }[]
                    ).map((opt) => {
                      const active = billingCycle === opt.key;
                      return (
                        <TouchableOpacity
                          key={opt.key}
                          style={[
                            styles.currencyBtn,
                            {
                              flex: 1,
                              alignItems: 'center',
                              backgroundColor: active ? colors.primaryAccent : colors.surface,
                              borderColor: active ? colors.primaryAccent : colors.border,
                            },
                          ]}
                          onPress={() => setBillingCycle(opt.key)}
                        >
                          <Text
                            style={[
                              styles.currencyBtnText,
                              { color: active ? '#FFFFFF' : colors.textSecondary },
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              ) : (
                <Text style={[styles.helperHint, { color: colors.textMuted, marginTop: 8 }]}>
                  One-time pass / coin offer — won&apos;t auto-renew or add to monthly burn.
                </Text>
              )}

              {!isTrial ? (
                <View style={[styles.switchRow, { marginTop: 12 }]}>
                  <Text style={[styles.switchLabel, { color: colors.textSecondary }]}>
                    No Next Billing / End Date
                  </Text>
                  <Switch
                    value={noBillingDate}
                    onValueChange={(val) => {
                      setNoBillingDate(val);
                      if (!val && targetDate === '2099-12-31') {
                        setTargetDate(today);
                      }
                    }}
                  />
                </View>
              ) : null}

              {noBillingDate && !isTrial ? (
                <Text style={[styles.helperHint, { color: colors.textMuted }]}>
                  Saved under Subscriptions without upcoming timeline or billing alerts.
                </Text>
              ) : (
                <DatePickerField
                  label={
                    isTrial
                      ? 'Trial Ends Date'
                      : autoRenew
                      ? 'Next Billing Date'
                      : 'Valid Till / Offer Ends'
                  }
                  value={targetDate}
                  onChange={setTargetDate}
                  quickOptions={[
                    { label: '+7d', days: 7 },
                    { label: '+14d', days: 14 },
                    { label: '+1m', months: 1 },
                    { label: '+3m', months: 3 },
                    { label: '+6m', months: 6 },
                    { label: '+1y', months: 12 },
                  ]}
                />
              )}

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Payment Method (Optional)
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.quickChipsRow}
              >
                {PAYMENT_METHOD_CHIPS.map((pm) => {
                  const active = paymentMethod === pm;
                  return (
                    <TouchableOpacity
                      key={pm}
                      style={[
                        styles.presetPill,
                        {
                          backgroundColor: active ? colors.primaryAccent : colors.surfaceMuted,
                        },
                      ]}
                      onPress={() => setPaymentMethod(pm)}
                    >
                      <Text
                        style={[
                          styles.presetPillText,
                          { color: active ? '#FFFFFF' : colors.textSecondary },
                        ]}
                      >
                        {pm}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              <TextInput
                style={[styles.input, inputThemeStyle]}
                placeholder="e.g. UPI AutoPay"
                placeholderTextColor={colors.textMuted}
                value={paymentMethod}
                onChangeText={setPaymentMethod}
              />
            </>
          )}

          {/* 7. GENERAL / UNCATEGORIZED FORM */}
          {formCat === 'general' && (
            <>
              <Text style={[styles.firstLabel, { color: colors.textSecondary }]}>Reminder *</Text>
              <TextInput
                style={[styles.input, inputThemeStyle]}
                placeholder="e.g. Call Ramesh back"
                placeholderTextColor={colors.textMuted}
                value={title}
                onChangeText={handleTitleChange}
                returnKeyType="done"
                accessibilityLabel="Reminder title"
              />

              <DatePickerField
                label="Date"
                value={targetDate}
                onChange={setTargetDate}
                quickOptions={[
                  { label: 'Today', days: 0, absolute: true },
                  { label: 'Tomorrow', days: 1, absolute: true },
                  { label: '+1 Week', days: 7 },
                ]}
              />

              <Text style={[styles.label, { color: colors.textSecondary }]}>Notes (Optional)</Text>
              <TextInput
                style={[styles.input, styles.notesInput, inputThemeStyle]}
                multiline
                placeholder="Any extra details..."
                placeholderTextColor={colors.textMuted}
                value={notes}
                onChangeText={setNotes}
              />
            </>
          )}

          {(formCat === 'pantry' && !isLpg && !trackExpiry) ||
          (formCat === 'subscription' && noBillingDate) ? null : (
            <InlineDropdown
              label="Notify Me Before"
              value={effectiveReminderLead}
              options={REMINDER_OPTIONS}
              onSelect={(val) => {
                setReminderTouched(true);
                setReminderLeadDays(val);
              }}
              allowCustom
              customPlaceholder="Days (e.g. 10)"
              customKeyboardType="numeric"
            />
          )}

          {errorMsg ? (
            <Text accessibilityLiveRegion="polite" style={[styles.errorText, { color: colors.danger }]}>
              {errorMsg}
            </Text>
          ) : null}

          <TapPressable
            style={[
              styles.saveBtn,
              { backgroundColor: colors.primaryAccent },
              isSaving && { opacity: 0.65 },
            ]}
            onPress={handleSave}
            disabled={isSaving}
            accessibilityState={{ disabled: isSaving, busy: isSaving }}
          >
            {isSaving ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.saveBtnText}>
                {`Save ${FORM_CATEGORIES.find((c) => c.key === formCat)?.label}`}
              </Text>
            )}
          </TapPressable>
        </ScrollView>
      </KeyboardAvoidingView>

      <PantryItemPickerModal
        visible={itemPickerOpen}
        presets={presets}
        defaultGroup={pantryGroup}
        onSelect={handleSelectPantryItem}
        onClose={() => setItemPickerOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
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
  bodyContent: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 40 },
  quickBox: { borderRadius: 14, padding: 12, marginBottom: 14, borderWidth: 1 },
  quickHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  quickLabel: { fontSize: 12, fontWeight: '700' },
  quickRow: { flexDirection: 'row', gap: 8 },
  quickInput: {
    flex: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    borderWidth: 1,
  },
  quickBtn: { paddingHorizontal: 14, borderRadius: 10, justifyContent: 'center' },
  quickBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  catDropdownWrap: { marginBottom: 6 },
  pillToggleWrap: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    marginBottom: 4,
  },
  pillToggleBtn: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center' },
  pillToggleText: { fontSize: 13, fontWeight: '600' },
  pillToggleTextActive: { fontWeight: '700' },
  firstLabel: { fontSize: 13, fontWeight: '600', marginBottom: 6, marginTop: 2 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 6, marginTop: 12 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
  },
  notesInput: { minHeight: 72, textAlignVertical: 'top' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  firstSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  autoAgeHint: { marginTop: 6, fontSize: 12, fontWeight: '700' },
  helperHint: { fontSize: 12, lineHeight: 17, marginTop: 4 },
  switchLabel: { fontSize: 13, fontWeight: '600' },
  quickChipsRow: { gap: 8, marginBottom: 8 },
  presetPill: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 14 },
  presetPillText: { fontSize: 12, fontWeight: '600' },
  costCurrencyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  currencyBtn: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  currencyBtnText: { fontSize: 13, fontWeight: '700' },
  dropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  dropdownText: { flex: 1, fontSize: 15, fontWeight: '600' },
  errorText: { fontSize: 13, fontWeight: '600', marginTop: 12 },
  optionalAccordionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginTop: 12,
  },
  optionalAccordionTitle: { fontSize: 13, fontWeight: '700' },
  optionalAccordionSub: { fontSize: 12, marginTop: 2 },
  optionalPanel: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginTop: 8,
  },
  saveBtn: {
    borderRadius: 14,
    minHeight: 48,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 22,
    overflow: 'hidden',
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
