export const PAYMENT_MODES = [
  "Cash",
  "UPI",
  "Bank Transfer",
  "Cheque",
  "Card",
  "Other",
] as const;

export type PaymentMode = (typeof PAYMENT_MODES)[number];

export interface PaymentItemPayload {
  amount: string;
  mode: PaymentMode;
  description?: string;
  proofField?: string;
}

export interface CreatePaymentsPayload {
  payDate: string;
  payments: PaymentItemPayload[];
}

export interface PaymentAllocationItem {
  creditEntryId: number;
  billNo: string;
  allocatedAmount: string;
}

export interface CreatedPaymentItem {
  id: number;
  customerId: number;
  payDate: string;
  amount: string;
  mode: PaymentMode;
  description: string | null;
  proofImage: string | null;
  batchId: string;
  allocations: PaymentAllocationItem[];
  allocatedAmount: string;
  unallocatedAmount: string;
}

export interface CreatePaymentsResult {
  batchId: string;
  payments: CreatedPaymentItem[];
  summary: {
    paymentCount: number;
    totalPaymentAmount: string;
    totalAllocatedAmount: string;
    totalUnallocatedAdvance: string;
    customerBalance: string;
  };
}
