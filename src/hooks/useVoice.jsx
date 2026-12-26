import { useCallback, useRef } from 'react';

export const useVoice = () => {
    const audioRef = useRef(null);
    const objectUrlRef = useRef(null);
    const onEndedRef = useRef(null);

    const stopCurrent = useCallback(() => {
        onEndedRef.current = null;
        if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current.currentTime = 0;
            audioRef.current = null;
        }
        if (objectUrlRef.current) {
            URL.revokeObjectURL(objectUrlRef.current);
            objectUrlRef.current = null;
        }
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            window.speechSynthesis.cancel();
        }
    }, []);

    const playOrStop = useCallback(
        (data, forcePlay = false, onEnded = null, playbackRate = 1) => {
            const safeRate = Math.min(3, Math.max(0.5, Number(playbackRate) || 1));
            const isSpeaking =
                typeof window !== 'undefined' &&
                'speechSynthesis' in window &&
                window.speechSynthesis.speaking;

            if (!forcePlay && ((audioRef.current && !audioRef.current.paused) || isSpeaking)) {
                stopCurrent();
                return;
            }
            stopCurrent();

            if (!data) {
                console.error('TTS audio data is empty');
                return;
            }

            onEndedRef.current = typeof onEnded === 'function' ? onEnded : null;

            const handleEnded = () => {
                const cb = onEndedRef.current;
                onEndedRef.current = null;
                stopCurrent();
                if (cb) {
                    cb();
                }
            };

            if (typeof data === 'object' && data.type === 'speechSynthesis') {
                if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                    const utter = new SpeechSynthesisUtterance(data.text);
                    utter.rate = data.rate ? data.rate * safeRate : safeRate;
                    if (data.pitch) utter.pitch = data.pitch;
                    const voices = window.speechSynthesis.getVoices();
                    const chosenVoice = data.voiceName ? voices.find((v) => v.name === data.voiceName) : null;
                    if (chosenVoice) {
                        utter.voice = chosenVoice;
                        utter.lang = chosenVoice.lang;
                    } else if (data.lang && data.lang !== 'auto') {
                        utter.lang = data.lang;
                        const exact = voices.find((v) => v.lang.toLowerCase() === data.lang.toLowerCase());
                        const prefix = voices.find((v) =>
                            v.lang.toLowerCase().startsWith(data.lang.split('-')[0].toLowerCase())
                        );
                        if (exact || prefix) utter.voice = exact || prefix;
                    }
                    utter.onend = handleEnded;
                    utter.onerror = () => stopCurrent();
                    window.speechSynthesis.speak(utter);
                }
                return;
            }

            const audio = new Audio();
            audio.preservesPitch = true;
            audio.defaultPlaybackRate = safeRate;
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
                onEndedRef.current = null;
                return;
            }

            const applyRate = () => {
                audio.preservesPitch = true;
                audio.defaultPlaybackRate = safeRate;
                audio.playbackRate = safeRate;
            };
            applyRate();
            audio.addEventListener('loadedmetadata', applyRate);
            audio.addEventListener('play', applyRate);
            audio.addEventListener('ended', handleEnded);
            audio.addEventListener('error', (e) => {
                console.error('Audio playback error:', e);
                stopCurrent();
            });
            audioRef.current = audio;
            audio
                .play()
                .then(applyRate)
                .catch((e) => {
                    console.error('Audio play failed:', e);
                    stopCurrent();
                });
        },
        [stopCurrent]
    );

    return playOrStop;
};