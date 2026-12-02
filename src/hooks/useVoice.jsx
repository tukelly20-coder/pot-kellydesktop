import { useCallback, useRef } from 'react';

export const useVoice = () => {
    const audioRef = useRef(null);

    const playOrStop = useCallback((data) => {
        if (audioRef.current && !audioRef.current.paused) {
            audioRef.current.pause();
            audioRef.current.currentTime = 0;
            audioRef.current = null;
        } else {
            const audio = new Audio();
            if (data instanceof ArrayBuffer || data instanceof Uint8Array) {
                const blob = new Blob([data], { type: 'audio/mpeg' });
                audio.src = URL.createObjectURL(blob);
            } else if (typeof data === 'string') {
                audio.src = data;
            }
            audio.play().catch(console.error);
            audioRef.current = audio;
        }
    });

    return playOrStop;
};