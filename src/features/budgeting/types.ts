export interface IncomeItem {
  id: string;
  no: number;
  date: string;
  from: string;
  total: string;
  numericTotal: number;
  description?: string;
}

export interface ExpenseItem {
  id: string;
  no: number;
  date: string;
  typeOfCost: string;
  description?: string;
  total: string;
  numericTotal: number;
  hasReceipt: boolean;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export interface ReceiptMember {
  userId: string;
  name: string;
}

export interface ReceiptLineDraft {
  localId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  assigneeUserIds: string[];
  sortOrder?: number;
}

export interface ReceiptDraft {
  merchant: string;
  occurredOn: string;
  description: string;
  items: ReceiptLineDraft[];
  subtotal: number;
  tax: number;
  serviceCharge: number;
  grandTotal: number;
  warning?: string;
}

export interface ParsedReceiptItem {
  name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface ReceiptParseResult {
  parsed: {
    merchant: string;
    occurred_on: string;
    items: ParsedReceiptItem[];
    subtotal: number;
    tax: number;
    service_charge: number;
    grand_total: number;
  } | null;
  warning: string | null;
}

export interface SavedReceiptItem {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  assigneeUserIds: string[];
}

export interface SavedParticipantShare {
  userId: string;
  name: string;
  itemsSubtotal: number;
  taxShare: number;
  serviceShare: number;
  totalShare: number;
}

export interface ReceiptDetail {
  transactionId: string;
  merchant: string;
  occurredOn: string;
  subtotal: number;
  tax: number;
  serviceCharge: number;
  grandTotal: number;
  items: SavedReceiptItem[];
  participantShares: SavedParticipantShare[];
}
