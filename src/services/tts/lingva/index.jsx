import { fetch } from '@tauri-apps/api/http';

const SPEECH_LANG_MAP = {
    zh: 'zh-CN',
    zh_HANT: 'zh-TW',
    vi: 'vi-VN',
    en: 'en-US',
    ja: 'ja-JP',
    ko: 'ko-KR',
    fr: 'fr-FR',
    es: 'es-ES',
    ru: 'ru-RU',
    de: 'de-DE',
    it: 'it-IT',
    pt: 'pt-PT',
};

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

    try {
        const res = await fetch(`${requestPath}/api/v1/audio/${lang}/${encodeURIComponent(text)}`);
        if (res.ok) {
            const audio = res.data?.audio;
            if (Array.isArray(audio) && audio.length > 0) {
                return new Uint8Array(audio);
            }
            if (audio instanceof ArrayBuffer || audio instanceof Uint8Array || typeof audio === 'string') {
                return audio;
            }
        } else {
            console.warn(`Lingva TTS failed (${res.status}), falling back to system speechSynthesis`);
        }
    } catch (e) {
        console.warn('Lingva TTS error, falling back to system speechSynthesis:', e);
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        return {
            type: 'speechSynthesis',
            text,
            lang: SPEECH_LANG_MAP[lang] || lang,
        };
    }

    throw new Error('Lingva TTS request failed and system speechSynthesis is unavailable');
}

export * from './Config';
export * from './info';