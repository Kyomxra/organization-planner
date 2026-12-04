import { useCallback, useEffect, useState } from 'react';
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';

export interface VoiceRecorderState {
  status: 'idle' | 'requesting' | 'recording' | 'paused' | 'stopped' | 'error';
  durationMs: number;
  audioUri: string | null;
  permissionDenied: boolean;
  errorMessage: string | null;
}

const INITIAL_STATE: VoiceRecorderState = {
  status: 'idle',
  durationMs: 0,
  audioUri: null,
  permissionDenied: false,
  errorMessage: null,
};

export interface VoiceRecorderHandlers {
  handleStart: () => Promise<void>;
  handlePause: () => Promise<void>;
  handleResume: () => Promise<void>;
  handleStop: () => Promise<void>;
  handleCancel: () => Promise<void>;
}

export function useVoiceRecorder(): { state: VoiceRecorderState } & VoiceRecorderHandlers {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 200);
  const [state, setState] = useState<VoiceRecorderState>(INITIAL_STATE);

  useEffect(() => {
    if (state.status !== 'recording' && state.status !== 'paused') return;
    setState((prev) => (
      prev.durationMs === recorderState.durationMillis
        ? prev
        : { ...prev, durationMs: recorderState.durationMillis }
    ));
  }, [recorderState.durationMillis, state.status]);

  useEffect(() => {
    return () => {
      if (recorder.isRecording) {
        void recorder.stop().catch(() => undefined);
      }
    };
  }, [recorder]);

  const handleStart = useCallback(async () => {
    setState((prev) => ({
      ...prev,
      status: 'requesting',
      durationMs: 0,
      audioUri: null,
      permissionDenied: false,
      errorMessage: null,
    }));

    try {
      const { granted } = await AudioModule.requestRecordingPermissionsAsync();
      if (!granted) {
        setState((prev) => ({
          ...prev,
          status: 'error',
          permissionDenied: true,
          errorMessage: 'Microphone permission was denied.',
        }));
        return;
      }

      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });

      await recorder.prepareToRecordAsync();
      recorder.record();

      setState((prev) => ({
        ...prev,
        status: 'recording',
        durationMs: 0,
      }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        status: 'error',
        errorMessage:
          error instanceof Error ? error.message : 'Could not start recording.',
      }));
    }
  }, [recorder]);

  const handlePause = useCallback(async () => {
    if (!recorder.isRecording) return;
    try {
      recorder.pause();
      setState((prev) => ({ ...prev, status: 'paused' }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        status: 'error',
        errorMessage:
          error instanceof Error ? error.message : 'Could not pause recording.',
      }));
    }
  }, [recorder]);

  const handleResume = useCallback(async () => {
    try {
      recorder.record();
      setState((prev) => ({ ...prev, status: 'recording' }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        status: 'error',
        errorMessage:
          error instanceof Error ? error.message : 'Could not resume recording.',
      }));
    }
  }, [recorder]);

  const handleStop = useCallback(async () => {
    try {
      await recorder.stop();
      setState((prev) => ({
        ...prev,
        status: 'stopped',
        audioUri: recorder.uri ?? null,
        durationMs: recorderState.durationMillis || prev.durationMs,
      }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        status: 'error',
        errorMessage:
          error instanceof Error ? error.message : 'Could not stop recording.',
      }));
    }
  }, [recorder, recorderState.durationMillis]);

  const handleCancel = useCallback(async () => {
    if (recorder.isRecording) {
      await recorder.stop().catch(() => undefined);
    }
    setState(INITIAL_STATE);
  }, [recorder]);

  return { state, handleStart, handlePause, handleResume, handleStop, handleCancel };
}
