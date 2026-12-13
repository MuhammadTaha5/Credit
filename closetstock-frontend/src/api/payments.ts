import { apiClient } from "./client";
import type { ApiResponse } from "../types/auth";
import type {
  CreatePaymentsPayload,
  CreatePaymentsResult,
} from "../types/payments";

export async function createPaymentsRequest(
  customerId: number,
  payload: CreatePaymentsPayload,
  proofFiles: Record<string, File>
): Promise<{ result: CreatePaymentsResult; message: string }> {
  const formData = new FormData();
  formData.append("data", JSON.stringify(payload));

  for (const [fieldName, file] of Object.entries(proofFiles)) {
    formData.append(fieldName, file);
  }

  const response = await apiClient.post<ApiResponse<CreatePaymentsResult>>(
    `/customers/${customerId}/payments`,
    formData,
    {
      headers: {
        "Content-Type": undefined,
      },
    }
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.message || "Unable to record payments.");
  }

  return {
    result: response.data.data,
    message:
      response.data.message || "Payments created and allocated successfully",
  };
}
