import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Send, SlidersHorizontal } from 'lucide-react';
import type { AirQualityReport, AssistantMessage, UserPreferences } from '../types/airQuality';
import {
  ACTIVITY_LABELS,
  COMMUTE_LABELS,
  formatNumeric,
  getUsAqiDescriptor,
  HOUSEHOLD_LABELS,
} from '../utils/airQualityHelpers';

interface AirAssistantViewProps {
  report: AirQualityReport | null;
  preferences: UserPreferences;
  messages: AssistantMessage[];
  onMessagesChange: (messages: AssistantMessage[]) => void;
  onOpenPersonalize: () => void;
}

function renderFormattedAssistantText(text: string): React.ReactNode {
  const blocks = text.split(/\n{2,}/);
  return blocks.map((block, idx) => {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const isBulletList = lines.length > 0 && lines.every((l) => /^[-*•]\s+/.test(l));
    if (isBulletList) {
      return (
        <ul key={idx} className="my-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[#172D21]">
          {lines.map((line, li) => (
            <li key={li}>{renderInlineBold(line.replace(/^[-*•]\s+/, ''))}</li>
          ))}
        </ul>
      );
    }
    return (
      <p key={idx} className="my-2 text-sm leading-relaxed text-[#172D21] first:mt-0 last:mb-0">
        {lines.map((line, li) => (
          <React.Fragment key={li}>
            {li > 0 && <br />}
            {renderInlineBold(line)}
          </React.Fragment>
        ))}
      </p>
    );
  });
}

