import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { useAppTheme } from '../../../theme/ThemeContext';
import type { ThemeColors } from '../../../theme/ThemeContext';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import {
  AiNotConfiguredError,
  summarizeTranscript,
  transcribeAudio,
  type VoiceNoteSummary,
} from '../services/aiVoiceNoteService';

interface VoiceNoteScreenProps {
  organizationId: string;
  organizationName: string;
  role?: 'executive' | 'coordinator' | 'member';
  divisionId?: string | null;
  divisionName?: string;
  onBack: () => void;
  onNoteGenerated: (summary: VoiceNoteSummary, transcript: string) => void;
}

type ProcessPhase = 'idle' | 'preparing' | 'transcribing' | 'summarizing' | 'unconfigured' | 'failed';

const BAR_COUNT = 20;

function formatDuration(durationMs: number): string {
  const totalSeconds = Math.floor(durationMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function Waveform({ active, color }: { active: boolean; color: string }) {
  const [heights, setHeights] = useState<number[]>(() => Array(BAR_COUNT).fill(10));
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const listener = progress.addListener(({ value }) => {
      setHeights(
        Array.from({ length: BAR_COUNT }, (_, index) => {
          const wave = Math.abs(Math.sin((value + index / BAR_COUNT) * Math.PI * 2));
          return 8 + wave * 56;
        }),
      );
    });

    let loop: Animated.CompositeAnimation | null = null;
    if (active) {
      progress.setValue(0);
      loop = Animated.loop(
        Animated.timing(progress, {
          toValue: 1,
          duration: 900,
          useNativeDriver: false,
        }),
      );
      loop.start();
    } else {
      progress.stopAnimation();
    }

    return () => {
      loop?.stop();
      progress.removeListener(listener);
    };
  }, [active, progress]);

  return (
    <Svg width={240} height={80} viewBox="0 0 240 80">
      {heights.map((height, index) => (
        <Rect
          key={index}
          x={index * 12}
          y={(80 - height) / 2}
          width={6}
          height={height}
          rx={3}
          fill={color}
        />
      ))}
    </Svg>
  );
}

