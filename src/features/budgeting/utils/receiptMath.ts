export interface ReceiptLineInput {
  lineTotal: number;
  assigneeUserIds: string[];
}

export interface ParticipantShareRow {
  userId: string;
  itemsSubtotal: number;
  taxShare: number;
  serviceShare: number;
  totalShare: number;
}

export interface ReceiptTotalsInput {
  items: ReceiptLineInput[];
  tax: number;
  serviceCharge: number;
}

export interface ReceiptValidationResult {
  ok: boolean;
  message?: string;
}

function sortedUserIds(userIds: string[]): string[] {
  return [...new Set(userIds)].sort((a, b) => a.localeCompare(b));
}

export function splitAmountEqual(total: number, userIds: string[]): Record<string, number> {
  const sorted = sortedUserIds(userIds);
  if (total <= 0 || sorted.length === 0) return {};
  const base = Math.floor(total / sorted.length);
  let remainder = total - base * sorted.length;
  const result: Record<string, number> = {};
  for (const userId of sorted) {
    result[userId] = base + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder -= 1;
  }
  return result;
}

export function distributeProportional(pool: number, weights: Record<string, number>): Record<string, number> {
  const entries = Object.entries(weights).filter(([, weight]) => weight > 0);
  if (pool <= 0 || entries.length === 0) return {};

  const totalWeight = entries.reduce((sum, [, weight]) => sum + weight, 0);
  if (totalWeight <= 0) return {};

  const exact = entries.map(([userId, weight]) => {
    const raw = (pool * weight) / totalWeight;
    const base = Math.floor(raw);
    return { userId, base, fraction: raw - base };
  });

  let distributed = exact.reduce((sum, row) => sum + row.base, 0);
  let remaining = pool - distributed;
  exact.sort((a, b) => b.fraction - a.fraction || a.userId.localeCompare(b.userId));

  const result: Record<string, number> = {};
  for (const row of exact) {
    result[row.userId] = row.base;
  }
  for (let index = 0; index < remaining; index += 1) {
    const userId = exact[index % exact.length].userId;
    result[userId] += 1;
  }
  return result;
}

export function computeParticipantItemSubtotals(items: ReceiptLineInput[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const item of items) {
    if (item.assigneeUserIds.length === 0) continue;
    const split = splitAmountEqual(item.lineTotal, item.assigneeUserIds);
    for (const [userId, amount] of Object.entries(split)) {
      totals[userId] = (totals[userId] ?? 0) + amount;
    }
  }
  return totals;
}

export function computeParticipantShares(input: ReceiptTotalsInput): ParticipantShareRow[] {
  const itemSubtotals = computeParticipantItemSubtotals(input.items);
  const userIds = Object.keys(itemSubtotals);
  if (userIds.length === 0) return [];

  const taxShares = distributeProportional(input.tax, itemSubtotals);
  const serviceShares = distributeProportional(input.serviceCharge, itemSubtotals);

  return userIds
    .sort((a, b) => a.localeCompare(b))
    .map((userId) => {
      const itemsSubtotal = itemSubtotals[userId] ?? 0;
      const taxShare = taxShares[userId] ?? 0;
      const serviceShare = serviceShares[userId] ?? 0;
      return {
        userId,
        itemsSubtotal,
        taxShare,
        serviceShare,
        totalShare: itemsSubtotal + taxShare + serviceShare,
      };
    });
}

export function validateLineTotals(
  quantity: number,
  unitPrice: number,
  lineTotal: number,
): ReceiptValidationResult {
  if (!Number.isInteger(quantity) || quantity < 1) {
    return { ok: false, message: 'Each item needs quantity of at least 1.' };
  }
  if (!Number.isInteger(unitPrice) || unitPrice <= 0) {
    return { ok: false, message: 'Each item needs a positive unit price.' };
  }
  if (lineTotal !== quantity * unitPrice) {
    return { ok: false, message: 'Line total must equal quantity times unit price.' };
  }
  return { ok: true };
}

export function validateReceiptTotals(
  items: Array<{ lineTotal: number }>,
  subtotal: number,
  tax: number,
  serviceCharge: number,
  grandTotal: number,
): ReceiptValidationResult {
  if (!Number.isInteger(subtotal) || subtotal < 0) {
    return { ok: false, message: 'Subtotal must be a whole number.' };
  }
  if (!Number.isInteger(tax) || tax < 0 || !Number.isInteger(serviceCharge) || serviceCharge < 0) {
    return { ok: false, message: 'Tax and service charge must be whole numbers.' };
  }
  if (!Number.isInteger(grandTotal) || grandTotal <= 0) {
    return { ok: false, message: 'Grand total must be greater than zero.' };
  }
  const lineSum = items.reduce((sum, item) => sum + item.lineTotal, 0);
  if (lineSum !== subtotal) {
    return {
      ok: false,
      message: `Subtotal (${subtotal}) must match the sum of line totals (${lineSum}).`,
    };
  }
  if (grandTotal !== subtotal + tax + serviceCharge) {
    return {
      ok: false,
      message: `Grand total must equal subtotal plus tax and service (${subtotal + tax + serviceCharge}).`,
    };
  }
  return { ok: true };
}

export function parseRupiahInput(value: string): number {
  const digits = value.replace(/\D/g, '');
  if (!digits) return 0;
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? Math.round(parsed) : 0;
}

export function formatRupiah(amount: number): string {
  return amount.toLocaleString('id-ID');
}