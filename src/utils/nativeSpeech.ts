import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { buildSpeechChunks } from './speechUtils';

let token = 0;

export const isNativeSpeech = () => Capacitor.isNativePlatform();

async function speakChunk(text: string, lang: string, rate: number, pitch: number, volume: number) {
  await TextToSpeech.speak({ text, lang, rate, pitch, volume, category: 'playback' as any });
}

export async function speakNative(rawText: string, rate = 1.0): Promise<void> {
  const myToken = ++token;
  const chunks = buildSpeechChunks(rawText, 'human', rate, null);
  let lang = 'pt-PT';
  for (const chunk of chunks) {
    if (myToken !== token) return;
    try {
      await speakChunk(chunk.text, lang, chunk.rate, chunk.pitch, chunk.volume);
    } catch {
      if (myToken !== token) return;
      lang = 'pt-BR';
      await speakChunk(chunk.text, lang, chunk.rate, chunk.pitch, chunk.volume);
    }
  }
}

export async function stopNative(): Promise<void> {
  token++;
  try {
    await TextToSpeech.stop();
  } catch {}
}
