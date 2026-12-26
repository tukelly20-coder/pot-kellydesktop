import { Button, Card, CardBody, CardFooter, ButtonGroup, Chip, Tooltip, Spacer } from '@nextui-org/react';
import { BaseDirectory, readTextFile } from '@tauri-apps/api/fs';
import React, { useEffect, useRef, useState } from 'react';
import { writeText } from '@tauri-apps/api/clipboard';
import { HiOutlineVolumeUp } from 'react-icons/hi';
import { appWindow } from '@tauri-apps/api/window';
import toast, { Toaster } from 'react-hot-toast';
import { listen } from '@tauri-apps/api/event';
import { MdContentCopy, MdSmartButton, MdRecordVoiceOver, MdVoiceOverOff } from 'react-icons/md';
import { useTranslation } from 'react-i18next';
import { HiTranslate } from 'react-icons/hi';
import { LuDelete } from 'react-icons/lu';
import { invoke } from '@tauri-apps/api';
import { atom, useAtom } from 'jotai';
import { getServiceName, getServiceSouceType, ServiceSourceType } from '../../../../utils/service_instance';
import { useConfig, useSyncAtom, useVoice, useToastStyle } from '../../../../hooks';
import { invoke_plugin } from '../../../../utils/invoke_plugin';
import * as recognizeServices from '../../../../services/recognize';
import * as builtinTtsServices from '../../../../services/tts';
import detect from '../../../../utils/lang_detect';
import { store } from '../../../../utils/store';
import { info } from 'tauri-plugin-log-api';
import { debug } from 'tauri-plugin-log-api';

export const sourceTextAtom = atom('');
export const detectLanguageAtom = atom('');

