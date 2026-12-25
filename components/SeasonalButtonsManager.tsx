import React, { useEffect, useState } from 'react';
import { ButtonTheme, OrbitDirection, SeasonalPreset } from '../types';
import { dataService } from '../services/dataService';
import { useButtonThemes } from './ButtonThemesContext';
import {
  DEFAULT_BUTTON_THEMES,
  SEASONAL_PRESETS,
  SeasonalButtonInner,
  SeasonalButtonOrbit,
  getPresetMeta,
  isThemeActive,
} from './SeasonalButtonDecor';

interface SeasonalButtonsManagerProps {
  onNotify: (message: string, type: 'success' | 'error') => void;
}

const BUILTIN_IDS = new Set(Object.keys(DEFAULT_BUTTON_THEMES));

const emptyNewDraft = (): ButtonTheme => ({
  id: '',
  label: '',
  buttonText: '',
  preset: 'frost_santa',
  enabled: true,
  animationEnabled: true,
  orbitDirection: 'ccw',
  orbitSpeedSec: 8,
});

const LiveButtonPreview: React.FC<{ theme: ButtonTheme }> = ({ theme }) => {
  const active = isThemeActive(theme);
  const meta = getPresetMeta(theme.preset);
  const previewText =
    theme.buttonText?.trim() ||
    (theme.id === 'custom_project'
      ? 'Custom Project'
      : theme.id === 'buy_now'
        ? 'Buy Now'
        : theme.id === 'add_to_cart'
          ? 'Add'
          : theme.label || 'Button Preview');

  return (
    <div className="rounded-xl bg-slate-100/90 border border-slate-200 px-6 py-7 flex items-center justify-center min-h-[104px]">
      <div className="relative inline-flex items-center justify-center">
        <div
          className={`relative overflow-hidden h-11 px-6 rounded-full flex items-center justify-center gap-2 text-sm font-bold whitespace-nowrap select-none transition-all ${
            active
              ? meta.pillClass
              : theme.id === 'buy_now'
                ? 'bg-yellow-400 text-blue-950 shadow-sm'
                : theme.id === 'add_to_cart'
                  ? 'bg-white border border-slate-200 text-slate-800'
                  : 'bg-blue-600 text-white shadow-md'
          }`}
        >
          <SeasonalButtonInner theme={theme} roundedClass="rounded-full" />
          <span className="relative z-20 leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
            {previewText}
          </span>
        </div>
        <SeasonalButtonOrbit theme={theme} />
      </div>
    </div>
  );
};

