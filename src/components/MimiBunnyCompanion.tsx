"use client";

import React, { useEffect, useRef, useState } from "react";
import { useMimi } from "@/components/MimiContext";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

const STORAGE_KEY = "mimi_bunny_chat_v1";

const STARTER_PROMPTS = [
  "Me dê uma ideia de post fofo",
  "Como você está hoje?",
  "Quero uma mensagem fofinha",
];

function MimiBunnySvg({
  isOpen,
  isTyping,
}: {
  isOpen: boolean;
  isTyping: boolean;
}) {
  return (
    <svg
      viewBox="0 0 180 156"
      fill="none"
      className="bunny-mascot-svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="mimiFur" x1="45" y1="18" x2="155" y2="150" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#FFF0F7" />
        </linearGradient>
        <linearGradient id="mimiBow" x1="120" y1="22" x2="158" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFA2CA" />
          <stop offset="100%" stopColor="#DF6396" />
        </linearGradient>
      </defs>

      {/* Left ear */}
      <g className="bunny-ear-left">
        <ellipse
          cx="82"
          cy="44"
          rx="16"
          ry="33"
          transform="rotate(-17 82 44)"
          fill="url(#mimiFur)"
          stroke="#6E445A"
          strokeWidth="3.5"
        />
        <ellipse
          cx="82.5"
          cy="47"
          rx="8.5"
          ry="21"
          transform="rotate(-17 82.5 47)"
          fill="#FFC3DF"
        />
      </g>

      {/* Right ear + bow on ear (inspired by user's bunny sketch) */}
      <g className="bunny-ear-right">
        <ellipse
          cx="128"
          cy="42"
          rx="16"
          ry="33"
          transform="rotate(14 128 42)"
          fill="url(#mimiFur)"
          stroke="#6E445A"
          strokeWidth="3.5"
        />
        <ellipse
          cx="127"
          cy="45"
          rx="8.5"
          ry="21"
          transform="rotate(14 127 45)"
          fill="#FFC3DF"
        />
        {/* Cute ribbon bow on right ear */}
        <g transform="translate(137, 35) rotate(18)">
          <path
            d="M0 0 C-10 -10 -20 -7 -19 2 C-18 10 -6 8 0 0 Z"
            fill="url(#mimiBow)"
            stroke="#6E445A"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path
            d="M0 0 C10 -10 20 -7 19 2 C18 10 6 8 0 0 Z"
            fill="url(#mimiBow)"
            stroke="#6E445A"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path
            d="M-3 4 L-7 15 M3 4 L7 15"
            stroke="#DF6396"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <circle
            cx="0"
            cy="0.5"
            r="4.5"
            fill="#FFE2EF"
            stroke="#6E445A"
            strokeWidth="2.5"
          />
        </g>
      </g>

      {/* Peeking round body/shoulder */}
      <path
        d="M66 156 C70 122, 95 108, 122 109 C152 110, 170 128, 174 156 Z"
        fill="url(#mimiFur)"
        stroke="#6E445A"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />

      {/* Waving left paw with cute pink toe beans */}
      <g className="bunny-paw">
        <path
          d="M72 135 C58 124, 48 117, 36 108 C27 101, 31 87, 43 88 C51 89, 59 95, 76 112"
          fill="url(#mimiFur)"
          stroke="#6E445A"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Paw pads */}
        <ellipse
          cx="43"
          cy="101.5"
          rx="5.2"
          ry="4.2"
          transform="rotate(-22 43 101.5)"
          fill="#FFA2CA"
        />
        <circle cx="35.5" cy="94" r="2.3" fill="#FFA2CA" />
        <circle cx="42" cy="91.5" r="2.3" fill="#FFA2CA" />
        <circle cx="48.5" cy="94" r="2.3" fill="#FFA2CA" />
      </g>

      {/* Chubby round head */}
      <ellipse
        cx="112"
        cy="95"
        rx="41"
        ry="35"
        fill="url(#mimiFur)"
        stroke="#6E445A"
        strokeWidth="3.5"
      />

      {/* Rosy blush cheeks */}
      <ellipse cx="85" cy="103" rx="7.5" ry="4.5" fill="#FFB0D1" opacity="0.72" />
      <ellipse cx="139" cy="103" rx="7.5" ry="4.5" fill="#FFB0D1" opacity="0.72" />

      {/* Eyes: sparkly open when chatting, happy crescent when waving */}
      {isOpen || isTyping ? (
        <>
          <circle cx="93" cy="92" r="4.6" fill="#5A3648" />
          <circle cx="91.5" cy="90.3" r="1.6" fill="#FFFFFF" />
          <circle cx="131" cy="92" r="4.6" fill="#5A3648" />
          <circle cx="129.5" cy="90.3" r="1.6" fill="#FFFFFF" />
        </>
      ) : (
        <>
          <path
            d="M86 93 C89.5 85.5, 98.5 85.5, 102 93"
            stroke="#6E445A"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          <path
            d="M122 93 C125.5 85.5, 134.5 85.5, 138 93"
            stroke="#6E445A"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
        </>
      )}

      {/* Cute little oval nose + :3 smile */}
      <ellipse cx="112" cy="99" rx="4.2" ry="3" fill="#DF6396" />
      <path
        d="M104 105 C106.5 109.5, 111.5 108.5, 112 103.5 C112.5 108.5, 117.5 109.5, 120 105"
        stroke="#6E445A"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MimiBunnyCompanion() {
  const { profile } = useMimi();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const greetingName = profile?.display_name?.trim();
  const initialGreeting = greetingName
    ? `Oi, ${greetingName}! ♡ Sou a Mimi, sua coelhinha aqui do cantinho. Sobre o que quer conversar hoje?`
    : "Oi! ♡ Sou a Mimi, sua coelhinha aqui do cantinho. Quer conversar ou pedir ideias de post?";

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = window.sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ChatMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
          return;
        }
      }
    } catch {
      // Ignore malformed session history
    }
    setMessages([
      {
        id: "greeting",
        role: "assistant",
        content: initialGreeting,
      },
    ]);
  }, [initialGreeting]);

  useEffect(() => {
    if (typeof window === "undefined" || messages.length === 0) return;
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-24)));
    } catch {
      // Ignore storage quota errors
    }
  }, [messages]);

  useEffect(() => {
    if (!open) return;
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
    const timer = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(timer);
  }, [open, messages, sending]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  async function sendMessage(rawText?: string) {
    const text = (rawText ?? input).trim();
    if (!text || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!rawText) setInput("");
    setSending(true);

    try {
      const payloadMessages = nextHistory
        .filter((m) => m.id !== "greeting")
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await fetch("/api/bunny/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: payloadMessages,
          userName: greetingName || undefined,
        }),
      });

      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        data?: { reply?: string };
        error?: { message?: string };
      } | null;

      if (!res.ok || !json?.ok || !json.data?.reply) {
        const errMsg =
          json?.error?.message ||
          "Ops! Minhas orelhinhas perderam o sinal agora. Tente de novo em um instante ♡";
        setMessages((prev) => [
          ...prev,
          { id: `e-${Date.now()}`, role: "assistant", content: errMsg },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: json.data!.reply!,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          content: "Ops! Não consegui conectar agora. Tente novamente ♡",
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  function handleReset() {
    const fresh: ChatMessage[] = [
      {
        id: "greeting",
        role: "assistant",
        content: initialGreeting,
      },
    ];
    setMessages(fresh);
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(STORAGE_KEY);
    }
  }

  const showStarters = messages.length <= 1 && !sending;

  return (
    <div className="bunny-companion-root">
      {open && (
        <section
          className="bunny-chat-panel"
          role="dialog"
          aria-label="Conversar com a coelhinha Mimi"
        >
          <header className="bunny-chat-head">
            <div className="bunny-chat-identity">
              <span className="bunny-chat-mini-avatar" aria-hidden="true">
                <MimiBunnySvg isOpen={true} isTyping={sending} />
              </span>
              <div>
                <strong>
                  Mimi <i className="online-dot" />
                </strong>
                <span>Coelhinha IA</span>
              </div>
            </div>
            <div className="bunny-chat-head-actions">
              <button
                type="button"
                className="bunny-head-btn"
                onClick={handleReset}
                title="Começar nova conversa"
              >
                Limpar
              </button>
              <button
                type="button"
                className="bunny-head-btn"
                aria-label="Fechar conversa com a coelhinha"
                onClick={() => setOpen(false)}
              >
                ✕
              </button>
            </div>
          </header>

          <div className="bunny-chat-messages" ref={scrollRef}>
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`bunny-msg ${msg.role === "user" ? "user" : "assistant"}`}
              >
                {msg.content}
              </div>
            ))}

            {showStarters && (
              <div className="bunny-starters">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className="bunny-starter-chip"
                    onClick={() => void sendMessage(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {sending && (
              <div className="bunny-msg assistant bunny-typing" aria-label="Mimi está digitando">
                <span />
                <span />
                <span />
              </div>
            )}
          </div>

          <form
            className="bunny-chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Converse com a coelhinha..."
              maxLength={1000}
              disabled={sending}
              aria-label="Mensagem para a coelhinha Mimi"
            />
            <button
              type="submit"
              className="primary-btn bunny-send-btn"
              disabled={sending || !input.trim()}
            >
              Enviar
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        className={`bunny-launcher ${open ? "open" : ""}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? "Fechar conversa com a coelhinha" : "Conversar com a coelhinha Mimi"}
        aria-expanded={open}
        title="Clique para conversar com a coelhinha Mimi ♡"
      >
        {!open && <span className="bunny-bubble-hint">Oi! Vamos conversar? ♡</span>}
        <MimiBunnySvg isOpen={open} isTyping={sending} />
      </button>
    </div>
  );
}
