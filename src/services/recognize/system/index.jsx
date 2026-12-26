import detect from '../../../utils/lang_detect';
import { osType } from '../../../utils/env';
import { invoke } from '@tauri-apps/api';
import { recognize as tesseractRecognize } from '../tesseract';
import { Language } from './info';

const CJK_CHAR_RE = /[\u2e80-\u2eff\u2f00-\u2fdf\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g;

function hasMixedCjkAndVietnamese(text) {
    if (!text) return false;
    const trimmed = text.trim();
    const cjkChars = (trimmed.match(CJK_CHAR_RE) || []).length;
    if (cjkChars < 1) return false;
    const latinChars = (trimmed.match(/[A-Za-z]/g) || []).length;
    const hasViOrNonViLatin = /[äöüÄÖÜåÅøØæÆœŒðÐþÞăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(trimmed);
    return latinChars >= 6 && hasViOrNonViLatin;
}

function looksLikeGarbledVietnameseOcr(text) {
    if (!text) return false;
    const trimmed = text.trim();
    if (trimmed.length < 6) return false;

    const hasLowercaseEmbeddedQO = /[a-zà-ỹ][QO][a-zà-ỹ]/.test(trimmed);
    const hasSixInWord = /[a-zà-ỹ]6(?=[a-zà-ỹ]|\b)/.test(trimmed);
    const hasNonViLatin = /[äöüÄÖÜåÅøØæÆœŒðÐþÞ]/.test(trimmed);
    const hasViOrAccent = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(trimmed);

    if (hasLowercaseEmbeddedQO || hasSixInWord) return true;
    if (hasNonViLatin && hasViOrAccent) return true;

    const latinChars = (trimmed.match(/[A-Za-z]/g) || []).length;
    const cjkChars = (trimmed.match(CJK_CHAR_RE) || []).length;
    if (hasNonViLatin && latinChars >= 12 && cjkChars >= 1 && cjkChars / (latinChars + cjkChars) < 0.2) {
        return true;
    }

    return false;
}

export async function recognize(base64, lang) {
    const linuxLangMap = {
        auto: 'auto',
        zh_cn: 'chi_sim',
        zh_tw: 'chi_tra',
        en: 'eng',
        yue: 'chi_sim',
        ja: 'jpn',
        ko: 'kor',
        fr: 'fra',
        es: 'spa',
        ru: 'rus',
        de: 'deu',
        it: 'ita',
        tr: 'tur',
        pt: 'por',
        pt_br: 'por',
        vi: 'vie',
        id: 'ind',
        th: 'tha',
        ms: 'msa',
        ar: 'ara',
        hi: 'hin',
        uk: 'ukr',
        he: 'heb',
    };
    const windowsLangMap = {
        auto: 'auto',
        zh_cn: 'zh-CN',
        zh_tw: 'zh-TW',
        en: 'en-US',
        yue: 'zh-HK',
        ja: 'ja-JP',
        ko: 'ko-KR',
        fr: 'fr-FR',
        es: 'es-ES',
        ru: 'ru-RU',
        de: 'de-DE',
        it: 'it-IT',
        tr: 'tr-TR',
        pt: 'pt-PT',
        pt_br: 'pt-BR',
        vi: 'vi-VN',
        id: 'id-ID',
        th: 'th-TH',
        ms: 'ms-MY',
        ar: 'ar-SA',
        hi: 'hi-IN',
        uk: 'uk-UA',
        he: 'he-IL',
    };
    const macOSLangMap = {
        auto: 'auto',
        zh_cn: 'zh-Hans',
        zh_tw: 'zh-Hant',
        en: 'en-US',
        yue: 'zh-Hans',
        ja: 'ja-JP',
        ko: 'ko-KR',
        fr: 'fr-FR',
        es: 'es-ES',
        ru: 'ru-RU',
        de: 'de-DE',
        it: 'it-IT',
        tr: 'tr-TR',
        pt: 'pt-PT',
        pt_br: 'pt-BR',
        vi: 'vi-VN',
        id: 'id-ID',
        th: 'th-TH',
        ms: 'ms-MY',
        ar: 'ar-SA',
        hi: 'hi-IN',
        uk: 'uk-UA',
        he: 'he-IL',
    };
    let result = '';
    switch (osType) {
        case 'Linux':
            result = await invoke('system_ocr', { lang: linuxLangMap[lang] });
            if (lang === Language.auto && (await detect(result)) === Language.zh_cn) {
                result = result.replaceAll(' ', '');
            } else {
                if (lang === Language.zh_cn || lang === Language.zh_tw) {
                    result = result.replaceAll(' ', '');
                }
            }
            return result.trim();
        case 'Darwin':
            result = await invoke('system_ocr', { lang: macOSLangMap[lang] });
            return result.trim();
        case 'Windows_NT': {
            try {
                result = await invoke('system_ocr', { lang: windowsLangMap[lang] });
            } catch (e) {
                if (lang === Language.vi && base64) {
                    return await tesseractRecognize(base64, 'vie');
                }
                throw e;
            }
            const trimmedResult = (result || '').trim();
            const detectedLang = lang === Language.auto && trimmedResult ? await detect(trimmedResult) : '';
            const mixedViZh = lang === Language.auto && hasMixedCjkAndVietnamese(trimmedResult);
            if (
                lang === Language.auto &&
                base64 &&
                (!trimmedResult || mixedViZh || looksLikeGarbledVietnameseOcr(trimmedResult) || detectedLang === Language.vi)
            ) {
                try {
                    const fallbackLang = mixedViZh ? 'vie+chi_sim+eng' : 'vie+eng';
                    const fallbackResult = await tesseractRecognize(base64, fallbackLang);
                    if (fallbackResult && fallbackResult.trim()) {
                        return fallbackResult.trim();
                    }
                } catch (e) {
                    console.warn('Tesseract fallback failed:', e);
                }
            }
            if (lang === Language.auto && detectedLang === Language.zh_cn) {
                result = trimmedResult.replaceAll(' ', '');
            } else if (lang === Language.zh_cn || lang === Language.zh_tw || lang === Language.ja) {
                result = trimmedResult.replaceAll(' ', '');
            } else {
                result = trimmedResult;
            }
            return result;
        }
    }
}

export * from './Config';
export * from './info';
