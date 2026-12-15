import { useState, useEffect } from 'react';
import {
  FiSun,
  FiMoon,
  FiMonitor as FiAutoTheme,
  FiRotateCcw,
  FiSave,
  FiCheckCircle,
} from 'react-icons/fi';
import { useAnalytics } from '../../hooks/useAnalytics';
import api from '../../services/api';
import { APP_STATE_SCOPES, emitStateChanged, emitThemeChanged } from '../../utils/appEvents';
import { normalizeThemePreference, saveThemePreference, getStoredThemePreference } from '../../utils/theme';
import { syncUiSoundsFromPreference } from '../../utils/uiSounds';
import { Sk } from '../../components/common/Skeletons';
import VoicePicker from '../../components/voice/VoicePicker';
import { dataSaverEnabled, setDataSaver } from '../../services/offlineStore';
import './Settings.css';
import './SettingsFun.css';

const DEFAULT_PREFERENCES = {
  difficulty_level: 'intermediate',
  learning_style: 'visual',
  daily_goal_minutes: 60,
  text_size: 'medium',
  theme: 'auto',
  reduced_motion: false,
  ui_sounds: true,
  show_profile: true,
  show_progress: true,
  email_notifications: true,
  push_notifications: true,
  auto_update_academic_state: true,
};

const THEME_EMOJI = { light: '☀️', dark: '🌙', auto: '🌗' };
const THEME_HINT = { light: 'Bright and sunny', dark: 'Easy at night', auto: 'Follows your device' };

const themes = [
  { value: 'light', label: 'Light', icon: <FiSun /> },
  { value: 'dark', label: 'Dark', icon: <FiMoon /> },
  { value: 'auto', label: 'Auto', icon: <FiAutoTheme /> },
];

