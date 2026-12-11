import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { INTEREST_RATES } from '../src/lib/config/interest-rates'
import type { TheAssetItem } from '../src/lib/types/pawn-shop'
import {
  calculate_multiple_totals,
  final_interest,
  final_money,
  init_asset,
  init_asset_array,
  load_asset_array_state,
  resolve_item_days,
  total_pawn_days,
} from '../src/lib/utils/form-helper'
import {
  calculateInterestAmount,
  calculatePawnDays,
  calculateRawInterest,
  parseMoneyValue,
  roundInterest,
} from '../src/lib/utils/interest-calculator'

const localDate = (year: number, month: number, day: number, hour = 0, minute = 0) =>
  new Date(year, month - 1, day, hour, minute, 0, 0)

function createMockSessionStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial))
  return {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null
    },
    setItem(key: string, value: string) {
      store.set(key, value)
    },
    removeItem(key: string) {
      store.delete(key)
    },
    clear() {
      store.clear()
    },
  }
}

describe('Pawn days calculation', () => {
  it('returns 1 day when pawn date and redemption date are the same calendar day', () => {
    assert.equal(total_pawn_days(localDate(2026, 12, 1), localDate(2026, 12, 1)), 1)
    assert.equal(total_pawn_days(localDate(2026, 12, 1, 22, 30), localDate(2026, 12, 1, 8, 0)), 1)
  })

  it('returns 1 day when redemption date is 1 calendar day after pawn date', () => {
    assert.equal(total_pawn_days(localDate(2026, 12, 1), localDate(2026, 12, 2)), 1)
    assert.equal(total_pawn_days(localDate(2026, 12, 1, 23, 59), localDate(2026, 12, 2, 0, 1)), 1)
  })

  it('returns 2 days when redemption date is 2 calendar days after pawn date', () => {
    assert.equal(total_pawn_days(localDate(2026, 12, 1), localDate(2026, 12, 3)), 2)
    assert.equal(total_pawn_days(localDate(2026, 12, 1, 0, 1), localDate(2026, 12, 3, 23, 59)), 2)
  })

  it('calculates exact calendar days across same month and across year boundary', () => {
    assert.equal(total_pawn_days(localDate(2026, 12, 1), localDate(2026, 12, 10)), 9)
    assert.equal(total_pawn_days(localDate(2026, 12, 1), localDate(2027, 1, 13)), 43)
  })

  it('handles 28, 29, 30, and 31-day months accurately', () => {
    // 28-day February (non-leap year)
    assert.equal(total_pawn_days(localDate(2025, 2, 1), localDate(2025, 3, 1)), 28)
    assert.equal(total_pawn_days(localDate(2025, 2, 1), localDate(2025, 2, 28)), 27)

    // 29-day February (leap year)
    assert.equal(total_pawn_days(localDate(2024, 2, 1), localDate(2024, 3, 1)), 29)
    assert.equal(total_pawn_days(localDate(2024, 2, 1), localDate(2024, 2, 29)), 28)

    // 30-day month (April)
    assert.equal(total_pawn_days(localDate(2026, 4, 1), localDate(2026, 5, 1)), 30)

    // 31-day month (January)
    assert.equal(total_pawn_days(localDate(2026, 1, 1), localDate(2026, 2, 1)), 31)
  })

  it('handles crossing New Year accurately', () => {
    assert.equal(total_pawn_days(localDate(2026, 12, 31), localDate(2027, 1, 1)), 1)
    assert.equal(total_pawn_days(localDate(2026, 12, 30), localDate(2027, 1, 2)), 3)
  })

  it('handles DST transition dates without off-by-one drift', () => {
    // US spring-forward (23h day) and fall-back (25h day) dates
    assert.equal(total_pawn_days(localDate(2026, 3, 8), localDate(2026, 3, 9)), 1)
    assert.equal(total_pawn_days(localDate(2026, 3, 7), localDate(2026, 3, 9)), 2)
    assert.equal(total_pawn_days(localDate(2026, 11, 1), localDate(2026, 11, 2)), 1)
    assert.equal(total_pawn_days(localDate(2026, 10, 31), localDate(2026, 11, 2)), 2)
  })

  it('throws an explicit error when redemption date is before pawn date (never uses Math.abs)', () => {
    assert.throws(
      () => total_pawn_days(localDate(2026, 12, 10), localDate(2026, 12, 1)),
      /Ngày chuộc không được trước ngày cầm/
    )
    assert.throws(
      () => calculatePawnDays(localDate(2027, 1, 1), localDate(2026, 12, 31)),
      /Ngày chuộc không được trước ngày cầm/
    )
  })

  it('throws an explicit error for invalid dates', () => {
    assert.throws(
      () => total_pawn_days(new Date('invalid'), localDate(2026, 12, 1)),
      /không hợp lệ/
    )
    assert.throws(
      () => total_pawn_days(localDate(2026, 12, 1), new Date('invalid')),
      /không hợp lệ/
    )
    assert.throws(
      () => total_pawn_days(null as unknown as Date, localDate(2026, 12, 1)),
      /không hợp lệ/
    )
    assert.throws(
      () => total_pawn_days(localDate(2026, 12, 1), undefined as unknown as Date),
      /không hợp lệ/
    )
  })
})

