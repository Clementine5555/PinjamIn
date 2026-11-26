'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Bot, MessageCircle, RotateCcw, Send, Sparkles, X } from 'lucide-react';

type Message = {
  id: string;
  role: 'user' | 'model';
  text: string;
};

const QUICK_PROMPTS = [
  'Cara verifikasi KTM, KTP & foto wajah?',
  'Syarat pinjam & sewakan barang',
  'Barang apa saja yang tersedia?',
  'Aturan denda & SERU Premium',
];

const WELCOME_MESSAGE: Message = {
  id: 'welcome',
  role: 'model',
  text: 'Halo! Aku Asisten AI SERU. Tanya apa saja soal verifikasi mahasiswa USU (KTM, KTP & foto wajah), cara sewa/menyewakan barang, atau katalog barang tersedia.',
};

export default function AiChatbot() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [mode, setMode] = useState<'gemini' | 'fallback' | null>(null);
  const [error, setError] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, open, sending]);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    const userMessage: Message = {
      id: `user-${crypto.randomUUID()}`,
      role: 'user',
      text: trimmed,
    };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setInput('');
    setSending(true);
    setError('');

    try {
      const historyForApi = nextMessages
        .filter(msg => msg.id !== 'welcome')
        .map(msg => ({ role: msg.role, text: msg.text }));

      const response = await fetch('/api/chatbot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: historyForApi }),
      });

      const data = (await response.json()) as {
        reply?: string;
        mode?: 'gemini' | 'fallback';
        error?: string;
      };

      if (!response.ok || !data.reply) {
        throw new Error(data.error || 'Asisten gagal merespons. Coba lagi sebentar.');
      }

      if (data.mode) setMode(data.mode);
      setMessages(current => [
        ...current,
        { id: `model-${crypto.randomUUID()}`, role: 'model', text: data.reply! },
      ]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal terhubung ke Asisten AI.');
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage(input);
  }

  function resetChat() {
    setMessages([WELCOME_MESSAGE]);
    setError('');
    setInput('');
  }

  return (
    <>
      {open && (
        <section
          aria-label="Asisten AI SERU"
          className="fixed bottom-24 right-4 z-40 flex h-[min(520px,72dvh)] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-primary/15 bg-white shadow-2xl md:bottom-22 md:right-6"
        >
          <header className="flex items-center justify-between gap-2 bg-primary px-4 py-3.5 text-white">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-full bg-mint text-primary">
                <Bot size={20} aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold leading-tight">Asisten AI SERU</h2>
                <p className="flex items-center gap-1 text-[11px] text-white/80">
                  <Sparkles size={11} aria-hidden="true" />
                  {mode === 'fallback' ? 'Mode Bantuan Cepat' : 'Google Gemini AI'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={resetChat}
                aria-label="Mulai ulang obrolan"
                className="rounded-full p-2 text-white/80 transition-colors hover:bg-white/15 hover:text-white"
              >
                <RotateCcw size={16} />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup asisten AI"
                className="rounded-full p-2 text-white/80 transition-colors hover:bg-white/15 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-background/60 p-4">
            {messages.map(msg => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'rounded-br-sm bg-primary text-white'
                      : 'rounded-bl-sm border border-primary/10 bg-white text-foreground'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}

            {messages.length === 1 && !sending && (
              <div className="flex flex-wrap gap-2 pt-1">
                {QUICK_PROMPTS.map(prompt => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="rounded-full border border-primary/20 bg-white px-3 py-1.5 text-left text-xs font-medium text-primary transition-colors hover:bg-mint/30"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-sm border border-primary/10 bg-white px-3.5 py-2.5 text-xs text-muted-foreground">
                  Asisten sedang mengetik...
                </div>
              </div>
            )}

            {error && (
              <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </p>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 border-t border-primary/10 bg-white p-3"
          >
            <input
              type="text"
              value={input}
              onChange={event => setInput(event.target.value)}
              placeholder="Tanya seputar SERU..."
              maxLength={500}
              disabled={sending}
              aria-label="Tulis pertanyaan untuk Asisten AI SERU"
              className="flex-1 rounded-full border border-primary/20 bg-background/50 px-4 py-2.5 text-sm outline-none focus:border-primary"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Kirim pesan"
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-white transition-colors hover:bg-primary/90 disabled:opacity-40"
            >
              <Send size={17} />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen(current => !current)}
        aria-expanded={open}
        aria-label={open ? 'Tutup Asisten AI SERU' : 'Buka Asisten AI SERU'}
        className="fixed bottom-20 right-4 z-40 flex items-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-[1.02] hover:bg-primary/95 md:bottom-6 md:right-6"
      >
        {open ? <X size={19} /> : <MessageCircle size={19} />}
        <span className="hidden sm:inline">{open ? 'Tutup Chat' : 'Tanya AI'}</span>
      </button>
    </>
  );
}
