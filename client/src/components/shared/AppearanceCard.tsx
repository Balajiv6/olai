import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PALETTES, useTheme, type HeroStyleId, type NavStyleId, type ThemeMode, type VesselSkinId } from '../../context/ThemeContext';
import { SegmentedTabs } from '../ui';

/** Small line drawings that preview each goal / summary style. They use currentColor only. */
const PREVIEWS: Record<string, ReactNode> = {
  pouch: <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M16 14h16l4 8c2 4 2 12-4 16H16c-6-4-6-12-4-16z" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" /><path d="M18 14l-2-5h16l-2 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" /></svg>,
  jar: <svg viewBox="0 0 48 48" aria-hidden="true"><rect x="13" y="10" width="22" height="30" rx="6" fill="none" stroke="currentColor" strokeWidth="2.2" /><rect x="16" y="6" width="16" height="5" rx="2" fill="none" stroke="currentColor" strokeWidth="2.2" /></svg>,
  rings: <svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="16" fill="none" stroke="currentColor" strokeWidth="2.2" /><circle cx="24" cy="24" r="9" fill="none" stroke="currentColor" strokeWidth="2.2" /><circle cx="24" cy="24" r="3" fill="currentColor" /></svg>,
  navGlossy: <svg viewBox="0 0 48 48" aria-hidden="true"><rect x="5" y="15" width="38" height="18" rx="9" fill="none" stroke="currentColor" strokeWidth="2.2" /><circle cx="16" cy="24" r="2.2" fill="currentColor" /><circle cx="24" cy="24" r="2.2" fill="currentColor" /><circle cx="32" cy="24" r="2.2" fill="currentColor" /></svg>,
  navFocus: <svg viewBox="0 0 48 48" aria-hidden="true"><rect x="5" y="15" width="38" height="18" rx="9" fill="none" stroke="currentColor" strokeWidth="2.2" /><rect x="16" y="19" width="16" height="10" rx="5" fill="currentColor" /></svg>,
  navClassic: <svg viewBox="0 0 48 48" aria-hidden="true"><rect x="5" y="15" width="38" height="18" rx="2" fill="none" stroke="currentColor" strokeWidth="2.2" /><path d="M15 29h10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>,
  tiles: <svg viewBox="0 0 48 48" aria-hidden="true"><rect x="8" y="8" width="14" height="14" rx="4" fill="none" stroke="currentColor" strokeWidth="2.2" /><rect x="26" y="8" width="14" height="14" rx="4" fill="none" stroke="currentColor" strokeWidth="2.2" /><rect x="8" y="26" width="32" height="14" rx="4" fill="none" stroke="currentColor" strokeWidth="2.2" /></svg>,
};

function Thumb<T extends string>({ value, current, label, onPick, testId }: { value: T; current: T; label: string; onPick: (v: T) => void; testId: string }) {
  const sel = value === current;
  return (
    <button type="button" className={`pp-opt pp-opt--thumb${sel ? ' sel' : ''}`} aria-pressed={sel} data-testid={testId} onClick={() => onPick(value)}>
      <span className="pp-opt__art">{PREVIEWS[value] ?? PREVIEWS[`nav${value.charAt(0).toUpperCase()}${value.slice(1)}`] ?? PREVIEWS.pouch}</span>
      <span>{label}</span>
    </button>
  );
}

/** Appearance settings: theme mode, colour palette, and the look of goals and the home summary. */
export default function AppearanceCard() {
  const { t } = useTranslation();
  const { config, update } = useTheme();
  const modeLabel = (m: ThemeMode) => (m === 'dark' ? t('profile.themeDark') : m === 'light' ? t('profile.themeLight') : t('profile.themeAuto'));
  return (
    <div className="pp-appearance" data-testid="appearance-card">
      <p className="pp-appearance__hint">{t('profile.appearanceHint')}</p>

      <h4 className="pp-appearance__h">{t('profile.themeMode')}</h4>
      <SegmentedTabs
        ariaLabel={t('profile.themeMode')}
        value={config.mode}
        onChange={(v) => update({ mode: v as ThemeMode })}
        options={(['auto', 'light', 'dark'] as ThemeMode[]).map((m) => ({ value: m, label: modeLabel(m), testId: `mode-${m}` }))}
      />

      <h4 className="pp-appearance__h">{t('profile.palette')}</h4>
      <div className="pp-palettes">
        {PALETTES.map((p) => (
          <button key={p.id} type="button" className={`pp-palette${config.palette === p.id ? ' sel' : ''}`} aria-pressed={config.palette === p.id} data-testid={`palette-${p.id}`} onClick={() => update({ palette: p.id })}>
            <i style={{ background: `linear-gradient(135deg, ${p.a2}, ${p.a})` }} />{p.name}
          </button>
        ))}
      </div>

      <h4 className="pp-appearance__h">{t('profile.goalsLook')}</h4>
      <div className="pp-thumbs">
        {(['pouch', 'jar'] as VesselSkinId[]).map((s) => (
          <Thumb key={s} value={s} current={config.skin} testId={`skin-${s}`} onPick={(v) => update({ skin: v })} label={s === 'pouch' ? t('profile.pouch') : t('profile.jar')} />
        ))}
      </div>

      <h4 className="pp-appearance__h">{t('profile.summaryLook')}</h4>
      <div className="pp-thumbs">
        {(['pouch', 'rings', 'tiles'] as HeroStyleId[]).map((h) => (
          <Thumb key={h} value={h} current={config.hero} testId={`hero-${h}`} onPick={(v) => update({ hero: v })}
            label={h === 'pouch' ? t('profile.heroPouch') : h === 'rings' ? t('profile.heroRings') : t('profile.heroTiles')} />
        ))}
      </div>

      <h4 className="pp-appearance__h">{t('profile.menuStyle')}</h4>
      <div className="pp-thumbs">
        {(['glossy', 'focus', 'classic'] as NavStyleId[]).map((n) => (
          <Thumb key={n} value={n} current={config.navStyle} testId={`navstyle-${n}`} onPick={(v) => update({ navStyle: v })}
            label={n === 'glossy' ? t('profile.navGlossy') : n === 'focus' ? t('profile.navFocus') : t('profile.navClassic')} />
        ))}
      </div>
      <p className="pp-appearance__hint">{t('profile.menuStyleHint')}</p>
    </div>
  );
}
