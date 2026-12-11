<script lang="ts">
  import { INTEREST_RATES } from '$lib/config/interest-rates'
  import type { TheAsset } from '$lib/types/pawn-shop'
  import { final_interest, final_money, number_to_string } from '$lib/utils/form-helper'

  export let asset: TheAsset
  export let date_error = ''

  $: is_valid = Boolean(asset.pawn_money) && !date_error && asset.total_days >= 1
  $: rate_results = is_valid
    ? INTEREST_RATES.map(rate => {
        const interest = final_interest(asset.pawn_money, asset.total_days, rate.value)
        return {
          label: rate.label,
          interest,
          total: final_money(asset.pawn_money, interest),
        }
      })
    : []
</script>

<div class="flex w-full flex-col justify-center gap-2 border border-white p-2">
  <h1 class="py-3 text-center text-2xl font-bold sm:text-3xl">CẦM ĐỒ NGỌC MAI</h1>
  {#if is_valid}
    <section class="flex justify-between sm:pt-16">
      <p>Tiền gốc:</p>
      <p class="font-bold">{asset.pawn_money}</p>
    </section>
    {#each rate_results as row (row.label)}
      <section class="flex justify-between">
        <p>Lãi {row.label}:</p>
        <p class="text-red-500">
          {row.total && `(${number_to_string(row.interest)})`}
          <span class="px-2 text-white">-</span>
          <span class="font-bold text-green-300">{row.total}</span>
        </p>
      </section>
    {/each}
  {/if}
</div>