export function VoiceNoteScreen({
  onBack,
  onNoteGenerated,
}: VoiceNoteScreenProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { state, handleStart, handlePause, handleResume, handleStop, handleCancel } = useVoiceRecorder();
  const [processPhase, setProcessPhase] = useState<ProcessPhase>('idle');
  const [processError, setProcessError] = useState<string | null>(null);
  const processedUri = useRef<string | null>(null);
  const leaveRef = useRef(false);
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (state.status !== 'recording') {
      pulse.setValue(1);
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.35, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, state.status]);

  const runPipeline = async (audioUri: string) => {
    setProcessError(null);
    setProcessPhase('transcribing');
    try {
      const transcript = await transcribeAudio(audioUri);
      if (leaveRef.current) return;
      if (!transcript.trim()) {
        throw new Error('No speech was detected in the recording. Try again.');
      }
      setProcessPhase('summarizing');
      const summary = await summarizeTranscript(transcript);
      if (leaveRef.current) return;
      onNoteGenerated(summary, transcript);
    } catch (error) {
      if (leaveRef.current) return;
      if (error instanceof AiNotConfiguredError) {
        setProcessPhase('unconfigured');
        return;
      }
      setProcessPhase('failed');
      setProcessError(error instanceof Error ? error.message : 'Could not process this recording.');
    }
  };

  useEffect(() => {
    if (leaveRef.current) return;
    if (state.status === 'error' && processPhase === 'preparing') {
      setProcessPhase('idle');
      return;
    }
    if (state.status !== 'stopped' || !state.audioUri) return;
    if (processedUri.current === state.audioUri) return;
    processedUri.current = state.audioUri;
    void runPipeline(state.audioUri);
  }, [processPhase, state.audioUri, state.status]);

  const handleLeave = async () => {
    leaveRef.current = true;
    await handleCancel();
    onBack();
  };

  const handleStopPress = async () => {
    setProcessPhase('preparing');
    await handleStop();
  };

  const handleRetry = () => {
    if (processPhase === 'failed' && state.audioUri) {
      processedUri.current = state.audioUri;
      void runPipeline(state.audioUri);
      return;
    }
    setProcessPhase('idle');
    setProcessError(null);
    void handleStart();
  };

  const isProcessing = processPhase === 'preparing'
    || processPhase === 'transcribing'
    || processPhase === 'summarizing';

  const processingLabel = processPhase === 'transcribing'
    ? 'Transcribing audio…'
    : processPhase === 'summarizing'
      ? 'Generating summary…'
      : 'Processing…';

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => { void handleLeave(); }} style={styles.backBtn} hitSlop={10}>
          <Svg width={20} height={20} viewBox="0 0 24 24">
            <Path
              d="M15 18L9 12L15 6"
              fill="none"
              stroke={colors.text}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>AI Voice Note</Text>
        <View style={styles.headerSpacer} />
      </View>

      {processPhase === 'unconfigured' ? (
        <View style={styles.center}>
          <View style={styles.banner}>
            <Text style={styles.bannerTitle}>AI not configured</Text>
            <Text style={styles.bannerBody}>
              AI processing is not configured. Contact your administrator to add the API key.
            </Text>
          </View>
          <TouchableOpacity style={styles.primaryBtn} onPress={() => { void handleLeave(); }}>
            <Text style={styles.primaryBtnText}>Back</Text>
          </TouchableOpacity>
        </View>
      ) : isProcessing ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.statusLabel}>{processingLabel}</Text>
        </View>
      ) : state.permissionDenied ? (
        <View style={styles.center}>
          <View style={styles.noticeCard}>
            <Text style={styles.noticeTitle}>Microphone access is off</Text>
            <Text style={styles.noticeBody}>
              Voice notes need the microphone. Open Settings, allow microphone access for this app, then return and try again.
            </Text>
            <TouchableOpacity style={styles.primaryBtn} onPress={() => { void Linking.openSettings(); }}>
              <Text style={styles.primaryBtnText}>Open Settings</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity onPress={() => { void handleLeave(); }} style={styles.textBtn}>
            <Text style={styles.textBtnLabel}>Cancel</Text>
          </TouchableOpacity>
        </View>
      ) : state.status === 'error' || processPhase === 'failed' ? (
        <View style={styles.center}>
          <Text style={styles.errorTitle}>Could not finish this voice note</Text>
          <Text style={styles.errorBody}>
            {processError ?? state.errorMessage ?? 'Something went wrong. Try again.'}
          </Text>
          <TouchableOpacity style={styles.primaryBtn} onPress={handleRetry}>
            <Text style={styles.primaryBtnText}>Retry</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => { void handleLeave(); }} style={styles.textBtn}>
            <Text style={styles.textBtnLabel}>Cancel</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.stage}>
          {state.status === 'requesting' ? (
            <View style={styles.centerBlock}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.statusLabel}>Requesting permission…</Text>
            </View>
          ) : state.status === 'idle' ? (
            <View style={styles.centerBlock}>
              <TouchableOpacity
                style={styles.micButton}
                onPress={() => { void handleStart(); }}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Start recording"
              >
                <Svg width={36} height={36} viewBox="0 0 24 24">
                  <Rect x="9" y="3" width="6" height="11" rx="3" fill="none" stroke={colors.surface} strokeWidth={1.8} />
                  <Path d="M6 11a6 6 0 0 0 12 0" fill="none" stroke={colors.surface} strokeWidth={1.8} strokeLinecap="round" />
                  <Path d="M12 17v4M9 21h6" stroke={colors.surface} strokeWidth={1.8} strokeLinecap="round" />
                </Svg>
              </TouchableOpacity>
              <Text style={styles.instruction}>Tap to start recording</Text>
            </View>
          ) : (
            <View style={styles.centerBlock}>
              <Waveform active={state.status === 'recording'} color={colors.primary} />
              <View style={styles.timerRow}>
                <Animated.View style={[styles.recordDot, { opacity: state.status === 'recording' ? pulse : 0.45 }]} />
                <Text style={styles.timer}>
                  {state.status === 'paused' ? 'Paused' : formatDuration(state.durationMs)}
                </Text>
                {state.status === 'paused' ? (
                  <Text style={styles.timerSub}>{formatDuration(state.durationMs)}</Text>
                ) : null}
              </View>
            </View>
          )}

          {(state.status === 'recording' || state.status === 'paused') && (
            <View style={styles.controls}>
              {state.status === 'recording' ? (
                <TouchableOpacity style={styles.secondaryBtn} onPress={() => { void handlePause(); }}>
                  <Text style={styles.secondaryBtnText}>Pause</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity style={styles.secondaryBtn} onPress={() => { void handleResume(); }}>
                  <Text style={styles.secondaryBtnText}>Resume</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={styles.stopBtn} onPress={() => { void handleStopPress(); }}>
                <Text style={styles.stopBtnText}>Stop</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => { void handleLeave(); }} style={styles.textBtn}>
                <Text style={styles.textBtnLabel}>Cancel</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1.2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text,
  },
  headerSpacer: {
    width: 36,
  },
  stage: {
    flex: 1,
    justifyContent: 'space-between',
    paddingBottom: 36,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 16,
  },
  centerBlock: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
  },
  micButton: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  instruction: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  statusLabel: {
    marginTop: 14,
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  timerRow: {
    alignItems: 'center',
    gap: 6,
  },
  recordDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.danger,
  },
  timer: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: 1,
  },
  timerSub: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.muted,
  },
  controls: {
    paddingHorizontal: 24,
    gap: 12,
  },
  secondaryBtn: {
    height: 48,
    borderRadius: 16,
    borderWidth: 1.2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
  },
  stopBtn: {
    height: 48,
    borderRadius: 16,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.surface,
  },
  primaryBtn: {
    minWidth: 180,
    height: 48,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.surface,
  },
  textBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  textBtnLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.muted,
  },
  banner: {
    width: '100%',
    backgroundColor: colors.warningSoft,
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.warningLight,
  },
  bannerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.warningText,
    marginBottom: 6,
  },
  bannerBody: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.warningText,
    fontWeight: '600',
  },
  noticeCard: {
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    gap: 12,
  },
  noticeTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text,
  },
  noticeBody: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.muted,
  },
  errorTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text,
    textAlign: 'center',
  },
  errorBody: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.muted,
    textAlign: 'center',
  },
});
