import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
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

export interface VoiceRecordResult {
  uri: string;
  durationMs: number;
  waveform: number[];
}

export interface VoiceRecorderHandle {
  stopAndCapture: () => Promise<VoiceRecordResult | null>;
  isRecording: () => boolean;
}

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
  const bars = levels.length > 0 ? levels.slice(-22) : Array.from({ length: 18 }, () => 0.3);
  return (
    <View style={styles.waveRow}>
      {bars.map((lvl, idx) => {
        const ratio = idx / Math.max(1, bars.length - 1);
        const h = Math.max(4, Math.min(20, Math.round(lvl * 20)));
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
  label = 'Voice note',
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
        accessibilityRole="button"
        accessibilityLabel={playing ? 'Pause voice note' : 'Play voice note'}
        style={[styles.playBtn, { backgroundColor: theme.primaryInk }]}
      >
        <Ionicons
          name={playing ? 'pause' : 'play'}
          size={15}
          color={theme.primaryInkText}
        />
      </Pressable>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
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
        <Pressable
          onPress={onDelete}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Remove voice note"
          style={styles.deleteBtn}
        >
          <Ionicons name="trash-outline" size={17} color={theme.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

export const VoiceRecorder = React.forwardRef<
  VoiceRecorderHandle,
  {
    maxDurationMs?: number;
    onRecorded: (result: VoiceRecordResult) => void;
    onRecordingChange?: (recording: boolean) => void;
    label?: string;
  }
>(function VoiceRecorder(
  {
    maxDurationMs = 30000,
    onRecorded,
    onRecordingChange,
    label = 'Add a voice note',
  },
  ref
) {
  const theme = useTheme();
  const recorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    isMeteringEnabled: true,
  });
  const recState = useAudioRecorderState(recorder, 200);

  // Source of truth is strictly local state — never gets stuck waiting on expo-audio's
  // native state hook after the user taps Stop.
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [levels, setLevels] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isRecordingRef = useRef(false);
  const startedAtRef = useRef<number | null>(null);
  const levelsRef = useRef<number[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stoppingRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const setRecordingFlag = (next: boolean) => {
    isRecordingRef.current = next;
    setIsRecording(next);
    onRecordingChange?.(next);
  };

  useEffect(() => {
    return () => {
      clearTimer();
      isRecordingRef.current = false;
    };
  }, []);

  // Update waveform bars while actively recording
  useEffect(() => {
    if (!isRecording) return;
    const rawMeter = typeof recState.metering === 'number' ? recState.metering : -24;
    const normalized = Math.max(0.2, Math.min(1, (rawMeter + 58) / 56));
    const next = [...levelsRef.current.slice(-21), normalized];
    levelsRef.current = next;
    setLevels(next);

    if (elapsedMs >= maxDurationMs && !stoppingRef.current) {
      void stopAndCapture();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRecording, elapsedMs, recState.metering, maxDurationMs]);

  const stopAndCapture = async (): Promise<VoiceRecordResult | null> => {
    if (stoppingRef.current || !isRecordingRef.current) return null;
    stoppingRef.current = true;

    const capturedMs = Math.max(
      1000,
      startedAtRef.current ? Date.now() - startedAtRef.current : elapsedMs
    );
    const capturedWave =
      levelsRef.current.length >= 4
        ? levelsRef.current.slice(-22)
        : [0.3, 0.55, 0.4, 0.72, 0.5, 0.78, 0.44, 0.35];

    // Immediately transition UI out of recording state so controls feel instantaneous
    clearTimer();
    startedAtRef.current = null;
    levelsRef.current = [];
    setLevels([]);
    setElapsedMs(0);
    setRecordingFlag(false);
    setBusy(false);

    try {
      await recorder.stop();
      let uri: string | null = recorder.uri ?? null;
      if (!uri && typeof (recorder as any).getStatus === 'function') {
        try {
          const st = (recorder as any).getStatus();
          if (st?.url) uri = st.url;
        } catch {
          // Ignore
        }
      }
      if (!uri) {
        setError('Could not save audio. Please try again.');
        return null;
      }
      const result: VoiceRecordResult = {
        uri,
        durationMs: capturedMs,
        waveform: capturedWave,
      };
      onRecorded(result);
      return result;
    } catch {
      setError('Could not save audio. Please try again.');
      return null;
    } finally {
      stoppingRef.current = false;
    }
  };

  useImperativeHandle(ref, () => ({
    stopAndCapture,
    isRecording: () => isRecordingRef.current,
  }));

  const cancelRecording = async () => {
    clearTimer();
    startedAtRef.current = null;
    levelsRef.current = [];
    setLevels([]);
    setElapsedMs(0);
    setError(null);
    setRecordingFlag(false);
    try {
      await recorder.stop();
    } catch {
      // Ignore if already stopped
    }
  };

  const startRecording = async () => {
    if (busy || isRecordingRef.current) return;
    setError(null);
    setBusy(true);
    const ok = await requestMicPermission();
    if (!ok) {
      setBusy(false);
      setError('Allow microphone access to record a voice note.');
      return;
    }
    try {
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
      startedAtRef.current = Date.now();
      levelsRef.current = [0.28, 0.42, 0.35];
      setLevels(levelsRef.current);
      setElapsedMs(0);
      setRecordingFlag(true);
      clearTimer();
      timerRef.current = setInterval(() => {
        if (startedAtRef.current) {
          setElapsedMs(Date.now() - startedAtRef.current);
        }
      }, 200);
    } catch {
      setRecordingFlag(false);
      clearTimer();
      setError(
        Platform.OS === 'web'
          ? 'Microphone recording isn’t available in this browser.'
          : 'Could not start recording. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  if (isRecording) {
    return (
      <View
        style={[
          styles.recorderActive,
          {
            backgroundColor: theme.errorSoft,
            borderColor: theme.mode === 'dark' ? 'rgba(231, 139, 132, 0.35)' : '#E5BFC0',
          },
        ]}
      >
        <Pressable
          onPress={cancelRecording}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Discard recording"
          style={[
            styles.discardCircle,
            theme.mode === 'dark' && { backgroundColor: 'rgba(250, 246, 241, 0.14)' },
          ]}
        >
          <Ionicons name="trash-outline" size={16} color={theme.textSecondary} />
        </Pressable>

        <View style={{ flex: 1, gap: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={[styles.liveDot, { backgroundColor: theme.error }]} />
            <Text style={[typography.micro, { color: theme.text }]}>
              {formatDurationMs(elapsedMs)}
            </Text>
          </View>
          <WaveformBars
            levels={levels}
            progress={1}
            color={theme.error}
            inactiveColor={theme.mode === 'dark' ? 'rgba(231, 139, 132, 0.35)' : '#DEC0BE'}
          />
        </View>

        <Pressable
          onPress={() => void stopAndCapture()}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Finish recording"
          style={({ pressed }) => [styles.doneCircle, { opacity: pressed ? 0.82 : 1 }]}
        >
          <Ionicons name="checkmark" size={18} color="#FAF6F1" />
        </Pressable>
      </View>
    );
  }

  return (
    <Pressable
      onPress={startRecording}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.recorderIdle,
        {
          backgroundColor: theme.surfaceMuted,
          borderColor: theme.border,
          opacity: pressed || busy ? 0.82 : 1,
        },
      ]}
    >
      <View style={[styles.micCircle, { backgroundColor: theme.primary }]}>
        <Ionicons name="mic-outline" size={18} color={theme.primaryText} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[typography.captionStrong, { color: theme.text }]}>{label}</Text>
        <Text style={[typography.micro, { color: theme.textMuted }]}>Optional · Up to 30s</Text>
      </View>
      {error ? <Text style={[typography.micro, { color: theme.error }]}>{error}</Text> : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  playerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  playBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 20,
  },
  recorderIdle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  micCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recorderActive: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  discardCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#B5423E',
  },
  doneCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#242120',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
