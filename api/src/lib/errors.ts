import type { ApiError, ApiErrorCode } from "@latent/contracts";

export class ApiException extends Error {
  constructor(
    public readonly code: ApiErrorCode,
    message: string,
    public readonly status: number = 400,
  ) {
    super(message);
    this.name = "ApiException";
  }

  toJson(): ApiError {
    return { code: this.code, message: this.message };
  }
}

export function notFound(message = "Not found"): ApiException {
  return new ApiException("NOT_FOUND", message, 404);
}

export function validationError(message: string): ApiException {
  return new ApiException("VALIDATION_ERROR", message, 400);
}

export function llmNotConfigured(): ApiException {
  return new ApiException("LLM_NOT_CONFIGURED", "Gemini is not configured", 503);
}

export function llmUpstream(): ApiException {
  return new ApiException("LLM_UPSTREAM", "Gemini request failed or returned an invalid response", 502);
}
