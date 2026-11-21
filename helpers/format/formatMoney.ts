/**
 * Formats an amount into Nigerian Naira currency format (e.g. ₦1,500.00).
 * By default, negative wallet balances are clamped to ₦0.00 for client display,
 * while the underlying deficit remains embedded in the backend database ledger.
 */
export function formatMoney(
  amount: number | string | null | undefined,
  allowNegative: boolean = false
): string {
  const numericAmount = typeof amount === 'string' ? parseFloat(amount) : (amount ?? 0);
  if (isNaN(numericAmount)) return '₦0.00';

  if (!allowNegative && numericAmount < 0) {
    return '₦0.00';
  }

  if (numericAmount < 0) {
    return '-₦' + Math.abs(numericAmount).toLocaleString('en-NG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  return '₦' + numericAmount.toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
