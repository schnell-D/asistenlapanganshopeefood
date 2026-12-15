import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Code2,
  MessageSquare,
  Send,
  Settings,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  ChatMessage,
  DailyFinance,
  OrderLog,
  PopupEvaluationRecord,
  SpotHotspotStatus,
} from '../types/field';
import { getWibClockContext } from '../utils/fieldLogic';
import { formatGeminiErrorDetails } from '../utils/geminiScreenshotService';
import {
  buildAssistantContext,
  CHAT_COOLDOWN_MS,
  formatAssistantErrorMessage,
  QUICK_CHAT_QUESTIONS,
  sendAssistantChatMessage,
  trimChatHistory,
} from '../utils/assistantChatLogic';

interface ChatAsistenTabProps {
  messages: ChatMessage[];
  orders: OrderLog[];
  popupEvaluations: PopupEvaluationRecord[];
  finance: DailyFinance;
  settings: AppSettings;
  hotspots: SpotHotspotStatus[];
  hasGeminiApiKey: boolean;
  onSaveMessages: (next: ChatMessage[]) => void;
  onOpenSettings: () => void;
  onBackHome: () => void;
  onNotify: (text: string) => void;
}

function makeChatId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export const ChatAsistenTab: React.FC<ChatAsistenTabProps> = ({
  messages,
  orders,
  popupEvaluations,
  finance,
  settings,
  hotspots,
  hasGeminiApiKey,
  onSaveMessages,
  onOpenSettings,
  onBackHome,
  onNotify,
}) => {
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorSuggestSettings, setErrorSuggestSettings] = useState(false);
  const [showContextModal, setShowContextModal] = useState(false);

  const isSendingRef = useRef(false);
  const lastSentAtRef = useRef(0);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const builtContext = useMemo(
    () =>
      buildAssistantContext({
        orders,
        popupEvaluations,
        finance,
        settings,
        hotspots,
      }),
    [orders, popupEvaluations, finance, settings, hotspots]
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isTyping]);

  const handleSend = async (rawQuestion?: string) => {
    const question = (rawQuestion ?? inputText).trim();
    if (!question) return;

    if (isSendingRef.current) {
      return;
    }

    const nowMs = Date.now();
    if (
      lastSentAtRef.current > 0 &&
      nowMs - lastSentAtRef.current < CHAT_COOLDOWN_MS
    ) {
      setErrorSuggestSettings(false);
      setErrorMsg('Tunggu sebentar (2 detik) sebelum mengirim pertanyaan berikutnya.');
      return;
    }

    if (!hasGeminiApiKey) {
      setErrorSuggestSettings(true);
      setErrorMsg(
        'Gemini API Key belum diatur. Buka menu Pengaturan untuk mengisi API Key terlebih dahulu.'
      );
      return;
    }

    setErrorMsg(null);
    setErrorSuggestSettings(false);
    isSendingRef.current = true;
    setIsTyping(true);
    if (!rawQuestion) {
      setInputText('');
    }

    const userMsg: ChatMessage = {
      id: makeChatId(),
      role: 'user',
      text: question,
      timestamp: nowMs,
    };

    const withUser = trimChatHistory([...messages, userMsg]);
    onSaveMessages(withUser);

    try {
      const result = await sendAssistantChatMessage({
        question,
        history: messages,
        contextJson: builtContext.jsonText,
        settings,
        lastSentAtMs: lastSentAtRef.current,
        nowMs,
      });

      lastSentAtRef.current = result.sentAtMs;

      const assistantMsg: ChatMessage = {
        id: makeChatId(),
        role: 'assistant',
        text: result.replyText,
        timestamp: Date.now(),
      };

      onSaveMessages(trimChatHistory([...withUser, assistantMsg]));
    } catch (err) {
      lastSentAtRef.current = Date.now();
      const details = formatGeminiErrorDetails(err);
      setErrorSuggestSettings(details.suggestSettings);
      setErrorMsg(formatAssistantErrorMessage(err));
    } finally {
      isSendingRef.current = false;
      setIsTyping(false);
    }
  };

  const handleClearChat = () => {
    if (isTyping) return;
    onSaveMessages([]);
    setErrorMsg(null);
    setErrorSuggestSettings(false);
    onNotify('Percakapan Chat Asisten dihapus.');
  };

  return (
    <div
      data-testid="chat-asisten-page"
      className="mx-auto flex min-h-[calc(100dvh-13.5rem)] max-w-3xl flex-col gap-3"
    >
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-3xl border border-white/[0.08] bg-[#1A1A1A] p-3.5 sm:p-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onBackHome}
            aria-label="Kembali ke Beranda"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl border border-white/10 bg-[#111111] px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider text-zinc-200 transition hover:border-[#C6FF4A]"
          >
            <ArrowLeft className="h-4 w-4 shrink-0 text-[#C6FF4A]" aria-hidden="true" />
            <span>Beranda</span>
          </button>

          <div className="min-w-0">
            <h1 className="truncate font-display text-sm font-extrabold uppercase tracking-wide text-white sm:text-base">
              CHAT ASISTEN
            </h1>
            <p className="truncate text-[11px] font-medium text-zinc-400">
              Tanya resto, jam ramai &amp; performa 30 hari
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="chat-view-context-btn"
            onClick={() => setShowContextModal(true)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-2xl border border-white/10 bg-[#111111] px-3 py-1.5 text-[11px] font-bold text-zinc-200 transition hover:border-[#C6FF4A]/60"
          >
            <Code2 className="h-3.5 w-3.5 text-[#C6FF4A]" aria-hidden="true" />
            <span>Lihat data yang dikirim</span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              data-testid="chat-clear-btn"
              onClick={handleClearChat}
              disabled={isTyping}
              aria-label="Hapus percakapan"
              title="Hapus percakapan"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-[11px] font-bold text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Hapus percakapan</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick Question Chips */}
      <div
        aria-label="Pertanyaan cepat"
        className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
      >
        {QUICK_CHAT_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            data-testid="chat-quick-chip"
            disabled={isTyping}
            onClick={() => handleSend(q)}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-2xl border border-[#C6FF4A]/35 bg-[#1A1A1A] px-3 py-1.5 text-xs font-semibold text-[#C6FF4A] transition hover:border-[#C6FF4A] hover:bg-[#202418] active:scale-[0.98] disabled:opacity-50 whitespace-nowrap"
          >
            <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>{q}</span>
          </button>
        ))}
      </div>

      {/* Chat Messages Area */}
      <div
        data-testid="chat-messages-area"
        className="flex flex-1 flex-col gap-3 rounded-3xl border border-white/[0.08] bg-[#151515] p-3.5 sm:p-5"
      >
        {messages.length === 0 && !isTyping ? (
          <div className="my-auto flex flex-col items-center py-8 text-center">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#C6FF4A]/30 bg-[#C6FF4A]/10 text-[#C6FF4A]">
              <MessageSquare className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-bold text-white">
              Tanya data lapak &amp; ordermu langsung
            </p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-zinc-400">
              Ketuk salah satu pertanyaan cepat di atas atau ketik pertanyaan soal resto untung, jam gacor, atau target hari ini.
            </p>
            <p className="mt-2 font-mono-num text-[11px] text-zinc-500">
              Konteks siap: {builtContext.context.statistik30Hari.jumlahTrip} trip (30 hari) ·{' '}
              {builtContext.estimatedTokens} est. token
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const timeStr = getWibClockContext(new Date(msg.timestamp)).shortTime;
              return (
                <div
                  key={msg.id}
                  data-testid={`chat-bubble-${msg.role}`}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-3xl px-4 py-2.5 text-sm leading-relaxed sm:max-w-[78%] ${
                      isUser
                        ? 'rounded-br-lg bg-[#C6FF4A] font-semibold text-[#111111]'
                        : 'rounded-bl-lg border border-white/[0.08] bg-[#1F1F1F] text-zinc-100 whitespace-pre-line'
                    }`}
                  >
                    {msg.text}
                  </div>
                  <span className="font-mono-num mt-1 px-1 text-[10px] font-medium text-zinc-500">
                    {isUser ? 'Anda' : 'Asisten'} · {timeStr} WIB
                  </span>
                </div>
              );
            })}

            {isTyping && (
              <div
                data-testid="chat-typing-indicator"
                className="flex items-start"
                aria-live="polite"
              >
                <div className="inline-flex items-center gap-2 rounded-3xl rounded-bl-lg border border-white/[0.08] bg-[#1F1F1F] px-4 py-2.5 text-xs font-semibold text-zinc-300">
                  <span className="inline-flex gap-1">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#C6FF4A]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#C6FF4A] [animation-delay:120ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#C6FF4A] [animation-delay:240ms]" />
                  </span>
                  <span>Asisten sedang mengetik...</span>
                </div>
              </div>
            )}
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            data-testid="chat-error-banner"
            className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
          >
            <div className="flex min-w-0 items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
              <span className="leading-snug">{errorMsg}</span>
            </div>
            {(!hasGeminiApiKey || errorSuggestSettings) && (
              <button
                type="button"
                data-testid="chat-error-settings-btn"
                onClick={onOpenSettings}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#C6FF4A] px-2.5 py-1 text-[11px] font-extrabold text-[#111111]"
              >
                <Settings className="h-3 w-3" aria-hidden="true" />
                <span>Pengaturan</span>
              </button>
            )}
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Bottom Sticky Composer Safe from Keyboard & Safe-Area */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="sticky bottom-16 z-20 flex items-center gap-2 rounded-3xl border border-white/[0.1] bg-[#1A1A1A]/95 p-2 shadow-xl backdrop-blur-md pb-safe"
      >
        <label htmlFor="chat-asisten-input" className="sr-only">
          Ketik pertanyaan untuk Asisten Lapangan
        </label>
        <input
          ref={inputRef}
          id="chat-asisten-input"
          data-testid="chat-input"
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Tanya soal resto, jam ramai, atau target..."
          disabled={isTyping}
          className="min-h-[44px] min-w-0 flex-1 bg-transparent px-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none disabled:opacity-60"
        />
        <button
          type="submit"
          data-testid="chat-send-btn"
          disabled={isTyping || !inputText.trim()}
          aria-label="Kirim pertanyaan"
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-[#C6FF4A] px-4 text-xs font-extrabold uppercase tracking-wider text-[#111111] transition hover:brightness-95 active:scale-95 disabled:opacity-40"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Kirim</span>
        </button>
      </form>

      {/* Transparent Data Context Modal */}
      {showContextModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="chat-context-modal-title"
          data-testid="chat-context-modal"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-xs sm:items-center"
        >
          <div className="flex max-h-[82vh] w-full max-w-2xl flex-col rounded-3xl border border-white/10 bg-[#1A1A1A] p-4 shadow-2xl sm:p-5">
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
              <div>
                <h2
                  id="chat-context-modal-title"
                  className="font-display text-sm font-extrabold uppercase tracking-wider text-[#C6FF4A]"
                >
                  DATA KONTEKS YANG DIKIRIM KE AI
                </h2>
                <p className="font-mono-num mt-0.5 text-[11px] text-zinc-400">
                  {builtContext.context.tripsTerakhir.length} trip terakhir ·{' '}
                  {builtContext.estimatedTokens} est. token (maks 6.000) · API Key &amp; gambar tidak pernah dikirim
                </p>
              </div>
              <button
                type="button"
                data-testid="chat-context-close-btn"
                onClick={() => setShowContextModal(false)}
                aria-label="Tutup pratinjau data"
                className="flex h-9 w-9 items-center justify-center rounded-2xl border border-white/10 bg-[#111111] text-zinc-300 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <pre
              data-testid="chat-context-json"
              className="font-mono-num mt-3 flex-1 overflow-auto rounded-2xl border border-white/[0.06] bg-[#111111] p-3 text-[11px] leading-relaxed text-zinc-200"
            >
              {builtContext.jsonText}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
