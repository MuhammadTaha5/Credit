export type LedgerTransactionType = "opening" | "credit" | "payment";

export type LedgerTypeFilter = "all" | LedgerTransactionType;

export type CreditPaymentStatus = "Unpaid" | "Partially Paid" | "Paid";

export interface LedgerTransaction {
  id: string;
  date: string;
  type: LedgerTransactionType;
  billNo: string | null;
  invoiceNo: string | null;
  description: string | null;
  debit: string;
  credit: string;
  balance: string;
  dueDate: string | null;
  status: CreditPaymentStatus | null;
  proofUrl: string | null;
}

export interface LedgerSummary {
  totalDebit: string;
  totalCredit: string;
  closingBalance: string;
}

export interface LedgerPagination {
  page: number;
  limit: number;
  totalRecords: number;
  totalPages: number;
}

export interface GetLedgerParams {
  from?: string;
  to?: string;
  type?: LedgerTypeFilter;
  page?: number;
  limit?: number;
}

export interface CustomerLedgerData {
  summary: LedgerSummary;
  pagination: LedgerPagination;
  transactions: LedgerTransaction[];
}
