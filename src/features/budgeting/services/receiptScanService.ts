import { AiNotConfiguredError } from '../../notes/services/aiVoiceNoteService';
import { normalizeReceiptDate } from '../utils/receiptDate';
import { readImageBase64, resolveReceiptMimeType } from '../utils/receiptImageBase64';
import { ReceiptScanUnavailableError } from '../utils/receiptImagePicker';
import type { ReceiptDraft, ReceiptLineDraft, ReceiptParseResult } from '../types';

export { ReceiptScanUnavailableError };

// Receipt vision uses the same EXPO_PUBLIC_LLM_* vars as voice notes.
// EXPO_PUBLIC_LLM_MODEL must support image input (e.g. grok-4.7).

const DEFAULT_LLM_API_URL = 'https://api.x.ai/v1/chat/completions';
const DEFAULT_LLM_MODEL = 'grok-4.7';

const RECEIPT_VISION_SYSTEM_PROMPT = `You read receipt images and return JSON only. Amounts are Indonesian Rupiah as integers without decimals.
Return exactly one JSON object with keys: merchant, occurred_on (YYYY-MM-DD or empty string), items (array of {name, quantity, unit_price, line_total}), subtotal, tax, service_charge, grand_total.
Use 0 for missing tax or service_charge. grand_total must equal subtotal + tax + service_charge.
Do not invent line items that are not visible on the receipt.`;

function getLlmConfig(): { apiKey: string; apiUrl: string; model: string } {
  const apiKey = process.env.EXPO_PUBLIC_LLM_API_KEY?.trim();
  if (!apiKey) throw new AiNotConfiguredError();
  const apiUrl = process.env.EXPO_PUBLIC_LLM_API_URL?.trim() || DEFAULT_LLM_API_URL;
  const model = process.env.EXPO_PUBLIC_LLM_MODEL?.trim() || DEFAULT_LLM_MODEL;
  return { apiKey, apiUrl, model };
}

