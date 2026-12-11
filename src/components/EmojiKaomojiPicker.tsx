"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  EMOJI_CATEGORIES,
  KAOMOJI_CATEGORIES,
} from "@/lib/emoji-data";
import { SearchIcon, SmileIcon, SparkleIcon } from "@/components/MimiIcons";

const RECENT_EMOJIS_KEY = "mimi_recent_emojis";
const RECENT_KAOMOJIS_KEY = "mimi_recent_kaomojis";
const MAX_RECENT = 16;

function readRecent(key: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === "string")
      : [];
  } catch {
    return [];
  }
}

function saveRecent(key: string, value: string): string[] {
  const next = [value, ...readRecent(key).filter((v) => v !== value)].slice(
    0,
    MAX_RECENT
  );
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function EmojiKaomojiPicker({
  onSelect,
  onClose,
  align = "left",
}: {
  onSelect: (value: string) => void;
  onClose: () => void;
  align?: "left" | "right";
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<"emojis" | "kaomojis">("emojis");
  const [query, setQuery] = useState("");
  const [activeCat, setActiveCat] = useState<string>("smileys");
  const [recentEmojis, setRecentEmojis] = useState<string[]>([]);
  const [recentKaomojis, setRecentKaomojis] = useState<string[]>([]);

  useEffect(() => {
    setRecentEmojis(readRecent(RECENT_EMOJIS_KEY));
    setRecentKaomojis(readRecent(RECENT_KAOMOJIS_KEY));
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredEmojiCategories = useMemo(() => {
    if (!normalizedQuery) return EMOJI_CATEGORIES;
    return EMOJI_CATEGORIES.map((cat) => ({
      ...cat,
      items: cat.items.filter(
        (item) =>
          item.keywords.toLowerCase().includes(normalizedQuery) ||
          cat.label.toLowerCase().includes(normalizedQuery) ||
          item.char.includes(normalizedQuery)
      ),
    })).filter((cat) => cat.items.length > 0);
  }, [normalizedQuery]);

  const filteredKaomojiCategories = useMemo(() => {
    if (!normalizedQuery) return KAOMOJI_CATEGORIES;
    return KAOMOJI_CATEGORIES.map((cat) => ({
      ...cat,
      items: cat.items.filter(
        (item) =>
          item.label.toLowerCase().includes(normalizedQuery) ||
          cat.label.toLowerCase().includes(normalizedQuery) ||
          item.text.toLowerCase().includes(normalizedQuery)
      ),
    })).filter((cat) => cat.items.length > 0);
  }, [normalizedQuery]);

  function scrollToSection(sectionId: string) {
    setActiveCat(sectionId);
    const container = scrollRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(
      `[data-section="${sectionId}"]`
    );
    if (target) {
      container.scrollTo({
        top: target.offsetTop - 4,
        behavior: "smooth",
      });
    }
  }

  function handlePickEmoji(char: string) {
    setRecentEmojis(saveRecent(RECENT_EMOJIS_KEY, char));
    onSelect(char);
  }

  function handlePickKaomoji(text: string) {
    setRecentKaomojis(saveRecent(RECENT_KAOMOJIS_KEY, text));
    onSelect(text);
  }

  return (
    <div
      className={`emoji-popover ${align === "right" ? "align-right" : ""}`}
      role="dialog"
      aria-label="Seletor de emojis e kaomojis"
    >
      <div className="emoji-popover-tabs">
        <button
          type="button"
          className={`emoji-mode-tab ${tab === "emojis" ? "active" : ""}`}
          onClick={() => {
            setTab("emojis");
            setQuery("");
            setActiveCat(recentEmojis.length > 0 ? "recent" : "smileys");
          }}
        >
          <SmileIcon size={14} /> Emojis
        </button>
        <button
          type="button"
          className={`emoji-mode-tab ${tab === "kaomojis" ? "active" : ""}`}
          onClick={() => {
            setTab("kaomojis");
            setQuery("");
            setActiveCat(recentKaomojis.length > 0 ? "recent-kao" : "happy");
          }}
        >
          <SparkleIcon size={14} /> Kaomojis
        </button>
      </div>

      <div className="emoji-search-wrap">
        <span className="emoji-search-icon" aria-hidden="true">
          <SearchIcon size={13} />
        </span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            tab === "emojis"
              ? "Buscar emoji (ex: flor, amor, riso)..."
              : "Buscar kaomoji (ex: feliz, gatinho, amor)..."
          }
          aria-label="Buscar emoji ou kaomoji"
        />
      </div>

      {tab === "emojis" && !normalizedQuery && (
        <div className="emoji-cat-bar" role="tablist" aria-label="Categorias de emojis">
          {recentEmojis.length > 0 && (
            <button
              type="button"
              className={`emoji-cat-btn ${activeCat === "recent" ? "active" : ""}`}
              title="Recentes"
              onClick={() => scrollToSection("recent")}
            >
              🕒
            </button>
          )}
          {EMOJI_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`emoji-cat-btn ${activeCat === cat.id ? "active" : ""}`}
              title={cat.label}
              aria-label={cat.label}
              onClick={() => scrollToSection(cat.id)}
            >
              {cat.icon}
            </button>
          ))}
        </div>
      )}

      {tab === "kaomojis" && !normalizedQuery && (
        <div
          className="kaomoji-cat-bar"
          role="tablist"
          aria-label="Categorias de kaomojis"
        >
          {recentKaomojis.length > 0 && (
            <button
              type="button"
              className={`kaomoji-cat-pill ${
                activeCat === "recent-kao" ? "active" : ""
              }`}
              onClick={() => scrollToSection("recent-kao")}
            >
              Recentes
            </button>
          )}
          {KAOMOJI_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`kaomoji-cat-pill ${activeCat === cat.id ? "active" : ""}`}
              onClick={() => scrollToSection(cat.id)}
            >
              {cat.label}
            </button>
          ))}
        </div>
      )}

      <div className="emoji-scroll-area" ref={scrollRef}>
        {tab === "emojis" ? (
          <>
            {!normalizedQuery && recentEmojis.length > 0 && (
              <section className="emoji-section" data-section="recent">
                <div className="emoji-section-title">Usados recentemente</div>
                <div className="emoji-grid">
                  {recentEmojis.map((char, idx) => (
                    <button
                      key={`recent-${char}-${idx}`}
                      type="button"
                      className="emoji-cell"
                      onClick={() => handlePickEmoji(char)}
                    >
                      {char}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {filteredEmojiCategories.length === 0 ? (
              <div className="emoji-empty">
                Nenhum emoji encontrado para &ldquo;{query}&rdquo;.
              </div>
            ) : (
              filteredEmojiCategories.map((cat) => (
                <section
                  key={cat.id}
                  className="emoji-section"
                  data-section={cat.id}
                >
                  <div className="emoji-section-title">{cat.label}</div>
                  <div className="emoji-grid">
                    {cat.items.map((item) => (
                      <button
                        key={`${cat.id}-${item.char}`}
                        type="button"
                        className="emoji-cell"
                        title={item.keywords}
                        onClick={() => handlePickEmoji(item.char)}
                      >
                        {item.char}
                      </button>
                    ))}
                  </div>
                </section>
              ))
            )}
          </>
        ) : (
          <>
            {!normalizedQuery && recentKaomojis.length > 0 && (
              <section className="emoji-section" data-section="recent-kao">
                <div className="emoji-section-title">Usados recentemente</div>
                <div className="kaomoji-grid">
                  {recentKaomojis.map((text, idx) => (
                    <button
                      key={`recent-kao-${idx}`}
                      type="button"
                      className="kaomoji-cell"
                      onClick={() => handlePickKaomoji(text)}
                    >
                      {text}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {filteredKaomojiCategories.length === 0 ? (
              <div className="emoji-empty">
                Nenhum kaomoji encontrado para &ldquo;{query}&rdquo;.
              </div>
            ) : (
              filteredKaomojiCategories.map((cat) => (
                <section
                  key={cat.id}
                  className="emoji-section"
                  data-section={cat.id}
                >
                  <div className="emoji-section-title">{cat.label}</div>
                  <div className="kaomoji-grid">
                    {cat.items.map((item) => (
                      <button
                        key={`${cat.id}-${item.text}`}
                        type="button"
                        className="kaomoji-cell"
                        title={item.label}
                        onClick={() => handlePickKaomoji(item.text)}
                      >
                        {item.text}
                      </button>
                    ))}
                  </div>
                </section>
              ))
            )}
          </>
        )}
      </div>
    </div>
  );
}
