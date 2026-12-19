export async function tts(text, lang, options = {}) {
    const { config = {} } = options;
    const trimmed = (text || '').trim();
    if (!trimmed) {
        throw new Error('Text is empty');
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        throw new Error('System speechSynthesis is unavailable');
    }

    return {
        type: 'speechSynthesis',
        text: trimmed,
        lang: lang && lang !== 'auto' ? lang : undefined,
        voiceName: config?.voiceName || '',
        rate: Number(config?.rate) || 1,
        pitch: Number(config?.pitch) || 1,
    };
}

export * from './Config';
export * from './info';
