export const DAYS_PER_MONTH = 30
export const ONE_DAY_MS = 24 * 60 * 60 * 1000
export const INTEREST_ROUNDING_UNIT = 1000

/**
 * Normalize a Date to UTC midnight of its local calendar date to avoid
 * hour-of-day, timezone offset, and DST drift when subtracting dates.
 */
function toCalendarUtcMs(date: Date | null | undefined, label: string): number {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new Error(`${label} không hợp lệ`)
  }
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
}

/**
 * Calculate billable pawn days: max(1, calendarDays(pawnDate -> redemptionDate)).
 * Throws if either date is invalid or if redemptionDate is before pawnDate.
 */
export function calculatePawnDays(
  pawnDate: Date | null | undefined,
  redemptionDate: Date | null | undefined
): number {
  const pawnUtc = toCalendarUtcMs(pawnDate, 'Ngày cầm')
  const redemptionUtc = toCalendarUtcMs(redemptionDate, 'Ngày chuộc')

  if (redemptionUtc < pawnUtc) {
    throw new Error('Ngày chuộc không được trước ngày cầm')
  }

  const calendarDays = (redemptionUtc - pawnUtc) / ONE_DAY_MS
  return Math.max(1, calendarDays)
}

/**
 * Round interest to the nearest 1,000 VND.
 */
export function roundInterest(interest: number): number {
  if (!Number.isFinite(interest) || interest < 0) {
    throw new Error('Tiền lãi không hợp lệ')
  }
  return Math.round(interest / INTEREST_ROUNDING_UNIT) * INTEREST_ROUNDING_UNIT
}

/**
 * Calculate unrounded simple daily interest using a fixed 30-day month.
 */
export function calculateRawInterest(
  principal: number,
  monthlyRate: number,
  totalDays: number
): number {
  if (!Number.isFinite(principal) || principal < 0) {
    throw new Error('Số tiền cầm không hợp lệ')
  }
  if (!Number.isFinite(monthlyRate) || monthlyRate < 0) {
    throw new Error('Lãi suất không hợp lệ')
  }
  if (!Number.isFinite(totalDays) || !Number.isInteger(totalDays) || totalDays < 1) {
    throw new Error('Số ngày tính lãi không hợp lệ')
  }

  return (principal * monthlyRate * totalDays) / DAYS_PER_MONTH
}

/**
 * Calculate rounded interest for a single pawn item.
 */
export function calculateInterestAmount(
  principal: number,
  monthlyRate: number,
  totalDays: number
): number {
  return roundInterest(calculateRawInterest(principal, monthlyRate, totalDays))
}

export function parseMoneyValue(amount: string): number {
  const raw = amount.trim()
  if (!raw) {
    return 0
  }
  const normalized = raw.replace(/,/g, '')
  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    throw new Error('Số tiền cầm không hợp lệ')
  }
  const value = Number(normalized)
  if (!Number.isFinite(value)) {
    throw new Error('Số tiền cầm không hợp lệ')
  }
  return value
}

export function formatMoney(value: number): string {
  return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}
