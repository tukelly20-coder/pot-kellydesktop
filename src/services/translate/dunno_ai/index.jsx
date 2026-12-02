import { open } from '@tauri-apps/api/shell';

export async function translate(text, _from, _to) {
    const url = `https://dunno.ai/search?q=${encodeURIComponent(text)}&hl=vi`;
    await open(url);
    return `Đã mở dunno.ai để tra từ: ${text}`;
}

export * from './Config';
export * from './info';