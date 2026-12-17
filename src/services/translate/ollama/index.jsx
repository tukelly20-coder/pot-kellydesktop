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

    let {
        stream,
        promptList,
        requestPath,
        model,
        think = false,
        temperature,
        repeat_penalty,
        num_predict,
        top_p,
        stop,
    } = config;

    const ollamaOptions = {};
    if (temperature !== undefined && temperature !== null && temperature !== '') {
        const temp = Number(temperature);
        if (!Number.isNaN(temp)) {
            ollamaOptions.temperature = temp;
        }
    }
    if (repeat_penalty !== undefined && repeat_penalty !== null && repeat_penalty !== '') {
        const rp = Number(repeat_penalty);
        if (!Number.isNaN(rp)) {
            ollamaOptions.repeat_penalty = rp;
        }
    }
    if (num_predict !== undefined && num_predict !== null && num_predict !== '') {
        const np = Number(num_predict);
        if (!Number.isNaN(np)) {
            ollamaOptions.num_predict = np;
        }
    }
    if (top_p !== undefined && top_p !== null && top_p !== '') {
        const tp = Number(top_p);
        if (!Number.isNaN(tp)) {
            ollamaOptions.top_p = tp;
        }
    }
    if (stop !== undefined && stop !== null && stop !== '') {
        ollamaOptions.stop = Array.isArray(stop)
            ? stop
            : String(stop)
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);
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
        let flushing = false;

        // Render the pinyin-injected text (throttled). We never fall back to the
        // raw text while Chinese is present, so the view stays stable (no flicker)
        // while pinyin keeps updating live.
        const renderPinyin = async () => {
            if (!target) {
                return;
            }
            flushing = true;
            try {
                const injected = await injectPinyin(target);
                if (setResult) {
                    setResult(injected + '_');
                }
            } catch {
                // Keep the last good render; never blank the view.
            } finally {
                flushing = false;
            }
        };

        const schedulePinyin = () => {
            if (pinyinTimer || flushing) {
                return;
            }
            pinyinTimer = setTimeout(() => {
                pinyinTimer = null;
                void renderPinyin();
            }, 150);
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
                    if (CJK_RE.test(target)) {
                        // Chinese present: update via pinyin overlay only (stable).
                        schedulePinyin();
                    } else {
                        setResult(target + '_');
                    }
                } else {
                    ollama.abort();
                    return '[STREAM]';
                }
            }
        }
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