describe('Pawn interest calculation and rounding', () => {
  const principalStr = '10,000,000'
  const principalValue = parseMoneyValue(principalStr)

  const expectedCases = [
    { rate: 0.05, days: 1, expectedInterest: 17000, expectedTotal: '10,017,000' },
    { rate: 0.05, days: 9, expectedInterest: 150000, expectedTotal: '10,150,000' },
    { rate: 0.05, days: 30, expectedInterest: 500000, expectedTotal: '10,500,000' },
    { rate: 0.05, days: 43, expectedInterest: 717000, expectedTotal: '10,717,000' },
    { rate: 0.045, days: 43, expectedInterest: 645000, expectedTotal: '10,645,000' },
    { rate: 0.04, days: 43, expectedInterest: 573000, expectedTotal: '10,573,000' },
  ]

  for (const { rate, days, expectedInterest, expectedTotal } of expectedCases) {
    it(`calculates ${expectedInterest} VND interest for 10,000,000 at ${
      rate * 100
    }% over ${days} days`, () => {
      const rateConfig = INTEREST_RATES.find(r => r.value === rate)
      if (!rateConfig) {
        throw new Error(`Rate ${rate} should exist in INTEREST_RATES`)
      }

      const viaFormHelper = final_interest(principalStr, days, rate)
      const viaCoreFn = calculateInterestAmount(principalValue, rateConfig.value, days)
      const viaRawAndRound = roundInterest(
        calculateRawInterest(principalValue, rateConfig.value, days)
      )

      assert.equal(viaFormHelper, expectedInterest)
      assert.equal(viaCoreFn, expectedInterest)
      assert.equal(viaRawAndRound, expectedInterest)
      assert.equal(final_money(principalStr, viaFormHelper), expectedTotal)
    })
  }

  it('rounds only after multiplying by totalDays (never per-day rounding)', () => {
    // 10,000,000 * 5% / 30 = 16,666.67/day (would be 17,000 * 9 = 153,000 if rounded daily)
    // Correct result rounds at the end: 150,000
    assert.equal(final_interest('10,000,000', 9, 0.05), 150000)
  })

  it('keeps single mode and multiple mode totals consistent', () => {
    const start1 = localDate(2026, 12, 1)
    const end1 = localDate(2026, 12, 10) // 9 days
    const start2 = localDate(2026, 12, 1)
    const end2 = localDate(2027, 1, 13) // 43 days

    const items = [
      {
        id: '1',
        pawn_money: '10,000,000',
        total_days: 999, // intentionally stale to verify date recalculation takes precedence
        pawn_date: start1,
        redemption_date: end1,
      },
      {
        id: '2',
        pawn_money: '10,000,000',
        total_days: 999,
        pawn_date: start2,
        redemption_date: end2,
      },
    ]

    assert.equal(resolve_item_days(items[0]), 9)
    assert.equal(resolve_item_days(items[1]), 43)

    for (const rate of INTEREST_RATES) {
      const single1Interest = final_interest('10,000,000', 9, rate.value)
      const single2Interest = final_interest('10,000,000', 43, rate.value)
      const expectedTotalInterest = single1Interest + single2Interest
      const expectedTotalPayable = 10_000_000 + single1Interest + (10_000_000 + single2Interest)

      const multipleTotals = calculate_multiple_totals(items, rate.value)

      assert.equal(multipleTotals.totalPrincipal, 20_000_000)
      assert.equal(multipleTotals.totalInterest, expectedTotalInterest)
      assert.equal(multipleTotals.totalPayable, expectedTotalPayable)
    }
  })

  it('rejects invalid day counts, missing dates on item, or negative/invalid principal', () => {
    assert.throws(() => final_interest('10,000,000', 0, 0.05), /Số ngày tính lãi không hợp lệ/)
    assert.throws(() => final_interest('10,000,000', -3, 0.05), /Số ngày tính lãi không hợp lệ/)
    assert.throws(() => calculateInterestAmount(-1000, 0.05, 1), /Số tiền cầm không hợp lệ/)
    assert.throws(() => parseMoneyValue('abc'), /Số tiền cầm không hợp lệ/)
    assert.throws(
      () =>
        resolve_item_days({
          id: 'missing-dates',
          pawn_money: '10,000,000',
          total_days: 10,
        } as unknown as TheAssetItem),
      /không hợp lệ/
    )
  })
})

