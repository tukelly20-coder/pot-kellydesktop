import { fetch, ResponseType } from '@tauri-apps/api/http';

export async function tts(text, lang, options = {}) {
    const { config = {} } = options;
    const trimmed = (text || '').trim();
    if (!trimmed) {
        throw new Error('Text is empty');
    }

    const voiceType = String(config?.voiceType ?? '2');
    const params =
        lang === 'eng'
            ? `audio=${encodeURIComponent(trimmed)}&type=${encodeURIComponent(voiceType)}`
            : `audio=${encodeURIComponent(trimmed)}&le=${encodeURIComponent(lang)}`;

    const res = await fetch(`https://dict.youdao.com/dictvoice?${params}`, {
        method: 'GET',
        responseType: ResponseType.Binary,
        headers: {
            'User-Agent': 'Mozilla/5.0',
        },
    });

    if (!res.ok) {
        throw new Error(`Youdao TTS request failed (${res.status})`);
    }

    if (Array.isArray(res.data) && res.data.length > 0) {
        return new Uint8Array(res.data);
    }
    if (res.data instanceof Uint8Array || res.data instanceof ArrayBuffer) {
        return res.data;
    }
    throw new Error('Youdao TTS returned empty audio');
}

export * from './Config';
export * from './info';
