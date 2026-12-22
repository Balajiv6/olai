import { useRef, useState } from 'react';
import { AudioOutlined, EditOutlined, PlusOutlined, CheckSquareOutlined, WalletOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ResponsiveModal } from '../ui';
import { useMagnetic } from '../../hooks/useMagnetic';
import { useScrolledPast } from '../../hooks/useScrolledPast';
import { useResponsive } from '../../hooks/useResponsive';
import { WeightScaleIcon } from '../Fitness/FitnessIcons';

/** Header "+" that opens a sheet of quick actions; each opens the page's own add form via `?add=1`. */
export default function QuickAddButton() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const { isDesktop } = useResponsive();
  const scrolled = useScrolledPast(24);
  useMagnetic(ref);
  const actions = [
    { id: 'expense', icon: <WalletOutlined />, label: t('dashboardUi.quickExpense'), to: '/expenses?add=1' },
    { id: 'todo', icon: <CheckSquareOutlined />, label: t('dashboardUi.quickTodo'), to: '/planner?tab=tasks&add=1' },
    { id: 'note', icon: <EditOutlined />, label: t('dashboardUi.quickNote'), to: '/planner?tab=notes&add=1' },
    { id: 'voice', icon: <AudioOutlined />, label: t('dashboardUi.quickVoice'), to: '/planner?voice=1' },
    { id: 'measurement', icon: <WeightScaleIcon />, label: t('dashboardUi.quickMeasurement'), to: '/fitness?sheet=weight' },
  ];
  return (
    <>
      <button ref={ref} type="button" className={`pp-quickadd pp-expbtn${isDesktop && !scrolled ? ' is-expanded' : ''}`} aria-label={t('dashboardUi.quickAdd')}
        aria-haspopup="dialog" aria-expanded={open} data-testid="dashboard-quick-add" onClick={() => setOpen(true)}>
        <PlusOutlined className="pp-quickadd__icon" />
        <span className="pp-expbtn__label">{t('dashboardUi.quickAdd')}</span>
      </button>
      <ResponsiveModal open={open} onClose={() => setOpen(false)} title={t('dashboardUi.quickAddTitle')} size="sm" testId="quick-add-sheet">
        <div className="pp-quickgrid">
          {actions.map((a) => (
            <button key={a.id} type="button" className="pp-quickcard" data-testid={`quick-add-${a.id}`} onClick={() => { setOpen(false); navigate(a.to); }}>
              <span className="pp-quickcard__icon" aria-hidden="true">{a.icon}</span>
              {a.label}
            </button>
          ))}
        </div>
      </ResponsiveModal>
    </>
  );
}
