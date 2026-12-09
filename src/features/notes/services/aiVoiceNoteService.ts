import {
  FileSystemSessionType,
  FileSystemUploadType,
  uploadAsync,
} from 'expo-file-system/legacy';
import { Platform } from 'react-native';

// AI Voice Note service — Speech-to-Text + Summarization.
//
// Speech-to-text uses AssemblyAI's pre-recorded API:
// upload the recording, submit a transcript job, then poll until it completes.
//
//   EXPO_PUBLIC_STT_API_KEY=your-assemblyai-key
//   EXPO_PUBLIC_STT_API_URL=https://api.assemblyai.com
//   EXPO_PUBLIC_STT_MODEL=assemblyai-stt-3-7
//
// Summarization uses xAI Grok's OpenAI-compatible chat endpoint:
//
//   EXPO_PUBLIC_LLM_API_KEY=your-xai-key
//   EXPO_PUBLIC_LLM_API_URL=https://api.x.ai/v1/chat/completions
//   EXPO_PUBLIC_LLM_MODEL=grok-4.7
//
// To use a Supabase Edge Function proxy instead of calling the providers directly
// from the client, replace the fetch calls in transcribeAudio and
// summarizeTranscript with supabase.functions.invoke(...) calls. The UI does
// not need to change.

export class AiNotConfiguredError extends Error {
  constructor() {
    super(
      'AI processing is not configured. Add your API keys to .env.local and restart the bundler.',
    );
    this.name = 'AiNotConfiguredError';
  }
}

export interface VoiceNoteSummary {
  title: string;
  summary: string;
  importantPoints: string[];
  decisions: string[];
  actionItems: string[];
}

const DEFAULT_STT_BASE_URL = 'https://api.assemblyai.com';
const DEFAULT_STT_MODEL = 'assemblyai-stt-3-7';
const DEFAULT_LLM_API_URL = 'https://api.x.ai/v1/chat/completions';
const DEFAULT_LLM_MODEL = 'grok-4.7';
const TRANSCRIPT_POLL_INTERVAL_MS = 3000;
const TRANSCRIPT_MAX_POLLS = 100;

type AiConfig = { apiKey: string; apiUrl: string; model: string };
type SttConfig = { apiKey: string; baseUrl: string; model: string };

function getSttConfig(): SttConfig {
  const apiKey = process.env.EXPO_PUBLIC_STT_API_KEY?.trim();
  if (!apiKey) throw new AiNotConfiguredError();

  const configuredUrl = process.env.EXPO_PUBLIC_STT_API_URL?.trim();
  const baseUrl = (configuredUrl || DEFAULT_STT_BASE_URL)
    .replace(/\/$/, '')
    .replace(/\/v2\/(?:upload|transcript)$/, '');
  const model = process.env.EXPO_PUBLIC_STT_MODEL?.trim() || DEFAULT_STT_MODEL;
  return { apiKey, baseUrl, model };
}

function speechModelsFor(model: string): string[] {
  // STT-3.7 covers 32 languages. With language detection on, AssemblyAI
  // stays on that model unless Universal-2 is listed as the fallback.
  if (model === 'universal-2') return [model];
  return [model, 'universal-2'];
}

function getLlmConfig(): AiConfig {
  const apiKey = process.env.EXPO_PUBLIC_LLM_API_KEY?.trim();
  if (!apiKey) throw new AiNotConfiguredError();
  const apiUrl = process.env.EXPO_PUBLIC_LLM_API_URL?.trim() || DEFAULT_LLM_API_URL;
  const model = process.env.EXPO_PUBLIC_LLM_MODEL?.trim() || DEFAULT_LLM_MODEL;
  return { apiKey, apiUrl, model };
}

// ─── Speech-to-Text ──────────────────────────────────────────────────────────

function assemblyHeaders(apiKey: string): Record<string, string> {
  return { authorization: apiKey };
}