describe('sessionStorage hydration safety', () => {
  const originalSessionStorage = globalThis.sessionStorage

  afterEach(() => {
    if (originalSessionStorage === undefined) {
      // @ts-expect-error restoring undefined global
      delete globalThis.sessionStorage
    } else {
      globalThis.sessionStorage = originalSessionStorage
    }
  })

  it('recalculates asset.total_days from saved dates instead of trusting stale sessionStorage total_days', () => {
    const mockStorage = createMockSessionStorage({
      asset: JSON.stringify({
        pawn_date: localDate(2026, 12, 1).toISOString(),
        redemption_date: localDate(2026, 12, 10).toISOString(),
        pawn_money: '10,000,000',
        total_days: 10, // old buggy +1 value
      }),
    })
    globalThis.sessionStorage = mockStorage as unknown as Storage

    const asset = init_asset()
    assert.equal(asset.total_days, 9)
    assert.equal(asset.pawn_money, '10,000,000')
  })

  it('does not substitute default dates when saved single asset has invalid or missing dates', () => {
    const mockStorage = createMockSessionStorage({
      asset: JSON.stringify({
        pawn_date: 'not-a-date',
        redemption_date: localDate(2026, 12, 10).toISOString(),
        pawn_money: '10,000,000',
        total_days: 10,
      }),
    })
    globalThis.sessionStorage = mockStorage as unknown as Storage

    const asset = init_asset()
    assert.equal(asset.pawn_money, '10,000,000')
    assert.equal(asset.pawn_date, null)
    assert.ok(asset.redemption_date instanceof Date)
    assert.equal(asset.total_days, 0)
    assert.throws(
      () => total_pawn_days(asset.pawn_date, asset.redemption_date),
      /Ngày cầm không hợp lệ/
    )
  })

  it('keeps reversed dates and sets total_days to 0 for single asset error handling', () => {
    const mockStorage = createMockSessionStorage({
      asset: JSON.stringify({
        pawn_date: localDate(2026, 12, 10).toISOString(),
        redemption_date: localDate(2026, 12, 1).toISOString(),
        pawn_money: '10,000,000',
        total_days: 10,
      }),
    })
    globalThis.sessionStorage = mockStorage as unknown as Storage

    const asset = init_asset()
    assert.equal(asset.pawn_money, '10,000,000')
    assert.equal(asset.total_days, 0)
    assert.throws(
      () => total_pawn_days(asset.pawn_date, asset.redemption_date),
      /Ngày chuộc không được trước ngày cầm/
    )
  })

  it('recalculates valid asset-array items and preserves entries with missing, invalid, or reversed dates in legacyItems', () => {
    const mockStorage = createMockSessionStorage({
      'asset-array': JSON.stringify([
        {
          id: 'legacy-no-dates',
          pawn_money: '10,000,000',
          total_days: 10, // stale old value without dates -> kept in legacyItems without total_days
        },
        {
          id: 'invalid-dates',
          pawn_money: '7,000,000',
          total_days: 15,
          pawn_date: 'not-a-date',
          redemption_date: localDate(2026, 12, 10).toISOString(),
        },
        {
          id: 'valid-with-stale-days',
          pawn_money: '10,000,000',
          total_days: 44, // old buggy +1 value -> must be recalculated to 43
          pawn_date: localDate(2026, 12, 1).toISOString(),
          redemption_date: localDate(2027, 1, 13).toISOString(),
        },
        {
          id: 'reversed-dates',
          pawn_money: '5,000,000',
          total_days: 5,
          pawn_date: localDate(2026, 12, 10).toISOString(),
          redemption_date: localDate(2026, 12, 1).toISOString(),
        },
      ]),
    })
    globalThis.sessionStorage = mockStorage as unknown as Storage

    const state = load_asset_array_state()
    assert.equal(state.items.length, 1)
    assert.equal(state.items[0].id, 'valid-with-stale-days')
    assert.equal(state.items[0].total_days, 43)

    assert.equal(state.legacyItems.length, 3)
    assert.equal(state.legacyItems[0].id, 'legacy-no-dates')
    assert.equal(state.legacyItems[0].pawn_money, '10,000,000')
    assert.equal(state.legacyItems[1].id, 'invalid-dates')
    assert.equal(state.legacyItems[1].pawn_money, '7,000,000')
    assert.equal(state.legacyItems[2].id, 'reversed-dates')
    assert.equal(state.legacyItems[2].pawn_money, '5,000,000')

    const itemsOnly = init_asset_array()
    assert.equal(itemsOnly.length, 1)
    assert.equal(itemsOnly[0].id, 'valid-with-stale-days')
    assert.equal(itemsOnly[0].total_days, 43)
  })
})
