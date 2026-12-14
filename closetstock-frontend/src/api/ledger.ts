import { apiClient } from "./client";
import type { ApiResponse } from "../types/auth";
import type { CustomerLedgerData, GetLedgerParams } from "../types/ledger";

export async function getCustomerLedgerRequest(
  customerId: number,
  params: GetLedgerParams = {}
): Promise<CustomerLedgerData> {
  const cleanParams: Record<string, string | number> = {};

  if (params.from) cleanParams.from = params.from;
  if (params.to) cleanParams.to = params.to;
  if (params.type) cleanParams.type = params.type;
  if (params.page !== undefined) cleanParams.page = params.page;
  if (params.limit !== undefined) cleanParams.limit = params.limit;

  const response = await apiClient.get<ApiResponse<CustomerLedgerData>>(
    `/customers/${customerId}/ledger`,
    { params: cleanParams }
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(
      response.data.message || "Unable to retrieve customer ledger."
    );
  }

  return response.data.data;
}

export function resolveLedgerProofUrl(proofPath: string): string {
  if (/^https?:\/\//i.test(proofPath)) {
    return proofPath;
  }

  const baseUrl =
    (apiClient.defaults.baseURL as string | undefined) ||
    "http://localhost:5000/api/v1";

  try {
    const origin = new URL(baseUrl).origin;
    return `${origin}${proofPath.startsWith("/") ? "" : "/"}${proofPath}`;
  } catch {
    return proofPath;
  }
}

export async function fetchLedgerProofBlobUrl(
  proofPath: string
): Promise<string> {
  const normalizedPath = proofPath.startsWith("/api/v1/")
    ? proofPath.slice("/api/v1".length)
    : proofPath;

  const response = await apiClient.get<Blob>(normalizedPath, {
    responseType: "blob",
  });

  return URL.createObjectURL(response.data);
}