async function readJson(response: Response): Promise<unknown> {
  const body = await response.text();
  if (!response.ok) {
    throw new Error(`Transcription failed (${response.status}): ${body || 'Empty response'}`);
  }
  if (!body) return null;
  try {
    return JSON.parse(body) as unknown;
  } catch {
    throw new Error('Transcription failed: AssemblyAI returned a response that was not JSON.');
  }
}

function readUploadUrl(value: unknown): string {
  if (typeof value !== 'object' || value === null) {
    throw new Error('Transcription failed: AssemblyAI did not return an upload URL.');
  }
  const uploadUrl = (value as { upload_url?: unknown }).upload_url;
  if (typeof uploadUrl !== 'string' || !uploadUrl) {
    throw new Error('Transcription failed: AssemblyAI did not return an upload URL.');
  }
  return uploadUrl;
}

function readTranscriptJob(value: unknown): { id: string } {
  if (typeof value !== 'object' || value === null) {
    throw new Error('Transcription failed: AssemblyAI did not return a transcript id.');
  }
  const id = (value as { id?: unknown }).id;
  if (typeof id !== 'string' || !id) {
    throw new Error('Transcription failed: AssemblyAI did not return a transcript id.');
  }
  return { id };
}

function readTranscriptResult(value: unknown): { status: string; text: string; error: string | null } {
  if (typeof value !== 'object' || value === null) {
    throw new Error('Transcription failed: unexpected AssemblyAI status response.');
  }
  const result = value as { status?: unknown; text?: unknown; error?: unknown };
  return {
    status: typeof result.status === 'string' ? result.status : '',
    text: typeof result.text === 'string' ? result.text : '',
    error: typeof result.error === 'string' ? result.error : null,
  };
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function uploadRecording(
  audioUri: string,
  url: string,
  apiKey: string,
): Promise<{ status: number; body: string }> {
  if (Platform.OS !== 'web') {
    try {
      return await uploadAsync(url, audioUri, {
        httpMethod: 'POST',
        uploadType: FileSystemUploadType.BINARY_CONTENT,
        sessionType: FileSystemSessionType.FOREGROUND,
        headers: { authorization: apiKey },
      });
    } catch (error) {
      const unavailable = error instanceof Error && error.message.includes('is not available');
      if (!unavailable) throw error;
    }
  }

  const fileResponse = await fetch(audioUri);
  const blob = await fileResponse.blob();
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      authorization: apiKey,
      'content-type': blob.type || 'audio/mp4',
    },
    body: blob,
  });
  return { status: response.status, body: await response.text() };
}

/**
 * Uploads a recording to AssemblyAI, waits for the transcript job, and returns
 * the plain-text transcript.
 *
 * @param audioUri  File URI returned by expo-audio (e.g. "file:///tmp/recording.m4a")
 * @throws AiNotConfiguredError when the AssemblyAI key is not set
 * @throws Error on network or API errors
 */
export async function transcribeAudio(audioUri: string): Promise<string> {
  const { apiKey, baseUrl, model } = getSttConfig();
  const headers = assemblyHeaders(apiKey);

  const upload = await uploadRecording(audioUri, `${baseUrl}/v2/upload`, apiKey);
  if (upload.status < 200 || upload.status >= 300) {
    throw new Error(`Transcription failed (${upload.status}): ${upload.body || 'Upload failed'}`);
  }

  let uploaded: unknown;
  try {
    uploaded = JSON.parse(upload.body) as unknown;
  } catch {
    throw new Error('Transcription failed: AssemblyAI did not accept the recording.');
  }

  const submitted = await fetch(`${baseUrl}/v2/transcript`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({
      audio_url: readUploadUrl(uploaded),
      speech_models: speechModelsFor(model),
      language_detection: true,
    }),
  });
  const job = readTranscriptJob(await readJson(submitted));

  for (let attempt = 0; attempt < TRANSCRIPT_MAX_POLLS; attempt += 1) {
    await wait(TRANSCRIPT_POLL_INTERVAL_MS);
    const poll = await fetch(`${baseUrl}/v2/transcript/${job.id}`, { headers });
    const result = readTranscriptResult(await readJson(poll));
    if (result.status === 'completed') return result.text.trim();
    if (result.status === 'error') {
      throw new Error(result.error ?? 'AssemblyAI could not transcribe this recording.');
    }
  }

  throw new Error('Transcription timed out. Try a shorter recording.');
}

