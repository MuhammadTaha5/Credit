import { apiClient } from "./client";
import type { ApiResponse } from "../types/auth";
import type { PaymentMode } from "../types/payments";

export interface PaymentReportQuery {
  from: string;
  to: string;
  customerId?: number;
  mode?: PaymentMode;
  page: number;
  limit: number;
}

export interface PaymentReportData {
  filters: {
    from: string;
    to: string;
    customerId: number | null;
    mode: PaymentMode | null;
  };
  summary: {
    totalReceived: string;
    totalPayments: number;
    modeBreakdown: Array<{
      mode: PaymentMode;
      amount: string;
      count: number;
    }>;
  };
  payments: Array<{
    id: number;
    date: string;
    customer: {
      id: number;
      name: string;
      phone: string;
    };
    mode: PaymentMode;
    description: string | null;
    batchId: string | null;
    amount: string;
    hasProof: boolean;
    proofUrl: string | null;
  }>;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export async function getPaymentReportRequest(
  query: PaymentReportQuery
): Promise<PaymentReportData> {
  const response = await apiClient.get<ApiResponse<PaymentReportData>>(
    "/reports/payments",
    { params: query }
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.message || "Unable to load payment report.");
  }

  return response.data.data;
}

export async function getPaymentReportProofRequest(
  customerId: number,
  paymentId: number
): Promise<Blob> {
  const response = await apiClient.get<Blob>(
    `/${customerId}/payments/${paymentId}/image`,
    { responseType: "blob" }
  );

  return response.data;
}
