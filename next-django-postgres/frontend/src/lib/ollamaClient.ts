export const DEFAULT_OLLAMA_ENDPOINT = 'http://localhost:11434/api/chat';
export const DEFAULT_OLLAMA_MODEL = 'qwen3:4b';

export interface OllamaChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface StreamChunkUpdate {
  content: string;
  thinking: string;
  done: boolean;
}

export class OllamaConnectionError extends Error {
  readonly kind: 'unreachable' | 'model_not_found' | 'http_error' | 'invalid_url';
  readonly endpoint: string;
  readonly model: string;

  constructor(
    message: string,
    kind: 'unreachable' | 'model_not_found' | 'http_error' | 'invalid_url',
    endpoint: string,
    model: string
  ) {
    super(message);
    this.name = 'OllamaConnectionError';
    this.kind = kind;
    this.endpoint = endpoint;
    this.model = model;
  }
}

export function validateOllamaEndpoint(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new OllamaConnectionError(
      'Invalid Ollama endpoint URL. Expected a URL like http://localhost:11434/api/chat.',
      'invalid_url',
      rawUrl,
      DEFAULT_OLLAMA_MODEL
    );
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new OllamaConnectionError(
      'Endpoint URL must use http:// or https://.',
      'invalid_url',
      rawUrl,
      DEFAULT_OLLAMA_MODEL
    );
  }
  return parsed.toString();
}

/**
 * Splits Qwen3 inline <think>...</think> tags from visible response content,
 * gracefully handling incomplete tags mid-stream.
 */
export function splitThinkTags(rawText: string): { thinking: string; content: string } {
  let thinking = '';
  let content = '';
  let cursor = 0;

  while (cursor < rawText.length) {
    const openIdx = rawText.indexOf('<think>', cursor);
    if (openIdx === -1) {
      content += rawText.slice(cursor);
      break;
    }

    content += rawText.slice(cursor, openIdx);
    const thinkStart = openIdx + '<think>'.length;
    const closeIdx = rawText.indexOf('</think>', thinkStart);

    if (closeIdx === -1) {
      thinking += rawText.slice(thinkStart);
      break;
    }

    thinking += rawText.slice(thinkStart, closeIdx);
    cursor = closeIdx + '</think>'.length;
  }

  return {
    thinking: thinking.trim(),
    content: content.replace(/^\s+/, ''),
  };
}

export async function streamOllamaChat(options: {
  endpoint: string;
  model: string;
  messages: OllamaChatMessage[];
  signal?: AbortSignal;
  onUpdate: (update: StreamChunkUpdate) => void;
}): Promise<StreamChunkUpdate> {
  const endpoint = validateOllamaEndpoint(options.endpoint);
  const model = options.model.trim() || DEFAULT_OLLAMA_MODEL;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: options.messages,
        stream: true,
      }),
      signal: options.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new OllamaConnectionError(
      `Could not reach local Ollama server at ${endpoint}. Make sure Ollama is running locally and allows browser requests (CORS).`,
      'unreachable',
      endpoint,
      model
    );
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    const lower = errText.toLowerCase();
    if (response.status === 404 || lower.includes('not found') || lower.includes('pull')) {
      throw new OllamaConnectionError(
        `Model "${model}" was not found on your Ollama server. Pull it first with: ollama pull ${model}`,
        'model_not_found',
        endpoint,
        model
      );
    }
    throw new OllamaConnectionError(
      `Ollama server returned HTTP ${response.status}${errText ? `: ${errText.slice(0, 240)}` : ''}`,
      'http_error',
      endpoint,
      model
    );
  }

  if (!response.body) {
    throw new OllamaConnectionError(
      'Ollama returned an empty response stream.',
      'http_error',
      endpoint,
      model
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');

  let buffer = '';
  let rawContent = '';
  let explicitThinking = '';
  let done = false;

  const emit = (isDone: boolean) => {
    const split = splitThinkTags(rawContent);
    const combinedThinking = [explicitThinking.trim(), split.thinking]
      .filter(Boolean)
      .join('\n\n');
    const state: StreamChunkUpdate = {
      content: split.content,
      thinking: combinedThinking,
      done: isDone,
    };
    options.onUpdate(state);
    return state;
  };

  while (true) {
    const { value, done: streamDone } = await reader.read();
    if (streamDone) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      let parsed: {
        message?: { content?: string; thinking?: string };
        error?: string;
        done?: boolean;
      };
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        continue;
      }

      if (parsed.error) {
        throw new OllamaConnectionError(parsed.error, 'http_error', endpoint, model);
      }
      if (parsed.message?.thinking) {
        explicitThinking += parsed.message.thinking;
      }
      if (parsed.message?.content) {
        rawContent += parsed.message.content;
      }
      if (parsed.done) {
        done = true;
      }
      emit(done);
    }
  }

  // Flush any trailing line left in buffer
  const trailing = buffer.trim();
  if (trailing) {
    try {
      const parsed = JSON.parse(trailing) as {
        message?: { content?: string; thinking?: string };
        done?: boolean;
      };
      if (parsed.message?.thinking) explicitThinking += parsed.message.thinking;
      if (parsed.message?.content) rawContent += parsed.message.content;
    } catch {
      // ignore incomplete trailing chunk
    }
  }

  return emit(true);
}

export async function testOllamaConnection(endpoint: string, model: string): Promise<{
  ok: boolean;
  models: string[];
  modelAvailable: boolean;
  error?: string;
}> {
  try {
    const validated = validateOllamaEndpoint(endpoint);
    const parsed = new URL(validated);
    const tagsUrl = `${parsed.origin}/api/tags`;
    const res = await fetch(tagsUrl, { method: 'GET' });
    if (!res.ok) {
      return { ok: false, models: [], modelAvailable: false, error: `Server responded with HTTP ${res.status}.` };
    }
    const data = (await res.json()) as { models?: Array<{ name?: string }> };
    const models = (data.models || []).map((m) => m.name || '').filter(Boolean);
    const target = model.trim().toLowerCase();
    const modelAvailable = models.some(
      (m) => m.toLowerCase() === target || m.toLowerCase().startsWith(`${target}:`)
    );
    return { ok: true, models, modelAvailable };
  } catch {
    return {
      ok: false,
      models: [],
      modelAvailable: false,
      error: `Cannot connect to ${endpoint}. Start Ollama and allow CORS if accessing from a browser.`,
    };
  }
}
