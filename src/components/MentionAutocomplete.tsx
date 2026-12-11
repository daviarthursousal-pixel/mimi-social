"use client";

import React, { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { searchDmRecipients, type DmProfileSummary } from "@/lib/dm-data";
import { DEFAULT_AVATAR_URL } from "@/lib/format";

interface MentionMatch {
  query: string;
  start: number;
  end: number;
}

export function detectMentionAtCursor(
  value: string,
  cursorPos: number | null | undefined,
): MentionMatch | null {
  const pos = typeof cursorPos === "number" ? cursorPos : value.length;
  const before = value.slice(0, pos);
  const match = before.match(/(^|[\s(])@([a-zA-Z0-9._]{0,24})$/);
  if (!match) return null;
  const query = match[2] ?? "";
  const atOffset = before.length - query.length - 1;
  return {
    query,
    start: atOffset,
    end: pos,
  };
}

export function applyMentionReplacement(
  value: string,
  match: MentionMatch,
  handle: string,
): { nextValue: string; nextCursor: number } {
  const prefix = value.slice(0, match.start);
  const suffix = value.slice(match.end);
  const needsSpace = suffix.length === 0 || !/^\s/.test(suffix);
  const inserted = `@${handle}${needsSpace ? " " : ""}`;
  return {
    nextValue: `${prefix}${inserted}${suffix}`,
    nextCursor: prefix.length + inserted.length,
  };
}

interface MentionAutocompleteProps {
  value: string;
  cursorPos: number | null;
  viewerId?: string | null;
  onSelect: (nextValue: string, nextCursor: number) => void;
  placement?: "bottom" | "top";
}

export function MentionAutocomplete({
  value,
  cursorPos,
  viewerId,
  onSelect,
  placement = "bottom",
}: MentionAutocompleteProps) {
  const match = detectMentionAtCursor(value, cursorPos);
  const query = match?.query ?? null;
  const [results, setResults] = useState<DmProfileSummary[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (query === null) {
      setResults([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const supabase = createClient();
        const trimmed = query.trim().toLowerCase();
        if (viewerId) {
          const rows = await searchDmRecipients(supabase, viewerId, trimmed);
          if (!cancelled) {
            setResults(rows.slice(0, 6));
          }
        } else {
          let req = supabase
            .from("profiles")
            .select("id, handle, display_name, avatar_url")
            .limit(6);
          if (trimmed) {
            req = req.or(`handle.ilike.%${trimmed}%,display_name.ilike.%${trimmed}%`);
          } else {
            req = req.order("created_at", { ascending: false });
          }
          const { data } = await req;
          if (!cancelled) {
            setResults((data ?? []) as DmProfileSummary[]);
          }
        }
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, viewerId]);

  if (!match || (!loading && results.length === 0)) {
    return null;
  }

  return (
    <div
      className={`mention-popover ${placement === "top" ? "mention-popover-top" : ""}`}
      role="listbox"
      aria-label="Sugestões de marcação"
    >
      {loading && results.length === 0 ? (
        <div className="mention-popover-empty">Buscando perfis...</div>
      ) : (
        results.map((person) => (
          <button
            key={person.id}
            type="button"
            className="mention-option"
            onMouseDown={(e) => {
              e.preventDefault();
              const { nextValue, nextCursor } = applyMentionReplacement(
                value,
                match,
                person.handle,
              );
              onSelect(nextValue, nextCursor);
            }}
          >
            <img
              src={person.avatar_url || DEFAULT_AVATAR_URL}
              alt={person.display_name}
              className="avatar-xs"
            />
            <span className="mention-option-meta">
              <strong>{person.display_name}</strong>
              <span>@{person.handle}</span>
            </span>
          </button>
        ))
      )}
    </div>
  );
}
