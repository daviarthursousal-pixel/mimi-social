import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  ConversationPreview,
  DirectMessageView,
  Profile,
} from "@/types/database";

export type DmProfileSummary = Pick<
  Profile,
  "id" | "handle" | "display_name" | "avatar_url"
>;

export function isMissingDmTableError(
  error: { code?: string; message?: string } | null | undefined
): boolean {
  if (!error) return false;
  const msg = (error.message ?? "").toLowerCase();
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    msg.includes("direct_messages")
  );
}

export function isMissingDmMediaColumnError(
  error: { code?: string; message?: string } | null | undefined
): boolean {
  if (!error) return false;
  const msg = (error.message ?? "").toLowerCase();
  return msg.includes("media_url") || msg.includes("media_type");
}

export async function fetchConversations(
  supabase: SupabaseClient,
  viewerId: string
): Promise<{ conversations: ConversationPreview[]; missingSchema: boolean }> {
  let { data, error } = await supabase
    .from("direct_messages")
    .select(
      "id, sender_id, recipient_id, content, media_url, media_type, read_at, created_at"
    )
    .or(`sender_id.eq.${viewerId},recipient_id.eq.${viewerId}`)
    .order("created_at", { ascending: false })
    .limit(1000);

  if (error && isMissingDmMediaColumnError(error)) {
    const fallback = await supabase
      .from("direct_messages")
      .select("id, sender_id, recipient_id, content, read_at, created_at")
      .or(`sender_id.eq.${viewerId},recipient_id.eq.${viewerId}`)
      .order("created_at", { ascending: false })
      .limit(1000);
    data = (fallback.data ?? []).map((row) => ({
      ...row,
      media_url: null,
      media_type: null,
    }));
    error = fallback.error;
  }

  if (error) {
    if (isMissingDmTableError(error)) {
      return { conversations: [], missingSchema: true };
    }
    return { conversations: [], missingSchema: false };
  }

  const rows = (data ?? []) as DirectMessageView[];
  const byPartner = new Map<
    string,
    { last_message: DirectMessageView; unread_count: number }
  >();

  for (const msg of rows) {
    const partnerId =
      msg.sender_id === viewerId ? msg.recipient_id : msg.sender_id;
    const existing = byPartner.get(partnerId);
    const isUnread = msg.recipient_id === viewerId && !msg.read_at;

    if (!existing) {
      byPartner.set(partnerId, {
        last_message: msg,
        unread_count: isUnread ? 1 : 0,
      });
    } else if (isUnread) {
      existing.unread_count += 1;
    }
  }

  const partnerIds = Array.from(byPartner.keys());
  if (partnerIds.length === 0) {
    return { conversations: [], missingSchema: false };
  }

  const { data: profilesData } = await supabase
    .from("profiles")
    .select("id, handle, display_name, avatar_url")
    .in("id", partnerIds);

  const profileMap = new Map(
    ((profilesData ?? []) as DmProfileSummary[]).map((p) => [p.id, p])
  );

  const conversations: ConversationPreview[] = [];
  for (const [partnerId, info] of byPartner.entries()) {
    const partner = profileMap.get(partnerId);
    if (!partner) continue;
    conversations.push({
      partner,
      last_message: info.last_message,
      unread_count: info.unread_count,
    });
  }

  return { conversations, missingSchema: false };
}

export async function fetchThreadMessages(
  supabase: SupabaseClient,
  viewerId: string,
  partnerId: string
): Promise<{ messages: DirectMessageView[]; missingSchema: boolean }> {
  let { data, error } = await supabase
    .from("direct_messages")
    .select(
      "id, sender_id, recipient_id, content, media_url, media_type, read_at, created_at"
    )
    .or(
      `and(sender_id.eq.${viewerId},recipient_id.eq.${partnerId}),and(sender_id.eq.${partnerId},recipient_id.eq.${viewerId})`
    )
    .order("created_at", { ascending: false })
    .limit(500);

  if (error && isMissingDmMediaColumnError(error)) {
    const fallback = await supabase
      .from("direct_messages")
      .select("id, sender_id, recipient_id, content, read_at, created_at")
      .or(
        `and(sender_id.eq.${viewerId},recipient_id.eq.${partnerId}),and(sender_id.eq.${partnerId},recipient_id.eq.${viewerId})`
      )
      .order("created_at", { ascending: false })
      .limit(500);
    data = (fallback.data ?? []).map((row) => ({
      ...row,
      media_url: null,
      media_type: null,
    }));
    error = fallback.error;
  }

  if (error) {
    return {
      messages: [],
      missingSchema: isMissingDmTableError(error),
    };
  }

  return {
    messages: ((data ?? []) as DirectMessageView[]).reverse(),
    missingSchema: false,
  };
}

export async function markThreadAsRead(
  supabase: SupabaseClient,
  viewerId: string,
  partnerId: string
): Promise<void> {
  await supabase
    .from("direct_messages")
    .update({ read_at: new Date().toISOString() })
    .eq("sender_id", partnerId)
    .eq("recipient_id", viewerId)
    .is("read_at", null);
}

export async function fetchDmPartnerByHandle(
  supabase: SupabaseClient,
  handle: string
): Promise<DmProfileSummary | null> {
  const clean = handle.replace(/^@+/, "").trim().toLowerCase();
  if (!clean) return null;

  const { data } = await supabase
    .from("profiles")
    .select("id, handle, display_name, avatar_url")
    .eq("handle", clean)
    .maybeSingle();

  return (data as DmProfileSummary | null) ?? null;
}

export async function searchDmRecipients(
  supabase: SupabaseClient,
  viewerId: string,
  rawQuery: string
): Promise<DmProfileSummary[]> {
  const clean = rawQuery.replace(/^@+/, "").trim();
  let query = supabase
    .from("profiles")
    .select("id, handle, display_name, avatar_url")
    .neq("id", viewerId)
    .limit(8);

  if (clean) {
    const pattern = `%${clean}%`;
    query = query.or(`handle.ilike.${pattern},display_name.ilike.${pattern}`);
  } else {
    query = query.order("created_at", { ascending: false });
  }

  const { data } = await query;
  return (data ?? []) as DmProfileSummary[];
}
