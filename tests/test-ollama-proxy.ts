import assert from 'node:assert/strict';
import http from 'node:http';
import {
  buildAssistantSystemPrompt,
  checkServerOllamaStatus,
  streamAssistantResponse,
  type AssistantStreamEvent,
} from '../server/aiService.ts';

async function runProxyTests() {
  console.log('Running Ollama Backend Proxy & Streaming Integration Tests...\n');

  let lastReceivedBody: { model?: string; messages?: Array<{ role: string; content: string }>; stream?: boolean } | null = null;
  let serverDetectedClientAbort = false;

  const mockOllama = http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/api/tags') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          models: [{ name: 'qwen3:4b', model: 'qwen3:4b' }],
        })
      );
      return;
    }

    if (req.method === 'POST' && req.url === '/api/chat') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        lastReceivedBody = JSON.parse(body);

        if (lastReceivedBody?.model === 'nonexistent-model') {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'model "nonexistent-model" not found' }));
          return;
        }

        const latestUserMsg =
          lastReceivedBody?.messages?.[lastReceivedBody.messages.length - 1]?.content || '';

        // Slow stream test for AbortController / Stop button
        if (latestUserMsg.includes('SLOW_STREAM_ABORT_TEST')) {
          res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
          res.write(
            `${JSON.stringify({ message: { role: 'assistant', content: 'First chunk ' }, done: false })}\n`
          );
          const timer = setTimeout(() => {
            if (!res.writableEnded) {
              res.write(
                `${JSON.stringify({ message: { role: 'assistant', content: 'SHOULD_NOT_ARRIVE' }, done: true })}\n`
              );
              res.end();
            }
          }, 5000);
          req.on('close', () => {
            serverDetectedClientAbort = true;
            clearTimeout(timer);
          });
          return;
        }

        // Standard Qwen3 streaming test with BOTH message.thinking and split inline <think>...</think>
        res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
        const chunks = [
          { message: { role: 'assistant', thinking: 'SECRET_API_CHAIN_OF_THOUGHT' }, done: false },
          { message: { role: 'assistant', content: '<thi' }, done: false },
          { message: { role: 'assistant', content: 'nk>SECRET_INLINE_THOUGHT</thi' }, done: false },
          { message: { role: 'assistant', content: 'nk>\n\nNamaste! ' }, done: false },
          { message: { role: 'assistant', content: 'Pokhara is a great base for views.' }, done: false },
          { message: { role: 'assistant', content: '' }, done: true },
        ];

        let idx = 0;
        const interval = setInterval(() => {
          if (idx >= chunks.length) {
            clearInterval(interval);
            res.end();
            return;
          }
          res.write(`${JSON.stringify(chunks[idx])}\n`);
          idx++;
        }, 15);
      });
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => mockOllama.listen(0, '127.0.0.1', () => resolve()));
  const address = mockOllama.address();
  assert(address && typeof address === 'object', 'Mock server must bind to an ephemeral port');
  const port = address.port;

  const originalBase = process.env.OLLAMA_BASE_URL;
  const originalModel = process.env.OLLAMA_MODEL;

  try {
    process.env.OLLAMA_BASE_URL = `http://127.0.0.1:${port}`;
    process.env.OLLAMA_MODEL = 'qwen3:4b';

    // Test 1: Status check against /api/tags
    const status = await checkServerOllamaStatus();
    assert.equal(status.reachable, true, 'Status probe must detect reachable Ollama');
    assert.equal(status.modelAvailable, true, 'Status probe must detect installed qwen3:4b');
    assert.equal(status.configuredModel, 'qwen3:4b');
    console.log('✓ Test 1 passed: checkServerOllamaStatus detects local Ollama and qwen3:4b');

    // Test 2: Nepal travel prompt grounding vs general non-travel prompt
    const travelPrompt = buildAssistantSystemPrompt('Plan a 5-day budget trip to Pokhara', {
      budgetTier: 'budget',
      travelersCount: 2,
    });
    assert(travelPrompt.groundedDestinations.length > 0, 'Travel query should ground Nepal destinations');
    assert(
      travelPrompt.systemPrompt.includes('Nepal AI Travel Companion'),
      'System prompt must identify Nepal AI Travel Companion'
    );
    const generalPrompt = buildAssistantSystemPrompt('Explain binary search in TypeScript');
    assert.equal(
      generalPrompt.groundedDestinations.length,
      0,
      'General non-travel query should not force Nepal catalog matches'
    );
    console.log('✓ Test 2 passed: System prompt grounds Nepal travel naturally without forcing non-travel queries');

    // Test 3: Streaming tokens, history preservation, and hidden chain-of-thought suppression
    const events: AssistantStreamEvent[] = [];
    const ac = new AbortController();
    await streamAssistantResponse(
      {
        message: 'Tell me about Pokhara',
        history: [
          { role: 'user', content: 'Hi, I am planning a trip' },
          { role: 'assistant', content: 'Happy to help with your trip!' },
        ],
        providerMode: 'ollama',
      },
      (ev) => events.push(ev),
      ac.signal
    );

    const tokenText = events
      .filter((e): e is Extract<AssistantStreamEvent, { type: 'token' }> => e.type === 'token')
      .map((e) => e.text)
      .join('');
    assert.equal(tokenText, 'Namaste! Pokhara is a great base for views.');
    assert(!tokenText.includes('SECRET_API_CHAIN_OF_THOUGHT'), 'Must never leak API thinking tokens');
    assert(!tokenText.includes('SECRET_INLINE_THOUGHT'), 'Must never leak inline <think> tokens');
    assert(
      events.some((e) => e.type === 'reasoning_summary'),
      'Should emit safe reasoning_summary metadata when model returned reasoning'
    );
    assert(events.some((e) => e.type === 'done'), 'Stream must emit done event');
    const capturedBody = lastReceivedBody as {
      model?: string;
      messages?: Array<{ role: string; content: string }>;
      stream?: boolean;
    } | null;
    assert(capturedBody !== null, 'Mock Ollama should have received POST /api/chat');
    assert.equal(capturedBody.model, 'qwen3:4b');
    assert.equal(capturedBody.stream, true);
    assert.equal(
      capturedBody.messages?.length,
      4,
      'Should preserve system + 2 history turns + latest user message'
    );
    console.log('✓ Test 3 passed: Streaming tokens parsed cleanly, history preserved, raw chain-of-thought hidden');

    // Test 4: AbortController / Stop button cancels upstream stream immediately
    const abortEvents: AssistantStreamEvent[] = [];
    const stopController = new AbortController();
    const startMs = Date.now();
    await streamAssistantResponse(
      {
        message: 'SLOW_STREAM_ABORT_TEST',
        history: [],
        providerMode: 'ollama',
      },
      (ev) => {
        abortEvents.push(ev);
        if (ev.type === 'token') {
          stopController.abort();
        }
      },
      stopController.signal
    );
    const elapsedMs = Date.now() - startMs;
    const abortedText = abortEvents
      .filter((e): e is Extract<AssistantStreamEvent, { type: 'token' }> => e.type === 'token')
      .map((e) => e.text)
      .join('');
    assert(elapsedMs < 2000, `Stop abort should complete rapidly (took ${elapsedMs}ms)`);
    assert(!abortedText.includes('SHOULD_NOT_ARRIVE'), 'Aborted stream must not receive subsequent chunks');
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(serverDetectedClientAbort, true, 'Upstream Ollama request must be aborted on Stop');
    console.log('✓ Test 4 passed: Stop generation immediately cancels upstream Ollama stream');

    // Test 5: Missing model error handling
    process.env.OLLAMA_MODEL = 'nonexistent-model';
    const missingEvents: AssistantStreamEvent[] = [];
    await streamAssistantResponse(
      { message: 'Hello', history: [], providerMode: 'ollama' },
      (ev) => missingEvents.push(ev),
      new AbortController().signal
    );
    const missingErr = missingEvents.find((e) => e.type === 'error');
    assert(missingErr && missingErr.type === 'error' && missingErr.code === 'OLLAMA_MODEL_NOT_FOUND');
    console.log('✓ Test 5 passed: Missing model returns clean OLLAMA_MODEL_NOT_FOUND error');

    // Test 6: Unreachable Ollama server error handling
    process.env.OLLAMA_BASE_URL = 'http://127.0.0.1:19999';
    process.env.OLLAMA_MODEL = 'qwen3:4b';
    const unreachableEvents: AssistantStreamEvent[] = [];
    await streamAssistantResponse(
      { message: 'Hello', history: [], providerMode: 'ollama' },
      (ev) => unreachableEvents.push(ev),
      new AbortController().signal
    );
    const unreachableErr = unreachableEvents.find((e) => e.type === 'error');
    assert(unreachableErr && unreachableErr.type === 'error' && unreachableErr.code === 'OLLAMA_UNREACHABLE');
    console.log('✓ Test 6 passed: Unreachable Ollama returns clean OLLAMA_UNREACHABLE error');

    console.log('\nAll 6 Ollama backend proxy tests passed!');
  } finally {
    if (originalBase === undefined) delete process.env.OLLAMA_BASE_URL;
    else process.env.OLLAMA_BASE_URL = originalBase;
    if (originalModel === undefined) delete process.env.OLLAMA_MODEL;
    else process.env.OLLAMA_MODEL = originalModel;
    await new Promise<void>((resolve) => mockOllama.close(() => resolve()));
  }
}

runProxyTests().catch((err) => {
  console.error('Ollama proxy test failed:', err);
  process.exit(1);
});
