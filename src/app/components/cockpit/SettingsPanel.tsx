'use client';

import { useState, useEffect, useCallback } from 'react';
import { UserSettings } from '@/app/types/index';

interface SettingsPanelProps {
  userId: string | null;
  disabled: boolean;
}

export default function SettingsPanel({ userId, disabled }: SettingsPanelProps) {
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ success: boolean; text: string } | null>(null);

  // Fetch user settings when userId changes
  const fetchSettings = useCallback(async () => {
    if (!userId) {
      setSettings(null);
      return;
    }

    setLoading(true);
    setMessage(null);

    try {
      const res = await fetch(`/api/cockpit/settings?userId=${userId}`);
      if (!res.ok) throw new Error('Failed to fetch settings');

      const data = await res.json();
      setSettings(data.settings);
    } catch (err) {
      setMessage({ success: false, text: err instanceof Error ? err.message : 'Failed to load settings' });
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const handleSave = async () => {
    if (!userId || !settings) return;

    setSaving(true);
    setMessage(null);

    try {
      const res = await fetch('/api/cockpit/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          notification: settings.notification,
          location: settings.location,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error?.message || 'Failed to save settings');
      }

      setMessage({ success: true, text: 'Settings saved successfully' });
    } catch (err) {
      setMessage({ success: false, text: err instanceof Error ? err.message : 'Failed to save settings' });
    } finally {
      setSaving(false);
    }
  };

  const updateNotificationSetting = <K extends keyof UserSettings['notification']>(
    key: K,
    value: UserSettings['notification'][K]
  ) => {
    if (!settings) return;
    setSettings({
      ...settings,
      notification: {
        ...settings.notification,
        [key]: value,
      },
    });
  };

  const updateLocationSetting = <K extends keyof UserSettings['location']>(
    key: K,
    value: UserSettings['location'][K]
  ) => {
    if (!settings) return;
    setSettings({
      ...settings,
      location: {
        ...settings.location,
        [key]: value,
      },
    });
  };

  if (disabled && !userId) {
    return (
      <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="mb-4 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
          Settings
        </h2>
        <div className="rounded bg-yellow-100 p-3 text-sm text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400">
          Select a user to manage settings
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
          Settings
        </h2>
        {!loading && settings && (
          <button
            onClick={handleSave}
            disabled={saving}
            className="rounded bg-blue-600 px-4 py-1.5 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        )}
      </div>

      {loading && (
        <div className="py-8 text-center text-zinc-500">Loading settings...</div>
      )}

      {!loading && settings && (
        <div className="space-y-6">
          {/* Notification TTS Settings */}
          <div>
            <h3 className="mb-3 text-sm font-medium text-zinc-900 dark:text-zinc-100">
              Notification TTS
            </h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-sm text-zinc-700 dark:text-zinc-300">Enable TTS</label>
                <input
                  type="checkbox"
                  checked={settings.notification.enabled}
                  onChange={(e) => updateNotificationSetting('enabled', e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-500">Max Length (characters)</label>
                <input
                  type="number"
                  min="1"
                  max="1000"
                  value={settings.notification.maxLength}
                  onChange={(e) => updateNotificationSetting('maxLength', parseInt(e.target.value) || 200)}
                  className="w-full rounded border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                />
              </div>
              <div className="flex items-center justify-between">
                <label className="text-sm text-zinc-700 dark:text-zinc-300">Include Title</label>
                <input
                  type="checkbox"
                  checked={settings.notification.includeTitle}
                  onChange={(e) => updateNotificationSetting('includeTitle', e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-600"
                />
              </div>
              <div className="flex items-center justify-between">
                <label className="text-sm text-zinc-700 dark:text-zinc-300">Include Body</label>
                <input
                  type="checkbox"
                  checked={settings.notification.includeBody}
                  onChange={(e) => updateNotificationSetting('includeBody', e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-600"
                />
              </div>
            </div>
          </div>

          <hr className="border-zinc-200 dark:border-zinc-800" />

          {/* Location Settings */}
          <div>
            <h3 className="mb-3 text-sm font-medium text-zinc-900 dark:text-zinc-100">
              Location
            </h3>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs text-zinc-500">クールタイム（分）</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={Math.round(settings.location.coolTime / 60000)}
                  onChange={(e) => {
                    const minutes = parseInt(e.target.value, 10);
                    if (Number.isNaN(minutes)) return;
                    updateLocationSetting('coolTime', Math.max(0, minutes) * 60000);
                  }}
                  className="w-full rounded border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                />
                <p className="mt-1 text-xs text-zinc-500">同じ場所で通知しない時間（デフォルト: 30分）</p>
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-500">Search Radius (meters)</label>
                <input
                  type="number"
                  min="1"
                  max="10000"
                  value={settings.location.searchRadius}
                  onChange={(e) => updateLocationSetting('searchRadius', parseInt(e.target.value) || 100)}
                  className="w-full rounded border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                />
                <p className="mt-1 text-xs text-zinc-500">Default: 100 (meters)</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Message */}
      {message && (
        <div
          className={`mt-4 rounded p-2 text-sm ${
            message.success
              ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
              : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
          }`}
        >
          {message.text}
        </div>
      )}
    </div>
  );
}
