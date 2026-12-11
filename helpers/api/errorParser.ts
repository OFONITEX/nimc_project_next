/**
 * Parses generic errors, FetchBaseQueryError, and API response error payloads into clean user-facing error messages.
 */
export function parseApiError(error: unknown, fallbackMessage = 'An unexpected error occurred'): string {
  if (!error) return fallbackMessage;

  const cleanString = (str: string): string => {
    if (!str) return fallbackMessage;
    // Check if it's HTML response
    if (str.includes('<!DOCTYPE') || str.includes('<html') || str.includes('Cannot find module')) {
      const match = str.match(/"message":\s*"([^"\\]*(?:\\.[^"\\]*)*)"/);
      if (match && match[1]) {
        return match[1].replace(/\\n/g, ' ').replace(/\\/g, '/');
      }
      return 'The verification service encountered an unexpected error. Please try again.';
    }
    return str;
  };

  if (typeof error === 'string') return cleanString(error);

  if (typeof error === 'object' && error !== null) {
    // RTK Query FetchBaseQueryError shape
    if ('data' in error) {
      const errorData = (error as { data?: unknown }).data;
      if (typeof errorData === 'string') return cleanString(errorData);
      if (typeof errorData === 'object' && errorData !== null) {
        if ('error' in errorData && typeof (errorData as { error: unknown }).error === 'string') {
          return cleanString((errorData as { error: string }).error);
        }
        if ('message' in errorData && typeof (errorData as { message: unknown }).message === 'string') {
          return cleanString((errorData as { message: string }).message);
        }
      }
    }

    if ('message' in error && typeof (error as { message: unknown }).message === 'string') {
      return cleanString((error as { message: string }).message);
    }
  }

  return fallbackMessage;
}
