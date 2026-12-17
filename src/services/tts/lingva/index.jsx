import { fetch } from '@tauri-apps/api/http';

export async function tts(text, lang, options = {}) {
    const { config = {} } = options;

    let { requestPath = 'https://lingva.ml' } = config || {};

    if (!requestPath || requestPath.trim().length === 0) {
        requestPath = 'https://lingva.ml';
    } else {
        requestPath = requestPath.trim();
    }

    if (!requestPath.startsWith('http')) {
        requestPath = 'https://' + requestPath;
    }
    requestPath = requestPath.replace(/\/+$/, '');

    const res = await fetch(`${requestPath}/api/v1/audio/${lang}/${encodeURIComponent(text)}`);

    if (!res.ok) {
        throw new Error(`Lingva TTS request failed (${res.status})`);
    }

    const audio = res.data?.audio;
    if (Array.isArray(audio) && audio.length > 0) {
        return new Uint8Array(audio);
    }
    if (audio instanceof ArrayBuffer || audio instanceof Uint8Array || typeof audio === 'string') {
        return audio;
    }
    throw new Error('Lingva TTS returned empty or invalid audio data');
}

export * from './Config';
export * from './info';
