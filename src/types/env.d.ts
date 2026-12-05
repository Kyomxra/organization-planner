declare const process: {
  env: {
    EXPO_PUBLIC_SUPABASE_URL?: string;
    EXPO_PUBLIC_SUPABASE_ANON_KEY?: string;

    // AI Voice Notes — Speech-to-Text (AssemblyAI)
    // Set EXPO_PUBLIC_STT_API_KEY to enable voice note transcription.
    EXPO_PUBLIC_STT_API_KEY?: string;
    // AssemblyAI API origin. Defaults to https://api.assemblyai.com.
    EXPO_PUBLIC_STT_API_URL?: string;
    // AssemblyAI speech model (e.g. "assemblyai-stt-3-7", "universal-2")
    EXPO_PUBLIC_STT_MODEL?: string;

    // AI Voice Notes — Summarization (xAI Grok)
    // Set EXPO_PUBLIC_LLM_API_KEY to enable AI summarization.
    EXPO_PUBLIC_LLM_API_KEY?: string;
    // xAI chat completions endpoint. Defaults to https://api.x.ai/v1/chat/completions.
    EXPO_PUBLIC_LLM_API_URL?: string;
    // Grok model name sent in the request (e.g. "grok-4.7")
    EXPO_PUBLIC_LLM_MODEL?: string;
  };
};
