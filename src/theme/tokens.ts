// src/theme/tokens.ts
import { Platform, StatusBar } from 'react-native';
import { CurrencyCode, ItemCategory } from '../types';

/**
 * Top Spacing Controls (in pixels)
 * Adjust these numbers anytime to customize the top spacing across the whole app:
 * - screenTopPadding: Extra space below the status bar on main tabs (Timeline, E-Pantry, Household, etc.)
 * - modalTopPadding: Extra space below the status bar on Add pages, Settings, Detail & Picker modals
 * - androidStatusBarFallback: Minimum status bar height floor on Android modals
 */
export const TOP_SPACING = {
  screenTopPadding: 22,
  modalTopPadding: 22,
  androidStatusBarFallback: 36,
};

/** Standard hitSlop to ensure compact icons/links meet >=44-48dp touch targets */
export const HIT_SLOP = { top: 10, bottom: 10, left: 10, right: 10 };

export function getModalTopPadding(insetsTop: number): number {
  if (Platform.OS === 'android') {
    const statusBarBase = Math.max(
      insetsTop,
      StatusBar.currentHeight || 0,
      TOP_SPACING.androidStatusBarFallback
    );
    return statusBarBase + TOP_SPACING.modalTopPadding;
  }
  return TOP_SPACING.modalTopPadding;
}

export const COLORS = {
  bg: '#F5F6FA',
  surface: '#FFFFFF',
  surfaceMuted: '#EEF0F6',
  textPrimary: '#131B2E',
  textSecondary: '#4B5563',
  textMuted: '#8B93A7',
  border: '#E8EAF2',
  primary: '#131B2E',
  primaryAccent: '#5B4EF5',
  primaryAccentLight: '#EEF0FF',
  logoRed: '#E14B5A',
  logoBlue: '#131B2E',
  logoDot: '#5B4EF5',
  danger: '#E14B5A',
  dangerBg: '#FFF1F2',
  warning: '#D97706',
  warningBg: '#FEF3C7',
  success: '#059669',
  successBg: '#DCFCE7',
};

export function formatCurrency(amount: number, currency: CurrencyCode = 'INR'): string {
  if (currency === 'USD') {
    return `$${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  }
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export const CATEGORY_META: Record<
  ItemCategory,
  {
    label: string;
    shortLabel: string;
    color: string;
    bgColor: string;
    darkBgColor: string;
    description: string;
  }
> = {
  household: {
    label: 'Household',
    shortLabel: 'Household',
    color: '#059669',
    bgColor: '#DCFCE7',
    darkBgColor: '#123326',
    description: 'Filters, appliances, tank cleaning & home care',
  },
  vehicle: {
    label: 'Vehicle',
    shortLabel: 'Vehicle',
    color: '#0284C7',
    bgColor: '#E0F2FE',
    darkBgColor: '#0E2A3F',
    description: 'Service booklet, air check, PUC & insurance',
  },
  pantry: {
    label: 'E-Pantry',
    shortLabel: 'Pantry',
    color: '#D97706',
    bgColor: '#FEF3C7',
    darkBgColor: '#3A2A12',
    description: 'LPG cylinder burn & pantry stock',
  },
  subscription: {
    label: 'Subscriptions',
    shortLabel: 'Trials',
    color: '#E14B5A',
    bgColor: '#FFE4E6',
    darkBgColor: '#3B1822',
    description: 'Free trials & recurring auto-pay bills',
  },
  celebration: {
    label: 'Celebrations',
    shortLabel: 'Events',
    color: '#7C3AED',
    bgColor: '#EDE9FE',
    darkBgColor: '#2B1E4A',
    description: 'Birthdays & anniversaries',
  },
  appointment: {
    label: 'Appointments',
    shortLabel: 'Appts',
    color: '#4F46E5',
    bgColor: '#E0E7FF',
    darkBgColor: '#1E254D',
    description: 'Doctor visits, meetings & timed errands',
  },
  general: {
    label: 'General',
    shortLabel: 'Unsorted',
    color: '#64748B',
    bgColor: '#F1F5F9',
    darkBgColor: '#1E293B',
    description: 'Quick voice notes & uncategorized reminders',
  },
};
