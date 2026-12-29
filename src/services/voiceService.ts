import { requestRecordingPermissionsAsync } from 'expo-audio';
import { API_BASE_URL, apiFetch, getAccessToken, isCustomBackendConfigured } from '../lib/apiClient';
import { assertSupabaseConfigured, supabase } from '../lib/supabase';
import type { VoiceRecord } from '../types/database';

async function uploadAudioToCustomBackend(uri: string, maxBytes: number, errorMessage: string) {
  const res = await fetch(uri);
  const blob = await res.blob();
  if (blob.size > maxBytes) {
    throw new Error(errorMessage);
  }
  const mime = blob.type && blob.type.startsWith('audio/') ? blob.type : 'audio/m4a';
  const ext = mime.includes('webm') ? 'webm' : mime.includes('mpeg') ? 'mp3' : 'm4a';
  const signed = await apiFetch<{ mode: 's3' | 'local'; uploadUrl: string; publicUrl: string }>(
    '/api/media/signed-url',
    {
      method: 'POST',
      body: JSON.stringify({ folder: 'voice', contentType: mime, ext }),
    }
  );
  const targetUrl = signed.uploadUrl.startsWith('/') ? `${API_BASE_URL}${signed.uploadUrl}` : signed.uploadUrl;
  const token = signed.mode === 'local' ? await getAccessToken() : null;
  await fetch(targetUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': mime,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: blob,
  });
  const publicUrl = signed.publicUrl.startsWith('/') ? `${API_BASE_URL}${signed.publicUrl}` : signed.publicUrl;
  return { publicUrl, mime, size: blob.size };
}

export const MAX_VOICE_INTRO_MS = 30_000;
export const MAX_VOICE_NOTE_MS = 30_000;

