import { formatLocalDate, isValidLocalDate } from '../../../lib/date';

export function normalizeReceiptDate(value: string | undefined): string {
  const trimmed = value?.trim() ?? '';
  if (isValidLocalDate(trimmed)) return trimmed;
  return formatLocalDate(new Date());
}