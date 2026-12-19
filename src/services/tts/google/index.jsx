import { fetch, ResponseType } from '@tauri-apps/api/http';

export async function tts(text, lang, options = {}) {
    const { config = {} } = options;
    const trimmed = (text || '').trim();
    if (!trimmed) {
        throw new Error('Text is empty');
    }

    const customUrl = (config?.customUrl || '').trim().replace(/\/+$/, '');
    const baseUrl = customUrl
        ? customUrl.startsWith('http')
            ? customUrl
            : `https://${customUrl}`
        : 'https://translate.googleapis.com';

    const url = `${baseUrl}/translate_tts?ie=UTF-8&tl=${encodeURIComponent(lang)}&client=gtx&q=${encodeURIComponent(trimmed)}`;

    const res = await fetch(url, {
        method: 'GET',
        responseType: ResponseType.Binary,
        headers: {
            'User-Agent': 'Mozilla/5.0',
        },
    });

    if (!res.ok) {
        throw new Error(`Google TTS request failed (${res.status})`);
    }

    if (Array.isArray(res.data) && res.data.length > 0) {
        return new Uint8Array(res.data);
    }
    if (res.data instanceof Uint8Array || res.data instanceof ArrayBuffer) {
        return res.data;
    }
    throw new Error('Google TTS returned empty audio');
}

export * from './Config';
export * from './info';