export default function Preferences() {
  const { trackEvent } = useAnalytics();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const [lessData, setLessData] = useState(dataSaverEnabled);

  useEffect(() => {
    loadPreferences();
  }, []);

  const loadPreferences = async () => {
    setLoading(true);
    try {
      const data = await api.user.getPreferences();
      if (data?.success) {
        const savedPreferences = {
          ...DEFAULT_PREFERENCES,
          ...(data.preferences || {}),
        };
        // Show the currently active theme (from localStorage), not the server-saved value.
        // Calling saveThemePreference/emitThemeChanged here would override whatever the
        // user set via the header toggle, switching the page theme unexpectedly.
        savedPreferences.theme = getStoredThemePreference();
        setPreferences(savedPreferences);
        syncUiSoundsFromPreference(savedPreferences.ui_sounds !== false);
        trackEvent('preferences_loaded');
      }
    } catch (error) {
      console.error('Error loading preferences:', error);
      setError(error.message || 'Unable to load preferences.');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (key, value) => {
    const nextValue = key === 'theme' ? normalizeThemePreference(value) : value;

    setPreferences((prev) => ({
      ...prev,
      [key]: nextValue,
    }));

    if (key === 'theme') {
      const { preference, resolved } = saveThemePreference(nextValue);
      emitThemeChanged(preference);
      emitStateChanged([APP_STATE_SCOPES.PREFERENCES], {
        source: 'settings.preferences.theme',
      });
      trackEvent('preference_changed', { key, value: preference, applied_theme: resolved });
      return;
    }

    if (key === 'ui_sounds') {
      syncUiSoundsFromPreference(Boolean(nextValue));
    }

    trackEvent('preference_changed', { key, value: nextValue });
  };

  const savePreferences = async () => {
    setSaving(true);
    setSuccess('');
    setError('');

    try {
      const data = await api.user.updatePreferences(preferences);
      if (data?.success) {
        const savedPreferences = {
          ...DEFAULT_PREFERENCES,
          ...(data.preferences || preferences),
        };
        setPreferences(savedPreferences);
        saveThemePreference(savedPreferences.theme);
        emitThemeChanged(savedPreferences.theme);
        syncUiSoundsFromPreference(savedPreferences.ui_sounds !== false);
        emitStateChanged([APP_STATE_SCOPES.PREFERENCES], {
          source: 'settings.preferences.save',
        });
        setSuccess('Preferences saved.');
        trackEvent('preferences_saved', { preferences: savedPreferences });
      } else {
        throw new Error(data?.error || 'Unable to save preferences.');
      }
    } catch (error) {
      console.error('Error saving preferences:', error);
      setError(error.message || 'Unable to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  const resetToDefaults = () => {
    setPreferences(DEFAULT_PREFERENCES);
    saveThemePreference(DEFAULT_PREFERENCES.theme);
    emitThemeChanged(DEFAULT_PREFERENCES.theme);
    syncUiSoundsFromPreference(DEFAULT_PREFERENCES.ui_sounds !== false);
    emitStateChanged([APP_STATE_SCOPES.PREFERENCES], {
      source: 'settings.preferences.reset',
    });
    setSuccess('');
    setError('');
    trackEvent('preferences_reset');
  };

  if (loading) {
    return (
      <div className="sk-rows" role="status" aria-busy="true">
        <span className="sk-sr">Loading your settings…</span>
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="sk-card sk-row" aria-hidden="true">
            <div className="sk-stack"><Sk w="min(12rem, 55%)" h="1rem" /><Sk w="min(18rem, 75%)" h="0.75rem" /></div>
            <Sk w="2.75rem" h="1.5rem" className="sk--button" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="preferences-settings st-panel">
      <header className="st-panel__head">
        <span className="st-panel__emoji" aria-hidden="true">🎨</span>
        <div>
          <h2>Looks &amp; sounds</h2>
          <p>Light or dark, sounds on or off, and the voice that reads to you. Make Learnda feel like yours.</p>
        </div>
      </header>

      {/* Theme: three picture cards, each a tiny preview of the app */}
      <section className="st-card st-looks" aria-labelledby="st-theme-title">
        <h3 id="st-theme-title" className="st-card__title">Pick your colours</h3>
        <div className="st-themes" role="radiogroup" aria-labelledby="st-theme-title">
          {themes.map((theme) => {
            const on = preferences.theme === theme.value;
            return (
              <button
                key={theme.value}
                type="button"
                role="radio"
                aria-checked={on}
                className={`st-theme st-theme--${theme.value}${on ? ' is-on' : ''}`}
                onClick={() => handleChange('theme', theme.value)}
              >
                <span className="st-theme__preview" aria-hidden="true">
                  <span className="st-theme__bar" />
                  <span className="st-theme__line" />
                  <span className="st-theme__line st-theme__line--short" />
                  <span className="st-theme__emoji">{THEME_EMOJI[theme.value]}</span>
                </span>
                <span className="st-theme__label">{theme.label}</span>
                <span className="st-theme__hint">{THEME_HINT[theme.value]}</span>
                {on && <span className="st-theme__tick" aria-hidden="true">✓</span>}
              </button>
            );
          })}
        </div>
      </section>

      {/* Sounds */}
      <section className="st-card st-toggle-card">
        <span className="st-toggle-card__emoji" aria-hidden="true">{preferences.ui_sounds ? '🔊' : '🔇'}</span>
        <div className="st-toggle-card__copy">
          <h3 className="st-card__title" id="st-sounds-title">Fun sounds</h3>
          <p className="st-muted">Little dings and pops when you tap, finish a lesson or win.</p>
        </div>
        <label className="st-switch" title={preferences.ui_sounds ? 'Turn off sounds' : 'Turn on sounds'}>
          <input
            type="checkbox"
            aria-labelledby="st-sounds-title"
            checked={Boolean(preferences.ui_sounds)}
            onChange={(e) => handleChange('ui_sounds', e.target.checked)}
          />
          <span className="st-switch__track" aria-hidden="true"><span className="st-switch__knob" /></span>
        </label>
      </section>

      {/* Data saver: a device setting, applied straight away (not with Save) */}
      <section className="st-card st-toggle-card">
        <span className="st-toggle-card__emoji" aria-hidden="true">{lessData ? '🐢' : '📶'}</span>
        <div className="st-toggle-card__copy">
          <h3 className="st-card__title" id="st-data-title">Use less data</h3>
          <p className="st-muted">Learnda gets fewer lessons ready ahead of time and uses your device’s own voice to read aloud. Lessons you open still work without internet.</p>
        </div>
        <label className="st-switch" title={lessData ? 'Use data normally' : 'Use less data'}>
          <input
            type="checkbox"
            aria-labelledby="st-data-title"
            checked={lessData}
            onChange={(e) => { setDataSaver(e.target.checked); setLessData(e.target.checked); trackEvent('preference_changed', { key: 'data_saver', value: e.target.checked }); }}
          />
          <span className="st-switch__track" aria-hidden="true"><span className="st-switch__knob" /></span>
        </label>
      </section>

      {/* Read-aloud voice: saved on this device as soon as it is tapped */}
      <section className="st-card" aria-labelledby="st-voice-title">
        <h3 id="st-voice-title" className="st-card__title">Who reads to you</h3>
        <p className="st-muted">Pick the voice that reads your lessons aloud.</p>
        <VoicePicker />
      </section>

      {/* Moving up */}
      <section className="st-card st-toggle-card st-toggle-card--info">
        <span className="st-toggle-card__emoji" aria-hidden="true">🎒</span>
        <div className="st-toggle-card__copy">
          <h3 className="st-card__title">Moving up a class</h3>
          <p className="st-muted">When the school year ends, you move up by yourself. Your old classes stay open for revision.</p>
        </div>
        <span className="st-pill">Automatic</span>
      </section>

      {success && <p className="st-success" role="status"><FiCheckCircle aria-hidden="true" /> {success}</p>}
      {error && <p className="st-error" role="alert">{error}</p>}

      <div className="st-actions st-actions--split">
        <button className="st-btn st-btn--soft" onClick={resetToDefaults} disabled={saving} type="button">
          <FiRotateCcw aria-hidden="true" /> Start again
        </button>
        <button className="st-btn st-btn--primary" onClick={savePreferences} disabled={saving} type="button">
          <FiSave aria-hidden="true" /> {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  );
}
