// src/utils/dateUtils.ts

/**
 * Returns today's date formatted as a local ISO string: YYYY-MM-DD
 */
export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Adds N days to a date string (YYYY-MM-DD) and returns the new YYYY-MM-DD string
 */
export function addDaysToDate(dateString: string, daysToAdd: number): string {
  if (!dateString) return getTodayDateString();
  const [year, month, day] = dateString.split('-').map(Number);
  if (!year || !month || !day || Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(day)) {
    return dateString;
  }
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime())) return dateString;
  date.setDate(date.getDate() + daysToAdd);

  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Adds N calendar months to a date string (YYYY-MM-DD), clamping end-of-month cleanly
 * (e.g. Jan 31 + 1 month -> Feb 28/29 instead of overflowing into March).
 */
export function addMonthsToDate(dateString: string, monthsToAdd: number): string {
  const [year, month, day] = dateString.split('-').map(Number);
  if (!year || !month || !day) return dateString;
  const targetZeroMonth = month - 1 + monthsToAdd;
  const targetYear = year + Math.floor(targetZeroMonth / 12);
  const normalizedMonth = ((targetZeroMonth % 12) + 12) % 12;
  const lastDayOfTargetMonth = new Date(targetYear, normalizedMonth + 1, 0).getDate();
  const clampedDay = Math.min(day, lastDayOfTargetMonth);
  return `${targetYear}-${String(normalizedMonth + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

/**
 * Calculates the next occurrence of an annual event (Birthday/Anniversary).
 * Handles Feb 29 for non-leap years by mapping to Feb 28.
 */
export function getNextAnnualDate(originalDateString: string): string {
  const today = getTodayDateString();
  if (!originalDateString) return today;
  const currentYear = new Date().getFullYear();
  const [, monthStr, dayStr] = originalDateString.split('-');
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (!month || !day || Number.isNaN(month) || Number.isNaN(day)) {
    return today;
  }

  // Check leap year for Feb 29
  const isLeapYear = (year: number) => (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);

  const getValidDay = (year: number) => {
    if (month === 2 && day === 29 && !isLeapYear(year)) {
      return 28; // Fallback to Feb 28 on non-leap years
    }
    return day;
  };

  const currentYearCandidate = `${currentYear}-${String(month).padStart(2, '0')}-${String(getValidDay(currentYear)).padStart(2, '0')}`;

  if (currentYearCandidate >= today) {
    return currentYearCandidate;
  }

  const nextYear = currentYear + 1;
  return `${nextYear}-${String(month).padStart(2, '0')}-${String(getValidDay(nextYear)).padStart(2, '0')}`;
}

const HUMAN_SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/**
 * Formats 'YYYY-MM-DD' into '10 Dec 2026' (or '10 Dec' when includeYear=false)
 */
export function formatHumanDate(isoDate?: string, includeYear = true): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const mon = HUMAN_SHORT_MONTHS[m - 1] || '';
  return includeYear ? `${d} ${mon} ${y}` : `${d} ${mon}`;
}

/**
 * Converts a 24-hr time string ("16:30") to standard 12-hr format ("4:30 PM")
 */
export function formatTo12Hour(timeStr?: string): string {
  if (!timeStr) return '09:00 AM';
  const [hours, minutes] = timeStr.split(':').map(Number);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return '09:00 AM';
  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;
  const displayMinutes = String(minutes).padStart(2, '0');
  return `${displayHours}:${displayMinutes} ${period}`;
}

/**
 * Dynamic human countdown:
 * - "In 4 hours" / "Overdue by 2 hours" (for today's timed appointments)
 * - "Today", "Tomorrow", "In 5 days"
 * - "Overdue by 3 days"
 */
export function getRelativeTimeStatus(targetDateStr: string, appointmentTime?: string): {
  label: string;
  isOverdue: boolean;
  daysRemaining: number;
} {
  if (!targetDateStr) {
    return { label: 'Scheduled', isOverdue: false, daysRemaining: 0 };
  }
  const todayStr = getTodayDateString();
  const [tYear, tMonth, tDay] = targetDateStr.split('-').map(Number);
  if (!tYear || !tMonth || !tDay || Number.isNaN(tYear) || Number.isNaN(tMonth) || Number.isNaN(tDay)) {
    return { label: targetDateStr, isOverdue: false, daysRemaining: 0 };
  }

  // Set to local noon to avoid daylight saving or midnight timezone shifts
  const targetDate = new Date(tYear, tMonth - 1, tDay, 12, 0, 0);
  const [cYear, cMonth, cDay] = todayStr.split('-').map(Number);
  const currentDate = new Date(cYear, cMonth - 1, cDay, 12, 0, 0);

  const diffMs = targetDate.getTime() - currentDate.getTime();
  const daysDiff = Math.round(diffMs / (1000 * 60 * 60 * 24));
  if (Number.isNaN(daysDiff)) {
    return { label: targetDateStr, isOverdue: false, daysRemaining: 0 };
  }

  // If it's today and has a specific appointment time, calculate exact hours
  if (daysDiff === 0 && appointmentTime) {
    const [hours, minutes] = appointmentTime.split(':').map(Number);
    if (!Number.isNaN(hours) && !Number.isNaN(minutes)) {
      const now = new Date();
      const eventTime = new Date(cYear, cMonth - 1, cDay, hours, minutes);
      const hoursDiff = Math.round((eventTime.getTime() - now.getTime()) / (1000 * 60 * 60));

      if (hoursDiff < 0) {
        return { label: `Overdue by ${Math.abs(hoursDiff)}h`, isOverdue: true, daysRemaining: 0 };
      }
      if (hoursDiff === 0) {
        return { label: 'Happening now', isOverdue: false, daysRemaining: 0 };
      }
      return { label: `In ${hoursDiff} hours`, isOverdue: false, daysRemaining: 0 };
    }
  }

  if (daysDiff < 0) {
    return { label: `Overdue by ${Math.abs(daysDiff)} days`, isOverdue: true, daysRemaining: daysDiff };
  }
  if (daysDiff === 0) {
    return { label: 'Today', isOverdue: false, daysRemaining: 0 };
  }
  if (daysDiff === 1) {
    return { label: 'Tomorrow', isOverdue: false, daysRemaining: 1 };
  }
  return { label: `In ${daysDiff} days`, isOverdue: false, daysRemaining: daysDiff };
}