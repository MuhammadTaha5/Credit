import { apiClient } from "./client";
import type { PaymentMode } from "../types/payments";

export interface BulkPaymentInput {
  customerId: number;
  payDate: string;
  amount: string;
  mode: PaymentMode;
  description?: string;
  proofField?: string;
}

export interface ImportedBulkPayment extends BulkPaymentInput {
  customerName: string;
  phone: string;
}

export interface BulkPaymentImportError {
  rowNumber: number;
  errors: string[];
}

export interface BulkPaymentImportResult {
  payments: ImportedBulkPayment[];
  errors: BulkPaymentImportError[];
  summary: {
    totalRows: number;
    validRows: number;
    invalidRows: number;
  };
  canPreview: boolean;
}

export interface BulkPaymentPreviewRow {
  rowIndex: number;
  customerId: number;
  customerName: string;
  phone: string;
  payDate: string;
  amount: string;
  mode: PaymentMode;
  description: string | null;
  hasProof: boolean;
  allocations: Array<{
    creditEntryId: number;
    billNo: string;
    entryDate: string;
    outstandingBeforeAllocation: string;
    allocatedAmount: string;
    outstandingAfterAllocation: string;
  }>;
  allocatedAmount: string;
  unallocatedAdvance: string;
}

export interface BulkPaymentPreview {
  payments: BulkPaymentPreviewRow[];
  customers: Array<{
    customerId: number;
    customerName: string;
    phone: string;
    paymentCount: number;
    totalPaymentAmount: string;
    totalAllocatedAmount: string;
    totalUnallocatedAdvance: string;
    currentBalance: string;
    projectedBalance: string;
  }>;
  summary: {
    customerCount: number;
    paymentCount: number;
    totalPaymentAmount: string;
    totalAllocatedAmount: string;
    totalUnallocatedAdvance: string;
  };
}

export interface BulkPaymentConfirmResult {
  batchId: string;
  summary: BulkPaymentPreview["summary"];
}

interface ApiDataResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
}

function createPaymentsFormData(
  payments: BulkPaymentInput[],
  proofFiles: Record<string, File>
): FormData {
  const formData = new FormData();
  formData.append("data", JSON.stringify({ payments }));

  for (const [fieldName, file] of Object.entries(proofFiles)) {
    formData.append(fieldName, file);
  }

  return formData;
}

export async function importBulkPaymentsExcelRequest(
  file: File
): Promise<BulkPaymentImportResult> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await apiClient.post<
    ApiDataResponse<BulkPaymentImportResult>
  >("/payments/bulk/import", formData, {
    headers: { "Content-Type": undefined },
  });

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.message || "Unable to import this Excel file.");
  }

  return response.data.data;
}

export async function previewBulkPaymentsRequest(
  payments: BulkPaymentInput[],
  proofFiles: Record<string, File>
): Promise<BulkPaymentPreview> {
  const response = await apiClient.post<ApiDataResponse<BulkPaymentPreview>>(
    "/payments/bulk/preview",
    createPaymentsFormData(payments, proofFiles),
    { headers: { "Content-Type": undefined } }
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.message || "Unable to preview these payments.");
  }

  return response.data.data;
}

export async function confirmBulkPaymentsRequest(
  payments: BulkPaymentInput[],
  proofFiles: Record<string, File>
): Promise<BulkPaymentConfirmResult> {
  const response = await apiClient.post<
    ApiDataResponse<BulkPaymentConfirmResult>
  >(
    "/payments/bulk/confirm",
    createPaymentsFormData(payments, proofFiles),
    { headers: { "Content-Type": undefined } }
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.message || "Unable to save these payments.");
  }

  return response.data.data;
}

export async function downloadBulkPaymentTemplateRequest(): Promise<Blob> {
  const response = await apiClient.get<Blob>("/payments/bulk/template", {
    responseType: "blob",
  });
  return response.data;
}
