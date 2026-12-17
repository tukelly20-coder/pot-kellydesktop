import { useCallback, useRef } from 'react';

export const useVoice = () => {
    const audioRef = useRef(null);
    const objectUrlRef = useRef(null);

    const stopCurrent = useCallback(() => {
        if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current.currentTime = 0;
            audioRef.current = null;
        }
        if (objectUrlRef.current) {
            URL.revokeObjectURL(objectUrlRef.current);
            objectUrlRef.current = null;
        }
    }, []);

    const playOrStop = useCallback(
        (data) => {
            if (audioRef.current && !audioRef.current.paused) {
                stopCurrent();
                return;
            }
            stopCurrent();

            if (!data) {
                console.error('TTS audio data is empty');
                return;
            }

            const audio = new Audio();
            if (Array.isArray(data)) {
                const blob = new Blob([new Uint8Array(data)], { type: 'audio/mpeg' });
                objectUrlRef.current = URL.createObjectURL(blob);
                audio.src = objectUrlRef.current;
            } else if (data instanceof ArrayBuffer || data instanceof Uint8Array) {
                const blob = new Blob([data], { type: 'audio/mpeg' });
                objectUrlRef.current = URL.createObjectURL(blob);
                audio.src = objectUrlRef.current;
            } else if (typeof data === 'string') {
                audio.src = data;
            } else {
                console.error('Unsupported TTS audio data format:', typeof data);
                return;
            }

            audio.addEventListener('ended', stopCurrent);
            audio.addEventListener('error', (e) => {
                console.error('Audio playback error:', e);
                stopCurrent();
            });
            audioRef.current = audio;
            audio.play().catch((e) => {
                console.error('Audio play failed:', e);
                stopCurrent();
            });
        },
        [stopCurrent]
    );

    return playOrStop;
};