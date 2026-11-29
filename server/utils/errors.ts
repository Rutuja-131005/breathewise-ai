export class HttpError extends Error {
  readonly statusCode: number;
  readonly code?: string;

  constructor(statusCode: number, message: string, code?: string) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function getErrorStatusAndMessage(
  err: unknown,
  fallbackMessage = 'An unexpected server error occurred.'
): { statusCode: number; message: string } {
  if (err instanceof HttpError) {
    return { statusCode: err.statusCode, message: err.message };
  }

  if (err instanceof Error) {
    const statusCode = (err as Error & { statusCode?: number }).statusCode;
    if (typeof statusCode === 'number' && statusCode >= 400 && statusCode < 600) {
      return { statusCode, message: err.message || fallbackMessage };
    }
    const msg = err.message || fallbackMessage;
    return {
      statusCode: msg.toLowerCase().includes('rate limit') ? 429 : 502,
      message: msg,
    };
  }

  return { statusCode: 502, message: fallbackMessage };
}
