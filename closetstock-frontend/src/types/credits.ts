import type { BalanceType } from "./customers";

export interface CreditEntry {
  id: number;
  customerId: number;
  entryDate: string;
  dueDate: string | null;
  billNo: string;
  invoiceNo: string | null;
  amount: string;
  description: string | null;
  billImage: string | null;
  hasBillImage: boolean;
  createdAt: string | null;
}

export interface CreateCreditPayload {
  entryDate: string;
  billNo: string;
  invoiceNo?: string | null;
  amount: string;
  dueDate?: string;
  description?: string | null;
}

export interface CreateCreditResult extends CreditEntry {
  customerBalance: string;
  balanceType: BalanceType;
}
