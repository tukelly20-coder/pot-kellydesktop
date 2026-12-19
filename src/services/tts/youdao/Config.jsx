import { INSTANCE_NAME_CONFIG_KEY } from '../../../utils/service_instance';
import { Button, Dropdown, DropdownItem, DropdownMenu, DropdownTrigger, Input } from '@nextui-org/react';
import toast, { Toaster } from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import React, { useState } from 'react';

import { useConfig } from '../../../hooks/useConfig';
import { useToastStyle, useVoice } from '../../../hooks';
import { Language, tts } from './index';

export function Config(props) {
    const [isLoading, setIsLoading] = useState(false);
    const { instanceKey, updateServiceList, onClose } = props;
    const { t } = useTranslation();
    const speak = useVoice();
    const [youdaoConfig, setYoudaoConfig] = useConfig(
        instanceKey,
        {
            [INSTANCE_NAME_CONFIG_KEY]: t('services.tts.youdao_tts.title'),
            voiceType: '2',
        },
        { sync: false }
    );

    const toastStyle = useToastStyle();
    const voiceType = String(youdaoConfig?.voiceType ?? '2');

    return (
        youdaoConfig !== null && (
            <>
                <Toaster />
                <div className='config-item'>
                    <Input
                        label={t('services.instance_name')}
                        labelPlacement='outside-left'
                        value={youdaoConfig[INSTANCE_NAME_CONFIG_KEY]}
                        variant='bordered'
                        classNames={{
                            base: 'justify-between',
                            label: 'text-[length:--nextui-font-size-medium]',
                            mainWrapper: 'max-w-[50%]',
                        }}
                        onValueChange={(value) => {
                            setYoudaoConfig({
                                ...youdaoConfig,
                                [INSTANCE_NAME_CONFIG_KEY]: value,
                            });
                        }}
                    />
                </div>
                <div className='config-item'>
                    <h3 className='my-auto'>{t('services.tts.youdao_tts.accent')}</h3>
                    <Dropdown>
                        <DropdownTrigger>
                            <Button variant='bordered'>
                                {voiceType === '1'
                                    ? t('services.tts.youdao_tts.uk')
                                    : t('services.tts.youdao_tts.us')}
                            </Button>
                        </DropdownTrigger>
                        <DropdownMenu
                            aria-label='youdao accent'
                            onAction={(key) => {
                                setYoudaoConfig({
                                    ...youdaoConfig,
                                    voiceType: String(key),
                                });
                            }}
                        >
                            <DropdownItem key='2'>{t('services.tts.youdao_tts.us')}</DropdownItem>
                            <DropdownItem key='1'>{t('services.tts.youdao_tts.uk')}</DropdownItem>
                        </DropdownMenu>
                    </Dropdown>
                </div>
                <div>
                    <Button
                        isLoading={isLoading}
                        fullWidth
                        color='primary'
                        onPress={() => {
                            setIsLoading(true);
                            tts('hello', Language.en, { config: youdaoConfig }).then(
                                (data) => {
                                    setIsLoading(false);
                                    speak(data, true);
                                    setYoudaoConfig(youdaoConfig, true);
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