// ─── Summarization ───────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `You are an expert meeting notes assistant. \
Your job is to analyze a conversation transcript and extract structured information.

Return ONLY a valid JSON object — no markdown fences, no commentary — with these exact keys:
  title          (string)   A short, clear title for the note, one sentence max.
  summary        (string)   A concise paragraph overview of what was discussed.
  importantPoints (string[]) Key facts, ideas, or highlights discussed.
  decisions      (string[]) Conclusions or decisions that were reached.
  actionItems    (string[]) Tasks or follow-up activities mentioned.

Rules:
- Do NOT invent information not present in the transcript.
- If a category has no content, return an empty array.
- Keep each item in the arrays as a single, complete sentence.`;

function buildUserPrompt(transcript: string): string {
  return `Transcript:\n"""\n${transcript}\n"""\n\nReturn the structured JSON now.`;
}

type ChatCompletionResponse = {
  choices: Array<{
    message: {
      content: string;
    };
  }>;
};

function isChatCompletionResponse(value: unknown): value is ChatCompletionResponse {
  if (typeof value !== 'object' || value === null) return false;
  const obj = value as Record<string, unknown>;
  if (!Array.isArray(obj.choices) || obj.choices.length === 0) return false;
  const choice = obj.choices[0];
  if (typeof choice !== 'object' || choice === null) return false;
  const choiceObj = choice as Record<string, unknown>;
  if (typeof choiceObj.message !== 'object' || choiceObj.message === null) return false;
  const msg = choiceObj.message as Record<string, unknown>;
  return typeof msg.content === 'string';
}

function parseSummaryContent(rawContent: string): VoiceNoteSummary {
  let parsed: unknown;
  try {
    // Some models wrap the JSON in markdown fences — strip them defensively.
    const cleaned = rawContent.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error('Could not parse AI summary response as JSON. Try again.');
  }

  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('Unexpected AI summary format. Try again.');
  }

  const obj = parsed as Record<string, unknown>;
  const stringArray = (val: unknown): string[] =>
    Array.isArray(val) ? val.filter((x): x is string => typeof x === 'string') : [];

  return {
    title: typeof obj.title === 'string' && obj.title.trim()
      ? obj.title.trim()
      : 'Voice Note',
    summary: typeof obj.summary === 'string' ? obj.summary.trim() : '',
    importantPoints: stringArray(obj.importantPoints),
    decisions: stringArray(obj.decisions),
    actionItems: stringArray(obj.actionItems),
  };
}

/**
 * Sends the transcript to the configured LLM and returns a structured summary.
 *
 * @param transcript  Plain-text transcript from transcribeAudio
 * @throws AiNotConfiguredError when env vars are not set
 * @throws Error on network or API errors
 */
export async function summarizeTranscript(transcript: string): Promise<VoiceNoteSummary> {
  const { apiKey, apiUrl, model } = getLlmConfig();

  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildUserPrompt(transcript) },
      ],
      response_format: { type: 'json_object' },
      // Grok 4.7 reasons by default. Low effort keeps a note summary fast.
      ...(apiUrl.includes('api.x.ai')
        ? { reasoning_effort: 'low', max_tokens: 2048 }
        : { temperature: 0.3, max_tokens: 1024 }),
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => `HTTP ${response.status}`);
    throw new Error(`Summarization failed (${response.status}): ${body}`);
  }

  const json: unknown = await response.json();
  if (!isChatCompletionResponse(json)) {
    throw new Error('Unexpected response format from LLM. Try again.');
  }

  const content = json.choices[0].message.content;
  return parseSummaryContent(content);
}
