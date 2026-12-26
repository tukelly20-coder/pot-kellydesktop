import Tesseract from 'tesseract.js';
import { Language } from './info';

const CJK_CLASS = '\\u2e80-\\u2eff\\u2f00-\\u2fdf\\u3400-\\u4dbf\\u4e00-\\u9fff\\uf900-\\ufaff';
const CJK_SPACE_RE = new RegExp(`([${CJK_CLASS}，。！？；：、（）【】《》])\\s+(?=[${CJK_CLASS}0-9，。！？；：、（）【】《》])`, 'g');
const NUM_CJK_SPACE_RE = new RegExp(`([0-9])\\s+(?=[${CJK_CLASS}])`, 'g');

function compactCjkSpaces(text) {
    if (!text) return '';
    return text.replace(CJK_SPACE_RE, '$1').replace(NUM_CJK_SPACE_RE, '$1').trim();
}

export async function recognize(base64, language) {
    const {
        data: { text },
    } = await Tesseract.recognize('data:image/png;base64,' + base64, language, {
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
