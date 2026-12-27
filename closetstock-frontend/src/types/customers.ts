export type BalanceType = "receivable" | "advance" | "settled";

export type BalanceTypeFilter = "all" | BalanceType;

export type CustomerSortField = "name" | "balance" | "createdAt";

export type SortOrder = "asc" | "desc";

export interface CustomerSummary {
  totalCustomers: number;
  totalReceivable: string;
  totalAdvance: string;
  netBalance: string;
}

export interface CustomerListItem {
  id: number;
  name: string;
  phone: string;
  address: string | null;
  balance: string;
  balanceType: BalanceType;
  createdAt: string | null;
}

export interface CustomerDetail extends CustomerListItem {
  openingBalance: string;
  openingDate: string | null;
  creditLimit: string | null;
  defaultDueDays: number | null;
}

export interface CustomersPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface GetCustomersParams {
  page?: number;
  limit?: number;
  search?: string;
  balanceType?: BalanceTypeFilter;
  sortBy?: CustomerSortField;
  sortOrder?: SortOrder;
}

export interface GetCustomersData {
  customers: CustomerListItem[];
  pagination: CustomersPagination;
}

export interface CreateCustomerPayload {
  name: string;
  phone: string;
  address?: string | null;
  openingBalance?: string;
  openingDate?: string | null;
  creditLimit?: string | null;
  defaultDueDays?: number | null;
}

export interface UpdateCustomerOpeningBalancePayload {
  openingBalance: string;
  openingDate?: string | null;
  reason: string;
}

export interface CustomerOpeningBalanceUpdateResult {
  customerId: number;
  openingBalance: string;
  openingDate: string | null;
  balance: string;
  balanceType: BalanceType;
}

export interface CreateCustomerDiscountPayload {
  amount: string;
  adjustmentDate: string;
  reason: string;
}

export interface CustomerDiscountResult {
  adjustment: {
    id: number;
    customerId: number;
    amount: string;
    adjustmentDate: string;
    reason: string;
    createdAt: string;
  };
  customer: {
    id: number;
    name: string;
    balance: string;
    balanceType: BalanceType;
  };
}

export interface CreatedCustomerResult {
  id: number;
  name: string;
  phone: string;
  balance: string;
  balanceType: BalanceType;
}