export function formatDurationMs(ms: number): string {
  const secs = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export async function requestMicPermission(): Promise<boolean> {
  const { granted } = await requestRecordingPermissionsAsync();
  return granted;
}

export async function uploadVoiceProfile(
  userId: string,
  uri: string,
  durationMs: number,
  waveform: number[],
  transcript?: string
): Promise<VoiceRecord> {
  if (isCustomBackendConfigured) {
    const { publicUrl, mime, size } = await uploadAudioToCustomBackend(
      uri,
      3 * 1024 * 1024,
      'Voice intro must be smaller than 3 MB.'
    );
    return {
      id: `voice-${userId}`,
      user_id: userId,
      storage_path: publicUrl,
      duration_ms: Math.min(Math.max(1000, Math.round(durationMs)), 35000),
      waveform,
      transcript: transcript?.trim() || null,
      mime_type: ['audio/m4a', 'audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/webm', 'audio/wav'].includes(mime)
        ? mime
        : 'audio/m4a',
      size_bytes: size,
    } as unknown as VoiceRecord;
  }
  assertSupabaseConfigured();
  const res = await fetch(uri);
  const blob = await res.blob();
  if (blob.size > 3 * 1024 * 1024) {
    throw new Error('Voice intro must be smaller than 3 MB.');
  }
  const mime = blob.type && blob.type.startsWith('audio/') ? blob.type : 'audio/m4a';
  const ext = mime.includes('webm') ? 'webm' : mime.includes('mpeg') ? 'mp3' : 'm4a';
  const path = `${userId}/voice-vibe-${Date.now()}.${ext}`;

  const { error: upErr } = await supabase.storage
    .from('voice-profiles')
    .upload(path, blob, { contentType: mime, upsert: true });
  if (upErr) throw upErr;

  const { data, error } = await supabase
    .from('voice_profiles')
    .upsert(
      {
        user_id: userId,
        storage_path: path,
        duration_ms: Math.min(Math.max(1000, Math.round(durationMs)), 35000),
        waveform,
        transcript: transcript?.trim() || null,
        mime_type: ['audio/m4a', 'audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/webm', 'audio/wav'].includes(mime)
          ? mime
          : 'audio/m4a',
        size_bytes: blob.size,
      },
      { onConflict: 'user_id' }
    )
    .select('*')
    .single();
  if (error) throw error;
  return data as VoiceRecord;
}

export async function fetchVoiceProfile(userId: string): Promise<VoiceRecord | null> {
  if (isCustomBackendConfigured) {
    return null;
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('voice_profiles')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return (data as VoiceRecord | null) ?? null;
}

export async function deleteVoiceProfile(userId: string, storagePath: string) {
  if (isCustomBackendConfigured) {
    return;
  }
  assertSupabaseConfigured();
  await supabase.storage.from('voice-profiles').remove([storagePath]);
  const { error } = await supabase.from('voice_profiles').delete().eq('user_id', userId);
  if (error) throw error;
}

export async function uploadVoiceJoinNote(
  planId: string,
  joinRequestId: string,
  senderId: string,
  uri: string,
  durationMs: number,
  waveform: number[]
) {
  if (isCustomBackendConfigured) {
    const { publicUrl, mime, size } = await uploadAudioToCustomBackend(
      uri,
      3 * 1024 * 1024,
      'Voice note must be smaller than 3 MB.'
    );
    return {
      join_request_id: joinRequestId,
      plan_id: planId,
      sender_id: senderId,
      storage_path: publicUrl,
      duration_ms: Math.min(Math.max(1000, Math.round(durationMs)), 35000),
      waveform,
      mime_type: mime,
      size_bytes: size,
    };
  }
  assertSupabaseConfigured();
  const res = await fetch(uri);
  const blob = await res.blob();
  if (blob.size > 3 * 1024 * 1024) {
    throw new Error('Voice note must be smaller than 3 MB.');
  }
  const mime = blob.type && blob.type.startsWith('audio/') ? blob.type : 'audio/m4a';
  const ext = mime.includes('webm') ? 'webm' : mime.includes('mpeg') ? 'mp3' : 'm4a';
  const path = `${planId}/${senderId}/join-note-${Date.now()}.${ext}`;

  const { error: upErr } = await supabase.storage
    .from('voice-notes')
    .upload(path, blob, { contentType: mime });
  if (upErr) throw upErr;

  const { data, error } = await supabase
    .from('voice_join_requests')
    .upsert(
      {
        join_request_id: joinRequestId,
        plan_id: planId,
        sender_id: senderId,
        storage_path: path,
        duration_ms: Math.min(Math.max(1000, Math.round(durationMs)), 35000),
        waveform,
        mime_type: ['audio/m4a', 'audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/webm', 'audio/wav'].includes(mime)
          ? mime
          : 'audio/m4a',
        size_bytes: blob.size,
      },
      { onConflict: 'join_request_id' }
    )
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function uploadChatVoiceMessage(
  conversationId: string,
  senderId: string,
  uri: string,
  durationMs: number,
  waveform: number[]
) {
  if (isCustomBackendConfigured) {
    const { publicUrl } = await uploadAudioToCustomBackend(
      uri,
      8 * 1024 * 1024,
      'Voice message must be smaller than 8 MB.'
    );
    const data = await apiFetch<{ message: Record<string, any> }>(
      `/api/messages/conversations/${conversationId}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({
          body: '',
          messageType: 'audio',
          imagePath: publicUrl,
          durationMs: Math.max(500, Math.round(durationMs)),
          waveform,
        }),
      }
    );
    return data.message;
  }
  assertSupabaseConfigured();
  const res = await fetch(uri);
  const blob = await res.blob();
  if (blob.size > 8 * 1024 * 1024) throw new Error('Voice message must be smaller than 8 MB.');
  const mime = blob.type && blob.type.startsWith('audio/') ? blob.type : 'audio/m4a';
  const ext = mime.includes('webm') ? 'webm' : mime.includes('mpeg') ? 'mp3' : 'm4a';
  const path = `${conversationId}/voice-${Date.now()}.${ext}`;

  const { error: upErr } = await supabase.storage
    .from('chat-media')
    .upload(path, blob, { contentType: mime });
  if (upErr) throw upErr;

  const { data: msg, error: msgErr } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversationId,
      sender_id: senderId,
      body: '',
      image_path: path,
      message_type: 'audio',
    })
    .select('*, sender:profiles!messages_sender_id_fkey(id, full_name, avatar_url, phone_verified, identity_verified)')
    .single();
  if (msgErr) throw msgErr;

  await supabase.from('message_attachments').insert({
    message_id: msg.id,
    conversation_id: conversationId,
    attachment_type: 'audio',
    storage_path: path,
    mime_type: mime,
    size_bytes: blob.size,
    duration_ms: Math.max(500, Math.round(durationMs)),
    waveform,
  });

  return msg;
}

export async function getAudioSignedUrl(
  bucket: 'voice-profiles' | 'voice-notes' | 'chat-media',
  path: string
): Promise<string | null> {
  if (isCustomBackendConfigured) {
    if (!path) return null;
    return path.startsWith('/') ? `${API_BASE_URL}${path}` : path;
  }
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 3600);
  if (error) return null;
  return data.signedUrl;
}
