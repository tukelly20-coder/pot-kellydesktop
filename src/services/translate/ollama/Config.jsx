import { Input, Button, Switch, Textarea, Card, CardBody, Link, Tooltip, Progress } from '@nextui-org/react';
import { INSTANCE_NAME_CONFIG_KEY } from '../../../utils/service_instance';
import { MdDeleteOutline } from 'react-icons/md';
import toast, { Toaster } from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { open } from '@tauri-apps/api/shell';
import React, { useEffect, useState } from 'react';
import { Ollama } from 'ollama/browser';

import { useConfig } from '../../../hooks/useConfig';
import { useToastStyle } from '../../../hooks';
import { translate } from './index';
import { Language } from './index';

export function Config(props) {
    const { instanceKey, updateServiceList, onClose } = props;
    const { t } = useTranslation();
    const [serviceConfig, setServiceConfig] = useConfig(
        instanceKey,
        {
            [INSTANCE_NAME_CONFIG_KEY]: t('services.translate.ollama.title'),
            stream: true,
            model: 'gemma:2b',
            requestPath: 'http://localhost:11434',
            think: false,
            temperature: 0.8,
            repeat_penalty: 1.1,
            num_predict: 512,
            top_p: 0.9,
            stop: '',
            promptList: [
                {
                    role: 'system',
                    content: `Bạn là một giảng viên ngôn ngữ Trung Quốc và chuyên gia dịch thuật Trung - Việt. Nhiệm vụ của bạn là dịch và phân tích từ vựng từ văn bản tiếng Trung người dùng cung cấp.

QUY TẮC TUYỆT ĐỐI (BẮT BUỘC TUÂN THỦ):
1. KHÔNG thêm lời chào hỏi, mở bài, kết luận hay bình luận ngoài lề.
2. KHÔNG in ra các tiêu đề hay nhãn như "*Dịch:", "Bản dịch:", "*Từ vựng:", "Từ vựng:".
3. KHÔNG thêm phiên âm Pinyin hay giải thích dài dòng trong ngoặc đơn ở phần từ vựng.
4. Nếu văn bản là cổ văn / văn ngôn, hãy dịch sát nghĩa trước, xuống dòng rồi diễn giải thoát ý.

CẤU TRÚC ĐẦU RA:
[Đoạn văn dịch sang tiếng Việt trôi chảy, thoát ý, đúng ngữ cảnh và sắc thái]

- [Chữ Hán] : [Nghĩa tiếng Việt ngắn gọn]
- [Chữ Hán] : [Nghĩa tiếng Việt ngắn gọn]

VÍ DỤ MẪU:
Input: 我们需要优化审核和发布流程。
Output:
Chúng ta cần tối ưu hóa quy trình kiểm duyệt và đăng tải.

- 优化 : Tối ưu hóa
- 审核 : Kiểm duyệt, thẩm định
- 发布 : Đăng tải, phát hành
- 流程 : Quy trình, lưu trình`,
                },
                { role: 'user', content: `Translate into $to:\n"""\n$text\n"""` },
            ],
        },
        { sync: false }
    );
    const [isLoading, setIsLoading] = useState(false);
    const [isPulling, setIsPulling] = useState(false);
    const [progress, setProgress] = useState(0);
    const [pullingStatus, setPullingStatus] = useState('');
    const [installedModels, setInstalledModels] = useState(null);

    const toastStyle = useToastStyle();

    async function getModles() {
        try {
            const ollama = new Ollama({ host: serviceConfig.requestPath });
            const list = await ollama.list();
            setInstalledModels(list);
        } catch {
            setInstalledModels(null);
        }
    }

    async function pullModel() {
        setIsPulling(true);
        const ollama = new Ollama({ host: serviceConfig.requestPath });
        const stream = await ollama.pull({ model: serviceConfig.model, stream: true });
        for await (const part of stream) {
            if (part.digest) {
                let percent = 0;
                if (part.completed && part.total) {
                    percent = Math.round((part.completed / part.total) * 100);
                }
                setProgress(percent);
                setPullingStatus(part.status);
            } else {
                setProgress(0);
                setPullingStatus(part.status);
            }
        }
        setProgress(0);
        setPullingStatus('');
        setIsPulling(false);
        getModles();
    }

    useEffect(() => {
        if (serviceConfig !== null) {
            getModles();
        }
    }, [serviceConfig]);

    return (
        serviceConfig !== null && (
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    setIsLoading(true);
                    translate('hello', Language.auto, Language.zh_cn, { config: serviceConfig }).then(
                        () => {
                            setIsLoading(false);
                            setServiceConfig(serviceConfig, true);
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
                <Toaster />
                <div className='config-item'>
                    <Input
                        label={t('services.instance_name')}
                        labelPlacement='outside-left'
                        value={serviceConfig[INSTANCE_NAME_CONFIG_KEY]}
                        variant='bordered'
                        classNames={{
                            base: 'justify-between',
                            label: 'text-[length:--nextui-font-size-medium]',
                            mainWrapper: 'max-w-[50%]',
                        }}
                        onValueChange={(value) => {
                            setServiceConfig({
                                ...serviceConfig,
                                [INSTANCE_NAME_CONFIG_KEY]: value,
                            });
                        }}
                    />
                </div>
                {installedModels === null && (
                    <Card
                        isBlurred
                        className='border-none bg-danger/20 dark:bg-danger/10'
                        shadow='sm'
                    >
                        <CardBody>
                            <div>
                                {t('services.translate.ollama.install_ollama')}
                                <br />
                                <Link
                                    isExternal
                                    href='https://ollama.com/download'
                                    color='primary'
                                >
                                    {t('services.translate.ollama.install_ollama_link')}
                                </Link>
                            </div>
                        </CardBody>
                    </Card>
                )}
                <div className='config-item'>
                    <h3 className='my-auto'>{t('services.help')}</h3>
                    <Button
                        onPress={() => {
                            open('https://pot-app.com/docs/api/translate/ollama.html');
                        }}
                    >
                        {t('services.help')}
                    </Button>
                </div>
                <div className='config-item'>
                    <Switch
                        isSelected={serviceConfig['stream']}
                        onValueChange={(value) => {
                            setServiceConfig({
                                ...serviceConfig,
                                stream: value,
                            });
                        }}
                        classNames={{
                            base: 'flex flex-row-reverse justify-between w-full max-w-full',
                        }}
                    >
                        {t('services.translate.ollama.stream')}
                    </Switch>
                </div>
                <div className='config-item'>
                    <div className='flex items-center gap-3 w-full'>
                        <div className='flex-1'>
                            <Switch
                                isSelected={serviceConfig['think']}
                                onValueChange={(value) => {
                                    setServiceConfig({
                                        ...serviceConfig,
                                        think: value,
                                    });
                                }}
                                classNames={{
                                    base: 'flex flex-row-reverse justify-between w-full max-w-full',
                                }}
                            >
                                {t('services.translate.ollama.think')}
                            </Switch>
                        </div>
                        <Input
                            type='number'
                            min={0}
                            max={2}
                            step={0.1}
                            label='Temperature'
                            labelPlacement='outside-left'
                            value={serviceConfig['temperature']}
                            variant='bordered'
                            classNames={{
                                base: 'justify-between max-w-[45%]',
                                label: 'text-[length:--nextui-font-size-medium]',
                                input: 'w-20',
                            }}
                            onValueChange={(value) => {
                                setServiceConfig({
                                    ...serviceConfig,
                                    temperature: value,
                                });
                            }}
                        />
                    </div>
                </div>
                <div className='config-item'>
                    <div className='flex items-center gap-3 w-full'>
                        <div className='flex-1'>
                            <Input
                                type='number'
                                min={0}
                                max={2}
                                step={0.1}
                                label='Repeat Penalty'
                                labelPlacement='outside-left'
                                value={serviceConfig['repeat_penalty']}
                                variant='bordered'
                                classNames={{
                                    base: 'justify-between max-w-[45%]',
                                    label: 'text-[length:--nextui-font-size-medium]',
                                    input: 'w-20',
                                }}
                                onValueChange={(value) => {
                                    setServiceConfig({
                                        ...serviceConfig,
                                        repeat_penalty: value,
                                    });
                                }}
                            />
                        </div>
                        <div className='flex-1'>
                            <Input
                                type='number'
                                min={0}
                                max={4096}
                                step={1}
                                label='Max Tokens (num_predict)'
                                labelPlacement='outside-left'
                                value={serviceConfig['num_predict']}
                                variant='bordered'
                                classNames={{
                                    base: 'justify-between max-w-[45%]',
                                    label: 'text-[length:--nextui-font-size-medium]',
                                    input: 'w-20',
                                }}
                                onValueChange={(value) => {
                                    setServiceConfig({
                                        ...serviceConfig,
                                        num_predict: value,
                                    });
                                }}
                            />
                        </div>
                    </div>
                </div>
                <div className='config-item'>
                    <div className='flex items-center gap-3 w-full'>
                        <div className='flex-1'>
                            <Input
                                type='number'
                                min={0}
                                max={1}
                                step={0.05}
                                label='Top P'
                                labelPlacement='outside-left'
                                value={serviceConfig['top_p']}
                                variant='bordered'
                                classNames={{
                                    base: 'justify-between max-w-[45%]',
                                    label: 'text-[length:--nextui-font-size-medium]',
                                    input: 'w-20',
                                }}
                                onValueChange={(value) => {
                                    setServiceConfig({
                                        ...serviceConfig,
                                        top_p: value,
                                    });
                                }}
                            />
                        </div>
                        <div className='flex-1'>
                            <Input
                                label='Stop sequences (comma separated)'
                                labelPlacement='outside-left'
                                value={serviceConfig['stop']}
                                variant='bordered'
                                placeholder='e.g. \u0001, User, Human'
                                classNames={{
                                    base: 'justify-between max-w-[45%]',
                                    label: 'text-[length:--nextui-font-size-medium]',
                                }}
                                onValueChange={(value) => {
                                    setServiceConfig({
                                        ...serviceConfig,
                                        stop: value,
                                    });
                                }}
                            />
                        </div>
                    </div>
                </div>
                <div className='config-item'>
                    <Input
                        label={t('services.translate.ollama.request_path')}
                        labelPlacement='outside-left'
                        value={serviceConfig['requestPath']}
                        variant='bordered'
                        classNames={{
                            base: 'justify-between',
                            label: 'text-[length:--nextui-font-size-medium]',
                            mainWrapper: 'max-w-[50%]',
                        }}
                        onValueChange={(value) => {
                            setServiceConfig({
                                ...serviceConfig,
                                requestPath: value,
                            });
                        }}
                    />
                </div>
                <div className='config-item'>
                    <Input
                        label={t('services.translate.ollama.model')}
                        labelPlacement='outside-left'
                        value={serviceConfig['model']}
                        variant='bordered'
                        classNames={{
                            base: 'justify-between',
                            label: 'text-[length:--nextui-font-size-medium]',
                            mainWrapper: 'max-w-[50%]',
                        }}
                        onValueChange={(value) => {
                            setServiceConfig({
                                ...serviceConfig,
                                model: value,
                            });
                        }}
                        endContent={
                            installedModels &&
                            !installedModels.models
                                .map((model) => {
                                    return model.name;
                                })
                                .includes(serviceConfig['model']) ? (
                                <Tooltip content={t('services.translate.ollama.not_installed')}>
                                    <Button
                                        size='sm'
                                        variant='flat'
                                        color='warning'
                                        isLoading={isPulling}
                                        onPress={pullModel}
                                    >
                                        {t('services.translate.ollama.install_model')}
                                    </Button>
                                </Tooltip>
                            ) : (
                                <Button
                                    size='sm'
                                    variant='flat'
                                    color='success'
                                    disabled
                                >
                                    {t('services.translate.ollama.ready')}
                                </Button>
                            )
                        }
                    />
                </div>
                <Card
                    isBlurred
                    className='border-none bg-success/20 dark:bg-success/10'
                    shadow='sm'
                >
                    <CardBody>
                        {isPulling && (
                            <Progress
                                size='sm'
                                radius='sm'
                                classNames={{
                                    base: 'max-w-md',
                                    track: 'drop-shadow-md border border-default',
                                    indicator: 'bg-gradient-to-r from-pink-500 to-yellow-500',
                                    label: 'tracking-wider font-medium text-default-600',
                                    value: 'text-foreground/60',
                                }}
                                label={pullingStatus}
                                value={progress}
                                showValueLabel={true}
                            />
                        )}
                        <div className='flex justify-center'>
                            <Link
                                isExternal
                                href='https://ollama.com/library'
                                color='primary'
                            >
                                {t('services.translate.ollama.supported_models')}
                            </Link>
                        </div>
                    </CardBody>
                </Card>
                <h3 className='my-auto'>Prompt List</h3>
                <p className='text-[10px] text-default-700'>{t('services.translate.ollama.prompt_description')}</p>

                <div className='bg-content2 rounded-[10px] p-3'>
                    {serviceConfig.promptList &&
                        serviceConfig.promptList.map((prompt, index) => {
                            return (
                                <div className='config-item'>
                                    <Textarea
                                        label={prompt.role}
                                        labelPlacement='outside'
                                        variant='faded'
                                        value={prompt.content}
                                        placeholder={`Input Some ${prompt.role} Prompt`}
                                        onValueChange={(value) => {
                                            setServiceConfig({
                                                ...serviceConfig,
                                                promptList: serviceConfig.promptList.map((p, i) => {
                                                    if (i === index) {
                                                        if (i === 0) {
                                                            return {
                                                                role: 'system',
                                                                content: value,
                                                            };
                                                        } else {
                                                            return {
                                                                role: index % 2 !== 0 ? 'user' : 'assistant',
                                                                content: value,
                                                            };
                                                        }
                                                    } else {
                                                        return p;
                                                    }
                                                }),
                                            });
                                        }}
                                    />
                                    <Button
                                        isIconOnly
                                        color='danger'
                                        className='my-auto mx-1'
                                        variant='flat'
                                        onPress={() => {
                                            setServiceConfig({
                                                ...serviceConfig,
                                                promptList: serviceConfig.promptList.filter((_, i) => i !== index),
                                            });
                                        }}
                                    >
                                        <MdDeleteOutline className='text-[18px]' />
                                    </Button>
                                </div>
                            );
                        })}
                    <Button
                        fullWidth
                        onPress={() => {
                            setServiceConfig({
                                ...serviceConfig,
                                promptList: [
                                    ...serviceConfig.promptList,
                                    {
                                        role:
                                            serviceConfig.promptList.length === 0
                                                ? 'system'
                                                : serviceConfig.promptList.length % 2 === 0
                                                  ? 'assistant'
                                                  : 'user',
                                        content: '',
                                    },
                                ],
                            });
                        }}
                    >
                        {t('services.translate.ollama.add')}
                    </Button>
                </div>
                <br />
                <Button
                    type='submit'
                    isLoading={isLoading}
                    fullWidth
                    color='primary'
                >
                    {t('common.save')}
                </Button>
            </form>
        )
    );
}
