export type VoiceStyle = 'human' | 'robotic';

export interface SpeechChunk {
  text: string;
  rate: number;
  pitch: number;
  volume: number;
}

const FEMALE_PT_VOICE_HINTS =
  /raquel|francisca|joana|catarina|ines|inês|fernanda|heloisa|heloísa|thalita|luciana|clara|sofia|beatriz|camila|leticia|letícia|vitoria|vitória|brenda|giovanna|leila|manuela|maria|helia|hélia|female|mulher|feminino|jfb|sfs/i;

const MALE_PT_VOICE_HINTS =
  /duarte|antonio|antónio|daniel|ricardo|tiago|miguel|diogo|pedro|fabio|fábio|humberto|julio|júlio|nicolau|donato|valerio|valério|male|homem|masculino|jmn/i;

const NEURAL_VOICE_HINTS = /natural|neural|online|wavenet|studio|enhanced|premium|siri/i;

const ROBOTIC_LEGACY_HINTS = /espeak|compact|robot|festival|eloquence|pico|desktop|sapi/i;

export function isKnownFemaleVoice(voice: SpeechSynthesisVoice | null): boolean {
  if (!voice) return false;
  return FEMALE_PT_VOICE_HINTS.test(voice.name) && !MALE_PT_VOICE_HINTS.test(voice.name);
}

export function isNeuralVoice(voice: SpeechSynthesisVoice | null): boolean {
  if (!voice) return false;
  return NEURAL_VOICE_HINTS.test(voice.name) || !voice.localService;
}

