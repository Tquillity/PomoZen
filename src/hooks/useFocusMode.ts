import { useEffect } from 'react';
import { useSettingsStore } from '../store/useSettingsStore';

export const useFocusMode = () => {
  const isFocusMode = useSettingsStore(state => state.isFocusMode);

  useEffect(() => {
    const handleFocusChange = async () => {
      try {
        if (!isFocusMode && document.fullscreenElement) {
          await document.exitFullscreen();
        }
      } catch {
        // Best effort: ignore unsupported APIs / storage errors.
      }
    };

    handleFocusChange();
  }, [isFocusMode]);
};

