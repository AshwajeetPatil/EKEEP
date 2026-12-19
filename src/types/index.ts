// src/types/index.ts

// 1. Fixed string literal types: Restricts values to only these exact strings
export type ItemCategory = 
  | 'pantry' 
  | 'household' 
  | 'vehicle'
  | 'celebration' 
  | 'appointment' 
  | 'subscription'
  | 'general';

export type HouseholdGroup =
  | 'Water & Kitchen'
  | 'Cooling & Appliances'
  | 'Home Care'
  | 'Other';

export type VehicleType = 'scooter' | 'bike' | 'car' | 'other';

export interface VehicleServiceStage {
  id: string;
  label: string;             // e.g. "1st Free Service", "Paid Service"
  isFree: boolean;           // Free labour vs Paid service
  minKm?: number;
  maxKm?: number;
  minDays?: number;          // e.g. 30
  maxDays: number;           // e.g. 60
  fromPurchaseDate: boolean; // True = counts from purchaseDate; False = from lastServiceDate
  completedDate?: string;    // 'YYYY-MM-DD'
  completedKm?: number;      // Optional odometer reading when completed
}

export type CurrencyCode = 'INR' | 'USD';

export type BillingCycle = 'monthly' | 'quarterly' | 'yearly';

// 2. Base interface: Fields shared by EVERY single reminder in EKEEP
export interface BaseItem {
  id: string;                // Unique identifier (UUID or timestamp string)
  title: string;             // Display name (e.g. "RO Carbon Filter", "Netflix")
  category: ItemCategory;    // Discriminator property
  targetDate: string;        // ISO format: 'YYYY-MM-DD'
  reminderOffsets: number[]; // Array of notification lead days, e.g. [7, 3, 1]
  notes?: string;            // The '?' marks this field as optional
  notificationIds?: string[];// Scheduled local notification identifiers
  createdAt: string;         // ISO timestamp string
}

// 3. Category-specific extensions using inheritance (extends)
export interface CelebrationItem extends BaseItem {
  category: 'celebration';
  celebrationType: 'birthday' | 'anniversary';
  originalYear?: number;     // e.g. 2001 (used to calculate "turning 25")
}

export interface HouseholdItem extends BaseItem {
  category: 'household';
  cycleDays: number;         // Earliest alert cycle (e.g. 90 for 3-4 months)
  windowMaxDays?: number;    // Optional upper window bound (e.g. 120 for 3-4 months)
  householdGroup?: HouseholdGroup;
  lastServicedDate?: string; // Last completion date ('YYYY-MM-DD')
  serviceHistory: string[];  // List of past service entries ('YYYY-MM-DD' or 'YYYY-MM-DD · note')
}

export interface VehicleItem extends BaseItem {
  category: 'vehicle';
  vehicleType: VehicleType;
  purchaseDate: string;      // 'YYYY-MM-DD'
  odometerKm?: number;
  lastServiceDate?: string;
  serviceStages: VehicleServiceStage[];
  airCheckCycleDays?: number;
  airCheckNextDate?: string;
  pucDueDate?: string;
  insuranceDueDate?: string;
  serviceHistory: string[];  // Minimal service history entries
}

export type PantryGroup =
  | 'Grains & Pulses'
  | 'Oils & Spices'
  | 'Dairy & Beverages'
  | 'Snacks & Packaged'
  | 'Other';

export interface PantryPreset {
  id: string;
  name: string;
  group: PantryGroup;
}

export type StockState = 'fresh' | 'low' | 'restock';
export type SpareCylinderState = 'full' | 'empty' | 'booked';

export interface PantryItem extends BaseItem {
  category: 'pantry';
  isLpgCylinder?: boolean;   // Flag for the gas cylinder card
  installedDate?: string;    // Connection date
  expectedBurnDays?: number; // Burn duration (default: 45 days)
  hasBackup?: boolean;       // Legacy spare flag (synced with spareState === 'full')
  cylinderCount?: 1 | 2;     // 2-cylinder setup by default, 1 optional
  spareState?: SpareCylinderState; // 'full' -> 'empty' -> 'booked'
  spareBookedDate?: string;  // 'YYYY-MM-DD' when booked
  trackExpiry?: boolean;     // Optional expiry/run-out date tracking
  pantryGroup?: PantryGroup; // Sub-category for grouped pantry supplies
  quantity?: string;         // e.g. '1 kg', '0.5 kg', '1 L'
  needsRestock?: boolean;    // True when marked low / added to Shopping List
  stockState?: StockState;   // 3-state: fresh -> low -> restock
  lastCycleDays?: number;    // Remembers how many days it took last time
}

export interface SubscriptionItem extends BaseItem {
  category: 'subscription';
  isTrial: boolean;          // true = Free Trial, false = Recurring or Pass
  autoRenew?: boolean;       // false = Promo / coin pass / non-renewing
  noBillingDate?: boolean;   // true = no next billing or expiry date tracked
  cost: number;              // Numeric amount (e.g. 199.00)
  currency?: CurrencyCode;   // 'INR' | 'USD' (default 'INR')
  billingCycle?: BillingCycle; // 'monthly' | 'quarterly' | 'yearly'
  paymentMethod?: string;    // e.g. "UPI AutoPay", "Credit Card"
  cancelUrl?: string;        // Deep-link to cancellation portal
}

export interface AppointmentItem extends BaseItem {
  category: 'appointment';
  time: string;              // 24-hr format: "16:30"
  location?: string;         // Clinic or meeting address
}

export interface GeneralItem extends BaseItem {
  category: 'general';
}

// 4. Discriminated Union: The master type for any item in the app
export type EKeepItem = 
  | CelebrationItem 
  | HouseholdItem 
  | VehicleItem
  | PantryItem 
  | SubscriptionItem 
  | AppointmentItem
  | GeneralItem;

export interface RoutineItem {
  id: string;
  title: string;
  time: string;                // 24-hr 'HH:MM', e.g. '10:00'
  lastCompletedDate?: string;  // 'YYYY-MM-DD' — scratched off for today if equal to today
  notificationId?: string;
  createdAt: string;
}

export interface ShoppingExtraItem {
  id: string;
  title: string;
  quantity?: string;
  createdAt: string;
}