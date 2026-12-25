import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ButtonTheme } from '../types';
import { dataService } from '../services/dataService';
import { DEFAULT_BUTTON_THEMES } from './SeasonalButtonDecor';

interface ButtonThemesContextValue {
  themes: Record<string, ButtonTheme>;
  loading: boolean;
  refreshThemes: () => Promise<void>;
}

const ButtonThemesContext = createContext<ButtonThemesContextValue>({
  themes: DEFAULT_BUTTON_THEMES,
  loading: false,
  refreshThemes: async () => {},
});

export const ButtonThemesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [themes, setThemes] = useState<Record<string, ButtonTheme>>(DEFAULT_BUTTON_THEMES);
  const [loading, setLoading] = useState(true);

  const refreshThemes = useCallback(async () => {
    try {
      const remoteList = await dataService.getButtonThemes();
      const merged: Record<string, ButtonTheme> = { ...DEFAULT_BUTTON_THEMES };
      for (const item of remoteList) {
        merged[item.id] = item;
      }
      setThemes(merged);
    } catch {
      // Fall back gracefully to default presets if rules are pending or offline
      setThemes((prev) => (Object.keys(prev).length > 0 ? prev : DEFAULT_BUTTON_THEMES));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshThemes();
  }, [refreshThemes]);

  return (
    <ButtonThemesContext.Provider value={{ themes, loading, refreshThemes }}>
      {children}
    </ButtonThemesContext.Provider>
  );
};

export function useButtonThemes() {
  return useContext(ButtonThemesContext);
}
