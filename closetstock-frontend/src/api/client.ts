import axios, { type AxiosError } from "axios";
import type { ApiResponse } from "../types/auth";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api/v1";

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 15000,
});

type UnauthorizedHandler = () => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null) {
  unauthorizedHandler = handler;
}

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiResponse<unknown>>) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || "";

    // Ignore 401 on login attempts (bad credentials) and initial /auth/me probes.
    const isAuthProbeOrLogin =
      requestUrl.includes("/auth/login") || requestUrl.includes("/auth/me");

    if (status === 401 && !isAuthProbeOrLogin && unauthorizedHandler) {
      unauthorizedHandler();
    }

    return Promise.reject(error);
  }
);

export function getApiErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again."
): string {
  if (axios.isAxiosError<ApiResponse<unknown>>(error)) {
    const serverMessage = error.response?.data?.message;
    if (serverMessage) {
      return serverMessage;
    }

    if (error.code === "ERR_NETWORK" || !error.response) {
      return "Unable to reach the server. Please make sure the API is running.";
    }
  }

  return fallback;
}
