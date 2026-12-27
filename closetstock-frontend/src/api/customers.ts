import { apiClient } from "./client";
import type { ApiResponse } from "../types/auth";
import type {
  CreateCustomerPayload,
  CreateCustomerDiscountPayload,
  CustomerDiscountResult,
  CreatedCustomerResult,
  CustomerOpeningBalanceUpdateResult,
  CustomerDetail,
  CustomerSummary,
  GetCustomersData,
  GetCustomersParams,
  UpdateCustomerOpeningBalancePayload,
} from "../types/customers";

interface SingleCustomerData {
  customer: CustomerDetail;
}

interface CreatedCustomerData {
  customer: CreatedCustomerResult;
}

interface UpdatedCustomerOpeningBalanceData {
  customer: CustomerOpeningBalanceUpdateResult;
}

export async function getCustomerSummaryRequest(): Promise<CustomerSummary> {
  const response = await apiClient.get<ApiResponse<CustomerSummary>>(
    "/customers/summary"
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(
      response.data.message || "Unable to load customer summary."
    );
  }

  return response.data.data;
}

export async function getCustomersRequest(
  params: GetCustomersParams = {}
): Promise<GetCustomersData> {
  const cleanParams: Record<string, string | number> = {};

  if (params.page !== undefined) cleanParams.page = params.page;
  if (params.limit !== undefined) cleanParams.limit = params.limit;
  if (params.search && params.search.trim()) {
    cleanParams.search = params.search.trim();
  }
  if (params.balanceType) cleanParams.balanceType = params.balanceType;
  if (params.sortBy) cleanParams.sortBy = params.sortBy;
  if (params.sortOrder) cleanParams.sortOrder = params.sortOrder;

  const response = await apiClient.get<ApiResponse<GetCustomersData>>(
    "/customers",
    { params: cleanParams }
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.message || "Unable to load customers.");
  }

  return response.data.data;
}

export async function getCustomerByIdRequest(
  id: number
): Promise<CustomerDetail> {
  const response = await apiClient.get<ApiResponse<SingleCustomerData>>(
    `/customers/${id}`
  );

  const customer = response.data.data?.customer;
  if (!response.data.success || !customer) {
    throw new Error(response.data.message || "Unable to load customer.");
  }

  return customer;
}

export async function createCustomerRequest(
  payload: CreateCustomerPayload
): Promise<{ customer: CreatedCustomerResult; message: string }> {
  const response = await apiClient.post<ApiResponse<CreatedCustomerData>>(
    "/customers",
    payload
  );

  const customer = response.data.data?.customer;
  if (!response.data.success || !customer) {
    throw new Error(response.data.message || "Unable to create customer.");
  }

  return {
    customer,
    message: response.data.message || "Customer created successfully",
  };
}

export async function updateCustomerOpeningBalanceRequest(
  id: number,
  payload: UpdateCustomerOpeningBalancePayload
): Promise<{ customer: CustomerOpeningBalanceUpdateResult; message: string }> {
  const response = await apiClient.patch<
    ApiResponse<UpdatedCustomerOpeningBalanceData>
  >(`/customers/${id}/opening-balance`, payload);

  const customer = response.data.data?.customer;
  if (!response.data.success || !customer) {
    throw new Error(
      response.data.message || "Unable to update customer opening balance."
    );
  }

  return {
    customer,
    message:
      response.data.message || "Customer opening balance updated successfully",
  };
}

export async function createCustomerDiscountRequest(
  id: number,
  payload: CreateCustomerDiscountPayload
): Promise<{ result: CustomerDiscountResult; message: string }> {
  const response = await apiClient.post<ApiResponse<CustomerDiscountResult>>(
    `/customers/${id}/discount`,
    payload
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(
      response.data.message || "Unable to create customer discount."
    );
  }

  return {
    result: response.data.data,
    message: response.data.message || "Customer discount created successfully",
  };
}