export function pickSpeechVoice(
  voices: SpeechSynthesisVoice[],
  style: VoiceStyle,
  preferredVoiceName?: string
): SpeechSynthesisVoice | null {
  if (!voices || voices.length === 0) return null;

  if (preferredVoiceName) {
    const exact = voices.find((v) => v.name === preferredVoiceName);
    if (exact) return exact;
  }

  const ptVoices = voices.filter((v) => /^pt/i.test(v.lang));
  const pool = ptVoices.length > 0 ? ptVoices : voices;

  const scored = pool.map((v) => {
    let score = 0;
    const isPtPT = /^pt-PT/i.test(v.lang);
    const isPtBR = /^pt-BR/i.test(v.lang);

    if (isPtPT) score += 20;
    else if (isPtBR) score += 14;
    else if (/^pt/i.test(v.lang)) score += 6;

    if (style === 'human') {
      // Cloud/Neural female voices sound drastically more human & soft than local Desktop/eSpeak voices
      if (NEURAL_VOICE_HINTS.test(v.name)) score += 140;
      if (!v.localService) score += 80;
      if (/google/i.test(v.name)) score += 45;
      if (FEMALE_PT_VOICE_HINTS.test(v.name)) score += 65;
      if (MALE_PT_VOICE_HINTS.test(v.name)) score -= 120;
      if (ROBOTIC_LEGACY_HINTS.test(v.name)) score -= 95;
    } else {
      if (v.localService) score += 30;
      if (ROBOTIC_LEGACY_HINTS.test(v.name)) score += 45;
      if (NEURAL_VOICE_HINTS.test(v.name)) score -= 40;
    }

    return { voice: v, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.voice ?? null;
}

export function cleanSpeechText(raw: string, style: VoiceStyle): string {
  let text = String(raw || '')
    .replace(/```[\s\S]*?```/g, ' Bloco de código. ')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[#*`_~›•]/g, ' ')
    .replace(/\n\s*[-–—]\s+/g, ', ')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ', ');

  if (style === 'human') {
    text = text
      .replace(/(\d+)\s*%/g, '$1 por cento')
      .replace(/(\d+)\s*°\s*C\b/gi, '$1 graus Celsius')
      .replace(/(\d+)\s*°\b/g, '$1 graus')
      .replace(/\bkm\/h\b/gi, 'quilómetros por hora')
      .replace(/\betc\./gi, 'etcétera')
      .replace(/\bex\./gi, 'por exemplo')
      .replace(/\bp\.ex\./gi, 'por exemplo')
      .replace(/\s*&\s*/g, ' e ')
      .replace(/\s*—\s*/g, ', ')
      .replace(/\s+\/\s+/g, ' ou ')
      // Add gentle natural breathing commas before common contrastive conjunctions if missing
      .replace(/([^,;.!?])\s+\b(mas|porém|entretanto|contudo)\b/gi, '$1, $2')
      .replace(/[\u{1F300}-\u{1FAFF}]/gu, '');
  }

  return text
    .replace(/,\s*,+/g, ',')
    .replace(/\.\s*,/g, '.')
    .replace(/,\s*\./g, '.')
    .replace(/\s{2,}/g, ' ')
    .replace(/\.\s*\./g, '.')
    .trim();
}

function splitAtMaxLength(segment: string, maxLen: number): string[] {
  if (segment.length <= maxLen) return [segment];
  const parts: string[] = [];
  const clauses = segment.split(/(?<=[,;:])\s+/);
  let buffer = '';

  for (const clause of clauses) {
    if (!buffer) {
      buffer = clause;
    } else if (buffer.length + 1 + clause.length <= maxLen) {
      buffer = `${buffer} ${clause}`;
    } else {
      parts.push(buffer);
      buffer = clause;
    }
  }
  if (buffer) parts.push(buffer);
  return parts;
}

export function buildSpeechChunks(
  rawText: string,
  style: VoiceStyle,
  configuredRate: number,
  selectedVoice: SpeechSynthesisVoice | null = null
): SpeechChunk[] {
  const cleaned = cleanSpeechText(rawText, style);
  if (!cleaned) return [];

  const safeRate = Number.isFinite(configuredRate) && configuredRate > 0 ? configuredRate : 1.05;

  if (style === 'robotic') {
    const roboticRate = Math.max(0.85, Math.min(1.75, safeRate * 1.08));
    const sentences = cleaned
      .split(/(?<=[.!?])\s+/)
      .flatMap((s) => splitAtMaxLength(s.trim(), 200))
      .filter(Boolean);

    return sentences.map((sentence) => ({
      text: sentence,
      rate: roboticRate,
      pitch: 0.68,
      volume: 1,
    }));
  }

  // Human soft feminine mode:
  // 1. Keep pitch very close to 1.0 on neural voices (pitch shifting causes metallic DSP artifacts!)
  // 2. Use a gentler, calmer conversational speed (~0.92x of base rate) and softer volume (0.92)
  // 3. Keep phrases cohesive (up to 340 chars) so the engine generates continuous prosody across sentences
  const softRate = Math.max(0.82, Math.min(1.16, safeRate * 0.91));
  const neural = isNeuralVoice(selectedVoice);
  const female = isKnownFemaleVoice(selectedVoice);

  // On neural/female voices, 1.0 avoids metallic pitch-shifter distortion completely.
  // On generic local voices without female timbre, use only a tiny +0.04 lift (never >1.05).
  const naturalPitch = neural || female ? 1.0 : 1.04;

  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .flatMap((s) => splitAtMaxLength(s.trim(), 320))
    .filter(Boolean);

  const grouped: string[] = [];
  for (const sentence of sentences) {
    const last = grouped[grouped.length - 1];
    if (last && last.length + 1 + sentence.length <= 340) {
      grouped[grouped.length - 1] = `${last} ${sentence}`;
    } else {
      grouped.push(sentence);
    }
  }

  return grouped.map((phrase) => {
    const trimmed = phrase.trim();
    const lastChar = trimmed.slice(-1);

    // Keep pitch clean on neural voices; only nudge tiny punctuation rate for gentle softness
    let rate = softRate;
    let pitch = naturalPitch;

    if (lastChar === '?') {
      rate = Math.max(0.82, softRate * 0.98);
      pitch = neural ? 1.01 : 1.05;
    } else if (lastChar === '!') {
      rate = Math.min(1.18, softRate * 1.01);
      pitch = neural ? 1.01 : 1.04;
    }

    return {
      text: trimmed,
      rate,
      pitch,
      volume: 0.92,
    };
  });
}