function newLineId(): string {
  return `line-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function emptyDraft(warning?: string, description = ''): ReceiptDraft {
  return {
    merchant: '',
    occurredOn: normalizeReceiptDate(''),
    description,
    items: [
      {
        localId: newLineId(),
        name: '',
        quantity: 1,
        unitPrice: 0,
        lineTotal: 0,
        assigneeUserIds: [],
      },
    ],
    subtotal: 0,
    tax: 0,
    serviceCharge: 0,
    grandTotal: 0,
    warning,
  };
}

function extractJsonObject(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) return text.slice(start, end + 1);
  return text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
}

function coerceParsedReceipt(value: unknown): ReceiptParseResult['parsed'] {
  if (typeof value !== 'object' || value === null) return null;
  const row = value as Record<string, unknown>;
  const itemsRaw = row.items;
  if (!Array.isArray(itemsRaw)) return null;

  const items = itemsRaw
    .map((item) => {
      if (typeof item !== 'object' || item === null) return null;
      const entry = item as Record<string, unknown>;
      const name = typeof entry.name === 'string' ? entry.name : '';
      const quantity = Number(entry.quantity) || 1;
      const unit_price = Math.round(Number(entry.unit_price) || 0);
      const line_total = Math.round(Number(entry.line_total) || quantity * unit_price);
      if (!name.trim() || unit_price <= 0) return null;
      return {
        name: name.trim(),
        quantity: Math.max(1, Math.round(quantity)),
        unit_price,
        line_total,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const subtotal = Math.round(Number(row.subtotal) || items.reduce((sum, item) => sum + item.line_total, 0));
  const tax = Math.round(Number(row.tax) || 0);
  const service_charge = Math.round(Number(row.service_charge) || 0);
  const grand_total = Math.round(Number(row.grand_total) || subtotal + tax + service_charge);
  const merchant = typeof row.merchant === 'string' ? row.merchant.trim() : '';
  const occurred_on = typeof row.occurred_on === 'string' ? row.occurred_on.trim() : '';

  if (items.length === 0) return null;

  return {
    merchant,
    occurred_on,
    items,
    subtotal,
    tax,
    service_charge,
    grand_total,
  };
}

type VisionContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string; detail?: 'high' | 'low' | 'auto' } };

async function parseReceiptFromImageBase64(
  base64: string,
  mimeType: string,
): Promise<{ parsed: ReceiptParseResult['parsed']; warning: string | null }> {
  let apiKey: string;
  let apiUrl: string;
  let model: string;
  try {
    ({ apiKey, apiUrl, model } = getLlmConfig());
  } catch {
    return {
      parsed: null,
      warning: 'Receipt parsing is not configured. Add EXPO_PUBLIC_LLM_API_KEY to .env and restart the bundler.',
    };
  }

  const userContent: VisionContentPart[] = [
    {
      type: 'image_url',
      image_url: {
        url: `data:${mimeType};base64,${base64}`,
        detail: 'high',
      },
    },
    {
      type: 'text',
      text: 'Extract this receipt as JSON using the schema in your instructions.',
    },
  ];

  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: RECEIPT_VISION_SYSTEM_PROMPT },
        { role: 'user', content: userContent },
      ],
      response_format: { type: 'json_object' },
      ...(apiUrl.includes('api.x.ai')
        ? { reasoning_effort: 'low', max_tokens: 2048 }
        : { temperature: 0.1, max_tokens: 2048 }),
    }),
  });

  if (!response.ok) {
    return { parsed: null, warning: `Could not parse the receipt (${response.status}). Enter details manually.` };
  }

  const json: unknown = await response.json();
  if (typeof json !== 'object' || json === null) {
    return { parsed: null, warning: 'Unexpected response from Grok. Enter details manually.' };
  }
  const choices = (json as { choices?: Array<{ message?: { content?: string } }> }).choices;
  const content = choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    return { parsed: null, warning: 'Grok did not return receipt data. Enter details manually.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJsonObject(content));
  } catch {
    return { parsed: null, warning: 'Could not read Grok response as JSON. Enter details manually.' };
  }

  const receipt = coerceParsedReceipt(parsed);
  if (!receipt) {
    return { parsed: null, warning: 'Could not parse a clear receipt. Review or enter details manually.' };
  }

  return { parsed: receipt, warning: null };
}

function parsedToDraft(parsed: ReceiptParseResult['parsed'], warning: string | null): ReceiptDraft {
  if (!parsed || parsed.items.length === 0) {
    return emptyDraft(warning ?? 'Enter receipt details manually.');
  }

  const items: ReceiptLineDraft[] = parsed.items.map((item, index) => ({
    localId: newLineId(),
    name: item.name,
    quantity: item.quantity,
    unitPrice: item.unit_price,
    lineTotal: item.line_total,
    assigneeUserIds: [],
    sortOrder: index + 1,
  }));

  return {
    merchant: parsed.merchant,
    occurredOn: normalizeReceiptDate(parsed.occurred_on),
    description: '',
    items,
    subtotal: parsed.subtotal,
    tax: parsed.tax,
    serviceCharge: parsed.service_charge,
    grandTotal: parsed.grand_total,
    warning: warning ?? undefined,
  };
}

export async function scanReceiptFromUri(
  uri: string,
  mimeType?: string | null,
): Promise<ReceiptDraft> {
  let base64: string;
  try {
    base64 = await readImageBase64(uri);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not read the receipt image.';
    return emptyDraft(message);
  }

  if (!base64) {
    return emptyDraft('Could not read the receipt image. Enter details manually.');
  }

  const resolvedMime = resolveReceiptMimeType(uri, mimeType);

  try {
    const { parsed, warning } = await parseReceiptFromImageBase64(base64, resolvedMime);
    return parsedToDraft(parsed, warning);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not parse the receipt.';
    return emptyDraft(message);
  }
}