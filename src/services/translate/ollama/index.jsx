import { Language } from './info';
import { Ollama } from 'ollama/browser';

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
                    setResult(target + '_');
                } else {
                    ollama.abort();
                    return '[STREAM]';
                }
            }
        }
        if (setThinking) {
            setThinking('');
        }
        const finalText = target.trim();
        if (setResult) {
            setResult(finalText);
        }
        return finalText;
    } else {
        if (setThinking && response.message.thinking) {
            setThinking(response.message.thinking);
        }
        if (setResult) {
            setResult(response.message.content);
        }
        return response.message.content;
    }
}

export * from './Config';
export * from './info';
