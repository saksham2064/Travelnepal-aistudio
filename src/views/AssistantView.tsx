import React, { useState } from 'react';
import { Check, Send, Sparkles, WifiOff, Wrench, X } from 'lucide-react';
import { type TripRecord } from '../data/nepalData';
import { useApp } from '../context/AppContext';

interface ProposedUpdate {
  dayNumber: number;
  summary: string;
  newTitle: string;
  newActivities?: Array<{
    timeOfDay: 'Morning' | 'Afternoon' | 'Evening';
    title: string;
    location: string;
    durationHours: number;
    estimatedCostNpr: number;
    notes: string;
  }>;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolsUsed?: string[];
  proposal?: ProposedUpdate | null;
  proposalApplied?: boolean;
}

interface AssistantViewProps {
  activeTrip: TripRecord | null;
  selectedDestinationSlug?: string | null;
}

const STARTER_PROMPTS = [
  'I have 5 days, a limited budget, and love mountains and cold weather. What should I visit?',
  'Check the live weather in Pokhara and recommend what to pack for this week.',
  'How much could a 6-day trip for 2 travelers to Kathmandu and Pokhara cost in USD?',
  'Are there any active road condition reports on the Prithvi Highway or Lukla route?',
];

export const AssistantView: React.FC<AssistantViewProps> = ({
  activeTrip,
  selectedDestinationSlug,
}) => {
  const { profile, trips, isOnline, saveTrip } = useApp();
  const effectiveTrip = activeTrip || trips[0] || null;

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Namaste! I am your Nepal AI Travel Companion. I query our destination catalogue, verified business directory, transparent cost estimator, Open-Meteo weather forecasts, and road reports to give grounded travel guidance. What are you planning?',
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendMessage = async (textOverride?: string) => {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || sending) return;
    if (!isOnline) {
      setError('AI travel assistant requires an internet connection. View your cached destinations and itineraries in the Offline tab.');
      return;
    }

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: prompt,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setSending(true);
    setError(null);

    try {
      const res = await fetch('/api/v1/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: prompt,
          history: nextHistory
            .filter((m) => m.id !== 'welcome')
            .map((m) => ({ role: m.role, content: m.content })),
          userContext: {
            interests: profile?.interests || [],
            budgetTier: profile?.budgetTier || '',
            travelersCount: profile?.travelersCount || 2,
            selectedDestinationSlug: selectedDestinationSlug || null,
            activeTrip: effectiveTrip
              ? {
                  id: effectiveTrip.id,
                  title: effectiveTrip.title,
                  startDate: effectiveTrip.startDate,
                  endDate: effectiveTrip.endDate,
                  days: effectiveTrip.days,
                }
              : null,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Assistant service returned an error.');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.reply || 'I could not formulate a response.',
          toolsUsed: Array.isArray(data.toolsExecuted) ? data.toolsExecuted : [],
          proposal: data.proposedUpdate || null,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI assistant right now.');
    } finally {
      setSending(false);
    }
  };

  const applyProposalToTrip = async (msgId: string, proposal: ProposedUpdate) => {
    if (!effectiveTrip) {
      setError('Create and save a trip in the Trip Planner first to apply itinerary updates.');
      return;
    }
    const updatedDays = effectiveTrip.days.map((d) => {
      if (d.dayNumber !== proposal.dayNumber) return d;
      return {
        ...d,
        title: proposal.newTitle || d.title,
        activities: proposal.newActivities && proposal.newActivities.length > 0 ? proposal.newActivities : d.activities,
      };
    });
    try {
      await saveTrip({
        ...effectiveTrip,
        days: updatedDays,
      });
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, proposalApplied: true } : m))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply proposal.');
    }
  };

  const dismissProposal = (msgId: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, proposal: null } : m))
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Main Chat Canvas */}
      <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[620px]">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Sparkles className="w-4 h-4 text-red-700" />
              <span>Tool-Grounded Nepal Travel Assistant</span>
            </div>
            <h1 className="text-lg font-semibold text-slate-900 mt-0.5">
              Ask about routes, seasons, budgets, or itinerary edits
            </h1>
          </div>
          {!isOnline && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
              <WifiOff className="w-3.5 h-3.5" />
              Offline
            </span>
          )}
        </div>

        {/* Messages */}
        <div className="flex-1 p-6 space-y-5 overflow-y-auto max-h-[520px]">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-50 border border-slate-200 text-slate-800'
                }`}
              >
                {msg.content}
              </div>

              {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500 font-mono-num">
                  <Wrench className="w-3 h-3" />
                  <span>Tools checked: {msg.toolsUsed.join(' · ')}</span>
                </div>
              )}

              {msg.proposal && (
                <div className="mt-3 max-w-[85%] w-full bg-amber-50 border border-amber-300 rounded-xl p-4 text-xs space-y-2.5">
                  <div className="font-semibold text-amber-900">
                    Proposed update for Day {msg.proposal.dayNumber}: {msg.proposal.newTitle}
                  </div>
                  <p className="text-slate-700">{msg.proposal.summary}</p>
                  {msg.proposalApplied ? (
                    <div className="text-teal-800 font-medium">
                      Approved and saved to "{effectiveTrip?.title}".
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => applyProposalToTrip(msg.id, msg.proposal!)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve & apply to trip
                      </button>
                      <button
                        type="button"
                        onClick={() => dismissProposal(msg.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 font-medium text-slate-700 bg-white border border-slate-300 rounded-md"
                      >
                        <X className="w-3.5 h-3.5" />
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {sending && (
            <div className="text-xs text-slate-500">Checking Nepal destination data and tools...</div>
          )}
        </div>

        {error && (
          <div className="mx-6 mb-3 px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {error}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-4 border-t border-slate-200 flex gap-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={!isOnline || sending}
            placeholder={
              isOnline
                ? 'Ask about destinations, best months, costs, packing, or modifying your trip...'
                : 'AI assistant requires connectivity'
            }
            className="flex-1 px-4 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 disabled:bg-slate-100"
          />
          <button
            type="submit"
            disabled={!isOnline || sending || !input.trim()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4" />
            Send
          </button>
        </form>
      </section>

      {/* Context & Starter Prompts Sidebar */}
      <aside className="lg:col-span-4 space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900">Active context shared with assistant</h2>
          <dl className="mt-3 space-y-2.5 text-xs">
            <div>
              <dt className="text-slate-500">Profile interests</dt>
              <dd className="mt-0.5 text-slate-900 font-medium">
                {profile?.interests && profile.interests.length > 0
                  ? profile.interests.join(', ')
                  : 'Not customized yet'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Budget & travelers</dt>
              <dd className="mt-0.5 text-slate-900 font-medium font-mono-num">
                {profile?.budgetTier || 'Flexible'} · {profile?.travelersCount || 2} travelers
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Active trip</dt>
              <dd className="mt-0.5 text-slate-900 font-medium">
                {effectiveTrip
                  ? `${effectiveTrip.title} (${effectiveTrip.days.length} days)`
                  : 'No saved trip selected'}
              </dd>
            </div>
          </dl>
          <p className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500 leading-relaxed">
            The assistant validates all tool calls on the server and never modifies a saved trip without your explicit approval.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900">Try asking</h2>
          <div className="mt-3 space-y-2">
            {STARTER_PROMPTS.map((q, idx) => (
              <button
                key={idx}
                type="button"
                disabled={!isOnline || sending}
                onClick={() => sendMessage(q)}
                className="w-full text-left p-3 text-xs text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors leading-relaxed disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
};
