import { useCallback, useEffect, useRef, useState } from 'react';
import { Audio } from 'expo-av';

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
  const [state, setState] = useState<VoiceRecorderState>(INITIAL_STATE);
  const recordingRef = useRef<Audio.Recording | null>(null);

  // Cleanup on unmount — stop any active recording so resources are freed.
  useEffect(() => {
    return () => {
      const rec = recordingRef.current;
      if (rec) {
        recordingRef.current = null;
        rec.stopAndUnloadAsync().catch(() => undefined);
      }
    };
  }, []);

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
      const { granted } = await Audio.requestPermissionsAsync();
      if (!granted) {
        setState((prev) => ({
          ...prev,
          status: 'error',
          permissionDenied: true,
          errorMessage: 'Microphone permission was denied.',
        }));
        return;
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY,
        (status) => {
          if (status.isRecording) {
            setState((prev) => ({
              ...prev,
              durationMs: status.durationMillis ?? prev.durationMs,
            }));
          }
        },
        200,
      );

      recordingRef.current = recording;
      setState((prev) => ({
        ...prev,
        status: 'recording',
        durationMs: prev.durationMs,
      }));
    } catch (error) {
      recordingRef.current = null;
      setState((prev) => ({
        ...prev,
        status: 'error',
        errorMessage:
          error instanceof Error ? error.message : 'Could not start recording.',
      }));
    }
  }, []);

  const handlePause = useCallback(async () => {
    const rec = recordingRef.current;
    if (!rec) return;
    try {
      await rec.pauseAsync();
      setState((prev) => ({ ...prev, status: 'paused' }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        status: 'error',
        errorMessage:
          error instanceof Error ? error.message : 'Could not pause recording.',
      }));
    }
  }, []);

  const handleResume = useCallback(async () => {
    const rec = recordingRef.current;
    if (!rec) return;
    try {
      await rec.startAsync();
      setState((prev) => ({ ...prev, status: 'recording' }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        status: 'error',
        errorMessage:
          error instanceof Error ? error.message : 'Could not resume recording.',
      }));
    }
  }, []);

  const handleStop = useCallback(async () => {
    const rec = recordingRef.current;
    if (!rec) {
      setState((prev) => ({
        ...prev,
        status: 'error',
        errorMessage: 'No active recording to stop.',
      }));
      return;
    }
    recordingRef.current = null;
    try {
      await rec.stopAndUnloadAsync();
      const uri = rec.getURI();
      setState((prev) => ({
        ...prev,
        status: 'stopped',
        audioUri: uri ?? null,
      }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        status: 'error',
        errorMessage:
          error instanceof Error ? error.message : 'Could not stop recording.',
      }));
    }
  }, []);

  const handleCancel = useCallback(async () => {
    const rec = recordingRef.current;
    recordingRef.current = null;
    if (rec) {
      await rec.stopAndUnloadAsync().catch(() => undefined);
    }
    setState(INITIAL_STATE);
  }, []);

  return { state, handleStart, handlePause, handleResume, handleStop, handleCancel };
}
