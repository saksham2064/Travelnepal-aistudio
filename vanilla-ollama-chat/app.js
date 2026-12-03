const OLLAMA_ENDPOINT = 'http://localhost:11434/api/chat';
const OLLAMA_MODEL = 'qwen3:4b';

const chatWindow = document.getElementById('chat-window');
const chatInner = document.getElementById('chat-inner');
const emptyState = document.getElementById('empty-state');
const form = document.getElementById('chat-form');
const inputEl = document.getElementById('message-input');
const sendBtn = document.getElementById('send-btn');
const clearBtn = document.getElementById('clear-btn');

const messages = [];
let activeController = null;

function formatTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function scrollToBottom() {
  chatWindow.scrollTop = chatWindow.scrollHeight;
}

function splitThinkTags(rawText) {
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
    const start = openIdx + 7;
    const closeIdx = rawText.indexOf('</think>', start);
    if (closeIdx === -1) {
      thinking += rawText.slice(start);
      break;
    }
    thinking += rawText.slice(start, closeIdx);
    cursor = closeIdx + 8;
  }
  return { thinking: thinking.trim(), content: content.replace(/^\s+/, '') };
}

function appendUserBubble(text) {
  if (emptyState) emptyState.style.display = 'none';
  const row = document.createElement('article');
  row.className = 'message-row user';

  const meta = document.createElement('div');
  meta.className = 'message-meta';
  const author = document.createElement('strong');
  author.textContent = 'You';
  meta.append(author, document.createTextNode(' · ' + formatTime()));

  const bubble = document.createElement('div');
  bubble.className = 'bubble-user';
  bubble.textContent = text;

  row.append(meta, bubble);
  chatInner.appendChild(row);
  scrollToBottom();
}

function createAssistantPlaceholder() {
  const row = document.createElement('article');
  row.className = 'message-row assistant';

  const meta = document.createElement('div');
  meta.className = 'message-meta';
  const author = document.createElement('strong');
  author.textContent = OLLAMA_MODEL;
  meta.append(author, document.createTextNode(' · ' + formatTime()));

  const thinkingDetails = document.createElement('details');
  thinkingDetails.className = 'thinking-box';
  thinkingDetails.style.display = 'none';
  const thinkingSummary = document.createElement('summary');
  thinkingSummary.textContent = 'Thought process';
  const thinkingBody = document.createElement('div');
  thinkingBody.className = 'thinking-body';
  thinkingDetails.append(thinkingSummary, thinkingBody);

  const bubble = document.createElement('div');
  bubble.className = 'bubble-assistant';
  bubble.textContent = 'Streaming from Ollama...';

  row.append(meta, thinkingDetails, bubble);
  chatInner.appendChild(row);
  scrollToBottom();
  return { row, thinkingDetails, thinkingBody, bubble };
}

function renderErrorCard(row, bubble, titleText, detailText) {
  bubble.remove();
  const box = document.createElement('div');
  box.className = 'error-box';
  box.setAttribute('role', 'alert');

  const title = document.createElement('p');
  title.className = 'title';
  title.textContent = titleText;

  const desc = document.createElement('div');
  desc.textContent = detailText;

  const list = document.createElement('div');
  list.className = 'checklist';

  const lines = [
    ['1. Start Ollama: ', 'ollama serve'],
    ['2. Pull model: ', 'ollama pull ' + OLLAMA_MODEL],
    ['3. Allow browser CORS if needed: ', 'OLLAMA_ORIGINS="*" ollama serve'],
  ];
  lines.forEach(([label, cmd]) => {
    const p = document.createElement('div');
    p.style.margin = '4px 0';
    const code = document.createElement('code');
    code.textContent = cmd;
    p.append(document.createTextNode(label), code);
    list.appendChild(p);
  });

  box.append(title, desc, list);
  row.appendChild(box);
  scrollToBottom();
}

