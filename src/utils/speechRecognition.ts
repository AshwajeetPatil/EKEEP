// src/utils/speechRecognition.ts
import { requireOptionalNativeModule } from 'expo';
import type {
  ExpoSpeechRecognitionErrorEvent,
  ExpoSpeechRecognitionOptions,
  ExpoSpeechRecognitionResultEvent,
} from 'expo-speech-recognition';

type SpeechModuleType = typeof import('expo-speech-recognition').ExpoSpeechRecognitionModule;

let cachedModule: SpeechModuleType | null | undefined;

export function getSpeechRecognitionModule(): SpeechModuleType | null {
  if (cachedModule !== undefined) return cachedModule ?? null;

  // Check silently via requireOptionalNativeModule so Expo Go never throws or logs a Metro error.
  const optionalNative = requireOptionalNativeModule('ExpoSpeechRecognition');
  if (!optionalNative) {
    cachedModule = null;
    return null;
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const pkg = require('expo-speech-recognition');
    cachedModule = pkg?.ExpoSpeechRecognitionModule ?? null;
  } catch {
    cachedModule = null;
  }
  return cachedModule ?? null;
}

export type {
  ExpoSpeechRecognitionErrorEvent,
  ExpoSpeechRecognitionOptions,
  ExpoSpeechRecognitionResultEvent,
};