function renderInlineBold(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#172D21]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const AirAssistantView: React.FC<AirAssistantViewProps> = ({
  report,
  preferences,
  messages,
  onMessagesChange,
  onOpenPersonalize,
}) => {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, sending]);

  const starterPrompts = report
    ? [
        `Explain ${report.location.name}'s current air quality and whether ${ACTIVITY_LABELS[preferences.activity].toLowerCase()} is advisable today.`,
        `When is the cleanest window to ventilate our home in ${report.location.name} over the next 24 hours?`,
        `How can a ${HOUSEHOLD_LABELS[preferences.household].toLowerCase()} reduce both indoor exposure and local emissions today?`,
        `What is driving winter smog buildup here based on today's wind and pollutant readings?`,
      ]
    : [];

  const sendQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || !report || sending) return;

    const userMsg: AssistantMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };

    const nextMessages = [...messages, userMsg];
    onMessagesChange(nextMessages);
    setInput('');
    setSending(true);
    setError(null);

    try {
      const { hourly: _omitHourly, ...compactContext } = report;
      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
          airQualityContext: compactContext,
          userPreferences: preferences,
        }),
      });

      const data = (await res.json()) as { reply?: string; timestamp?: string; error?: string };
      if (!res.ok || !data.reply) {
        setError(data.error || 'Gemini Assistant could not answer right now. Please try again.');
        return;
      }

      const assistantMsg: AssistantMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        timestamp: data.timestamp || new Date().toISOString(),
      };
      onMessagesChange([...nextMessages, assistantMsg]);
    } catch {
      setError('Network error reaching the Gemini Assistant server route.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  const aqiDesc = getUsAqiDescriptor(report?.current.usAqi ?? null);

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 border-b border-[#244936]/15 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#4A5D52]">
            Gemini Personal Air Assistant
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-[#172D21] sm:text-3xl">
            Ask About Air Conditions, Precautions &amp; Daily Choices
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-[#2F4A3B]">
            Grounded strictly in your selected city&apos;s live Open-Meteo model readings and your household profile. No fabricated numbers or unsupported claims.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenPersonalize}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#244936]/25 bg-[#FCF9F2] px-3.5 py-2 text-xs font-medium text-[#244936] hover:bg-[#DCE5D3] transition-colors cursor-pointer sm:min-h-[40px]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Edit Profile</span>
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onMessagesChange([]);
                setError(null);
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#244936]/25 bg-[#FCF9F2] px-3.5 py-2 text-xs font-medium text-[#244936] hover:bg-[#DCE5D3] transition-colors cursor-pointer sm:min-h-[40px]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear Chat</span>
            </button>
          )}
        </div>
      </section>

      {!report ? (
        <div className="rounded-xl border border-[#244936]/15 bg-[#FCF9F2] p-8 text-center text-sm text-[#4A5D52]">
          Loading air quality context for your selected city...
        </div>
      ) : (
        <>
          {/* Grounded Context Ribbon */}
          <div className="min-w-0 rounded-xl border border-[#244936]/15 bg-[#DCE5D3]/55 px-4 py-3.5 text-xs text-[#2F4A3B] sm:px-5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono tabular-nums">
              <strong className="font-sans text-sm font-semibold text-[#172D21]">
                {report.location.name}
              </strong>
              <span aria-hidden="true">·</span>
              <span>
                US AQI {report.current.usAqi !== null ? Math.round(report.current.usAqi) : 'Unavailable'} ({aqiDesc.label})
              </span>
              <span aria-hidden="true">·</span>
              <span>PM2.5 {formatNumeric(report.current.pm25, 1)} µg/m³</span>
              <span aria-hidden="true">·</span>
              <span>Wind {formatNumeric(report.current.windSpeedKmh, 1)} km/h</span>
              <span aria-hidden="true">·</span>
              <span className="font-sans">
                Profile: {COMMUTE_LABELS[preferences.commute]} / {HOUSEHOLD_LABELS[preferences.household]}
              </span>
            </div>
          </div>

          {/* Conversation Stage */}
          <div className="min-w-0 rounded-xl border border-[#244936]/15 bg-[#FCF9F2]">
            <div className="max-h-[60vh] min-h-[280px] overflow-y-auto overscroll-contain p-4 space-y-4 sm:max-h-[480px] sm:min-h-[300px] sm:p-6 sm:space-y-5">
              {messages.length === 0 ? (
                <div className="space-y-5">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-[#172D21]">
                      Start with a question tailored to {report.location.name}
                    </h2>
                    <p className="mt-1 text-sm text-[#4A5D52]">
                      Choose a prompt below or ask your own environmental question in plain language.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {starterPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendQuestion(prompt)}
                        disabled={sending}
                        className="min-h-[44px] rounded-lg border border-[#244936]/15 bg-[#F5F0E3]/70 p-4 text-left text-sm text-[#172D21] hover:border-[#244936]/40 hover:bg-[#DCE5D3]/50 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`min-w-0 max-w-3xl break-words rounded-xl px-4 py-3.5 ${
                        msg.role === 'user'
                          ? 'bg-[#244936] text-[#F5F0E3]'
                          : 'border border-[#244936]/15 bg-[#F5F0E3]/70 text-[#172D21]'
                      }`}
                    >
                      <div
                        className={`mb-1 text-[11px] font-medium ${
                          msg.role === 'user' ? 'text-[#DCE5D3]' : 'text-[#4A5D52]'
                        }`}
                      >
                        {msg.role === 'user' ? 'You' : 'NABHANTARA Assistant'} ·{' '}
                        {new Date(msg.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                      {msg.role === 'user' ? (
                        <p className="text-sm leading-relaxed">{msg.content}</p>
                      ) : (
                        renderFormattedAssistantText(msg.content)
                      )}
                    </div>
                  </div>
                ))
              )}

              {sending && (
                <div className="flex justify-start">
                  <div className="rounded-xl border border-[#244936]/15 bg-[#F5F0E3]/70 px-4 py-3 text-sm text-[#3F5949]">
                    Analyzing {report.location.name}&apos;s readings and weather context...
                  </div>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-[#9A3412]/30 bg-[#F5DDD2] px-4 py-3 text-sm text-[#7C2D12]"
                >
                  {error}
                </div>
              )}

              <div ref={endRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={handleSubmit}
              className="flex flex-col gap-3 border-t border-[#244936]/15 bg-[#F5F0E3]/50 p-4 sm:flex-row sm:items-center"
            >
              <label htmlFor="assistant-question-input" className="sr-only">
                Ask NABHANTARA Air Assistant a question
              </label>
              <input
                id="assistant-question-input"
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={sending}
                placeholder={`Ask about ${report.location.name}'s air quality, outdoor plans, or indoor care...`}
                className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-[#244936]/25 bg-[#FCF9F2] px-4 text-base text-[#172D21] placeholder:text-[#4A5D52]/70 sm:text-sm"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#244936] px-5 py-2.5 text-sm font-medium text-[#F5F0E3] hover:bg-[#172D21] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>{sending ? 'Sending...' : 'Ask Assistant'}</span>
              </button>
            </form>
          </div>
        </>
      )}
    </div>
  );
};
