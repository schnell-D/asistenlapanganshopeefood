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
  ManualOnBidDayOverride,
  OnBidSession,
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
import { Button, Card, Chip } from './ui';

interface ChatAsistenTabProps {
  messages: ChatMessage[];
  orders: OrderLog[];
  popupEvaluations: PopupEvaluationRecord[];
  finance: DailyFinance;
  settings: AppSettings;
  onBidSessions?: OnBidSession[];
  manualOnBidOverrides?: ManualOnBidDayOverride[];
  hotspots: SpotHotspotStatus[];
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
  onBidSessions = [],
  manualOnBidOverrides = [],
  hotspots,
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
        onBidSessions,
        manualOnBidOverrides,
        hotspots,
      }),
    [orders, popupEvaluations, finance, settings, onBidSessions, manualOnBidOverrides, hotspots]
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
      <Card
        padding="sm"
        className="flex flex-wrap items-center justify-between gap-2"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={onBackHome}
            aria-label="Kembali ke Beranda"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Beranda</span>
          </Button>

          <div className="min-w-0">
            <h1 className="truncate font-display text-sm font-extrabold uppercase tracking-wide text-ink sm:text-base">
              CHAT ASISTEN
            </h1>
            <p className="truncate text-[11px] font-medium text-muted">
              Tanya resto, jam ramai &amp; performa 30 hari
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            data-testid="chat-view-context-btn"
            onClick={() => setShowContextModal(true)}
          >
            <Code2 className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
            <span>Lihat data yang dikirim</span>
          </Button>

          {messages.length > 0 && (
            <Button
              variant="danger"
              size="sm"
              data-testid="chat-clear-btn"
              onClick={handleClearChat}
              disabled={isTyping}
              aria-label="Hapus percakapan"
              title="Hapus percakapan"
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Hapus percakapan</span>
            </Button>
          )}
        </div>
      </Card>

      {/* Quick Question Chips */}
      <div
        aria-label="Pertanyaan cepat"
        className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
      >
        {QUICK_CHAT_QUESTIONS.map((q) => (
          <Chip
            key={q}
            variant="neutral"
            data-testid="chat-quick-chip"
            disabled={isTyping}
            onClick={() => handleSend(q)}
            icon={<Sparkles className="h-3 w-3 text-muted" aria-hidden="true" />}
          >
            {q}
          </Chip>
        ))}
      </div>

      {/* Chat Messages Area */}
      <Card
        data-testid="chat-messages-area"
        padding="md"
        className="flex flex-1 flex-col gap-3"
      >
        {messages.length === 0 && !isTyping ? (
          <div className="my-auto flex flex-col items-center py-8 text-center">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-line bg-card2 text-muted">
              <MessageSquare className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-bold text-ink">
              Tanya data lapak &amp; ordermu langsung
            </p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">
              Ketuk salah satu pertanyaan cepat di atas atau ketik pertanyaan soal resto untung, jam gacor, atau target hari ini.
            </p>
            <p className="mt-2 font-mono-num text-[11px] text-muted">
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
                        ? 'rounded-br-lg border border-accent/45 bg-accent/15 font-semibold text-ink'
                        : 'rounded-bl-lg border border-line bg-card2 text-ink whitespace-pre-line'
                    }`}
                  >
                    {msg.text}
                  </div>
                  <span className="font-mono-num mt-1 px-1 text-[10px] font-medium text-muted">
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
                <div className="inline-flex items-center gap-2 rounded-3xl rounded-bl-lg border border-line bg-card2 px-4 py-2.5 text-xs font-semibold text-ink">
                  <span className="inline-flex gap-1">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-accent" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-accent [animation-delay:120ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-accent [animation-delay:240ms]" />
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
            className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-danger/45 bg-danger/15 px-3.5 py-2.5 text-xs text-ink"
          >
            <div className="flex min-w-0 items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
              <span className="leading-snug">{errorMsg}</span>
            </div>
            {errorSuggestSettings && (
              <Button
                variant="secondary"
                size="sm"
                data-testid="chat-error-settings-btn"
                onClick={onOpenSettings}
              >
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pengaturan</span>
              </Button>
            )}
          </div>
        )}

        <div ref={messagesEndRef} />
      </Card>

      {/* Bottom Sticky Composer Safe from Keyboard & Safe-Area */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="sticky bottom-16 z-20 flex items-center gap-2 rounded-3xl border border-line bg-card/95 p-2 shadow-xl backdrop-blur-md pb-safe"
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
          className="min-h-[44px] min-w-0 flex-1 bg-transparent px-3 text-sm text-ink placeholder:text-muted focus:outline-none disabled:opacity-60"
        />
        <Button
          type="submit"
          variant="primary"
          data-testid="chat-send-btn"
          disabled={isTyping || !inputText.trim()}
          aria-label="Kirim pertanyaan"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Kirim</span>
        </Button>
      </form>

      {/* Transparent Data Context Modal */}
      {showContextModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="chat-context-modal-title"
          data-testid="chat-context-modal"
          className="fixed inset-0 z-50 flex items-end justify-center bg-canvas/85 p-3 backdrop-blur-xs sm:items-center"
        >
          <Card
            padding="md"
            className="flex max-h-[82vh] w-full max-w-2xl flex-col shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
              <div>
                <h2
                  id="chat-context-modal-title"
                  className="font-display text-sm font-extrabold uppercase tracking-wider text-ink"
                >
                  DATA KONTEKS YANG DIKIRIM KE AI
                </h2>
                <p className="font-mono-num mt-0.5 text-[11px] text-muted">
                  {builtContext.context.tripsTerakhir.length} trip terakhir ·{' '}
                  {builtContext.estimatedTokens} est. token (maks 6.000) · Gambar tidak pernah dikirim
                </p>
              </div>
              <button
                type="button"
                data-testid="chat-context-close-btn"
                onClick={() => setShowContextModal(false)}
                aria-label="Tutup pratinjau data"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-card2 text-muted transition hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <pre
              data-testid="chat-context-json"
              className="font-mono-num mt-3 flex-1 overflow-auto rounded-2xl border border-line bg-canvas p-3 text-[11px] leading-relaxed text-ink"
            >
              {builtContext.jsonText}
            </pre>
          </Card>
        </div>
      )}
    </div>
  );
};
