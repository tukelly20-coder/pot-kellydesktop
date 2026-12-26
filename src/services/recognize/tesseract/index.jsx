import Tesseract from 'tesseract.js';
import { Language } from './info';

const CJK_CLASS = '\\u2e80-\\u2eff\\u2f00-\\u2fdf\\u3400-\\u4dbf\\u4e00-\\u9fff\\uf900-\\ufaff';
const CJK_SPACE_RE = new RegExp(`([${CJK_CLASS}，。！？；：、（）【】《》])\\s+(?=[${CJK_CLASS}0-9，。！？；：、（）【】《》])`, 'g');
const NUM_CJK_SPACE_RE = new RegExp(`([0-9])\\s+(?=[${CJK_CLASS}])`, 'g');

function compactCjkSpaces(text) {
    if (!text) return '';
    return text.replace(CJK_SPACE_RE, '$1').replace(NUM_CJK_SPACE_RE, '$1').trim();
}

function upscaleForOcr(base64) {
    const src = 'data:image/png;base64,' + base64;
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
        return Promise.resolve(src);
    }
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            try {
                const maxDim = Math.max(img.width, img.height);
                const scale = maxDim < 1200 ? 2.5 : maxDim < 2200 ? 2 : 1;
                if (scale <= 1) {
                    resolve(src);
                    return;
                }
                const canvas = document.createElement('canvas');
                canvas.width = Math.round(img.width * scale);
                canvas.height = Math.round(img.height * scale);
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    resolve(src);
                    return;
                }
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL('image/png'));
            } catch {
                resolve(src);
            }
        };
        img.onerror = () => resolve(src);
        img.src = src;
    });
}

export async function recognize(base64, language) {
    const imageSrc = await upscaleForOcr(base64);
    const {
        data: { text },
    } = await Tesseract.recognize(imageSrc, language, {
        workerPath: '/worker.min.js',
        corePath: '/tesseract-core-simd-lstm.wasm.js',
        langPath: 'https://tessdata.projectnaptha.com/4.0.0',
    });
    if (language === Language.zh_cn || language === Language.zh_tw) {
        return text.replaceAll(' ', '').trim();
    } else {
        return compactCjkSpaces(text);
    }
}

export * from './Config';
export * from './info';
