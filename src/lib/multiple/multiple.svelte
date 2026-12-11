<script lang="ts">
  import CDateInput from '$lib/common/c-date-input.svelte'
  import CPawnMoney from '$lib/common/c-pawn-money.svelte'
  import type { LegacyAssetItem, TheAsset, TheAssetItem } from '$lib/types/pawn-shop'
  import { init_asset, load_asset_array_state, total_pawn_days } from '$lib/utils/form-helper'
  import MultipleResult from './components/multiple-result.svelte'

  const asset: TheAsset = init_asset()
  const initial_state = load_asset_array_state()
  let asset_array: TheAssetItem[] = initial_state.items
  let legacy_items: LegacyAssetItem[] = initial_state.legacyItems
  let date_error = ''

  const on_add_click = () => {
    if (!asset.pawn_money || date_error || !asset.pawn_date || !asset.redemption_date) return

    const pawnDate = new Date(asset.pawn_date)
    const redemptionDate = new Date(asset.redemption_date)
    const days = total_pawn_days(pawnDate, redemptionDate)
    asset_array = [
      ...asset_array,
      {
        id: crypto.randomUUID(),
        pawn_money: asset.pawn_money,
        total_days: days,
        pawn_date: pawnDate,
        redemption_date: redemptionDate,
      },
    ]

    asset.pawn_money = ''
  }

  const apply_dates_to_legacy_items = () => {
    if (!legacy_items.length || date_error || !asset.pawn_date || !asset.redemption_date) return

    const pawnDate = new Date(asset.pawn_date)
    const redemptionDate = new Date(asset.redemption_date)
    const days = total_pawn_days(pawnDate, redemptionDate)
    const migrated: TheAssetItem[] = legacy_items.map(item => ({
      id: item.id,
      pawn_money: item.pawn_money,
      total_days: days,
      pawn_date: pawnDate,
      redemption_date: redemptionDate,
    }))

    asset_array = [...asset_array, ...migrated]
    legacy_items = []
  }

  const discard_legacy_items = () => {
    legacy_items = []
  }

  const clear_all_items = () => {
    asset_array = []
    legacy_items = []
  }

  const handle_delete = (event: CustomEvent<number>) => {
    const item_index = event.detail
    asset_array.splice(item_index, 1)
    asset_array = asset_array
  }

  $: {
    try {
      asset.total_days = total_pawn_days(asset.pawn_date, asset.redemption_date)
      date_error = ''
    } catch (error) {
      asset.total_days = 0
      date_error = error instanceof Error ? error.message : 'Ngày không hợp lệ'
    }
  }
  $: sessionStorage.setItem('asset-array', JSON.stringify([...asset_array, ...legacy_items]))
</script>

<div class="flex w-full flex-col gap-4 sm:max-w-4xl sm:flex-row-reverse">
  <MultipleResult
    {asset_array}
    on:delete={handle_delete} />
  <div class="flex w-full flex-col gap-3 sm:justify-center sm:gap-4 sm:border sm:p-2">
    {#if legacy_items.length > 0}
      <div class="flex flex-col gap-2 border border-yellow-400 bg-slate-800/60 p-2 text-sm">
        <p class="text-yellow-300">
          Có {legacy_items.length} khoản cầm đã lưu ({legacy_items
            .map(item => item.pawn_money)
            .join(', ')}) thiếu ngày hoặc có ngày không hợp lệ nên chưa thể tính lại lãi chính xác.
        </p>
        <div class="flex flex-wrap gap-2">
          <button
            disabled={Boolean(date_error)}
            on:click={apply_dates_to_legacy_items}
            class="border border-yellow-400 px-2 py-1 font-bold text-yellow-300 disabled:cursor-not-allowed disabled:opacity-50"
            >Áp dụng ngày đang chọn</button>
          <button
            on:click={discard_legacy_items}
            class="border border-white px-2 py-1">Bỏ qua</button>
        </div>
      </div>
    {/if}
    <CPawnMoney bind:value={asset.pawn_money} />
    <CDateInput
      name="Ngày Cầm"
      bind:value={asset.pawn_date} />
    <CDateInput
      name="Ngày Chuộc"
      bind:value={asset.redemption_date} />
    <div class="flex flex-col gap-1">
      <p>Số Ngày Cầm</p>
      <input
        class="border border-white bg-slate-600 px-2 py-1 font-bold tracking-widest text-yellow-300 sm:h-12"
        disabled
        type="text"
        value={date_error ? '' : asset.total_days} />
      {#if date_error}
        <p class="text-sm text-red-400">{date_error}</p>
      {/if}
    </div>
    <div class="flex items-center justify-center gap-3">
      <button
        on:click={clear_all_items}
        class="w-20 border border-white px-3 py-1 text-lg font-bold">Xoá</button>
      <button
        disabled={Boolean(date_error) || !asset.pawn_money}
        on:click={on_add_click}
        class="w-20 border border-white px-3 py-1 text-lg font-bold disabled:cursor-not-allowed disabled:opacity-50"
        >Thêm</button>
    </div>
  </div>
</div>
