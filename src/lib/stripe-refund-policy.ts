type IntentLike = {
  transfer_data?: { destination?: string | { id: string } | null } | null
  application_fee_amount?: number | null
}

/** Flags valid only for destination charges; empty for charges kept on the platform. */
export function refundTransferOptions(intent: IntentLike) {
  if (!intent.transfer_data?.destination) return {}
  return {
    reverse_transfer: true as const,
    ...(intent.application_fee_amount ? { refund_application_fee: true as const } : {}),
  }
}
