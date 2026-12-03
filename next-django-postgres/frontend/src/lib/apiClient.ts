export async function parseApiResponse<T = Record<string, unknown>>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  const text = await res.text();

  if (contentType.includes('application/json')) {
    try {
      const parsed = JSON.parse(text) as T & { error?: string };
      if (!res.ok) {
        throw new Error(parsed.error || `Request failed with status ${res.status}`);
      }
      return parsed;
    } catch (err) {
      if (err instanceof Error && !err.message.includes('JSON')) {
        throw err;
      }
      throw new Error(`Received malformed JSON from server (HTTP ${res.status}).`);
    }
  }

  // Handle HTML fallback or proxy error gracefully instead of crashing with "Unexpected token '<'"
  if (!res.ok) {
    throw new Error(`API request failed (HTTP ${res.status}). Please retry in a moment.`);
  }
  throw new Error('The API returned an unexpected non-JSON response. Please refresh the page and try again.');
}
