import { useId, useState } from 'react';
import type { ReactNode } from 'react';

import { themes } from '../../domain/settings';
import type { Settings } from '../../domain/settings';
import { Check } from '../../components/Check';
import { Button } from '../../components/Button';
import { EdgeSurface } from '../../components/EdgeSurface';
import { useLightTheme } from '../../components/useLightTheme';
import WakeSlider from '../../components/rb/WakeSlider';
import type { Appearance } from '../appearance';
import { MAX_SURFACE_OPACITY, MIN_SURFACE_OPACITY } from '../appearance';

const themeLabels: Record<Settings['theme'], string> = {
  system: '系统',
  light: '浅色',
  dark: '深色',
};

export type SettingsPageProps = {
  settings: Settings;
  appearance: Appearance;
  /** Presentational preferences apply, and persist, immediately. */
  onAppearanceChange: (next: Appearance) => void;
  /** The theme applies live; the existing save path persists it. */
  onThemeChange: (theme: Settings['theme']) => void;
  /** Bumped when a replace-import resets settings, so the draft follows. */
  revision?: number;
  onSave: (settings: Settings) => Promise<void>;
  onOpenTrash: () => void;
  trashCount: number;
  /** Recognition, labels, data and trash groups (#26 restyles them). */
  children?: ReactNode;
};

/**
 * Settings, grouped for scanning. The appearance group is shared with #20; the
 * recognition preference and task groups retain their V1 production behaviour.
 */
function RecognitionSection({
  settings,
  reducedMotion,
  onSave,
}: {
  settings: Settings;
  reducedMotion: boolean;
  onSave: (settings: Settings) => Promise<void>;
}) {
  const headingId = useId();
  const [recognizeMetadata, setRecognizeMetadata] = useState(settings.recognizeMetadata);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<'saved' | 'error' | null>(null);

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await onSave({ theme: settings.theme, recognizeMetadata });
      setFeedback('saved');
    } catch {
      setFeedback('error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <EdgeSurface
      as="section"
      className="setting-section"
      aria-labelledby={headingId}
      reducedMotion={reducedMotion}
    >
      <h2 id={headingId}>识别</h2>
      <form className="settings-form" aria-label="识别设置" onSubmit={handleSave}>
        <div className="setting-line">
          <Check
            className="setting-check"
            ariaLabel="启用元数据识别"
            label="启用元数据识别"
            checked={recognizeMetadata}
            disabled={saving}
            onChange={(next) => {
              setRecognizeMetadata(next);
              setFeedback(null);
            }}
            boxSize={22}
            boxRadius={9}
            strike="none"
            reducedMotion={reducedMotion}
          />
          <div className="settings-options">
            <Button type="submit" tone="primary" className="primary" disabled={saving}>
              保存偏好
            </Button>
            {feedback === 'saved' && <span role="status">偏好已保存。</span>}
            {feedback === 'error' && (
              <span role="alert" className="form-error">
                无法保存偏好，请重试。
              </span>
            )}
          </div>
        </div>
      </form>
    </EdgeSurface>
  );
}

export function SettingsPage({
  settings,
  appearance,
  revision = 0,
  onAppearanceChange,
  onThemeChange,
  onSave,
  onOpenTrash,
  trashCount,
  children,
}: SettingsPageProps) {
  const appearanceId = useId();
  const themeGroupId = useId();
  const light = useLightTheme();
  const reduced = appearance.reducedMotion;

  return (
    <div className="settings-content">
      <EdgeSurface
        as="section"
        className="setting-section"
        aria-labelledby={appearanceId}
        reducedMotion={reduced}
      >
        <h2 id={appearanceId}>外观</h2>
        <div className="setting-line">
          <span id={themeGroupId}>主题</span>
          <div className="segmented" role="radiogroup" aria-labelledby={themeGroupId}>
            {themes.map((theme) => (
              <label key={theme} className={settings.theme === theme ? 'on' : ''}>
                <input
                  type="radio"
                  name="theme"
                  value={theme}
                  checked={settings.theme === theme}
                  onChange={() => onThemeChange(theme)}
                />
                <span>{themeLabels[theme]}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="setting-line">
          <span>面板透明度</span>
          <div className="range-row">
            <WakeSlider
              className="opacity-slider"
              min={MIN_SURFACE_OPACITY}
              max={MAX_SURFACE_OPACITY}
              step={1}
              value={appearance.surfaceOpacity}
              onChange={(next) => onAppearanceChange({ ...appearance, surfaceOpacity: next })}
              bars={24}
              height={34}
              restHeight={14}
              gap={3}
              fillColor={light ? '#7c5cff' : '#c4b5fd'}
              trackColor={light ? '#ded7ee' : '#2a2140'}
              crestColor={light ? '#c2508f' : '#ff9ffc'}
              formatValue={(value) => `${value}%`}
              ariaLabel="面板透明度"
              reducedMotion={reduced}
            />
            <b aria-hidden="true">{`${appearance.surfaceOpacity}%`}</b>
          </div>
        </div>
        <div className="setting-line">
          <span>减少动效</span>
          <Check
            className="setting-check"
            ariaLabel="减少动效"
            label=""
            checked={reduced}
            onChange={(next) => onAppearanceChange({ ...appearance, reducedMotion: next })}
            boxSize={22}
            boxRadius={9}
            strike="none"
            reducedMotion={reduced}
          />
        </div>
      </EdgeSurface>

      <RecognitionSection
        key={revision}
        settings={settings}
        reducedMotion={reduced}
        onSave={onSave}
      />

      {children}

      <EdgeSurface
        as="section"
        className="setting-section"
        aria-labelledby="trash-heading"
        reducedMotion={reduced}
      >
        <h2 id="trash-heading">回收站</h2>
        <div className="setting-line">
          <span>{`保留 30 天 · 当前 ${trashCount} 项`}</span>
          <Button type="button" className="secondary" onClick={onOpenTrash}>
            打开回收站
          </Button>
        </div>
      </EdgeSurface>
    </div>
  );
}
