import { apiClient } from "./client";
import type { ApiResponse } from "../types/auth";
import type { CreateCreditPayload, CreateCreditResult } from "../types/credits";

export async function createCreditRequest(
  customerId: number,
  payload: CreateCreditPayload,
  billImage?: File | null
): Promise<{ credit: CreateCreditResult; message: string }> {
  const formData = new FormData();
  formData.append("data", JSON.stringify(payload));
  if (billImage) {
    formData.append("billImage", billImage);
  }

  const response = await apiClient.post<ApiResponse<CreateCreditResult>>(
    `/customers/${customerId}/credits`,
    formData,
    {
      headers: {
        "Content-Type": undefined,
      },
    }
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.message || "Unable to create credit entry.");
  }

  return {
    credit: response.data.data,
    message: response.data.message || "Credit entry created successfully",
  };
}
