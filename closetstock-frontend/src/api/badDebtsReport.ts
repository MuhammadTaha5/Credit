import { apiClient } from "./client";
import type { ApiResponse } from "../types/auth";

export interface BadDebtsReportQuery {
  months: 6 | 12 | 24 | 36;
  minBalance: number;
}

export interface BadDebtsReportData {
  totalBadDebt: string;
  totalCustomers: number;
  cutoffDate: string | null;
  months: number;
  minBalance: string;
  message: string;
  customers: Array<{
    id: number;
    name: string;
    phone: string;
    outstandingBalance: string;
    lastPaymentDate: string | null;
  }>;
}

export async function getBadDebtsReportRequest(
  query: BadDebtsReportQuery
): Promise<BadDebtsReportData> {
  const response = await apiClient.get<ApiResponse<BadDebtsReportData>>(
    "/reports/bad-debts",
    { params: query }
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.message || "Unable to load the bad debts report.");
  }

  return response.data.data;
}