function setStreamingUi(streaming) {
  if (streaming) {
    sendBtn.textContent = 'Stop';
    sendBtn.className = 'btn-stop';
    sendBtn.type = 'button';
    sendBtn.disabled = false;
  } else {
    sendBtn.textContent = 'Send';
    sendBtn.className = 'btn-send';
    sendBtn.type = 'submit';
    sendBtn.disabled = !inputEl.value.trim();
  }
}

async function sendMessage() {
  const text = inputEl.value.trim();
  if (!text || activeController) return;

  inputEl.value = '';
  inputEl.style.height = 'auto';
  appendUserBubble(text);
  messages.push({ role: 'user', content: text });

  const { row, thinkingDetails, thinkingBody, bubble } = createAssistantPlaceholder();
  activeController = new AbortController();
  setStreamingUi(true);

  let rawContent = '';
  let explicitThinking = '';

  try {
    const res = await fetch(OLLAMA_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        messages,
        stream: true,
      }),
      signal: activeController.signal,
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      if (res.status === 404 || errBody.toLowerCase().includes('not found')) {
        throw new Error(`Model "${OLLAMA_MODEL}" not found. Pull it with: ollama pull ${OLLAMA_MODEL}`);
      }
      throw new Error(`Ollama returned HTTP ${res.status}${errBody ? ': ' + errBody.slice(0, 200) : ''}`);
    }

    if (!res.body) {
      throw new Error('Empty response stream from Ollama.');
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        let chunk;
        try {
          chunk = JSON.parse(trimmed);
        } catch {
          continue;
        }
        if (chunk.error) throw new Error(chunk.error);
        if (chunk.message && chunk.message.thinking) {
          explicitThinking += chunk.message.thinking;
        }
        if (chunk.message && chunk.message.content) {
          rawContent += chunk.message.content;
        }
        const parsed = splitThinkTags(rawContent);
        const combinedThinking = [explicitThinking.trim(), parsed.thinking].filter(Boolean).join('\n\n');
        if (combinedThinking) {
          thinkingDetails.style.display = 'block';
          thinkingBody.textContent = combinedThinking;
        }
        bubble.textContent = parsed.content || (combinedThinking ? 'Reasoning...' : 'Streaming from Ollama...');
        scrollToBottom();
      }
    }

    const finalParsed = splitThinkTags(rawContent);
    bubble.textContent = finalParsed.content || '(No response text returned)';
    messages.push({ role: 'assistant', content: finalParsed.content });
  } catch (err) {
    if (err && err.name === 'AbortError') {
      const partial = splitThinkTags(rawContent).content;
      bubble.textContent = partial || 'Generation stopped.';
      if (partial) messages.push({ role: 'assistant', content: partial });
    } else {
      const isNetwork = err instanceof TypeError || String(err).toLowerCase().includes('fetch');
      renderErrorCard(
        row,
        bubble,
        isNetwork ? 'Local Ollama server is unreachable' : 'Ollama request failed',
        isNetwork
          ? `Could not connect to ${OLLAMA_ENDPOINT}. Verify Ollama is running locally and browser CORS is enabled.`
          : (err && err.message) || 'Unexpected error communicating with Ollama.'
      );
    }
  } finally {
    activeController = null;
    setStreamingUi(false);
    inputEl.focus();
  }
}

inputEl.addEventListener('input', () => {
  inputEl.style.height = 'auto';
  inputEl.style.height = Math.min(inputEl.scrollHeight, 180) + 'px';
  if (!activeController) sendBtn.disabled = !inputEl.value.trim();
});

inputEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

form.addEventListener('submit', (e) => {
  e.preventDefault();
  sendMessage();
});

sendBtn.addEventListener('click', () => {
  if (activeController) {
    activeController.abort();
  }
});

clearBtn.addEventListener('click', () => {
  if (activeController) activeController.abort();
  messages.length = 0;
  Array.from(chatInner.querySelectorAll('.message-row')).forEach((el) => el.remove());
  if (emptyState) emptyState.style.display = 'block';
  inputEl.focus();
});

setStreamingUi(false);
