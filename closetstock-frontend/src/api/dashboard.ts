import { apiClient } from "./client";
import type { ApiResponse } from "../types/auth";

export type DashboardTrendPeriod = "7d" | "30d" | "3m" | "6m" | "1y";

export interface DashboardTrendPoint {
  date: string;
  credits: string;
  payments: string;
}

export interface DashboardData {
  overview: {
    totalReceivable: string;
    totalCustomers: number;
    todayCredit: string;
    todayPayments: string;
    monthlyCredit: string;
    monthlyPayments: string;
  };
  trends: {
    grouping: "daily" | "monthly";
    creditVsPayments: DashboardTrendPoint[];
  };
  customers: {
    highestBalances: Array<{
      customerId: number;
      name: string;
      phone: string;
      balance: string;
      lastPaymentDate: string | null;
    }>;
    noRecentPayments: {
      thresholdDays: number;
      cutoffDate: string | null;
      customers: Array<{
        customerId: number;
        name: string;
        phone: string;
        balance: string;
        lastPaymentDate: string | null;
      }>;
    };
  };
  recentActivity: Array<{
    id: number;
    type: "CREDIT" | "PAYMENT";
    date: string | null;
    customerId: number;
    customerName: string;
    details: string | null;
    amount: string;
  }>;
  meta: {
    period: DashboardTrendPeriod;
    currency: string;
  };
}

export async function getDashboardRequest(
  period: DashboardTrendPeriod
): Promise<DashboardData> {
  const response = await apiClient.get<ApiResponse<DashboardData>>(
    "/dashboard",
    { params: { period } }
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.message || "Unable to load the dashboard.");
  }

  return response.data.data;
}
