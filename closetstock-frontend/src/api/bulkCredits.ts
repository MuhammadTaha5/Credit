import { apiClient } from "./client";
import type { ApiResponse } from "../types/auth";

export interface BulkCreditInput {
  customerId: number;
  date: string;
  billNo: string;
  invoiceNo?: string | null;
  amount: string;
  description?: string | null;
  dueDate?: string | null;
}

export interface BulkCreditBalance {
  customerId: number;
  customerName: string;
  currentBalance: string;
  additionalCredit: string;
  projectedBalance: string;
  creditLimit: string | null;
}

export interface BulkCreditWarning extends BulkCreditBalance {
  creditLimit: string;
  message: string;
}

export interface BulkCreditValidation {
  valid: boolean;
  totalRows: number;
  customerBalances: BulkCreditBalance[];
  warnings: BulkCreditWarning[];
}

export interface BulkCreditSaveResult {
  totalCreated: number;
  credits: Array<{
    id: number;
    customerId: number;
    billNo: string;
    amount: string;
  }>;
  customerBalances: Array<{
    customerId: number;
    customerName: string;
    balance: string;
    balanceType: string;
    creditLimit: string | null;
  }>;
  warnings: BulkCreditWarning[];
}

export interface BulkCreditPreviewRow {
  rowNumber: number;
  customerPhone: string;
  customerName: string | null;
  data: BulkCreditInput | null;
  valid: boolean;
  errors: string[];
}

export interface BulkCreditExcelPreview {
  valid: boolean;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  rows: BulkCreditPreviewRow[];
  customerBalances: BulkCreditBalance[];
  warnings: BulkCreditWarning[];
  validationError?: string;
}

interface ApiDataResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
}

export async function validateBulkCreditsRequest(
  credits: BulkCreditInput[],
  allowCreditLimitExceeded = false
): Promise<BulkCreditValidation> {
  const response = await apiClient.post<ApiResponse<BulkCreditValidation>>(
    "/credits/bulk/validate",
    { credits, allowCreditLimitExceeded }
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.message || "Unable to validate credit entries.");
  }

  return response.data.data;
}

export async function createBulkCreditsRequest(
  credits: BulkCreditInput[],
  allowCreditLimitExceeded: boolean
): Promise<{ result: BulkCreditSaveResult; message: string }> {
  const response = await apiClient.post<ApiResponse<BulkCreditSaveResult>>(
    "/credits/bulk",
    { credits, allowCreditLimitExceeded }
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.message || "Unable to save credit entries.");
  }

  return {
    result: response.data.data,
    message: response.data.message || "Bulk credit entries created successfully.",
  };
}

export async function previewBulkCreditExcelRequest(
  file: File,
  allowCreditLimitExceeded = false
): Promise<BulkCreditExcelPreview> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append(
    "allowCreditLimitExceeded",
    String(allowCreditLimitExceeded)
  );

  const response = await apiClient.post<
    ApiDataResponse<BulkCreditExcelPreview>
  >("/credits/bulk/preview", formData, {
    headers: { "Content-Type": undefined },
  });

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.message || "Unable to preview Excel file.");
  }

  return response.data.data;
}

export async function downloadBulkCreditTemplateRequest(): Promise<Blob> {
  const response = await apiClient.get<Blob>("/credits/bulk/template", {
    responseType: "blob",
  });
  return response.data;
}
