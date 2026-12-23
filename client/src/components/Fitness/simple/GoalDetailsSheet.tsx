import { App, Button } from 'antd';
import { BellOutlined, DeleteOutlined, EditOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { ResponsiveModal } from '../../ui';
import type { FitnessGoal } from '../../../types';
import { fibreTarget, shownTargets } from '../../../utils/diet/nutrition';
import { nutrientLine } from './nutrientLine';
import type { FitnessModel } from '../useFitnessModel';
import { formatInt, formatKg, formatVolumeL } from './format';

interface Props { m: FitnessModel; goal: FitnessGoal; nowKg: number; locale: string; onClose: () => void; onChange: () => void; onReminders: () => void }

export default function GoalDetailsSheet({ m, goal, nowKg, locale, onClose, onChange, onReminders }: Props) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const remove = () => modal.confirm({
    title: t('fitGoal.delete'), content: t('fitGoal.deleteConfirm'), okText: t('common.delete'), cancelText: t('common.cancel'), okButtonProps: { danger: true },
    onOk: async () => { await m.setPrefs({ goal: undefined }); onClose(); },
  });
  const target = shownTargets(m.fitnessPlan?.diet?.targets, m.key);
  const weekdays = goal.gymDays.map((n) => new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(new Date(2024, 0, n))).join(', ');
  return (
    <ResponsiveModal open onClose={onClose} title={t(`fitGoal.title_${goal.kind}`, { kg: formatKg(Math.abs(goal.currentKg - goal.targetKg), locale) })} size="md" testId="goal-details">
      <div className="fs-sheet">
        <dl className="fs-facts">
          <div><dt>{t('fitGoal.from')}</dt><dd>{formatKg(goal.currentKg, locale)} kg</dd></div>
          <div><dt>{t('fitGoal.now')}</dt><dd>{formatKg(nowKg, locale)} kg</dd></div>
          <div><dt>{t('fitGoal.goal')}</dt><dd>{formatKg(goal.targetKg, locale)} kg</dd></div>
        </dl>
        <section className="fs-block" data-testid="goal-daily">
          <b>{t('fitGoal.goalDaily')}</b>
          <p className="ft-muted">
            {[`${formatInt(m.stepGoal, locale)} ${t('fitGoal.steps').toLowerCase()}`, m.waterTarget ? formatVolumeL(m.waterTarget, locale) : '', m.kcalTarget ? `${formatInt(m.kcalTarget, locale)} kcal` : '', weekdays ? `${t('fitGoal.gym')}: ${weekdays}` : t('fitGoal.home')].filter(Boolean).join(' · ')}
          </p>
          {target && <p className="ft-muted">{nutrientLine(t, { ...target, fibreG: fibreTarget(target.kcal) })}</p>}
        </section>
        <Button block icon={<EditOutlined />} onClick={onChange} data-testid="goal-edit">{t('fitGoal.change')}</Button>
        <Button block icon={<BellOutlined />} onClick={onReminders} data-testid="goal-reminders">{t('fitGoal.reminders')}</Button>
        <Button block danger type="text" icon={<DeleteOutlined />} onClick={remove} data-testid="goal-delete">{t('fitGoal.delete')}</Button>
      </div>
    </ResponsiveModal>
  );
}
