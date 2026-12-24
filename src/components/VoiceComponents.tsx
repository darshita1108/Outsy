import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  RecordingPresets,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { Ionicons } from '@expo/vector-icons';
import {
  formatDurationMs,
  getAudioSignedUrl,
  requestMicPermission,
} from '../services/voiceService';
import { useTheme } from '../store/themeStore';
import { radius, spacing, typography } from '../theme/tokens';

function WaveformBars({
  levels,
  progress = 0,
  color,
  inactiveColor,
}: {
  levels: number[];
  progress?: number;
  color: string;
  inactiveColor: string;
}) {
  const bars = levels.length > 0 ? levels.slice(0, 24) : Array.from({ length: 18 }, () => 0.3);
  return (
    <View style={styles.waveRow}>
      {bars.map((lvl, idx) => {
        const ratio = idx / Math.max(1, bars.length - 1);
        const h = Math.max(5, Math.min(24, Math.round(lvl * 24)));
        return (
          <View
            key={idx}
            style={{
              width: 3,
              height: h,
              borderRadius: 2,
              backgroundColor: ratio <= progress ? color : inactiveColor,
            }}
          />
        );
      })}
    </View>
  );
}

export function VoicePlayer({
  bucket,
  storagePath,
  localUri,
  durationMs,
  waveform = [],
  label = 'Voice intro',
  onDelete,
}: {
  bucket?: 'voice-profiles' | 'voice-notes' | 'chat-media';
  storagePath?: string | null;
  localUri?: string | null;
  durationMs: number;
  waveform?: number[];
  label?: string;
  onDelete?: () => void;
}) {
  const theme = useTheme();
  const [resolvedUri, setResolvedUri] = useState<string | null>(localUri ?? null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (localUri) {
      setResolvedUri(localUri);
      return;
    }
    if (!bucket || !storagePath) {
      setResolvedUri(null);
      return;
    }
    let mounted = true;
    getAudioSignedUrl(bucket, storagePath)
      .then((url) => {
        if (mounted) setResolvedUri(url);
      })
      .catch(() => {
        if (mounted) setError('Audio unavailable');
      });
    return () => {
      mounted = false;
    };
  }, [bucket, storagePath, localUri]);

  const player = useAudioPlayer(resolvedUri ? { uri: resolvedUri } : null);
  const status = useAudioPlayerStatus(player);
  const playing = status.playing;
  const totalSec = status.duration > 0 ? status.duration : Math.max(0.1, durationMs / 1000);
  const progress = playing || status.currentTime > 0 ? Math.min(1, status.currentTime / totalSec) : 0;

  const togglePlay = async () => {
    setError(null);
    if (!resolvedUri) {
      setError('Audio unavailable');
      return;
    }
    try {
      if (playing) {
        player.pause();
      } else {
        if (status.didJustFinish || status.currentTime >= totalSec - 0.1) {
          await player.seekTo(0);
        }
        player.play();
      }
    } catch {
      setError('Could not play audio');
    }
  };

  return (
    <View style={[styles.playerCard, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}>
      <Pressable
        onPress={togglePlay}
        style={[styles.playBtn, { backgroundColor: theme.primaryInk }]}
      >
        <Ionicons
          name={playing ? 'pause' : 'play'}
          size={16}
          color={theme.primaryInkText}
        />
      </Pressable>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={[typography.micro, { color: theme.textSecondary }]}>{label}</Text>
          <Text style={[typography.micro, { color: theme.textMuted }]}>{formatDurationMs(durationMs)}</Text>
        </View>
        <WaveformBars
          levels={waveform}
          progress={progress}
          color={theme.mode === 'dark' ? theme.primary : theme.text}
          inactiveColor={theme.borderStrong}
        />
        {error ? <Text style={[typography.micro, { color: theme.error }]}>{error}</Text> : null}
      </View>
      {onDelete ? (
        <Pressable onPress={onDelete} hitSlop={8}>
          <Ionicons name="trash-outline" size={18} color={theme.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function VoiceRecorder({
  maxDurationMs = 30000,
  onRecorded,
  label = 'Record optional voice note (up to 30s)',
}: {
  maxDurationMs?: number;
  onRecorded: (result: { uri: string; durationMs: number; waveform: number[] }) => void;
  label?: string;
}) {
  const theme = useTheme();
  const recorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    isMeteringEnabled: true,
  });
  const recState = useAudioRecorderState(recorder, 250);
  const [levels, setLevels] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!recState.isRecording) return;
    const rawMeter = typeof recState.metering === 'number' ? recState.metering : -28;
    const normalized = Math.max(0.15, Math.min(1, (rawMeter + 60) / 60));
    setLevels((prev) => [...prev.slice(-23), normalized]);
    if (recState.durationMillis >= maxDurationMs) {
      stopRecording();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recState.isRecording, recState.durationMillis, recState.metering, maxDurationMs]);

  const stopRecording = async () => {
    try {
      const capturedMs = Math.max(1000, recState.durationMillis);
      await recorder.stop();
      const uri = recorder.uri;
      if (uri) {
        onRecorded({
          uri,
          durationMs: capturedMs,
          waveform: levels.length ? levels.slice(-24) : [0.3, 0.6, 0.4, 0.7, 0.5, 0.3],
        });
      }
      setLevels([]);
    } catch {
      setError('Failed to save recording. Please try again.');
    }
  };

  const startRecording = async () => {
    setError(null);
    const ok = await requestMicPermission();
    if (!ok) {
      setError('Microphone permission is required to record voice notes.');
      return;
    }
    try {
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setLevels([]);
    } catch {
      setError('Microphone recording is unavailable on this device or browser.');
    }
  };

  return (
    <View style={[styles.recorderBox, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}>
      <Pressable
        onPress={recState.isRecording ? stopRecording : startRecording}
        style={[
          styles.recBtn,
          { backgroundColor: recState.isRecording ? theme.error : theme.primary },
        ]}
      >
        <Ionicons
          name={recState.isRecording ? 'stop' : 'mic'}
          size={18}
          color={recState.isRecording ? '#FFFFFF' : theme.primaryText}
        />
      </Pressable>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={[typography.captionStrong, { color: theme.text }]}>
          {recState.isRecording ? `Recording · ${formatDurationMs(recState.durationMillis)}` : label}
        </Text>
        {recState.isRecording ? (
          <WaveformBars
            levels={levels}
            progress={1}
            color={theme.error}
            inactiveColor={theme.borderStrong}
          />
        ) : (
          <Text style={[typography.micro, { color: theme.textMuted }]}>
            Optional · Tap mic to start
          </Text>
        )}
        {error ? <Text style={[typography.micro, { color: theme.error }]}>{error}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  playerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  playBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 24,
  },
  recorderBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  recBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
