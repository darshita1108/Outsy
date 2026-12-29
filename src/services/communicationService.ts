import { assertSupabaseConfigured, supabase } from '../lib/supabase';
import { apiFetch, isCustomBackendConfigured } from '../lib/apiClient';
import type { Conversation, Message, Poll, PollCategory } from '../types/database';

// supabase.channel() returns an already-subscribed channel when the topic is reused
// (e.g. a screen re-mounts before the old channel is removed), which then throws on .on().
export const uniqueChannel = (topic: string) => `${topic}:${Math.random().toString(36).slice(2, 10)}`;

export async function fetchPlanConversation(planId: string): Promise<Conversation | null> {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ conversations: any[] }>('/api/messages/conversations?mode=social');
    const found = (res.conversations ?? []).find((c) => String(c.planId) === planId);
    if (!found) return null;
    return { id: String(found._id), plan_id: planId } as unknown as Conversation;
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('conversations')
    .select('*')
    .eq('plan_id', planId)
    .maybeSingle();
  if (error) throw error;
  return (data as Conversation | null) ?? null;
}

export async function fetchMessages(
  conversationId: string,
  limit = 40,
  beforeIso?: string
): Promise<Message[]> {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ messages: any[] }>(`/api/messages/conversations/${conversationId}/messages`);
    return (res.messages ?? []).map((m) => ({
      id: String(m._id),
      conversation_id: String(m.conversationId),
      sender_id: String(m.senderId),
      body: m.body,
      message_type: m.kind,
      created_at: m.createdAt,
    })) as unknown as Message[];
  }
  assertSupabaseConfigured();
  let query = supabase
    .from('messages')
    .select(
      '*, sender:profiles!messages_sender_id_fkey(id, full_name, avatar_url, phone_verified, identity_verified)'
    )
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (beforeIso) {
    query = query.lt('created_at', beforeIso);
  }

  const { data, error } = await query;
  if (error) throw error;
  return ((data ?? []) as Message[]).reverse();
}

export async function sendMessage(
  conversationId: string,
  senderId: string,
  body: string,
  imagePath?: string | null
): Promise<Message> {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ message: any }>(`/api/messages/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: JSON.stringify({
        kind: imagePath ? 'image' : 'text',
        body: body.trim(),
        mediaUrl: imagePath ?? null,
      }),
    });
    const m = res.message;
    return {
      id: String(m._id),
      conversation_id: String(m.conversationId),
      sender_id: String(m.senderId),
      body: m.body,
      message_type: m.kind,
      created_at: m.createdAt,
    } as unknown as Message;
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversationId,
      sender_id: senderId,
      body: body.trim(),
      image_path: imagePath ?? null,
      message_type: imagePath ? 'image' : 'text',
    })
    .select(
      '*, sender:profiles!messages_sender_id_fkey(id, full_name, avatar_url, phone_verified, identity_verified)'
    )
    .single();
  if (error) throw error;
  return data as Message;
}

export async function uploadChatImage(
  conversationId: string,
  uri: string,
  mimeType = 'image/jpeg'
): Promise<string> {
  assertSupabaseConfigured();
  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const filePath = `${conversationId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const res = await fetch(uri);
  const blob = await res.blob();
  if (blob.size > 8 * 1024 * 1024) {
    throw new Error('Image must be smaller than 8 MB.');
  }
  const { error } = await supabase.storage
    .from('chat-media')
    .upload(filePath, blob, { contentType: mimeType });
  if (error) throw error;
  return filePath;
}

export async function getChatImageSignedUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from('chat-media').createSignedUrl(path, 3600);
  if (error) return null;
  return data.signedUrl;
}

export async function markConversationRead(conversationId: string, userId: string) {
  await supabase
    .from('conversation_members')
    .update({ last_read_at: new Date().toISOString() })
    .eq('conversation_id', conversationId)
    .eq('user_id', userId);
}

export function subscribeToMessages(
  conversationId: string,
  onNewMessage: (msg: Message) => void
) {
  if (isCustomBackendConfigured) {
    return () => {};
  }
  const channel = supabase
    .channel(uniqueChannel(`chat:${conversationId}`))
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `conversation_id=eq.${conversationId}`,
      },
      async (payload) => {
        // Hydrate sender profile for incoming real-time message
        const inserted = payload.new as Message;
        const { data: sender } = await supabase
          .from('profiles')
          .select('id, full_name, avatar_url, phone_verified, identity_verified')
          .eq('id', inserted.sender_id)
          .maybeSingle();
        onNewMessage({ ...inserted, sender: sender ?? undefined });
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

export async function fetchPlanPolls(planId: string): Promise<Poll[]> {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('polls')
    .select('*, options:poll_options(*), votes:poll_votes(*)')
    .eq('plan_id', planId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data ?? []) as Poll[]).map((p) => ({
    ...p,
    options: [...(p.options ?? [])].sort((a, b) => a.sort_order - b.sort_order),
    votes: p.votes ?? [],
  }));
}

export async function createPoll(
  planId: string,
  question: string,
  pollCategory: PollCategory,
  options: string[]
): Promise<string> {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('create_poll_atomic', {
    p_plan_id: planId,
    p_question: question,
    p_poll_category: pollCategory,
    p_options: options,
  });
  if (error) throw error;
  return data as string;
}

export async function castPollVote(pollId: string, optionId: string) {
  assertSupabaseConfigured();
  const { error } = await supabase.rpc('cast_poll_vote_atomic', {
    p_poll_id: pollId,
    p_option_id: optionId,
  });
  if (error) throw error;
}

export async function closePoll(pollId: string) {
  assertSupabaseConfigured();
  const { error } = await supabase.rpc('close_poll_atomic', {
    p_poll_id: pollId,
  });
  if (error) throw error;
}

export function subscribeToPolls(planId: string, onChange: () => void) {
  const channel = supabase
    .channel(uniqueChannel(`polls:${planId}`))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'polls', filter: `plan_id=eq.${planId}` }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'poll_votes' }, onChange)
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}
