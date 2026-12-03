import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  RefreshCw,
  Send,
  Settings2,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { searchAndRankDestinations, type TripRecord } from '../data/nepalData';
import { useApp } from '../context/AppContext';
import {
  DEFAULT_OLLAMA_ENDPOINT,
  DEFAULT_OLLAMA_MODEL,
  OllamaConnectionError,
  streamOllamaChat,
  testOllamaConnection,
  type OllamaChatMessage,
} from '../lib/ollamaClient';
import { MessageContent } from '../components/MessageContent';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  thinking?: string;
  createdAt: number;
  streaming?: boolean;
  error?: {
    kind: 'unreachable' | 'model_not_found' | 'http_error' | 'invalid_url';
    message: string;
  };
}

interface AssistantViewProps {
  activeTrip: TripRecord | null;
  selectedDestinationSlug?: string | null;
}

const STARTER_PROMPTS = [
  'I have 5 days, a limited budget, and love mountains and cold weather. What should I visit in Nepal?',
  'What is the best time to visit Pokhara and Mustang, and what permits do I need?',
  'Plan a realistic 4-day cultural and lake itinerary starting from Kathmandu.',
  'What safety and packing tips should a first-time trekker know for Ghorepani Poon Hill?',
];

const CONFIG_KEY = 'nepal_ollama_assistant_cfg_v1';

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const AssistantView: React.FC<AssistantViewProps> = ({
  activeTrip,
  selectedDestinationSlug,
}) => {
  const { profile, trips, destinations, reports } = useApp();
  const effectiveTrip = activeTrip || trips[0] || null;

  const [endpoint, setEndpoint] = useState<string>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CONFIG_KEY) || '{}') as { endpoint?: string };
      return saved.endpoint || DEFAULT_OLLAMA_ENDPOINT;
    } catch {
      return DEFAULT_OLLAMA_ENDPOINT;
    }
  });

  const [model, setModel] = useState<string>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CONFIG_KEY) || '{}') as { model?: string };
      return saved.model || DEFAULT_OLLAMA_MODEL;
    } catch {
      return DEFAULT_OLLAMA_MODEL;
    }
  });

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Namaste! I am your Nepal AI Travel Companion, configured to stream directly from your local Ollama server (`qwen3:4b` at `http://localhost:11434/api/chat`). Ask me about Nepal destinations, seasons, permits, budgets, or your active trip.',
      createdAt: Date.now(),
    },
  ]);

  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedThinking, setExpandedThinking] = useState<Record<string, boolean>>({});
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftEndpoint, setDraftEndpoint] = useState(endpoint);
  const [draftModel, setDraftModel] = useState(model);
  const [testingConn, setTestingConn] = useState(false);
  const [connResult, setConnResult] = useState<{ ok: boolean; message: string; models?: string[] } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify({ endpoint, model }));
    } catch {
      // ignore storage errors
    }
  }, [endpoint, model]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const buildNepalSystemPrompt = (latestPrompt: string): string => {
    const matched = searchAndRankDestinations(destinations, { query: latestPrompt }).slice(0, 4);
    const destContext = matched
      .map(
        (d) =>
          `- ${d.name} (${d.region}): ${d.climate}, ${d.visitDurationLabel}, best months: ${d.bestMonths.join(', ')}, daily est NPR ${d.minDailyNpr}–${d.maxDailyNpr}, permits/fees: ${d.entryFeeNote || 'standard'}`
      )
      .join('\n');

    const activeReports = reports
      .filter((r) => r.status === 'verified' || r.status === 'open')
      .slice(0, 3)
      .map((r) => `- ${r.locationName} (${r.category}): ${r.description}`)
      .join('\n');

    return [
      'You are the Nepal AI Travel Companion assistant. Give practical, warm, honest travel advice for international and domestic travelers in Nepal.',
      'Never invent live road openings, live hotel availability, or unverified weather forecasts; remind travelers to verify live conditions locally.',
      `Traveler profile: interests=${(profile?.interests || []).join(', ') || 'not specified'}, budget=${profile?.budgetTier || 'flexible'}, travelers=${profile?.travelersCount || 2}.`,
      selectedDestinationSlug ? `Currently viewing destination: ${selectedDestinationSlug}.` : '',
      effectiveTrip
        ? `Active trip: "${effectiveTrip.title}" (${effectiveTrip.startDate} to ${effectiveTrip.endDate}, ${effectiveTrip.days.length} days, ${effectiveTrip.travelers} travelers).`
        : '',
      destContext ? `Verified Nepal catalog matches:\n${destContext}` : '',
      activeReports ? `Logged condition reports:\n${activeReports}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
  };

  const runOllamaTurn = async (history: ChatMessage[], latestUserPrompt: string) => {
    const assistantMsgId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const placeholder: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      thinking: '',
      createdAt: Date.now(),
      streaming: true,
    };

    setMessages([...history, placeholder]);

    const apiMessages: OllamaChatMessage[] = [
      { role: 'system', content: buildNepalSystemPrompt(latestUserPrompt) },
      ...history
        .filter((m) => m.id !== 'welcome' && !m.error && m.content.trim())
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.content })),
    ];

    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);

    try {
      await streamOllamaChat({
        endpoint,
        model,
        messages: apiMessages,
        signal: controller.signal,
        onUpdate: ({ content, thinking, done }) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? { ...m, content, thinking, streaming: !done } : m
            )
          );
        },
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? { ...m, content: m.content || 'Generation stopped.', streaming: false }
              : m
          )
        );
      } else {
        const kind = err instanceof OllamaConnectionError ? err.kind : 'unreachable';
        const message =
          err instanceof Error
            ? err.message
            : `Unable to reach local Ollama server at ${endpoint}.`;

        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? { ...m, streaming: false, error: { kind, message } }
              : m
          )
        );
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setIsStreaming(false);
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || isStreaming) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: prompt,
      createdAt: Date.now(),
    };

    const nextHistory = [...messages, userMsg];
    setInput('');
    await runOllamaTurn(nextHistory, prompt);
  };

  const handleRetry = async (assistantId: string) => {
    if (isStreaming) return;
    const idx = messages.findIndex((m) => m.id === assistantId);
    if (idx <= 0) return;
    const prior = messages.slice(0, idx);
    const lastUser = [...prior].reverse().find((m) => m.role === 'user');
    await runOllamaTurn(prior, lastUser?.content || '');
  };

  const handleClearChat = () => {
    abortRef.current?.abort();
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        content:
          'Chat cleared. Ask anything about Nepal destinations, budgets, permits, or itineraries—responses stream directly from your local Ollama server.',
        createdAt: Date.now(),
      },
    ]);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    setConnResult(null);
    const res = await testOllamaConnection(draftEndpoint, draftModel);
    if (res.ok) {
      setConnResult({
        ok: res.modelAvailable,
        models: res.models,
        message: res.modelAvailable
          ? `Connected to local Ollama. Model "${draftModel.trim()}" is ready.`
          : `Connected to Ollama, but "${draftModel.trim()}" is not pulled yet. Run: ollama pull ${draftModel.trim()}`,
      });
    } else {
      setConnResult({
        ok: false,
        message: res.error || 'Could not reach local Ollama.',
      });
    }
    setTestingConn(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Main Local Ollama Streaming Chat Window */}
      <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[640px]">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
              <Sparkles className="w-3.5 h-3.5 text-red-700" />
              <span>Local Ollama · {model} · {endpoint}</span>
            </div>
            <h1 className="text-lg font-semibold text-slate-900 mt-0.5">
              Nepal AI Travel Assistant (Streaming)
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClearChat}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
            <button
              type="button"
              onClick={() => {
                setDraftEndpoint(endpoint);
                setDraftModel(model);
                setConnResult(null);
                setSettingsOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:border-slate-300 rounded-lg transition-colors"
            >
              <Settings2 className="w-3.5 h-3.5" />
              Ollama settings
            </button>
          </div>
        </div>

        {/* Chat History Window */}
        <div ref={scrollRef} className="flex-1 p-6 space-y-6 overflow-y-auto max-h-[540px]">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            const thinkingOpen = Boolean(expandedThinking[msg.id]);

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center gap-2 mb-1 text-xs text-slate-400">
                  <span className="font-medium text-slate-600">{isUser ? 'You' : model}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">{formatTime(msg.createdAt)}</span>
                </div>

                {isUser ? (
                  <div className="max-w-[85%] rounded-xl rounded-tr-sm px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap bg-slate-900 text-white">
                    {msg.content}
                  </div>
                ) : (
                  <div className="w-full max-w-[92%] space-y-2">
                    {msg.thinking && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedThinking((prev) => ({
                              ...prev,
                              [msg.id]: !prev[msg.id],
                            }))
                          }
                          className="w-full flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
                        >
                          {thinkingOpen ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                          <span>{msg.streaming && !msg.content ? 'Reasoning...' : 'Thought process'}</span>
                        </button>
                        {thinkingOpen && (
                          <div className="px-3.5 pb-3 pt-1 border-t border-slate-200 text-xs text-slate-600 font-mono whitespace-pre-wrap leading-relaxed">
                            {msg.thinking}
                          </div>
                        )}
                      </div>
                    )}

                    {msg.error ? (
                      <div
                        role="alert"
                        className="rounded-xl border border-red-200 bg-red-50/80 p-4 space-y-3 text-sm text-slate-800"
                      >
                        <div className="flex items-start gap-2.5">
                          <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <p className="font-semibold text-red-900">
                              {msg.error.kind === 'model_not_found'
                                ? `Model "${model}" not found in Ollama`
                                : 'Local Ollama server is unreachable'}
                            </p>
                            <p className="text-xs text-red-800 leading-relaxed">{msg.error.message}</p>
                          </div>
                        </div>

                        <div className="rounded-lg bg-white border border-red-200/80 p-3 text-xs text-slate-700 space-y-1.5">
                          <p className="font-semibold text-slate-900">How to connect local Ollama:</p>
                          <p>
                            1. Start Ollama:{' '}
                            <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">ollama serve</code>
                          </p>
                          <p>
                            2. Pull model:{' '}
                            <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">
                              ollama pull {model}
                            </code>
                          </p>
                          <p>
                            3. Allow browser CORS:{' '}
                            <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">
                              OLLAMA_ORIGINS=&quot;*&quot; ollama serve
                            </code>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleRetry(msg.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Retry
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDraftEndpoint(endpoint);
                              setDraftModel(model);
                              setConnResult(null);
                              setSettingsOpen(true);
                            }}
                            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                          >
                            Edit endpoint
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl rounded-tl-sm px-4 py-3.5 bg-slate-50 border border-slate-200">
                        {msg.content ? (
                          <MessageContent content={msg.content} />
                        ) : (
                          <span className="text-xs text-slate-500">Streaming from local Ollama...</span>
                        )}

                        {!msg.streaming && msg.id !== 'welcome' && msg.content && (
                          <div className="mt-3 pt-2 border-t border-slate-200/70 flex items-center gap-3 text-xs text-slate-500">
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, msg.content)}
                              className="inline-flex items-center gap-1 hover:text-slate-900"
                            >
                              {copiedId === msg.id ? (
                                <Check className="w-3.5 h-3.5 text-teal-700" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRetry(msg.id)}
                              className="inline-flex items-center gap-1 hover:text-slate-900"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Regenerate</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Message Input Box & Send / Stop Controls */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-4 border-t border-slate-200 flex items-end gap-2.5"
        >
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder={`Ask ${model} about Nepal routes, permits, costs, or seasons...`}
            className="flex-1 resize-none px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:border-slate-500"
          />
          {isStreaming ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg shrink-0"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-red-700 hover:bg-red-800 disabled:opacity-45 rounded-lg shrink-0"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          )}
        </form>
      </section>

      {/* Right Column: Starter Prompts, Context & Standalone Download */}
      <aside className="lg:col-span-4 space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Starter prompts</h2>
          <div className="space-y-2">
            {STARTER_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => sendMessage(prompt)}
                disabled={isStreaming}
                className="w-full text-left p-3 text-xs leading-relaxed text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5 text-xs text-slate-600">
          <h2 className="text-sm font-semibold text-slate-900">Active travel context</h2>
          <p>
            <strong className="text-slate-800">Endpoint:</strong>{' '}
            <span className="font-mono">{endpoint}</span>
          </p>
          <p>
            <strong className="text-slate-800">Model:</strong>{' '}
            <span className="font-mono">{model}</span>
          </p>
          <p>
            <strong className="text-slate-800">Active trip:</strong>{' '}
            {effectiveTrip ? `${effectiveTrip.title} (${effectiveTrip.days.length} days)` : 'None selected'}
          </p>
          <p>
            <strong className="text-slate-800">Interests:</strong>{' '}
            {profile?.interests?.length ? profile.interests.join(', ') : 'General Nepal exploration'}
          </p>

          <div className="pt-3 border-t border-slate-100">
            <a
              href="/ollama-chat.html"
              download="ollama-chat.html"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 hover:text-red-800"
            >
              <Download className="w-3.5 h-3.5" />
              Download standalone HTML/CSS/JS chat
            </a>
          </div>
        </div>
      </aside>

      {/* Ollama Endpoint & Model Settings Modal */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Local Ollama settings"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">Local Ollama configuration</h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setEndpoint(draftEndpoint.trim() || DEFAULT_OLLAMA_ENDPOINT);
                setModel(draftModel.trim() || DEFAULT_OLLAMA_MODEL);
                setSettingsOpen(false);
              }}
              className="mt-4 space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ollama Chat URL</label>
                <input
                  type="url"
                  required
                  value={draftEndpoint}
                  onChange={(e) => setDraftEndpoint(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Model name</label>
                <input
                  type="text"
                  required
                  value={draftModel}
                  onChange={(e) => setDraftModel(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>

              {connResult && (
                <div
                  className={`p-3 rounded-lg text-xs border ${
                    connResult.ok
                      ? 'bg-teal-50 border-teal-200 text-teal-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  <p className="font-medium">{connResult.message}</p>
                  {connResult.models && connResult.models.length > 0 && (
                    <p className="mt-1 font-mono text-[11px]">
                      Installed: {connResult.models.slice(0, 5).join(', ')}
                    </p>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleTestConnection}
                  disabled={testingConn}
                  className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  {testingConn ? 'Testing...' : 'Test connection'}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftEndpoint(DEFAULT_OLLAMA_ENDPOINT);
                      setDraftModel(DEFAULT_OLLAMA_MODEL);
                    }}
                    className="px-3 py-2 text-xs text-slate-600 hover:text-slate-900"
                  >
                    Reset
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg"
                  >
                    Save
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
