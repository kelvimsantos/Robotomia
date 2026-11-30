// server/ai/transcription.js — Speech-to-text via Groq Whisper
const GROQ_TRANSCRIBE_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
const DEFAULT_MODEL = 'whisper-large-v3-turbo';

const EXTENSION_BY_MIME = {
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'mp4',
  'audio/m4a': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/flac': 'flac'
};

function fileNameFor(mimeType) {
  const base = String(mimeType || '').split(';')[0].trim().toLowerCase();
  return `audio.${EXTENSION_BY_MIME[base] || 'webm'}`;
}

/**
 * Transcreve um buffer de áudio usando o modelo Whisper da Groq.
 * @param {Buffer} buffer Áudio bruto
 * @param {string} mimeType MIME do áudio (ex.: "audio/webm;codecs=opus")
 * @param {object} [options] { language, model }
 * @returns {Promise<{ text: string, language?: string, duration?: number }>}
 */
export async function transcribeAudio(buffer, mimeType, options = {}) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error('GROQ_API_KEY não configurada. Adicione a chave no arquivo .env para habilitar a transcrição.');
  }
  if (!buffer || !buffer.length) {
    throw new Error('Áudio vazio.');
  }

  const form = new FormData();
  const blob = new Blob([buffer], { type: mimeType || 'audio/webm' });
  form.append('file', blob, fileNameFor(mimeType));
  form.append('model', options.model || process.env.GROQ_TRANSCRIBE_MODEL || DEFAULT_MODEL);
  form.append('language', options.language || process.env.GROQ_TRANSCRIBE_LANGUAGE || 'pt');
  form.append('response_format', 'json');
  form.append('temperature', '0');

  const response = await fetch(GROQ_TRANSCRIBE_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form
  });

  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const err = await response.json();
      detail = err?.error?.message || detail;
    } catch {
      // corpo não-JSON: mantém o status
    }
    throw new Error(`Falha na transcrição: ${detail}`);
  }

  const data = await response.json();
  return {
    text: String(data.text || '').trim(),
    language: data.language,
    duration: data.duration
  };
}
