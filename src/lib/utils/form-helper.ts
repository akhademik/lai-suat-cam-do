import type { LegacyAssetItem, TheAsset, TheAssetItem } from '../types/pawn-shop'
import {
  calculateInterestAmount,
  calculatePawnDays,
  formatMoney,
  parseMoneyValue,
} from './interest-calculator'

export const total_pawn_days = (
  pawn_date: Date | null | undefined,
  redemption_date: Date | null | undefined
): number => {
  return calculatePawnDays(pawn_date, redemption_date)
}

export const format_money_input = (input: string) => {
  input = input
    .replace(/\D/g, '') // remove all non-digit
    .replace(/^0+/, '') // remove leading zero
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',') // insert ',' every 3 digits for thousand separators
  return input
}

export const final_interest = (pawn_money_str: string, days: number, interest: number = 0.05) => {
  const pawn_money = parseMoneyValue(pawn_money_str)
  return calculateInterestAmount(pawn_money, interest, days)
}

export const number_to_string = (number: number | string) => {
  return typeof number === 'number'
    ? formatMoney(number)
    : number.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

export const final_money = (pawn_money_str: string, interest: number) => {
  const pawn_money = parseMoneyValue(pawn_money_str)
  return number_to_string(pawn_money + interest)
}

export const resolve_item_days = (item: TheAssetItem): number => {
  const pawnDate = item.pawn_date instanceof Date ? item.pawn_date : new Date(item.pawn_date)
  const redemptionDate =
    item.redemption_date instanceof Date ? item.redemption_date : new Date(item.redemption_date)
  return total_pawn_days(pawnDate, redemptionDate)
}

export const calculate_multiple_totals = (
  items: TheAssetItem[],
  rate: number
): { totalPrincipal: number; totalInterest: number; totalPayable: number } => {
  let totalPrincipal = 0
  let totalInterest = 0

  for (const item of items) {
    const days = resolve_item_days(item)
    const principal = parseMoneyValue(item.pawn_money)
    const interest = calculateInterestAmount(principal, rate, days)
    totalPrincipal += principal
    totalInterest += interest
  }

  return {
    totalPrincipal,
    totalInterest,
    totalPayable: totalPrincipal + totalInterest,
  }
}

const create_default_dates = () => {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const first_of_month = new Date(today.getFullYear(), today.getMonth(), 1)
  return { first_of_month, today }
}

const is_valid_date = (date: unknown): date is Date => {
  return date instanceof Date && !Number.isNaN(date.getTime())
}

export const init_asset = (): TheAsset => {
  const { first_of_month, today } = create_default_dates()

  const defaultAsset: TheAsset = {
    pawn_date: first_of_month,
    pawn_money: '',
    total_days: total_pawn_days(first_of_month, today),
    redemption_date: today,
  }

  if (typeof sessionStorage === 'undefined') {
    return defaultAsset
  }

  const save_asset = sessionStorage.getItem('asset')
  if (!save_asset) {
    return defaultAsset
  }

  try {
    const parsed = JSON.parse(save_asset)
    if (!parsed || typeof parsed !== 'object') {
      return defaultAsset
    }

    const record = parsed as Partial<TheAsset>
    const parsedPawnDate = record.pawn_date ? new Date(record.pawn_date) : null
    const parsedRedemptionDate = record.redemption_date ? new Date(record.redemption_date) : null
    const pawn_date = is_valid_date(parsedPawnDate) ? parsedPawnDate : null
    const redemption_date = is_valid_date(parsedRedemptionDate) ? parsedRedemptionDate : null
    const pawn_money =
      typeof record.pawn_money === 'string' ? format_money_input(record.pawn_money) : ''

    if (!pawn_date || !redemption_date) {
      // Do not substitute default dates when stored dates are missing/invalid; keep pawn_money and let UI report the error
      return {
        pawn_date,
        pawn_money,
        total_days: 0,
        redemption_date,
      }
    }

    let total_days = 0
    try {
      total_days = total_pawn_days(pawn_date, redemption_date)
    } catch {
      total_days = 0
    }

    return {
      pawn_date,
      pawn_money,
      total_days,
      redemption_date,
    }
  } catch {
    return defaultAsset
  }
}

export const load_asset_array_state = (): {
  items: TheAssetItem[]
  legacyItems: LegacyAssetItem[]
} => {
  if (typeof sessionStorage === 'undefined') {
    return { items: [], legacyItems: [] }
  }

  const saved_array = sessionStorage.getItem('asset-array')
  if (!saved_array) {
    return { items: [], legacyItems: [] }
  }

  try {
    const parsed = JSON.parse(saved_array)
    if (!Array.isArray(parsed)) {
      return { items: [], legacyItems: [] }
    }

    const items: TheAssetItem[] = []
    const legacyItems: LegacyAssetItem[] = []
    const pushLegacyIfNonEmpty = (id: string, pawn_money: string) => {
      if (pawn_money) {
        // Preserve entries with missing/invalid/reversed dates for explicit user re-dating, without reusing stale total_days
        legacyItems.push({ id, pawn_money })
      }
    }

    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue
      const item = entry as Partial<TheAssetItem>
      if (typeof item.id !== 'string' || typeof item.pawn_money !== 'string') continue

      const formattedMoney = format_money_input(item.pawn_money)
      if (!item.pawn_date || !item.redemption_date) {
        pushLegacyIfNonEmpty(item.id, formattedMoney)
        continue
      }

      const pawn_date = new Date(item.pawn_date)
      const redemption_date = new Date(item.redemption_date)
      if (!is_valid_date(pawn_date) || !is_valid_date(redemption_date)) {
        pushLegacyIfNonEmpty(item.id, formattedMoney)
        continue
      }

      try {
        const recalculatedDays = total_pawn_days(pawn_date, redemption_date)
        items.push({
          id: item.id,
          pawn_money: formattedMoney,
          total_days: recalculatedDays,
          pawn_date,
          redemption_date,
        })
      } catch {
        pushLegacyIfNonEmpty(item.id, formattedMoney)
      }
    }

    return { items, legacyItems }
  } catch {
    return { items: [], legacyItems: [] }
  }
}

export const init_asset_array = (): TheAssetItem[] => {
  return load_asset_array_state().items
}
