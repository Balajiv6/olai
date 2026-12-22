import { useEffect, useState, type ReactNode } from 'react';
import { App, Button, Switch, TimePicker } from 'antd';
import { BellOutlined, CoffeeOutlined, DownOutlined, FireOutlined, WarningOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { Chip, ResponsiveModal, SegmentedTabs } from '../ui';
import { DropletIcon, DumbbellIcon, FootprintsIcon } from './FitnessIcons';
import type { FitnessModel } from './useFitnessModel';
import type { ReminderSettings } from '../../types';
import ReminderService, { type ReminderPermission } from '../../services/ReminderService';
import { useReminderPlan, useReminderSyncError } from '../../hooks/useReminderSync';
import { DEFAULT_REMINDERS } from '../../constants/fitness';
import { formatClock, isoWeekday } from '../../utils/fitnessHub';
import { nextDueAt, type ReminderKind } from '../../utils/reminders';

const KINDS: ReminderKind[] = ['water', 'stand', 'daily', 'workout', 'meal'];
const INTERVALS = [30, 45, 60, 90, 120];
const LEADS = [0, 5, 10, 15];
const ICON: Record<ReminderKind, ReactNode> = {
  water: <DropletIcon />, stand: <FootprintsIcon />, daily: <FireOutlined />, workout: <DumbbellIcon />, meal: <CoffeeOutlined />,
};
const D = DEFAULT_REMINDERS;
const at = (hhmm: string) => dayjs(`2000-01-01 ${hhmm}`);

type Cfg = Required<Pick<ReminderSettings, 'quiet' | 'water' | 'stand' | 'daily' | 'workout' | 'meal'>> & { master: boolean };

interface Props { m: FitnessModel; now: Date; locale: string; onClose: () => void }

export default function RemindersSheet({ m, now, locale, onClose }: Props) {
  const { message } = App.useApp();
  const { t } = useTranslation();
  const plan = useReminderPlan();
  const syncError = useReminderSyncError();
  const [open, setOpen] = useState<ReminderKind | null>(null);
  const [perm, setPerm] = useState<ReminderPermission>('prompt');
  const native = ReminderService.isNative();
  const r = m.prefs.reminders;

  const cfg: Cfg = {
    master: !!r?.master,
    quiet: r?.quiet ?? { ...D.quiet },
    water: r?.water ?? { ...D.water },
    stand: r?.stand ?? { ...D.stand },
    daily: r?.daily ?? { on: D.daily.on, times: [...D.daily.times] },
    workout: r?.workout ?? { ...D.workout },
    meal: r?.meal ?? { ...D.meal },
  };
  const update = (patch: Partial<ReminderSettings>) => { void m.setPrefs({ reminders: { ...cfg, ...patch } }); };

  useEffect(() => {
    let alive = true;
    ReminderService.checkPermission().then((p) => { if (alive) setPerm(p); });
    return () => { alive = false; };
  }, []);

  const askPermission = async () => {
    const res = await ReminderService.requestPermission();
    setPerm(res === 'granted' ? 'granted' : res);
    return res;
  };

  const setMaster = async (on: boolean) => {
    update({ master: on });
    if (on && perm !== 'granted') await askPermission();
  };

  const setKind = async <K extends ReminderKind>(kind: K, patch: Partial<NonNullable<ReminderSettings[K]>>) => {
    const next = { ...cfg[kind], ...patch } as NonNullable<ReminderSettings[K]>;
    update({ [kind]: next } as Partial<ReminderSettings>);
    if ((patch as { on?: boolean }).on && !cfg.master) update({ [kind]: next, master: true } as Partial<ReminderSettings>);
    if ((patch as { on?: boolean }).on && perm !== 'granted' && perm !== 'unsupported') await askPermission();
  };

  const test = async () => {
    try { await ReminderService.sendTest(); message.success(t('fitnessHub.remTestSent')); } catch { message.error(t('fitnessHub.remSyncFailed')); }
  };

  const summary = (k: ReminderKind): string => {
    switch (k) {
      case 'water': case 'stand': {
        const c = cfg[k];
        return `${t('fitnessHub.remEvery', { min: c.intervalMin })}, ${t('fitnessHub.remBetween', { from: formatClock(c.start, locale), to: formatClock(c.end, locale) })}`;
      }
      case 'daily': return cfg.daily.times.map((x) => formatClock(x, locale)).join(', ');
      case 'workout': return formatClock(cfg.workout.time, locale);
      default: return t('fitnessHub.remMealLead', { min: cfg.meal.leadMin });
    }
  };

  const picker = (value: string, onChange: (v: string) => void, testId: string, label: string) => (
    <TimePicker format="HH:mm" minuteStep={5} needConfirm={false} allowClear={false} value={at(value)} aria-label={label} data-testid={testId}
      onChange={(v) => v && onChange(v.format('HH:mm'))} />
  );

  const controls = (k: ReminderKind): ReactNode => {
    if (k === 'water' || k === 'stand') {
      const c = cfg[k];
      return (
        <>
          <SegmentedTabs size="sm" value={String(c.intervalMin)} onChange={(v) => setKind(k, { intervalMin: Number(v) } as never)}
            options={INTERVALS.map((n) => ({ value: String(n), label: String(n), testId: `rem-interval-${k}-${n}` }))} />
          <div className="ft-sheet__inline">
            {picker(c.start, (v) => setKind(k, { start: v } as never), `rem-start-${k}`, t('fitnessHub.remFrom'))}
            {picker(c.end, (v) => setKind(k, { end: v } as never), `rem-end-${k}`, t('fitnessHub.remTo'))}
          </div>
          {k === 'stand' && (
            <div className="ft-sheet__inline">
              <Switch checked={!!cfg.stand.weekdaysOnly} onChange={(v) => setKind('stand', { weekdaysOnly: v })} aria-label={t('fitnessHub.remWeekdaysOnly')} data-testid="rem-weekdays-stand" />
              <span>{t('fitnessHub.remWeekdaysOnly')}</span>
            </div>
          )}
        </>
      );
    }
    if (k === 'daily') {
      const [a, b] = cfg.daily.times;
      return (
        <div className="ft-sheet__inline">
          {picker(a ?? D.daily.times[0], (v) => setKind('daily', { times: b ? [v, b] : [v] }), 'rem-daily-1', t('fitnessHub.remAt'))}
          {b
            ? <>{picker(b, (v) => setKind('daily', { times: [a, v] }), 'rem-daily-2', t('fitnessHub.remAt'))}<Button type="text" onClick={() => setKind('daily', { times: [a] })} data-testid="rem-daily-remove">{t('common.delete')}</Button></>
            : <Button type="text" onClick={() => setKind('daily', { times: [a ?? D.daily.times[0], '12:00'] })} data-testid="rem-daily-add">{t('fitnessHub.remAddTime')}</Button>}
        </div>
      );
    }
    if (k === 'workout') {
      return (
        <>
          {picker(cfg.workout.time, (v) => setKind('workout', { time: v }), 'rem-workout-time', t('fitnessHub.remAt'))}
          {m.planned.length === 0 && plan.items.every((i) => i.kind !== 'workout') && <p className="ft-muted">{t('fitnessHub.remNoWorkoutDays')}</p>}
        </>
      );
    }
    return (
      <SegmentedTabs size="sm" value={String(cfg.meal.leadMin)} onChange={(v) => setKind('meal', { leadMin: Number(v) })}
        options={LEADS.map((n) => ({ value: String(n), label: String(n), testId: `rem-lead-${n}` }))} />
    );
  };

  const wd = isoWeekday(now);
  const perDay = plan.items.filter((i) => i.weekday === undefined || i.weekday === wd).length;
  const next = plan.items.length ? new Date(Math.min(...plan.items.map((i) => nextDueAt(i, now).getTime()))) : null;
  const status = perm === 'unsupported' ? t('fitnessHub.remWebNote') : perm === 'denied' ? t('fitnessHub.remDenied') : perm === 'granted' ? t('fitnessHub.remAllowed') : t('fitnessHub.remNeedsPermission');

  return (
    <ResponsiveModal open onClose={onClose} title={t('fitnessHub.remindersTitle')} size="md" detents="full" testId="reminders-sheet">
      <div className="ft-sheet">
        <section className="ft-sheet__group">
          <div className="ft-sheet__row">
            <label htmlFor="rem-master" className="ft-sheet__h">{t('fitnessHub.remMaster')}</label>
            <Switch id="rem-master" checked={cfg.master} onChange={setMaster} data-testid="rem-master" />
          </div>
          <p className="ft-muted" data-testid="rem-status"><BellOutlined aria-hidden="true" /> {status}</p>
          {perm !== 'granted' && perm !== 'unsupported' && <Button onClick={askPermission} data-testid="rem-permission">{t('fitnessHub.remAllow')}</Button>}
          <p className="ft-muted">{native ? t('fitnessHub.remInexact') : t('fitnessHub.remWebNote')}</p>
          {syncError && <div className="pp-fit__warn" role="alert" data-testid="rem-sync-error"><WarningOutlined aria-hidden="true" /> {t('fitnessHub.remSyncFailed')}</div>}
        </section>

        <ul className="ft-rem">
          {KINDS.map((k) => {
            const on = cfg[k].on;
            const expanded = open === k;
            return (
              <li key={k} className={`ft-rem__item${expanded ? ' is-open' : ''}`} data-testid={`rem-row-${k}`}>
                <div className="ft-rem__head">
                  <button type="button" className="ft-rem__main" aria-expanded={expanded} aria-controls={`rem-panel-${k}`} onClick={() => setOpen(expanded ? null : k)}>
                    <span className="ft-legend__icon" aria-hidden="true">{ICON[k]}</span>
                    <span className="ft-legend__text">
                      <span className="ft-legend__label">{t(`fitnessHub.rem${k[0].toUpperCase()}${k.slice(1)}`)}</span>
                      <span className="ft-timeline__sub">{summary(k)}</span>
                    </span>
                    <DownOutlined className="ft-rem__chev" aria-hidden="true" />
                  </button>
                  <Switch checked={on} onChange={(v) => setKind(k, { on: v } as never)} aria-label={t(`fitnessHub.rem${k[0].toUpperCase()}${k.slice(1)}`)} data-testid={`rem-toggle-${k}`} />
                </div>
                <div className="ft-rem__panel" id={`rem-panel-${k}`} inert={!expanded}>
                  <div className="ft-rem__inner">{controls(k)}</div>
                </div>
              </li>
            );
          })}
        </ul>

        <section className="ft-sheet__group">
          <h3 className="ft-sheet__h">{t('fitnessHub.remQuiet')}</h3>
          <p className="ft-muted">{t('fitnessHub.remQuietHint')}</p>
          <div className="ft-sheet__inline">
            {picker(cfg.quiet.start, (v) => update({ quiet: { ...cfg.quiet, start: v } }), 'rem-quiet-start', t('fitnessHub.remFrom'))}
            {picker(cfg.quiet.end, (v) => update({ quiet: { ...cfg.quiet, end: v } }), 'rem-quiet-end', t('fitnessHub.remTo'))}
          </div>
        </section>

        <section className="ft-sheet__group">
          <p className="ft-muted" data-testid="rem-count">{t('fitnessHub.remToday', { count: perDay })}{next ? ` \u00b7 ${t('fitnessHub.remNext', { time: new Intl.DateTimeFormat(locale, { weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(next) })}` : ''}</p>
          {plan.thinned.length > 0 && (
            <Chip tone="warn" icon={<WarningOutlined />}><span data-testid="rem-budget-note">{t('fitnessHub.remBudget', { kinds: plan.thinned.map((k) => t(`fitnessHub.rem${k[0].toUpperCase()}${k.slice(1)}`)).join(', ') })}</span></Chip>
          )}
          {plan.capped > 0 && (
            <Chip tone="warn" icon={<WarningOutlined />}><span data-testid="rem-capped-note">{t('fitnessHub.remCapped', { count: plan.capped })}</span></Chip>
          )}
          <Button onClick={test} data-testid="rem-test">{t('fitnessHub.remTest')}</Button>
        </section>
      </div>
    </ResponsiveModal>
  );
}
