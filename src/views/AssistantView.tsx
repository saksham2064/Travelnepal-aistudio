import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileUp,
  History,
  MessageSquarePlus,
  Plus,
  Printer,
  RefreshCw,
  Send,
  Server,
  Sparkles,
  Square,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type { TripRecord } from '../data/nepalData';
import { useApp } from '../context/AppContext';
import { useWallet, type BillingMetaUpdate } from '../context/WalletContext';
import { parseApiResponse } from '../lib/apiClient';
import { CREDIT_COSTS } from '../lib/billingConfig';
import { downloadMarkdownFile, printDocumentAsPdf } from '../lib/exportUtils';
import { MessageContent } from '../components/MessageContent';

type ProviderMode = 'ollama' | 'cloud';

interface GroundedDestinationRef {
  slug: string;
  name: string;
  region: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  streaming?: boolean;
  statusMessage?: string;
  provider?: 'ollama' | 'gemini';
  model?: string;
  groundedDestinations?: GroundedDestinationRef[];
  reasoningSummary?: {
    durationMs: number;
    note: string;
  };
  error?: {
    code: string;
    message: string;
    cloudFallbackAvailable: boolean;
  };
}

interface ConversationSession {
  id: string;
  title: string;
  updatedAt: number;
  messages: ChatMessage[];
}

interface BackendOllamaStatus {
  reachable: boolean;
  modelAvailable: boolean;
  configuredModel: string;
  installedModelsCount: number;
  targetKind: 'local' | 'remote';
  cloudFallbackConfigured: boolean;
  activeDefaultProvider: 'ollama' | 'gemini';
  note: string;
}

interface AssistantViewProps {
  activeTrip: TripRecord | null;
  selectedDestinationSlug?: string | null;
}

const HISTORY_STORAGE_KEY = 'nepal_ai_assistant_conversations_v2';
const PROVIDER_STORAGE_KEY = 'nepal_ai_assistant_provider_mode_v2';

const STARTER_PROMPTS = [
  'I have 5 days, a limited budget, and love mountains and cool weather. What places in Nepal fit best?',
  'Compare Pokhara, Bandipur, and Chitwan for a relaxed first-time trip to Nepal.',
  'Suggest a realistic 6-day Nepal itinerary mixing heritage, nature, and mountain views.',
  'What permits and packing basics should trekkers check before Annapurna or Langtang?',
];

function createWelcomeMessage(): ChatMessage {
  return {
    id: 'welcome',
    role: 'assistant',
    content:
      'Namaste! I am your **Nepal AI Travel Companion** assistant. Ask me about Nepal destinations, trip itineraries, rough budgets, trekking regions, culture, or general questions.\n\nMessages route through the app backend proxy (`/api/v1/ai/assistant/stream`) to your local Ollama server (`qwen3:4b`) in local development—or Cloud AI when previewing in a hosted environment. Always verify live weather, road openings, permit fees, and schedules locally before departure.',
    createdAt: Date.now(),
  };
}

