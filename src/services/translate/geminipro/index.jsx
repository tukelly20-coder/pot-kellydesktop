import { fetch, Body } from '@tauri-apps/api/http';
import { Language } from './info';

export async function translate(text, from, to, options = {}) {
    const { config, setResult, detect } = options;

    let { apiKey, stream, promptList, requestPath } = config;
    if (!requestPath) {
        requestPath = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-pro';
    }
    if (!/https?:\/\/.+/.test(requestPath)) {
        requestPath = `https://${requestPath}`;
    }
    if (requestPath.endsWith('/')) {
        requestPath = requestPath.slice(0, -1);
    }
    if (stream) {
        const separator = requestPath.includes('?') ? '&' : '?';
        requestPath = `${requestPath}:streamGenerateContent${separator}alt=sse&key=${apiKey}`;
    } else {
        const separator = requestPath.includes('?') ? '&' : '?';
        requestPath = `${requestPath}:generateContent${separator}key=${apiKey}`;
    }

    promptList = promptList.map((item) => {
        return {
            ...item,
            parts: [
                {
                    text: item.parts[0].text
                        .replaceAll('$text', text)
                        .replaceAll('$from', from)
                        .replaceAll('$to', to)
                        .replaceAll('$detect', Language[detect]),
                },
            ],
        };
    });

    const headers = {
        'Content-Type': 'application/json',
    };
    let body = {
        contents: promptList,
        safetySettings: [
            {
                category: 'HARM_CATEGORY_HARASSMENT',
                threshold: 'BLOCK_NONE',
            },
            {
                category: 'HARM_CATEGORY_HATE_SPEECH',
                threshold: 'BLOCK_NONE',
            },
            {
                category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT',
                threshold: 'BLOCK_NONE',
            },
            {
                category: 'HARM_CATEGORY_DANGEROUS_CONTENT',
                threshold: 'BLOCK_NONE',
            },
        ],
    };

    const parseSseData = (rawLine) => {
        const trimmed = rawLine.trim();
        if (!trimmed.startsWith('data:')) {
            return '';
        }
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === '[DONE]') {
            return '';
        }
        try {
            const parsed = JSON.parse(payload);
            const parts = parsed?.candidates?.[0]?.content?.parts;
            if (!Array.isArray(parts)) {
                return '';
            }
            return parts
                .filter((part) => part && typeof part.text === 'string' && !part.thought)
                .map((part) => part.text)
                .join('');
        } catch {
            return '';
        }
    };

    if (stream) {
        const res = await window.fetch(requestPath, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify(body),
        });
        if (res.ok) {
            if (!res.body) {
                throw 'Http Stream Error: Empty response body';
            }
            let target = '';
            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            try {
                let buffer = '';
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) {
                        buffer += decoder.decode();
                        if (buffer.trim()) {
                            const chunk = parseSseData(buffer);
                            if (chunk) {
                                target += chunk;
                            }
                        }
                        const finalText = target.trim();
                        if (setResult) {
                            setResult(finalText);
                        }
                        return finalText;
                    }
                    buffer += decoder.decode(value, { stream: true });
                    const lines = buffer.split(/\r?\n/);
                    buffer = lines.pop() ?? '';
                    for (const line of lines) {
                        const chunk = parseSseData(line);
                        if (chunk) {
                            target += chunk;
                            if (setResult) {
                                setResult(target + '_');
                            } else {
                                return '[STREAM]';
                            }
                        }
                    }
                }
            } finally {
                reader.releaseLock();
            }
        } else {
            const errText = await res.text().catch(() => '');
            throw `Http Request Error\nHttp Status: ${res.status}\n${errText}`;
        }
    } else {
        let res = await fetch(requestPath, {
            method: 'POST',
            headers: headers,
            body: Body.json(body),
        });

        if (res.ok) {
            let result = res.data;
            const { candidates } = result;
            if (candidates) {
                let target = candidates[0].content.parts[0].text.trim();
                if (target) {
                    if (target.startsWith('"')) {
                        target = target.slice(1);
                    }
                    if (target.endsWith('"')) {
                        target = target.slice(0, -1);
                    }
                    return target.trim();
                } else {
                    throw JSON.stringify(candidates);
                }
            } else {
                throw JSON.stringify(result);
            }
        } else {
            throw `Http Request Error\nHttp Status: ${res.status}\n${JSON.stringify(res.data)}`;
        }
    }
}

export * from './Config';
export * from './info';
