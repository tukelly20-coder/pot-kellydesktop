import { Language } from './info';
import { Ollama } from 'ollama/browser';
import { invoke } from '@tauri-apps/api/tauri';

const CJK_RE = /[\u4e00-\u9fff]/;

async function injectPinyin(text) {
    if (!text || !CJK_RE.test(text)) {
        return text;
    }
    return await invoke('gen_pinyin', { text });
}

async function addPinyin(text, setResult) {
    try {
        const result = await injectPinyin(text);
        if (setResult) {
            setResult(result);
        }
        return result;
    } catch {
        // Ensure the final text still renders even when pinyin is unavailable.
        if (setResult) {
            setResult(text);
        }
        return text;
    }
}

export async function translate(text, from, to, options = {}) {
    const { config, setResult, setThinking, detect } = options;

    let { stream, promptList, requestPath, model, think = false, temperature } = config;

    const ollamaOptions = {};
    if (temperature !== undefined && temperature !== null && temperature !== '') {
        const temp = Number(temperature);
        if (!Number.isNaN(temp)) {
            ollamaOptions.temperature = temp;
        }
    }

    if (!/https?:\/\/.+/.test(requestPath)) {
        requestPath = `https://${requestPath}`;
    }
    if (requestPath.endsWith('/')) {
        requestPath = requestPath.slice(0, -1);
    }
    const ollama = new Ollama({ host: requestPath });

    promptList = promptList.map((item) => {
        return {
            ...item,
            content: item.content
                .replaceAll('$text', text)
                .replaceAll('$from', from)
                .replaceAll('$to', to)
                .replaceAll('$detect', Language[detect]),
        };
    });

    const response = await ollama.chat({
        model,
        messages: promptList,
        stream: stream,
        think,
        options: ollamaOptions,
    });

    if (stream) {
        let target = '';
        let thinking = '';
        let pinyinTimer = null;
        let done = false;

        const flushPinyin = async () => {
            if (done || !target) {
                return;
            }
            try {
                const injected = await injectPinyin(target);
                if (done) {
                    return;
                }
                if (setResult) {
                    setResult(injected + '_');
                }
            } catch {
                // keep last good render on failure
            }
        };

        const schedulePinyin = () => {
            if (pinyinTimer) {
                return;
            }
            pinyinTimer = setTimeout(() => {
                pinyinTimer = null;
                flushPinyin();
            }, 200);
        };

        for await (const part of response) {
            if (part.message.thinking) {
                thinking += part.message.thinking;
                if (setThinking) {
                    setThinking(thinking);
                } else if (setResult) {
                    setResult(thinking);
                } else {
                    ollama.abort();
                    return '[STREAM]';
                }
            }
            if (part.message.content) {
                target += part.message.content;
                if (setResult) {
                    // Always render the raw text immediately for a smooth stream.
                    // Pinyin (when available) is overlaid asynchronously afterwards.
                    setResult(target + '_');
                    if (CJK_RE.test(target)) {
                        schedulePinyin();
                    }
                } else {
                    ollama.abort();
                    return '[STREAM]';
                }
            }
        }
        done = true;
        if (pinyinTimer) {
            clearTimeout(pinyinTimer);
            pinyinTimer = null;
        }
        if (setThinking) {
            setThinking('');
        }
        const finalText = target.trim();
        return await addPinyin(finalText, setResult);
    } else {
        if (setThinking && response.message.thinking) {
            setThinking(response.message.thinking);
        }
        return await addPinyin(response.message.content, setResult);
    }
}

export * from './Config';
export * from './info';