export const SeasonalButtonsManager: React.FC<SeasonalButtonsManagerProps> = ({ onNotify }) => {
  const { themes, refreshThemes } = useButtonThemes();
  const [drafts, setDrafts] = useState<Record<string, ButtonTheme>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [applyingAll, setApplyingAll] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newButton, setNewButton] = useState<ButtonTheme>(emptyNewDraft());
  const [bulkPreset, setBulkPreset] = useState<SeasonalPreset>('frost_santa');

  useEffect(() => {
    setDrafts({ ...themes });
  }, [themes]);

  const orderedButtons = (Object.values(drafts) as ButtonTheme[]).sort((a, b) => {
    const aBuiltIn = BUILTIN_IDS.has(a.id) ? 0 : 1;
    const bBuiltIn = BUILTIN_IDS.has(b.id) ? 0 : 1;
    if (aBuiltIn !== bBuiltIn) return aBuiltIn - bBuiltIn;
    return a.label.localeCompare(b.label);
  });

  const updateDraft = (id: string, patch: Partial<ButtonTheme>) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...prev[id], ...patch },
    }));
  };

  const handleSave = async (theme: ButtonTheme) => {
    setSavingId(theme.id);
    try {
      await dataService.saveButtonTheme(theme);
      await refreshThemes();
      onNotify(`Saved seasonal theme for "${theme.label}"`, 'success');
    } catch (err) {
      console.error(err);
      onNotify(
        err instanceof Error ? err.message : 'Failed to save button theme. Check Firestore rules.',
        'error'
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (id: string, label: string) => {
    setDeletingId(id);
    try {
      await dataService.deleteButtonTheme(id);
      await refreshThemes();
      onNotify(`Removed custom button "${label}"`, 'success');
    } catch (err) {
      console.error(err);
      onNotify('Failed to remove button theme', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleApplyToAll = async () => {
    setApplyingAll(true);
    try {
      const enabled = bulkPreset !== 'none';
      const targets = orderedButtons;
      for (const btn of targets) {
        await dataService.saveButtonTheme({
          ...btn,
          preset: bulkPreset,
          enabled,
          animationEnabled: enabled ? true : btn.animationEnabled,
          orbitDirection: 'ccw',
        });
      }
      await refreshThemes();
      onNotify(
        enabled
          ? `Applied "${getPresetMeta(bulkPreset).name}" to all buttons`
          : 'Reset all buttons to clean standard look',
        'success'
      );
    } catch (err) {
      console.error(err);
      onNotify('Failed to update all buttons', 'error');
    } finally {
      setApplyingAll(false);
    }
  };

  const handleAddNew = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedId = newButton.id
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const cleanedLabel = newButton.label.trim();

    if (!cleanedId || !cleanedLabel) {
      onNotify('Enter both a Button ID and Display Label.', 'error');
      return;
    }
    if (drafts[cleanedId]) {
      onNotify(`A button with ID "${cleanedId}" already exists.`, 'error');
      return;
    }

    setSavingId(cleanedId);
    try {
      await dataService.saveButtonTheme({
        ...newButton,
        id: cleanedId,
        label: cleanedLabel,
        buttonText: newButton.buttonText?.trim() || '',
      });
      await refreshThemes();
      setNewButton(emptyNewDraft());
      setShowAddForm(false);
      onNotify(`Added seasonal button "${cleanedLabel}"`, 'success');
    } catch (err) {
      console.error(err);
      onNotify(
        err instanceof Error ? err.message : 'Failed to add new button theme',
        'error'
      );
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Quick Seasonal Bulk Switch */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 md:p-6 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">Seasonal Buttons</h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Customize frosted themes, orbiting mini animations (anti-clockwise or clockwise), and
              button labels for festivals and seasonal campaigns.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 rounded-xl font-bold text-sm transition shadow-sm shrink-0"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.2} stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d={showAddForm ? 'M6 18L18 6M6 6l12 12' : 'M12 4.5v15m7.5-7.5h-15'} />
            </svg>
            {showAddForm ? 'Close Add Form' : 'Add Button'}
          </button>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 shrink-0">
            Quick Seasonal Switch:
          </span>
          <select
            value={bulkPreset}
            onChange={(e) => setBulkPreset(e.target.value as SeasonalPreset)}
            className="input-primary text-sm py-2 sm:w-72"
          >
            {SEASONAL_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleApplyToAll}
            disabled={applyingAll}
            className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-bold transition shadow-sm whitespace-nowrap"
          >
            {applyingAll ? 'Applying...' : 'Apply to All Buttons'}
          </button>
        </div>
      </div>

      {/* Add New Button Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddNew}
          className="bg-white rounded-2xl border border-blue-200 ring-1 ring-blue-100 p-5 md:p-6 shadow-sm space-y-5 animate-slide-up"
        >
          <div>
            <h3 className="text-base font-extrabold text-slate-900">Add New Seasonal Button</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Save a new button slot ID now so you can manage and preview it for upcoming seasonal
              campaigns.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Button ID <span className="text-slate-400 font-normal">(letters, numbers, _)</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. checkout_pay_now"
                value={newButton.id}
                onChange={(e) => setNewButton((prev) => ({ ...prev, id: e.target.value }))}
                className="input-primary text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Display Name</label>
              <input
                type="text"
                required
                placeholder="e.g. Checkout Pay Button"
                value={newButton.label}
                onChange={(e) => setNewButton((prev) => ({ ...prev, label: e.target.value }))}
                className="input-primary text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Custom Button Text <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                type="text"
                maxLength={40}
                placeholder="Leave blank for default text"
                value={newButton.buttonText || ''}
                onChange={(e) => setNewButton((prev) => ({ ...prev, buttonText: e.target.value }))}
                className="input-primary text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Seasonal Theme</label>
              <select
                value={newButton.preset}
                onChange={(e) =>
                  setNewButton((prev) => ({
                    ...prev,
                    preset: e.target.value as SeasonalPreset,
                    enabled: e.target.value !== 'none',
                  }))
                }
                className="input-primary text-sm"
              >
                {SEASONAL_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <LiveButtonPreview theme={newButton} />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setNewButton(emptyNewDraft());
                setShowAddForm(false);
              }}
              className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingId !== null}
              className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-bold transition shadow-sm"
            >
              Save New Button
            </button>
          </div>
        </form>
      )}

      {/* Existing Button Theme Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {orderedButtons.map((btn) => {
          const isBuiltIn = BUILTIN_IDS.has(btn.id);
          const isSaving = savingId === btn.id;
          const isDeleting = deletingId === btn.id;
          const meta = getPresetMeta(btn.preset);

          return (
            <div
              key={btn.id}
              className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col"
            >
              <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-extrabold text-slate-900 truncate">{btn.label}</h3>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full ${
                        isThemeActive(btn)
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-500 border border-slate-200'
                      }`}
                    >
                      {isThemeActive(btn) ? 'Active' : 'Standard'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">Slot ID: {btn.id}</p>
                </div>

                {!isBuiltIn && (
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => handleDelete(btn.id, btn.label)}
                    className="text-xs font-semibold text-red-600 hover:bg-red-50 px-2.5 py-1.5 rounded-lg transition shrink-0"
                  >
                    {isDeleting ? 'Removing...' : 'Remove'}
                  </button>
                )}
              </div>

              <div className="p-5 space-y-4 flex-1">
                <LiveButtonPreview theme={btn} />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Seasonal Preset
                    </label>
                    <select
                      value={btn.preset}
                      onChange={(e) =>
                        updateDraft(btn.id, {
                          preset: e.target.value as SeasonalPreset,
                          enabled: e.target.value !== 'none',
                        })
                      }
                      className="input-primary text-sm py-2"
                    >
                      {SEASONAL_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-slate-400 mt-1">{meta.orbitLabel}</p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Button Text Override
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      placeholder="Leave blank for default"
                      value={btn.buttonText || ''}
                      onChange={(e) => updateDraft(btn.id, { buttonText: e.target.value })}
                      className="input-primary text-sm py-2"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Orbit Direction
                    </label>
                    <select
                      value={btn.orbitDirection}
                      onChange={(e) =>
                        updateDraft(btn.id, {
                          orbitDirection: e.target.value as OrbitDirection,
                        })
                      }
                      className="input-primary text-sm py-2"
                    >
                      <option value="ccw">Anti-Clockwise (CCW)</option>
                      <option value="cw">Clockwise (CW)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Orbit Speed: <span className="tabular-nums">{btn.orbitSpeedSec}s</span>
                    </label>
                    <input
                      type="range"
                      min={4}
                      max={20}
                      step={1}
                      value={btn.orbitSpeedSec}
                      onChange={(e) =>
                        updateDraft(btn.id, { orbitSpeedSec: Number(e.target.value) })
                      }
                      className="w-full accent-blue-600 mt-2"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={btn.enabled}
                      onChange={(e) => updateDraft(btn.id, { enabled: e.target.checked })}
                      className="w-4 h-4 rounded accent-blue-600"
                    />
                    Enable Seasonal Style
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={btn.animationEnabled}
                      onChange={(e) => updateDraft(btn.id, { animationEnabled: e.target.checked })}
                      className="w-4 h-4 rounded accent-blue-600"
                    />
                    Enable Orbit Animation
                  </label>
                </div>
              </div>

              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleSave(btn)}
                  className="bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white px-5 py-2 rounded-lg text-sm font-bold transition shadow-sm"
                >
                  {isSaving ? 'Saving...' : 'Save Button Theme'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
