import { fetch, ResponseType } from '@tauri-apps/api/http';

const MAX_TTS_CHUNK_LEN = 180;

function splitTextIntoChunks(text, maxLen = MAX_TTS_CHUNK_LEN) {
    const cleaned = text.replace(/\s+/g, ' ').trim();
    if (cleaned.length <= maxLen) {
        return [cleaned];
    }

    const chunks = [];
    let remaining = cleaned;

    while (remaining.length > maxLen) {
        const slice = remaining.slice(0, maxLen);
        let splitIdx = -1;

        // Prefer sentence boundaries
        for (const match of slice.matchAll(/[.!?。！？；;]/g)) {
            if (match.index > maxLen * 0.3) {
                splitIdx = match.index + 1;
            }
        }
        // Fallback to clause boundaries
        if (splitIdx === -1) {
            for (const match of slice.matchAll(/[,，:：、]/g)) {
                if (match.index > maxLen * 0.3) {
                    splitIdx = match.index + 1;
                }
            }
        }
        // Fallback to whitespace
        if (splitIdx === -1) {
            const lastSpace = slice.lastIndexOf(' ');
            if (lastSpace > maxLen * 0.2) {
                splitIdx = lastSpace + 1;
            }
        }
        // Hard split for unbroken CJK strings
        if (splitIdx === -1) {
            splitIdx = maxLen;
        }

        const part = remaining.slice(0, splitIdx).trim();
        if (part) {
            chunks.push(part);
        }
        remaining = remaining.slice(splitIdx).trim();
    }

    if (remaining) {
        chunks.push(remaining);
    }

    return chunks;
}

function concatUint8Arrays(arrays) {
    const totalLength = arrays.reduce((sum, arr) => sum + arr.length, 0);
    const merged = new Uint8Array(totalLength);
    let offset = 0;
    for (const arr of arrays) {
        merged.set(arr, offset);
        offset += arr.length;
    }
    return merged;
}

async function fetchGoogleTtsChunk(baseUrl, lang, chunk) {
    const url = `${baseUrl}/translate_tts?ie=UTF-8&tl=${encodeURIComponent(lang)}&client=gtx&q=${encodeURIComponent(chunk)}`;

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
    if (res.data instanceof Uint8Array) {
        return res.data;
    }
    if (res.data instanceof ArrayBuffer) {
        return new Uint8Array(res.data);
    }
    throw new Error('Google TTS returned empty audio');
}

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

    const chunks = splitTextIntoChunks(trimmed, MAX_TTS_CHUNK_LEN);
    const audioParts = [];
    for (const chunk of chunks) {
        audioParts.push(await fetchGoogleTtsChunk(baseUrl, lang, chunk));
    }

    return audioParts.length === 1 ? audioParts[0] : concatUint8Arrays(audioParts);
}

export * from './Config';
export * from './info';
