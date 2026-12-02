import { Language } from './info';
import { Ollama } from 'ollama/browser';

export async function translate(text, from, to, options = {}) {
    const { config, setResult, setThinking, detect } = options;

    let { stream, promptList, requestPath, model, think = false } = config;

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

    const response = await ollama.chat({ model, messages: promptList, stream: stream, think });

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
        setResult(target.trim());
        return target.trim();
    } else {
        if (setThinking && response.message.thinking) {
            setThinking(response.message.thinking);
        }
        return response.message.content;
    }
}

export * from './Config';
export * from './info';