const CJK_RE = /[\u2e80-\u2eff\u2f00-\u2fdf\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;
const CJK_COMPAT_RE = /[\u2e80-\u2eff\u2f00-\u2fdf\uf900-\ufaff]/g;
const CJK_RADICAL_MAP = {
    '\u2e9c': '日', '\u2e9d': '月', '\u2e9e': '歹', '\u2ea0': '民',
    '\u2ea7': '牛', '\u2ea9': '王', '\u2eab': '目', '\u2eb0': '纟',
    '\u2eb6': '羊', '\u2eb9': '老', '\u2ebc': '肉', '\u2ec1': '虎',
    '\u2ec4': '西', '\u2ec5': '见', '\u2ec6': '角', '\u2ec8': '讠',
    '\u2ec9': '贝', '\u2eca': '足', '\u2ecb': '车', '\u2ed0': '钅',
    '\u2ed1': '长', '\u2ed3': '长', '\u2ed4': '门', '\u2ed7': '雨',
    '\u2ed8': '青', '\u2ed9': '韦', '\u2eda': '页', '\u2edb': '风',
    '\u2edc': '飞', '\u2edd': '食', '\u2ee0': '饣', '\u2ee1': '首',
    '\u2ee2': '马', '\u2ee3': '骨', '\u2ee4': '鬼', '\u2ee5': '鱼',
    '\u2ee6': '鸟', '\u2ee7': '卤', '\u2ee8': '麦', '\u2ee9': '黄',
    '\u2eea': '黾', '\u2eeb': '齐', '\u2eec': '齐', '\u2eed': '齿',
    '\u2eee': '齿', '\u2eef': '龙', '\u2ef0': '龙', '\u2ef1': '龟',
    '\u2ef2': '龟', '\u2ef3': '龟',
};
const normalizeCjkCompat = (text) =>
    text ? text.replace(CJK_COMPAT_RE, (ch) => CJK_RADICAL_MAP[ch] || ch.normalize('NFKC')) : text;

let unlisten = null;
let timer = null;

export default function SourceArea(props) {
    const { pluginList, serviceInstanceConfigMap } = props;
    const [appFontSize] = useConfig('app_font_size', 16);
    const [sourceText, setSourceText, syncSourceText] = useSyncAtom(sourceTextAtom);
    const [detectLanguage, setDetectLanguage] = useAtom(detectLanguageAtom);
    const [incrementalTranslate] = useConfig('incremental_translate', false);
    const [dynamicTranslate] = useConfig('dynamic_translate', false);
    const [deleteNewline] = useConfig('translate_delete_newline', false);
    const [recognizeLanguage] = useConfig('recognize_language', 'auto');
    const [recognizeServiceList] = useConfig('recognize_service_list', ['system', 'tesseract']);
    const [ttsServiceList] = useConfig('tts_service_list', ['google_tts', 'lingva_tts']);
    const [autoSpeak, setAutoSpeak, getAutoSpeak] = useConfig('translate_auto_speak', false);
    const [autoSpeakTwice, setAutoSpeakTwice, getAutoSpeakTwice] = useConfig('translate_auto_speak_twice', false);
    const [ttsSpeed, setTtsSpeed, getTtsSpeed] = useConfig('tts_playback_rate', 1.25);
    const [hideWindow] = useConfig('translate_hide_window', false);
    const [hideSource] = useConfig('hide_source', false);
    const [ttsPluginInfo, setTtsPluginInfo] = useState();
    const [windowType, setWindowType] = useState('[SELECTION_TRANSLATE]');
    const [sourcePinyin, setSourcePinyin] = useState('');
    const toastStyle = useToastStyle();
    const { t } = useTranslation();
    const textAreaRef = useRef();
    const speak = useVoice();
    const ttsServiceListRef = useRef(ttsServiceList);
    const ttsPluginInfoRef = useRef(ttsPluginInfo);
    const serviceInstanceConfigMapRef = useRef(serviceInstanceConfigMap);
    const lastAutoSpokenRef = useRef({ text: '', time: 0 });
    const secondSpeakTimerRef = useRef(null);
    const speakSeqRef = useRef(0);

    const clearSecondSpeak = () => {
        speakSeqRef.current += 1;
        if (secondSpeakTimerRef.current) {
            clearTimeout(secondSpeakTimerRef.current);
            secondSpeakTimerRef.current = null;
        }
    };

    useEffect(() => {
        ttsServiceListRef.current = ttsServiceList;
    }, [ttsServiceList]);
    useEffect(() => {
        ttsPluginInfoRef.current = ttsPluginInfo;
    }, [ttsPluginInfo]);
    useEffect(() => {
        serviceInstanceConfigMapRef.current = serviceInstanceConfigMap;
    }, [serviceInstanceConfigMap]);

    const fetchTtsAudio = async (instanceKey, text, detected) => {
        if (getServiceSouceType(instanceKey) === ServiceSourceType.PLUGIN) {
            const isPrimary = instanceKey === ttsServiceListRef.current?.[0];
            let pluginInfo = isPrimary ? ttsPluginInfoRef.current : null;
            if (!pluginInfo) {
                const infoStr = await readTextFile(`plugins/tts/${getServiceName(instanceKey)}/info.json`, {
                    dir: BaseDirectory.AppConfig,
                });
                pluginInfo = JSON.parse(infoStr);
            }
            if (!pluginInfo || !(detected in pluginInfo.language)) {
                throw new Error('Language not supported');
            }
            const pluginConfig = serviceInstanceConfigMapRef.current?.[instanceKey];
            let [func, utils] = await invoke_plugin('tts', getServiceName(instanceKey));
            return await func(text, pluginInfo.language[detected], {
                config: pluginConfig,
                utils,
            });
        } else {
            const serviceName = instanceKey ? getServiceName(instanceKey) : 'google_tts';
            const ttsService = builtinTtsServices[serviceName] ?? builtinTtsServices['google_tts'];
            if (!ttsService) {
                throw new Error('TTS service not found: ' + (instanceKey ?? 'none'));
            }
            if (!(detected in ttsService.Language)) {
                throw new Error('Language not supported');
            }
            const instanceConfig = serviceInstanceConfigMapRef.current?.[instanceKey];
            return await ttsService.tts(text, ttsService.Language[detected], {
                config: instanceConfig,
            });
        }
    };

    const speakText = async (text, lang = '', forcePlay = false, speakTwice = false) => {
        clearSecondSpeak();
        const currentSeq = speakSeqRef.current;
        const trimmed = normalizeCjkCompat(text || '').trim();
        if (!trimmed) return;
        const currentTtsList = ttsServiceListRef.current;
        const firstKey = currentTtsList?.[0];
        const secondKey = currentTtsList?.length > 1 ? currentTtsList[1] : firstKey;
        let detected = lang;
        if (!detected) {
            detected = await detect(trimmed);
            setDetectLanguage(detected);
        }
        const firstData = await fetchTtsAudio(firstKey, trimmed, detected);
        if (speakSeqRef.current !== currentSeq) {
            return;
        }
        const secondDataPromise =
            speakTwice && secondKey && secondKey !== firstKey
                ? fetchTtsAudio(secondKey, trimmed, detected).catch((e) => {
                      console.warn('Second TTS failed, falling back to first TTS:', e);
                      return firstData;
                  })
                : Promise.resolve(firstData);
        const speed = getTtsSpeed() ?? ttsSpeed ?? 1.25;
        const onFirstEnded = speakTwice
            ? () => {
                  if (speakSeqRef.current !== currentSeq) return;
                  secondSpeakTimerRef.current = setTimeout(async () => {
                      secondSpeakTimerRef.current = null;
                      if (speakSeqRef.current !== currentSeq) return;
                      const secondData = await secondDataPromise;
                      if (speakSeqRef.current !== currentSeq) return;
                      speak(secondData, true, null, speed);
                  }, 500);
              }
            : null;
        speak(firstData, forcePlay, onFirstEnded, speed);
    };

    const maybeAutoSpeak = async (text, detectedLang = '') => {
        const trimmed = (text || '').trim();
        if (!trimmed) return;
        let enabled = getAutoSpeak();
        if (enabled === null) {
            enabled = (await store.get('translate_auto_speak')) ?? false;
        }
        if (!enabled) return;
        let twice = getAutoSpeakTwice();
        if (twice === null) {
            twice = (await store.get('translate_auto_speak_twice')) ?? false;
        }
        const now = Date.now();
        if (lastAutoSpokenRef.current.text === trimmed && now - lastAutoSpokenRef.current.time < 1500) {
            return;
        }
        lastAutoSpokenRef.current = { text: trimmed, time: now };
        speakText(trimmed, detectedLang, true, Boolean(twice)).catch((e) => {
            console.warn('Auto speak failed:', e);
        });
    };

    const handleNewText = async (text) => {
        text = text.trim();
        if (hideWindow) {
            appWindow.hide();
        } else {
            appWindow.show();
            appWindow.setFocus();
        }
        // 清空检测语言
        setDetectLanguage('');
        if (text === '[INPUT_TRANSLATE]') {
            setWindowType('[INPUT_TRANSLATE]');
            appWindow.show();
            appWindow.setFocus();
            setSourceText('', true);
        } else if (text === '[IMAGE_TRANSLATE]') {
            setWindowType('[IMAGE_TRANSLATE]');
            const base64 = await invoke('get_base64');
            const serviceInstanceKey = recognizeServiceList[0];
            if (getServiceSouceType(serviceInstanceKey) === ServiceSourceType.PLUGIN) {
                if (recognizeLanguage in pluginList['recognize'][getServiceName(serviceInstanceKey)].language) {
                    const pluginConfig = serviceInstanceConfigMap[serviceInstanceKey];

                    let [func, utils] = await invoke_plugin('recognize', getServiceName(serviceInstanceKey));
                    func(
                        base64,
                        pluginList['recognize'][getServiceName(serviceInstanceKey)].language[recognizeLanguage],
                        {
                            config: pluginConfig,
                            utils,
                        }
                    ).then(
                        (v) => {
                            let newText = v.trim();
                            if (deleteNewline) {
                                newText = v.replace(/\-\s+/g, '').replace(/\s+/g, ' ');
                            } else {
                                newText = v.trim();
                            }
                            if (incrementalTranslate) {
                                setSourceText((old) => {
                                    return old + ' ' + newText;
                                });
                            } else {
                                setSourceText(newText);
                            }
                            detect_language(newText).then((detected) => {
                                syncSourceText();
                                maybeAutoSpeak(newText, detected);
                            });
                        },
                        (e) => {
                            setSourceText(e.toString());
                        }
                    );
                } else {
                    setSourceText('Language not supported');
                }
            } else {
                if (recognizeLanguage in recognizeServices[getServiceName(serviceInstanceKey)].Language) {
                    const instanceConfig = serviceInstanceConfigMap[serviceInstanceKey];
                    recognizeServices[getServiceName(serviceInstanceKey)]
                        .recognize(
                            base64,
                            recognizeServices[getServiceName(serviceInstanceKey)].Language[recognizeLanguage],
                            {
                                config: instanceConfig,
                            }
                        )
                        .then(
                            (v) => {
                                let newText = v.trim();
                                if (deleteNewline) {
                                    newText = v.replace(/\-\s+/g, '').replace(/\s+/g, ' ');
                                } else {
                                    newText = v.trim();
                                }
                                if (incrementalTranslate) {
                                    setSourceText((old) => {
                                        return old + ' ' + newText;
                                    });
                                } else {
                                    setSourceText(newText);
                                }
                                detect_language(newText).then((detected) => {
                                    syncSourceText();
                                    maybeAutoSpeak(newText, detected);
                                });
                            },
                            (e) => {
                                setSourceText(e.toString());
                            }
                        );
                } else {
                    setSourceText('Language not supported');
                }
            }
        } else {
            setWindowType('[SELECTION_TRANSLATE]');
            const normalizedText = normalizeCjkCompat(text);
            let newText = normalizedText.trim();
            if (deleteNewline) {
                newText = normalizedText.replace(/\-\s+/g, '').replace(/\s+/g, ' ');
            } else {
                newText = normalizedText.trim();
            }
            if (incrementalTranslate) {
                setSourceText((old) => {
                    return old + ' ' + newText;
                });
            } else {
                setSourceText(newText);
            }
            detect_language(newText).then((detected) => {
                syncSourceText();
                maybeAutoSpeak(newText, detected);
            });
        }
    };

    const keyDown = (event) => {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            detect_language(sourceText).then((detected) => {
                syncSourceText();
                maybeAutoSpeak(sourceText, detected);
            });
        }
        if (event.key === 'Escape') {
            appWindow.close();
        }
    };

    const handleSpeak = async () => {
        await speakText(sourceText, detectLanguage, false);
    };

    useEffect(() => {
        if (hideWindow !== null) {
            if (unlisten) {
                unlisten.then((f) => {
                    f();
                });
            }
            unlisten = listen('new_text', (event) => {
                appWindow.setFocus();
                handleNewText(event.payload);
            });
        }
    }, [hideWindow]);

    useEffect(() => {
        if (ttsServiceList && getServiceSouceType(ttsServiceList[0]) === ServiceSourceType.PLUGIN) {
            readTextFile(`plugins/tts/${getServiceName(ttsServiceList[0])}/info.json`, {
                dir: BaseDirectory.AppConfig,
            }).then((infoStr) => {
                setTtsPluginInfo(JSON.parse(infoStr));
            });
        }
    }, [ttsServiceList]);

    useEffect(() => {
        return () => {
            clearSecondSpeak();
        };
    }, []);

    useEffect(() => {
        if (
            deleteNewline !== null &&
            incrementalTranslate !== null &&
            recognizeLanguage !== null &&
            recognizeServiceList !== null &&
            hideWindow !== null
        ) {
            invoke('get_text').then((v) => {
                handleNewText(v);
            });
        }
    }, [deleteNewline, incrementalTranslate, recognizeLanguage, recognizeServiceList, hideWindow]);

    useEffect(() => {
        textAreaRef.current.style.height = '50px';
        textAreaRef.current.style.height = textAreaRef.current.scrollHeight + 'px';
    }, [sourceText]);

    useEffect(() => {
        const trimmed = (sourceText || '').trim();
        if (!trimmed || !CJK_RE.test(trimmed)) {
            setSourcePinyin('');
            return;
        }
        let cancelled = false;
        const pinyinTimer = setTimeout(() => {
            invoke('gen_pinyin', { text: trimmed })
                .then((res) => {
                    if (!cancelled) {
                        const raw = typeof res === 'string' ? res.trim() : '';
                        const pinyinOnly = raw.replace(/[\u2e80-\u2eff\u2f00-\u2fdf\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]+\s*\[([^\]]+)\]/g, '$1').trim();
                        setSourcePinyin(pinyinOnly);
                    }
                })
                .catch(() => {
                    if (!cancelled) {
                        setSourcePinyin('');
                    }
                });
        }, 120);
        return () => {
            cancelled = true;
            clearTimeout(pinyinTimer);
        };
    }, [sourceText]);

    const detect_language = async (text) => {
        const detected = await detect(text);
        setDetectLanguage(detected);
        return detected;
    };

    let sourceTextChangeTimer = null;
    const changeSourceText = async (text) => {
        setDetectLanguage('');
        await setSourceText(text);
        if (dynamicTranslate) {
            if (sourceTextChangeTimer) {
                clearTimeout(sourceTextChangeTimer);
            }
            sourceTextChangeTimer = setTimeout(() => {
                detect_language(text).then(() => {
                    syncSourceText();
                });
            }, 1000);
        }
    }

    const transformVarName = function (str) {
        let str2 = str;

        // snake_case to SNAKE_CASE
        if (/_[a-z]/.test(str2)) {
            str2 = str2.split('_').map(it => it.toLocaleUpperCase()).join('_');
        }
        if (str2 !== str) {
            return str2;
        }

        // SNAKE_CASE to kebab-case
        if (/^[A-Z]+(_[A-Z]+)*$/.test(str2)) {
            str2 = str2.split('_').map(it => it.toLocaleLowerCase()).join('-');
        }
        if (str2 !== str) {
            return str2;
        }

        // kebab-case to dot.notation
        if (/-/.test(str2)) {
            str2 = str2.split('-').map(it => it.toLocaleLowerCase()).join('.');
        }
        if (str2 !== str) {
            return str2;
        }

        // dot.notation to space separated
        if (/\.[a-z]/.test(str2)) {
            str2 = str2.replaceAll(/(\.)([a-z])/g, (_, _2, it) => ' ' + it);
        }
        if (str2 !== str) {
            return str2;
        }

        // space separated to Title Case
        if (/\s[a-z]/.test(str2)) {
            str2 = str2.replaceAll(/\s([a-z])/g, (_, it) => ' ' + it.toLocaleUpperCase());
            str2 = str2.substring(0, 1).toLocaleUpperCase() + str2.substring(1);
        }
        if (str2 !== str) {
            return str2;
        }

        // Title Case to CamelCase
        if (/\s[A-Z]/.test(str2)) {
            str2 = str2.replaceAll(/\s([A-Z])/g, (_, it) => it);
            str2 = str2.substring(0, 1).toLocaleLowerCase() + str2.substring(1);
        }
        if (str2 !== str) {
            return str2;
        }

        // CamelCase to PascalCase
        if (/^[a-z]+[A-Z]+/.test(str2)) {
            str2 = str2.substring(0, 1).toLocaleUpperCase() + str2.substring(1);
        }
        if (str2 !== str) {
            return str2;
        }

        // PascalCase to snake_case
        if (/[^\s][A-Z]/.test(str2)) {
            str2 = str2.replaceAll(/[A-Z]/g, (it, offset) => {
                return (offset == 0 ? '' : '_') + it.toLocaleLowerCase();
            });
        }

        return str2;
    }
    useEffect(() => {
        textAreaRef.current.addEventListener("keydown", async (event) => {
            if (event.altKey && event.shiftKey && event.code === 'KeyU') {
                const originText = textAreaRef.current.value;
                const selectionStart = textAreaRef.current.selectionStart;
                const selectionEnd = textAreaRef.current.selectionEnd;
                const selectionText = originText.substring(selectionStart, selectionEnd);

                const convertedText = transformVarName(selectionText);
                const targetText = originText.substring(0, selectionStart) + convertedText + originText.substring(selectionEnd);

                await changeSourceText(targetText);
                textAreaRef.current.selectionStart = selectionStart;
                textAreaRef.current.selectionEnd = selectionStart + convertedText.length;
            }
        });
    }, [textAreaRef]);


    return (
        <div className={hideSource && windowType !== '[INPUT_TRANSLATE]' && 'hidden'}>
            <Card
                shadow='none'
                className='bg-content1 rounded-[10px] mt-[1px] pb-0'
            >
                <Toaster />
                <CardBody className='bg-content1 p-[12px] pb-0 max-h-[40vh] overflow-y-auto'>
                    <textarea
                        autoFocus
                        ref={textAreaRef}
                        className={`text-[${appFontSize}px] bg-content1 h-full resize-none outline-none`}
                        value={sourceText}
                        onKeyDown={keyDown}
                        onChange={(e) => {
                            const v = e.target.value;
                            changeSourceText(v);
                        }}
                    />
                    {sourcePinyin !== '' && (
                        <div
                            className={`text-[${appFontSize - 2}px] text-default-500 select-text whitespace-pre-wrap break-words mt-[6px] pt-[6px] border-t border-default-200`}
                        >
                            {sourcePinyin}
                        </div>
                    )}
                </CardBody>

                <CardFooter className='bg-content1 rounded-none rounded-b-[10px] flex items-center justify-between gap-1 px-[12px] p-[5px] overflow-hidden'>
                    <div className='flex items-center justify-start min-w-0 flex-1 overflow-hidden'>
                        <ButtonGroup className='mr-[5px] shrink-0'>
                            <Tooltip content={t('translate.speak')}>
                                <Button
                                    isIconOnly
                                    variant='light'
                                    size='sm'
                                    onPress={() => {
                                        handleSpeak().catch((e) => {
                                            toast.error(e.toString(), { style: toastStyle });
                                        });
                                    }}
                                >
                                    <HiOutlineVolumeUp className='text-[16px]' />
                                </Button>
                            </Tooltip>
                            <Tooltip content={autoSpeak ? t('translate.auto_speak_on') : t('translate.auto_speak_off')}>
                                <Button
                                    isIconOnly
                                    variant={autoSpeak ? 'flat' : 'light'}
                                    color={autoSpeak ? 'primary' : 'default'}
                                    size='sm'
                                    onPress={() => {
                                        if (autoSpeak) {
                                            clearSecondSpeak();
                                        }
                                        setAutoSpeak(!autoSpeak);
                                    }}
                                >
                                    {autoSpeak ? (
                                        <MdRecordVoiceOver className='text-[16px]' />
                                    ) : (
                                        <MdVoiceOverOff className='text-[16px]' />
                                    )}
                                </Button>
                            </Tooltip>
                            <Tooltip content={autoSpeakTwice ? t('translate.auto_speak_twice_on') : t('translate.auto_speak_twice_off')}>
                                <Button
                                    isIconOnly
                                    variant={autoSpeakTwice ? 'flat' : 'light'}
                                    color={autoSpeakTwice ? 'primary' : 'default'}
                                    size='sm'
                                    onPress={() => {
                                        const next = !autoSpeakTwice;
                                        if (next && !autoSpeak) {
                                            setAutoSpeak(true);
                                        } else if (!next) {
                                            clearSecondSpeak();
                                        }
                                        setAutoSpeakTwice(next);
                                    }}
                                >
                                    <span className='text-[11px] font-bold leading-none'>2×</span>
                                </Button>
                            </Tooltip>
                            <Tooltip content={`Tốc độ đọc: ${ttsSpeed ?? 1.25}× (bấm để đổi)`}>
                                <Button
                                    variant='light'
                                    size='sm'
                                    className='min-w-[34px] px-1'
                                    onPress={() => {
                                        const steps = [1, 1.25, 1.5, 1.75, 2];
                                        const current = Number(ttsSpeed ?? 1.25);
                                        const idx = steps.indexOf(current);
                                        const next = steps[(idx + 1) % steps.length];
                                        setTtsSpeed(next);
                                    }}
                                >
                                    <span className='text-[10px] font-bold leading-none'>{ttsSpeed ?? 1.25}×</span>
                                </Button>
                            </Tooltip>
                            <Tooltip content={t('translate.copy')}>
                                <Button
                                    isIconOnly
                                    variant='light'
                                    size='sm'
                                    onPress={() => {
                                        writeText(sourceText);
                                    }}
                                >
                                    <MdContentCopy className='text-[16px]' />
                                </Button>
                            </Tooltip>
                            <Tooltip content={t('translate.delete_newline')}>
                                <Button
                                    isIconOnly
                                    variant='light'
                                    size='sm'
                                    onPress={() => {
                                        const newText = sourceText.replace(/\-\s+/g, '').replace(/\s+/g, ' ');
                                        setSourceText(newText);
                                        detect_language(newText).then(() => {
                                            syncSourceText();
                                        });
                                    }}
                                >
                                    <MdSmartButton className='text-[16px]' />
                                </Button>
                            </Tooltip>
                            <Tooltip content={t('common.clear')}>
                                <Button
                                    variant='light'
                                    size='sm'
                                    isIconOnly
                                    isDisabled={sourceText === ''}
                                    onPress={() => {
                                        setSourceText('');
                                    }}
                                >
                                    <LuDelete className='text-[16px]' />
                                </Button>
                            </Tooltip>
                        </ButtonGroup>
                        {detectLanguage !== '' && (
                            <Chip
                                size='sm'
                                color='secondary'
                                variant='dot'
                                className='my-auto min-w-0 max-w-full overflow-hidden'
                                classNames={{ content: 'truncate' }}
                            >
                                {t(`languages.${detectLanguage}`)}
                            </Chip>
                        )}
                    </div>
                    <Tooltip content={t('translate.translate')}>
                        <Button
                            size='sm'
                            color='primary'
                            variant='light'
                            isIconOnly
                            className='text-[14px] font-bold shrink-0'
                            startContent={<HiTranslate className='text-[16px]' />}
                            onPress={() => {
                                detect_language(sourceText).then(() => {
                                    syncSourceText();
                                });
                            }}
                        />
                    </Tooltip>
                </CardFooter>
            </Card>
            <Spacer y={2} />
        </div>
    );
}
