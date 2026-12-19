import { INSTANCE_NAME_CONFIG_KEY } from '../../../utils/service_instance';
import { Button, Dropdown, DropdownItem, DropdownMenu, DropdownTrigger, Input, Slider } from '@nextui-org/react';
import toast, { Toaster } from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import React, { useEffect, useState } from 'react';

import { useConfig } from '../../../hooks/useConfig';
import { useToastStyle, useVoice } from '../../../hooks';
import { Language, tts } from './index';

export function Config(props) {
    const [isLoading, setIsLoading] = useState(false);
    const [voices, setVoices] = useState([]);
    const { instanceKey, updateServiceList, onClose } = props;
    const { t } = useTranslation();
    const speak = useVoice();
    const [systemConfig, setSystemConfig] = useConfig(
        instanceKey,
        {
            [INSTANCE_NAME_CONFIG_KEY]: t('services.tts.system_tts.title'),
            voiceName: '',
            rate: 1,
            pitch: 1,
        },
        { sync: false }
    );

    const toastStyle = useToastStyle();

    useEffect(() => {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
        const loadVoices = () => {
            const list = window.speechSynthesis.getVoices() || [];
            setVoices(list);
        };
        loadVoices();
        window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
        return () => {
            window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
        };
    }, []);

    const selectedVoice = systemConfig?.voiceName || '';
    const rate = Number(systemConfig?.rate) || 1;
    const pitch = Number(systemConfig?.pitch) || 1;

    return (
        systemConfig !== null && (
            <>
                <Toaster />
                <div className='config-item'>
                    <Input
                        label={t('services.instance_name')}
                        labelPlacement='outside-left'
                        value={systemConfig[INSTANCE_NAME_CONFIG_KEY]}
                        variant='bordered'
                        classNames={{
                            base: 'justify-between',
                            label: 'text-[length:--nextui-font-size-medium]',
                            mainWrapper: 'max-w-[50%]',
                        }}
                        onValueChange={(value) => {
                            setSystemConfig({
                                ...systemConfig,
                                [INSTANCE_NAME_CONFIG_KEY]: value,
                            });
                        }}
                    />
                </div>
                <div className='config-item'>
                    <h3 className='my-auto'>{t('services.tts.system_tts.voice')}</h3>
                    <Dropdown>
                        <DropdownTrigger>
                            <Button
                                variant='bordered'
                                className='max-w-[55%] truncate'
                            >
                                {selectedVoice || t('services.tts.system_tts.auto_voice')}
                            </Button>
                        </DropdownTrigger>
                        <DropdownMenu
                            aria-label='system tts voice'
                            className='max-h-[40vh] overflow-y-auto'
                            items={[
                                { key: '__auto__', label: t('services.tts.system_tts.auto_voice'), description: '' },
                                ...voices.map((v) => ({ key: v.name, label: v.name, description: v.lang })),
                            ]}
                            onAction={(key) => {
                                setSystemConfig({
                                    ...systemConfig,
                                    voiceName: key === '__auto__' ? '' : String(key),
                                });
                            }}
                        >
                            {(item) => (
                                <DropdownItem
                                    key={item.key}
                                    description={item.description || undefined}
                                >
                                    {item.label}
                                </DropdownItem>
                            )}
                        </DropdownMenu>
                    </Dropdown>
                </div>
                <div className='config-item'>
                    <h3 className='my-auto'>{`${t('services.tts.system_tts.rate')}: ${rate.toFixed(1)}x`}</h3>
                    <Slider
                        size='sm'
                        step={0.1}
                        minValue={0.5}
                        maxValue={2}
                        value={rate}
                        className='max-w-[50%]'
                        aria-label='rate'
                        onChange={(value) => {
                            setSystemConfig({
                                ...systemConfig,
                                rate: Array.isArray(value) ? value[0] : value,
                            });
                        }}
                    />
                </div>
                <div className='config-item'>
                    <h3 className='my-auto'>{`${t('services.tts.system_tts.pitch')}: ${pitch.toFixed(1)}`}</h3>
                    <Slider
                        size='sm'
                        step={0.1}
                        minValue={0.5}
                        maxValue={2}
                        value={pitch}
                        className='max-w-[50%]'
                        aria-label='pitch'
                        onChange={(value) => {
                            setSystemConfig({
                                ...systemConfig,
                                pitch: Array.isArray(value) ? value[0] : value,
                            });
                        }}
                    />
                </div>
                <div className='flex gap-2'>
                    <Button
                        fullWidth
                        variant='flat'
                        onPress={() => {
                            const sample = selectedVoice.toLowerCase().includes('zh')
                                ? '你好，欢迎使用语音朗读'
                                : selectedVoice.toLowerCase().includes('vi')
                                  ? 'Xin chào, đây là giọng đọc thử nghiệm'
                                  : 'Hello, this is a voice preview.';
                            tts(sample, Language.auto, { config: systemConfig }).then(
                                (data) => speak(data, true),
                                (e) => toast.error(e.toString(), { style: toastStyle })
                            );
                        }}
                    >
                        {t('services.tts.system_tts.preview')}
                    </Button>
                    <Button
                        isLoading={isLoading}
                        fullWidth
                        color='primary'
                        onPress={() => {
                            setIsLoading(true);
                            tts('hello', Language.en, { config: systemConfig }).then(
                                () => {
                                    setIsLoading(false);
                                    setSystemConfig(systemConfig, true);
                                    updateServiceList(instanceKey);
                                    onClose();
                                },
                                (e) => {
                                    setIsLoading(false);
                                    toast.error(t('config.service.test_failed') + e.toString(), { style: toastStyle });
                                }
                            );
                        }}
                    >
                        {t('common.save')}
                    </Button>
                </div>
            </>
        )
    );
}
