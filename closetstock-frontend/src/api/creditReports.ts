import { apiClient } from "./client";
import type { ApiResponse } from "../types/auth";

export interface CreditReportFilters {
  from: string;
  to: string;
  customerId?: number;
}

export interface CreditReportSummary {
  totalCredits: string;
  totalPayments: string;
  netMovement: string;
  movementType: "DECREASED" | "INCREASED" | "UNCHANGED";
  customersWithNewCredit: number;
}

export interface CreditReportData {
  filters: {
    from: string;
    to: string;
    customerId: number | null;
  };
  summary: CreditReportSummary;
  dailyBreakdown: Array<{
    date: string;
    creditGiven: string;
    paymentsReceived: string;
    netMovement: string;
  }>;
}

export interface CreditEntriesReportData {
  filters: {
    from: string;
    to: string;
    customerId: number | null;
  };
  summary: {
    totalCredit: string;
    totalEntries: number;
  };
  entries: Array<{
    id: number;
    date: string;
    customer: {
      id: number;
      name: string;
      phone: string;
    };
    billNo: string;
    invoiceNo: string | null;
    description: string | null;
    amount: string;
    hasImage: boolean;
    imageUrl: string | null;
  }>;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export async function getCreditReportRequest(
  filters: CreditReportFilters
): Promise<CreditReportData> {
  const response = await apiClient.get<ApiResponse<CreditReportData>>(
    "/reports/credits",
    { params: filters }
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.message || "Unable to load the credit summary.");
  }

  return response.data.data;
}

export async function getCreditEntriesReportRequest(
  filters: CreditReportFilters & { page: number; limit: number }
): Promise<CreditEntriesReportData> {
  const response = await apiClient.get<ApiResponse<CreditEntriesReportData>>(
    "/reports/credits/entries",
    { params: filters }
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.message || "Unable to load credit entries.");
  }

  return response.data.data;
}

export async function getCreditEntryImageRequest(
  customerId: number,
  creditEntryId: number
): Promise<Blob> {
  const response = await apiClient.get<Blob>(
    `/customers/${customerId}/credits/${creditEntryId}/image`,
    { responseType: "blob" }
  );

  return response.data;
}
