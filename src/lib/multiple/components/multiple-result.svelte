<script lang="ts">
  import { INTEREST_RATES } from '$lib/config/interest-rates'
  import type { TheAssetItem } from '$lib/types/pawn-shop'
  import {
    calculate_multiple_totals,
    final_interest,
    final_money,
    number_to_string,
    resolve_item_days,
  } from '$lib/utils/form-helper'
  import { createEventDispatcher } from 'svelte'

  export let asset_array: TheAssetItem[]

  const dispatch = createEventDispatcher()

  $: computed_items = asset_array.map(item => {
    const total_days = resolve_item_days(item)
    const rates = INTEREST_RATES.map(rate => {
      const interest = final_interest(item.pawn_money, total_days, rate.value)
      return {
        label: rate.label,
        interest,
        total: final_money(item.pawn_money, interest),
      }
    })
    return {
      id: item.id,
      pawn_money: item.pawn_money,
      total_days,
      rates,
    }
  })

  $: summary_totals = INTEREST_RATES.map(rate => ({
    label: rate.label.replace(/\s+/g, ''),
    ...calculate_multiple_totals(asset_array, rate.value),
  }))
</script>

<div class="flex w-full flex-col justify-center gap-2 border border-white p-2">
  <h1 class="py-3 text-center text-2xl font-bold sm:text-3xl">CẦM ĐỒ NGỌC MAI</h1>
  {#if computed_items.length}
    <ul class="flex flex-col gap-3 sm:pt-12">
      {#each computed_items as item, item_index (item.id)}
        <li>
          <section class="grid grid-cols-[20%_40%_40%]">
            <span
              ><button
                class="underline hover:text-red-500 hover:line-through"
                on:click={() => dispatch('delete', item_index)}
                >Món {item_index + 1}:
              </button></span>
            <span class="text-end">{item.total_days} ngày</span>
            <span class="text-end">{item.pawn_money}</span>
          </section>
          {#each item.rates as rate (rate.label)}
            <section class="grid grid-cols-[12%_48%_40%]">
              <p class="text-end">{rate.label}</p>
              <p class="text-end text-red-400">({number_to_string(rate.interest)})</p>
              <p class="text-end font-bold">{rate.total}</p>
            </section>
          {/each}
        </li>
      {/each}

      <hr />
      <section class="grid grid-cols-2">
        <p>Tổng:</p>
        <section class="text-end">
          {#each summary_totals as summary (summary.label)}
            <section class="grid grid-cols-[20%_80%] items-center">
              <span class="text-end">{summary.label}</span>
              <span class="text-xl font-bold text-green-300"
                >{number_to_string(summary.totalPayable)}</span>
            </section>
          {/each}
        </section>
      </section>
    </ul>
  {/if}
</div>