function createNewConversation(): ConversationSession {
  return {
    id: `conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: 'New conversation',
    updatedAt: Date.now(),
    messages: [createWelcomeMessage()],
  };
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function deriveTitleFromPrompt(prompt: string): string {
  const clean = prompt.replace(/\s+/g, ' ').trim();
  if (!clean) return 'New conversation';
  return clean.length > 44 ? `${clean.slice(0, 44)}…` : clean;
}

function loadSavedConversations(): ConversationSession[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [createNewConversation()];
    const parsed = JSON.parse(raw) as ConversationSession[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createNewConversation()];
    }
    return parsed.slice(0, 20).map((c) => ({
      ...c,
      messages: Array.isArray(c.messages) && c.messages.length > 0
        ? c.messages.map((m) => ({ ...m, streaming: false }))
        : [createWelcomeMessage()],
    }));
  } catch {
    return [createNewConversation()];
  }
}

export const AssistantView: React.FC<AssistantViewProps> = ({
  activeTrip,
  selectedDestinationSlug,
}) => {
  const { user, profile, trips } = useApp();
  const {
    canUsePro,
    guestRemaining,
    customPrompts,
    saveCustomPrompt,
    deleteCustomPrompt,
    requireProOrOpenModal,
    getAuthHeaders,
    handleAiBillingError,
    syncBillingMeta,
  } = useWallet();
  const effectiveTrip = activeTrip || trips[0] || null;

  const [conversations, setConversations] = useState<ConversationSession[]>(() =>
    loadSavedConversations()
  );
  const [activeConvId, setActiveConvId] = useState<string>(() => conversations[0]?.id || '');
  const [providerMode, setProviderMode] = useState<ProviderMode>(() => {
    try {
      const saved = localStorage.getItem(PROVIDER_STORAGE_KEY);
      return saved === 'cloud' ? 'cloud' : 'ollama';
    } catch {
      return 'ollama';
    }
  });

  const [ollamaStatus, setOllamaStatus] = useState<BackendOllamaStatus | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedReasoning, setExpandedReasoning] = useState<Record<string, boolean>>({});
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);

  // Pro toolkit state
  const [priorityRouting, setPriorityRouting] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [activePersonaId, setActivePersonaId] = useState<string | null>(null);
  const [addingPersona, setAddingPersona] = useState(false);
  const [personaTitle, setPersonaTitle] = useState('');
  const [personaNote, setPersonaNote] = useState('');
  const [personaStarter, setPersonaStarter] = useState('');
  const [personaError, setPersonaError] = useState<string | null>(null);
  const [savingPersona, setSavingPersona] = useState(false);

  const activePersona = useMemo(
    () => customPrompts.find((p) => p.id === activePersonaId) || null,
    [customPrompts, activePersonaId]
  );

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || conversations[0],
    [conversations, activeConvId]
  );

  const messages = activeConversation?.messages || [];

  // Persist conversation history & selected provider mode
  useEffect(() => {
    try {
      const sanitized = conversations.slice(0, 20).map((c) => ({
        ...c,
        messages: c.messages.map((m) => ({ ...m, streaming: false })),
      }));
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      // Ignore storage quota errors
    }
  }, [conversations]);

  useEffect(() => {
    try {
      localStorage.setItem(PROVIDER_STORAGE_KEY, providerMode);
    } catch {
      // Ignore storage errors
    }
  }, [providerMode]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const checkBackendOllama = useCallback(async () => {
    setCheckingStatus(true);
    try {
      const res = await fetch('/api/v1/ollama/status');
      const status = await parseApiResponse<BackendOllamaStatus>(res);
      setOllamaStatus(status);
    } catch {
      setOllamaStatus({
        reachable: false,
        modelAvailable: false,
        configuredModel: 'qwen3:4b',
        installedModelsCount: 0,
        targetKind: 'local',
        cloudFallbackConfigured: true,
        activeDefaultProvider: 'gemini',
        note: 'Unable to query backend Ollama status endpoint right now.',
      });
    } finally {
      setCheckingStatus(false);
    }
  }, []);

  useEffect(() => {
    void checkBackendOllama();
  }, [checkBackendOllama]);

  const updateConversationMessages = useCallback(
    (convId: string, updater: (prev: ChatMessage[]) => ChatMessage[], maybeTitle?: string) => {
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== convId) return c;
          const nextMessages = updater(c.messages);
          return {
            ...c,
            title: maybeTitle && c.title === 'New conversation' ? maybeTitle : c.title,
            updatedAt: Date.now(),
            messages: nextMessages,
          };
        })
      );
    },
    []
  );

  const runStreamTurn = useCallback(
    async (
      convId: string,
      priorMessages: ChatMessage[],
      latestPrompt: string,
      modeOverride?: ProviderMode
    ) => {
      const effectiveMode = modeOverride ?? providerMode;
      const assistantMsgId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const placeholder: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
        streaming: true,
        statusMessage:
          effectiveMode === 'ollama'
            ? 'Connecting to local Ollama via backend proxy...'
            : 'Connecting to Cloud AI via backend proxy...',
      };

      updateConversationMessages(
        convId,
        () => [...priorMessages, placeholder],
        deriveTitleFromPrompt(latestPrompt)
      );

      // Build conversation history excluding the welcome banner, error turns, and the latest prompt itself
      const historyForApi = priorMessages
        .slice(0, -1)
        .filter((m) => m.id !== 'welcome' && !m.error && m.content.trim().length > 0)
        .slice(-12)
        .map((m) => ({
          role: m.role,
          content: m.content.slice(0, 3000),
        }));

      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);

      try {
        const authHeaders = await getAuthHeaders();
        const res = await fetch('/api/v1/ai/assistant/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          signal: controller.signal,
          body: JSON.stringify({
            message: latestPrompt.slice(0, 1500),
            history: historyForApi,
            providerMode: effectiveMode,
            priority: priorityRouting && canUsePro,
            customPersonaNote: activePersona && canUsePro ? activePersona.system_note : undefined,
            userContext: {
              interests: profile?.interests || [],
              budgetTier: profile?.budgetTier || 'Flexible',
              travelersCount: profile?.travelersCount || 2,
              selectedDestinationSlug: selectedDestinationSlug || null,
              activeTrip: effectiveTrip
                ? {
                    id: effectiveTrip.id,
                    title: effectiveTrip.title,
                    startDate: effectiveTrip.startDate,
                    endDate: effectiveTrip.endDate,
                    daysCount: effectiveTrip.days.length,
                  }
                : null,
            },
          }),
        });

        if (!res.ok) {
          let errMsg = `Backend proxy returned HTTP ${res.status}.`;
          let errCode = 'HTTP_ERROR';
          try {
            const payload = (await res.json()) as {
              error?: string;
              code?: string;
              required?: number;
              available?: number;
              guestRemaining?: number;
              feature?: string;
            };
            if (payload.error) errMsg = payload.error;
            if (payload.code) errCode = payload.code;
            handleAiBillingError(res.status, payload);
          } catch {
            // Keep generic message
          }
          updateConversationMessages(convId, (prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    streaming: false,
                    statusMessage: undefined,
                    error: {
                      code: errCode,
                      message: errMsg,
                      cloudFallbackAvailable:
                        res.status !== 402 && Boolean(ollamaStatus?.cloudFallbackConfigured),
                    },
                  }
                : m
            )
          );
          return;
        }

        if (!res.body) {
          throw new Error('Streaming response body was empty.');
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        const handleEventLine = (line: string) => {
          const trimmed = line.trim();
          if (!trimmed) return;
          let ev: {
            type: string;
            provider?: 'ollama' | 'gemini';
            model?: string;
            groundedDestinations?: GroundedDestinationRef[];
            message?: string;
            durationMs?: number;
            note?: string;
            text?: string;
            code?: string;
            cloudFallbackAvailable?: boolean;
            deducted?: number;
            creditsRemaining?: number | null;
            freeRemaining?: number;
            paidRemaining?: number;
            guestRemaining?: number;
          };
          try {
            ev = JSON.parse(trimmed);
          } catch {
            return;
          }

          if (ev.type === 'credits') {
            syncBillingMeta({
              deducted: ev.deducted,
              creditsRemaining: ev.creditsRemaining,
              freeRemaining: ev.freeRemaining,
              paidRemaining: ev.paidRemaining,
              guestRemaining: ev.guestRemaining,
            });
          } else if (ev.type === 'meta') {
            updateConversationMessages(convId, (prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      provider: ev.provider,
                      model: ev.model,
                      groundedDestinations: ev.groundedDestinations,
                    }
                  : m
              )
            );
          } else if (ev.type === 'status') {
            updateConversationMessages(convId, (prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, statusMessage: ev.message } : m
              )
            );
          } else if (ev.type === 'reasoning_summary') {
            updateConversationMessages(convId, (prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      reasoningSummary: {
                        durationMs: ev.durationMs ?? 0,
                        note:
                          ev.note ||
                          'Model completed an internal reasoning step before answering.',
                      },
                    }
                  : m
              )
            );
          } else if (ev.type === 'token' && typeof ev.text === 'string') {
            updateConversationMessages(convId, (prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      content: m.content + ev.text,
                      statusMessage: undefined,
                    }
                  : m
              )
            );
          } else if (ev.type === 'error') {
            updateConversationMessages(convId, (prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      streaming: false,
                      statusMessage: undefined,
                      error: {
                        code: ev.code || 'STREAM_ERROR',
                        message: ev.message || 'Unable to generate a response.',
                        cloudFallbackAvailable: Boolean(ev.cloudFallbackAvailable),
                      },
                    }
                  : m
              )
            );
          } else if (ev.type === 'done') {
            updateConversationMessages(convId, (prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      streaming: false,
                      statusMessage: undefined,
                      provider: ev.provider ?? m.provider,
                      model: ev.model ?? m.model,
                    }
                  : m
              )
            );
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            handleEventLine(line);
          }
        }

        buffer += decoder.decode();
        if (buffer.trim()) {
          handleEventLine(buffer);
        }

        // Guarantee streaming flag clears even if upstream closed right after last token
        updateConversationMessages(convId, (prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  streaming: false,
                  statusMessage: undefined,
                }
              : m
          )
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          updateConversationMessages(convId, (prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    content: m.content || '_Generation stopped._',
                    streaming: false,
                    statusMessage: undefined,
                  }
                : m
            )
          );
        } else {
          updateConversationMessages(convId, (prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    streaming: false,
                    statusMessage: undefined,
                    error: {
                      code: 'NETWORK_ERROR',
                      message:
                        err instanceof Error
                          ? err.message
                          : 'Connection to the backend assistant proxy failed.',
                      cloudFallbackAvailable: Boolean(ollamaStatus?.cloudFallbackConfigured),
                    },
                  }
                : m
            )
          );
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsStreaming(false);
      }
    },
    [
      activePersona,
      canUsePro,
      effectiveTrip,
      getAuthHeaders,
      handleAiBillingError,
      ollamaStatus?.cloudFallbackConfigured,
      priorityRouting,
      profile?.budgetTier,
      profile?.interests,
      profile?.travelersCount,
      providerMode,
      selectedDestinationSlug,
      syncBillingMeta,
      updateConversationMessages,
    ]
  );

  const handleAnalyzeUploadedFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeConversation) return;

    if (!requireProOrOpenModal('file_upload')) return;
    if (!/\.(txt|md|csv|json)$/i.test(file.name)) {
      updateConversationMessages(activeConversation.id, (prev) => [
        ...prev,
        {
          id: `a-err-${Date.now()}`,
          role: 'assistant',
          content: '',
          createdAt: Date.now(),
          error: {
            code: 'INVALID_FILE',
            message: 'Please upload a .txt, .md, .csv, or .json travel notes file.',
            cloudFallbackAvailable: false,
          },
        },
      ]);
      return;
    }

    const rawText = await file.text();
    const trimmed = rawText.trim().slice(0, 20000);
    if (trimmed.length < 10) return;

    const userMsg: ChatMessage = {
      id: `u-file-${Date.now()}`,
      role: 'user',
      content: `Analyze uploaded file: **${file.name}** (${trimmed.length.toLocaleString()} chars)${input.trim() ? `\n\nGoal: ${input.trim()}` : ''}`,
      createdAt: Date.now(),
    };
    const pendingId = `a-file-${Date.now()}`;
    const placeholder: ChatMessage = {
      id: pendingId,
      role: 'assistant',
      content: '',
      createdAt: Date.now(),
      streaming: true,
      statusMessage: `Analyzing ${file.name} (${CREDIT_COSTS.HEAVY_FILE_ANALYSIS} cr)...`,
    };

    const goal = input.trim();
    setInput('');
    updateConversationMessages(
      activeConversation.id,
      (prev) => [...prev, userMsg, placeholder],
      `File: ${file.name.slice(0, 36)}`
    );

    setUploadingFile(true);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch('/api/v1/ai/analyze-file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          filename: file.name,
          content: trimmed,
          instruction: goal || undefined,
          priority: priorityRouting && canUsePro,
        }),
      });
      if (res.status === 402) {
        const errPayload = (await res.json().catch(() => ({}))) as {
          code?: string;
          error?: string;
          required?: number;
          available?: number;
          guestRemaining?: number;
          feature?: string;
        };
        handleAiBillingError(res.status, errPayload);
        updateConversationMessages(activeConversation.id, (prev) =>
          prev.map((m) =>
            m.id === pendingId
              ? {
                  ...m,
                  streaming: false,
                  statusMessage: undefined,
                  error: {
                    code: errPayload.code || 'PRO_REQUIRED',
                    message: errPayload.error || 'Pro plan and 5 credits required.',
                    cloudFallbackAvailable: false,
                  },
                }
              : m
          )
        );
        return;
      }
      const data = await parseApiResponse<{
        analysis: string;
        model: string;
        groundedDestinations: GroundedDestinationRef[];
        _billing?: BillingMetaUpdate;
      }>(res);
      syncBillingMeta(data._billing);
      updateConversationMessages(activeConversation.id, (prev) =>
        prev.map((m) =>
          m.id === pendingId
            ? {
                ...m,
                streaming: false,
                statusMessage: undefined,
                provider: 'gemini',
                model: data.model,
                groundedDestinations: data.groundedDestinations,
                content: data.analysis,
              }
            : m
        )
      );
    } catch (err) {
      updateConversationMessages(activeConversation.id, (prev) =>
        prev.map((m) =>
          m.id === pendingId
            ? {
                ...m,
                streaming: false,
                statusMessage: undefined,
                error: {
                  code: 'FILE_ANALYZE_ERROR',
                  message:
                    err instanceof Error ? err.message : 'Unable to analyze uploaded file.',
                  cloudFallbackAvailable: false,
                },
              }
            : m
        )
      );
    } finally {
      setUploadingFile(false);
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || isStreaming || !activeConversation) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: prompt,
      createdAt: Date.now(),
    };

    const nextHistory = [...messages, userMsg];
    setInput('');
    await runStreamTurn(activeConversation.id, nextHistory, prompt);
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleRegenerateOrRetry = async (
    assistantId: string,
    modeOverride?: ProviderMode
  ) => {
    if (isStreaming || !activeConversation) return;
    const idx = messages.findIndex((m) => m.id === assistantId);
    if (idx <= 0) return;
    const prior = messages.slice(0, idx);
    const lastUser = [...prior].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;
    if (modeOverride && modeOverride !== providerMode) {
      setProviderMode(modeOverride);
    }
    await runStreamTurn(activeConversation.id, prior, lastUser.content, modeOverride);
  };

  const handleNewConversation = () => {
    abortRef.current?.abort();
    const fresh = createNewConversation();
    setConversations((prev) => [fresh, ...prev].slice(0, 20));
    setActiveConvId(fresh.id);
    setMobileHistoryOpen(false);
  };

  const handleDeleteConversation = (id: string) => {
    if (id === activeConvId) {
      abortRef.current?.abort();
    }
    setConversations((prev) => {
      const remaining = prev.filter((c) => c.id !== id);
      if (remaining.length === 0) {
        const fresh = createNewConversation();
        setActiveConvId(fresh.id);
        return [fresh];
      }
      if (id === activeConvId) {
        setActiveConvId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const configuredModelLabel = ollamaStatus?.configuredModel || 'qwen3:4b';
  const ollamaReady = Boolean(ollamaStatus?.reachable && ollamaStatus?.modelAvailable);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Streaming Chat Column */}
      <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[660px]">
        {/* Header Bar */}
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Sparkles className="w-3.5 h-3.5 text-red-700" />
              <span>
                {providerMode === 'ollama'
                  ? `Local Ollama (${configuredModelLabel}) via Backend Proxy`
                  : 'Cloud AI via Backend Proxy'}
              </span>
            </div>
            <h1 className="text-lg font-semibold text-slate-900 mt-0.5">
              Nepal AI Travel Assistant
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileHistoryOpen((v) => !v)}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              <History className="w-3.5 h-3.5" />
              History ({conversations.length})
            </button>
            <button
              type="button"
              onClick={handleNewConversation}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              New chat
            </button>
          </div>
        </div>

        {/* Mobile History Drawer */}
        {mobileHistoryOpen && (
          <div className="lg:hidden border-b border-slate-200 bg-slate-50 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">Conversation history</span>
              <button
                type="button"
                onClick={() => setMobileHistoryOpen(false)}
                aria-label="Close history"
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1 max-h-48 overflow-y-auto">
              {conversations.map((conv) => (
                <div
                  key={conv.id}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs ${
                    conv.id === activeConversation?.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-white text-slate-700 border border-slate-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      abortRef.current?.abort();
                      setActiveConvId(conv.id);
                      setMobileHistoryOpen(false);
                    }}
                    className="flex-1 text-left truncate font-medium"
                  >
                    {conv.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteConversation(conv.id)}
                    aria-label={`Delete ${conv.title}`}
                    className="opacity-70 hover:opacity-100"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Backend Proxy & Provider Selector Bar */}
        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setProviderMode('ollama')}
              disabled={isStreaming}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                providerMode === 'ollama'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Local Ollama ({configuredModelLabel})
            </button>
            {ollamaStatus?.cloudFallbackConfigured !== false && (
              <button
                type="button"
                onClick={() => setProviderMode('cloud')}
                disabled={isStreaming}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  providerMode === 'cloud'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Cloud AI ({CREDIT_COSTS.STANDARD_ASSISTANT} cr)
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-slate-600">
            {providerMode === 'cloud' && (
              <button
                type="button"
                onClick={() => {
                  if (!requireProOrOpenModal('priority_routing')) return;
                  setPriorityRouting((v) => !v);
                }}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                  priorityRouting && canUsePro
                    ? 'border-red-300 bg-red-50 text-red-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                }`}
                title="Route Cloud AI to deeper reasoning mode"
              >
                <Zap className="w-3 h-3" />
                <span>Priority</span>
                {!canUsePro && (
                  <span className="text-[9px] font-bold uppercase px-1 rounded bg-red-50 text-red-700 border border-red-200">
                    PRO
                  </span>
                )}
              </button>
            )}
            <div className="flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>
                {providerMode === 'cloud'
                  ? user
                    ? 'Cloud AI (1 cr/msg)'
                    : `Guest preview (${guestRemaining} left)`
                  : ollamaReady
                    ? `Local ${configuredModelLabel} · Free (0 cr)`
                    : ollamaStatus?.reachable
                      ? `Ollama connected, model ${configuredModelLabel} missing`
                      : 'Ollama offline · Free when run locally'}
              </span>
              <button
                type="button"
                onClick={() => void checkBackendOllama()}
                disabled={checkingStatus}
                className="text-red-700 hover:text-red-800 font-medium underline underline-offset-2 disabled:opacity-50"
              >
                {checkingStatus ? 'Checking...' : 'Recheck'}
              </button>
            </div>
          </div>
        </div>

        {/* Chat History Window */}
        <div ref={scrollRef} className="flex-1 p-5 sm:p-6 space-y-6 overflow-y-auto max-h-[540px]">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            const reasoningOpen = Boolean(expandedReasoning[msg.id]);
            const senderLabel = isUser
              ? 'You'
              : msg.model || (providerMode === 'ollama' ? configuredModelLabel : 'Cloud AI');

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center gap-2 mb-1 text-xs text-slate-400">
                  <span className="font-medium text-slate-600">{senderLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">{formatTime(msg.createdAt)}</span>
                  {!isUser && msg.id !== 'welcome' && !msg.error && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-500">AI suggestion (verify live facts)</span>
                    </>
                  )}
                </div>

                {isUser ? (
                  <div className="max-w-[85%] rounded-xl rounded-tr-sm px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap bg-slate-900 text-white">
                    {msg.content}
                  </div>
                ) : (
                  <div className="w-full max-w-[94%] space-y-2">
                    {/* Optional safe reasoning notice ONLY when API returned reasoning metadata */}
                    {msg.reasoningSummary && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedReasoning((prev) => ({
                              ...prev,
                              [msg.id]: !prev[msg.id],
                            }))
                          }
                          className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            {reasoningOpen ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                            <span>Reasoning status</span>
                          </span>
                          {msg.reasoningSummary.durationMs > 0 && (
                            <span className="font-mono-num text-[11px] text-slate-400">
                              {(msg.reasoningSummary.durationMs / 1000).toFixed(1)}s
                            </span>
                          )}
                        </button>
                        {reasoningOpen && (
                          <div className="px-3.5 pb-2.5 pt-1 border-t border-slate-200 text-xs text-slate-600 leading-relaxed">
                            {msg.reasoningSummary.note}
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
                              {msg.error.code === 'OLLAMA_MODEL_NOT_FOUND'
                                ? `Model "${configuredModelLabel}" not installed in Ollama`
                                : msg.error.code === 'OLLAMA_UNREACHABLE'
                                  ? 'Local Ollama is not reachable from the backend server'
                                  : 'Assistant request failed'}
                            </p>
                            <p className="text-xs text-red-800 leading-relaxed">
                              {msg.error.message}
                            </p>
                          </div>
                        </div>

                        {msg.error.code === 'OLLAMA_UNREACHABLE' && (
                          <div className="rounded-lg bg-white border border-red-200/80 p-3 text-xs text-slate-700 space-y-1.5">
                            <p className="font-semibold text-slate-900">
                              Local development vs. hosted preview:
                            </p>
                            <p>
                              1. <strong>Local machine (VS Code / terminal):</strong> Run{' '}
                              <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">
                                ollama serve
                              </code>{' '}
                              and{' '}
                              <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">
                                AI_PROVIDER=ollama npm run dev
                              </code>
                              . The Express backend proxies to{' '}
                              <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">
                                http://localhost:11434/api/chat
                              </code>{' '}
                              with no CORS errors.
                            </p>
                            <p>
                              2. <strong>Hosted preview / deployed app:</strong>{' '}
                              <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">
                                localhost
                              </code>{' '}
                              refers to the remote server container, not your personal laptop. Use{' '}
                              <strong>Cloud AI (Preview)</strong> below to chat immediately here.
                            </p>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleRegenerateOrRetry(msg.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Retry
                          </button>
                          {msg.error.cloudFallbackAvailable && providerMode === 'ollama' && (
                            <button
                              type="button"
                              onClick={() => void handleRegenerateOrRetry(msg.id, 'cloud')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              Retry with Cloud AI (Preview)
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl rounded-tl-sm px-4 py-3.5 bg-slate-50 border border-slate-200 space-y-2.5">
                        {msg.content ? (
                          <MessageContent content={msg.content} />
                        ) : (
                          <div className="flex items-center gap-2 text-xs text-slate-500">
                            <span className="inline-block w-2 h-2 rounded-full bg-red-700 animate-pulse" />
                            <span>{msg.statusMessage || 'Generating response...'}</span>
                          </div>
                        )}

                        {msg.streaming && msg.content && (
                          <div className="flex items-center gap-2 text-[11px] text-slate-400">
                            <span className="inline-block w-1.5 h-1.5 rounded-full bg-red-700 animate-pulse" />
                            <span>Streaming...</span>
                          </div>
                        )}

                        {!msg.streaming &&
                          msg.groundedDestinations &&
                          msg.groundedDestinations.length > 0 && (
                            <div className="pt-2 border-t border-slate-200/70 text-[11px] text-slate-500">
                              <strong className="text-slate-700">
                                Verified catalog references used:
                              </strong>{' '}
                              {msg.groundedDestinations
                                .map((d) => `${d.name} (${d.region})`)
                                .join(' · ')}
                            </div>
                          )}

                        {!msg.streaming && msg.id !== 'welcome' && msg.content && (
                          <div className="pt-2 border-t border-slate-200/70 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                            <button
                              type="button"
                              onClick={() => void handleCopy(msg.id, msg.content)}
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
                              onClick={() => void handleRegenerateOrRetry(msg.id)}
                              className="inline-flex items-center gap-1 hover:text-slate-900"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Regenerate</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (!requireProOrOpenModal('export_pdf_md')) return;
                                downloadMarkdownFile(
                                  activeConversation?.title || 'nepal-ai-answer',
                                  msg.content
                                );
                              }}
                              className="inline-flex items-center gap-1 hover:text-slate-900"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>.md</span>
                              {!canUsePro && (
                                <span className="text-[9px] font-bold uppercase px-1 rounded bg-red-50 text-red-700 border border-red-200">
                                  PRO
                                </span>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (!requireProOrOpenModal('export_pdf_md')) return;
                                printDocumentAsPdf(
                                  activeConversation?.title || 'Nepal AI Assistant Reply',
                                  msg.content
                                );
                              }}
                              className="inline-flex items-center gap-1 hover:text-slate-900"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>PDF</span>
                              {!canUsePro && (
                                <span className="text-[9px] font-bold uppercase px-1 rounded bg-red-50 text-red-700 border border-red-200">
                                  PRO
                                </span>
                              )}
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

        {/* Input, File Upload (Pro) & Send / Stop Controls */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="p-4 border-t border-slate-200 space-y-2"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.csv,.json"
            onChange={(e) => void handleAnalyzeUploadedFile(e)}
            className="hidden"
          />
          <div className="flex items-end gap-2.5">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage();
                }
              }}
              placeholder={
                activePersona
                  ? `Persona active: ${activePersona.title} — ask your Nepal travel question...`
                  : 'Ask about Nepal destinations, itineraries, permits, budgets, or any general question...'
              }
              className="flex-1 resize-none px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:border-slate-500"
            />
            {isStreaming ? (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg shrink-0"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim() || uploadingFile}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-red-700 hover:bg-red-800 disabled:opacity-45 rounded-lg shrink-0"
              >
                <Send className="w-4 h-4" />
                <span>Send</span>
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <button
              type="button"
              disabled={isStreaming || uploadingFile}
              onClick={() => {
                if (!requireProOrOpenModal('file_upload')) return;
                fileInputRef.current?.click();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium disabled:opacity-50"
            >
              <FileUp className="w-3.5 h-3.5 text-slate-600" />
              <span>
                {uploadingFile
                  ? 'Analyzing file...'
                  : `Upload notes (.txt/.md/.csv/.json · ${CREDIT_COSTS.HEAVY_FILE_ANALYSIS} cr)`}
              </span>
              {!canUsePro && (
                <span className="text-[9px] font-bold uppercase px-1 rounded bg-red-50 text-red-700 border border-red-200">
                  PRO
                </span>
              )}
            </button>
            <span className="font-mono tabular-nums">
              {providerMode === 'ollama'
                ? 'Free · Local Ollama (0 cr)'
                : user
                  ? `${CREDIT_COSTS.STANDARD_ASSISTANT} credit / message`
                  : `Free guest try (${guestRemaining} remaining)`}
            </span>
          </div>
        </form>
      </section>

      {/* Right Sidebar: Conversation History, Starter Prompts & Context */}
      <aside className="lg:col-span-4 space-y-5">
        {/* Desktop Conversation History */}
        <div className="hidden lg:block bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Conversation history</h2>
            <span className="text-xs text-slate-400 font-mono-num">{conversations.length}</span>
          </div>
          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
            {conversations.map((conv) => {
              const isActive = conv.id === activeConversation?.id;
              return (
                <div
                  key={conv.id}
                  className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs border transition-colors ${
                    isActive
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      abortRef.current?.abort();
                      setActiveConvId(conv.id);
                    }}
                    className="flex-1 text-left truncate font-medium"
                  >
                    {conv.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteConversation(conv.id)}
                    aria-label={`Delete conversation ${conv.title}`}
                    className={`p-0.5 rounded transition-opacity ${
                      isActive
                        ? 'text-slate-300 hover:text-white'
                        : 'text-slate-400 hover:text-red-700'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Saved Custom Prompts & Travel Personas (Pro) */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Bookmark className="w-3.5 h-3.5 text-red-700" />
              <h2 className="text-sm font-semibold text-slate-900">Saved personas</h2>
              {!canUsePro && (
                <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                  PRO
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                if (!requireProOrOpenModal('custom_prompts')) return;
                setAddingPersona((v) => !v);
                setPersonaError(null);
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:text-red-800"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{addingPersona ? 'Cancel' : 'New'}</span>
            </button>
          </div>

          {addingPersona && canUsePro && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingPersona(true);
                setPersonaError(null);
                try {
                  await saveCustomPrompt({
                    title: personaTitle,
                    systemNote: personaNote,
                    starterText: personaStarter,
                  });
                  setPersonaTitle('');
                  setPersonaNote('');
                  setPersonaStarter('');
                  setAddingPersona(false);
                } catch (err) {
                  setPersonaError(
                    err instanceof Error ? err.message : 'Unable to save persona.'
                  );
                } finally {
                  setSavingPersona(false);
                }
              }}
              className="space-y-2 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs"
            >
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={personaTitle}
                onChange={(e) => setPersonaTitle(e.target.value)}
                placeholder="Name (e.g. Solo Budget Trekker)"
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white"
              />
              <textarea
                rows={2}
                required
                minLength={5}
                maxLength={600}
                value={personaNote}
                onChange={(e) => setPersonaNote(e.target.value)}
                placeholder="Style note (e.g. Prioritize teahouses, public buses, and NPR costs)"
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white resize-none"
              />
              <input
                type="text"
                maxLength={400}
                value={personaStarter}
                onChange={(e) => setPersonaStarter(e.target.value)}
                placeholder="Optional starter question..."
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white"
              />
              {personaError && <p className="text-[11px] text-red-700">{personaError}</p>}
              <button
                type="submit"
                disabled={savingPersona}
                className="w-full py-1.5 rounded bg-slate-900 text-white font-semibold hover:bg-slate-800 disabled:opacity-50"
              >
                {savingPersona ? 'Saving…' : 'Save persona'}
              </button>
            </form>
          )}

          {customPrompts.length === 0 ? (
            <p className="text-xs text-slate-500 leading-relaxed">
              {canUsePro
                ? 'Save reusable travel styles (e.g. Family Slow Pace, High-Pass Trekker) to guide answers.'
                : 'Upgrade to Pro to save reusable custom prompts and travel personas across devices.'}
            </p>
          ) : (
            <div className="space-y-1.5">
              {customPrompts.map((p) => {
                const selected = p.id === activePersonaId;
                return (
                  <div
                    key={p.id}
                    className={`flex items-start justify-between gap-2 p-2.5 rounded-lg border text-xs ${
                      selected
                        ? 'border-red-300 bg-red-50/70 text-slate-900'
                        : 'border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (!requireProOrOpenModal('custom_prompts')) return;
                        setActivePersonaId(selected ? null : p.id);
                        if (!selected && p.starter_text && !input.trim()) {
                          setInput(p.starter_text);
                        }
                      }}
                      className="flex-1 text-left"
                    >
                      <div className="font-semibold text-slate-900">{p.title}</div>
                      <div className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">
                        {p.system_note}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (selected) setActivePersonaId(null);
                        void deleteCustomPrompt(p.id);
                      }}
                      aria-label={`Delete persona ${p.title}`}
                      className="p-0.5 text-slate-400 hover:text-red-700 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Starter Prompts */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Starter prompts</h2>
          <div className="space-y-2">
            {STARTER_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => void sendMessage(prompt)}
                disabled={isStreaming}
                className="w-full text-left p-3 text-xs leading-relaxed text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        {/* Active Context & Architecture Note */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5 text-xs text-slate-600">
          <h2 className="text-sm font-semibold text-slate-900">Backend proxy & travel context</h2>
          <p>
            <strong className="text-slate-800">Architecture:</strong> Browser → Express{' '}
            <code className="font-mono">/api/v1/ai/assistant/stream</code> →{' '}
            {providerMode === 'ollama' ? `Ollama (${configuredModelLabel})` : 'Cloud AI'}
          </p>
          <p>
            <strong className="text-slate-800">Active trip:</strong>{' '}
            {effectiveTrip
              ? `${effectiveTrip.title} (${effectiveTrip.days.length} days)`
              : 'None selected'}
          </p>
          <p>
            <strong className="text-slate-800">Preferences:</strong>{' '}
            {profile?.interests?.length ? profile.interests.join(', ') : 'General Nepal exploration'}
          </p>
          {ollamaStatus && (
            <p className="pt-2 border-t border-slate-100 leading-relaxed text-slate-500">
              {ollamaStatus.note}
            </p>
          )}
        </div>
      </aside>
    </div>
  );
};
