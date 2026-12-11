export type TheAsset = {
  pawn_date: Date | null
  pawn_money: string
  total_days: number
  redemption_date: Date | null
}

export type TheAssetItem = {
  id: string
  pawn_money: string
  total_days: number
  pawn_date: Date
  redemption_date: Date
}

export type LegacyAssetItem = {
  id: string
  pawn_money: string
}
