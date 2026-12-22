import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Popover } from 'antd';
import { BellOutlined, CalendarOutlined, ClockCircleOutlined, EnvironmentOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { useAppData } from '../../context/AppContext';
import { useResponsive } from '../../hooks/useResponsive';
import { NotificationService } from '../../services/NotificationService';
import { formatDate } from '../../utils/format';
import { Chip, ResponsiveModal } from '../ui';

/** Bell with badge. Desktop: popover. Mobile and tablet: bottom sheet. Tokens only, text from i18n. */
export default function NotificationBell({ testId }: { testId: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data } = useAppData();
  const { isDesktop } = useResponsive();
  const [open, setOpen] = useState(false);

  const upcoming = useMemo(() => {
    const now = dayjs();
    return (data?.todos || [])
      .filter((x) => x.isAppointment && x.appointmentDate && x.status !== 'done')
      .filter((x) => { const d = dayjs(x.appointmentDate); return d.isAfter(now) || d.isSame(now, 'day'); })
      .sort((a, b) => dayjs(a.appointmentDate!).diff(dayjs(b.appointmentDate!)))
      .slice(0, 5);
  }, [data?.todos]);

  const alertCount = useMemo(() => {
    if (!data?.todos) return 0;
    const alerts = NotificationService.getUpcomingAppointmentAlerts(data.todos);
    return alerts.dueToday.length + alerts.dueTomorrow.length;
  }, [data?.todos]);

  const [rocking, setRocking] = useState(false);
  const prevCount = useRef(alertCount);
  useEffect(() => {
    if (alertCount <= prevCount.current) { prevCount.current = alertCount; return undefined; }
    prevCount.current = alertCount;
    setRocking(true);
    const id = setTimeout(() => setRocking(false), 500);
    return () => clearTimeout(id);
  }, [alertCount]);

  const goTodos = () => { setOpen(false); navigate('/planner?tab=appointments'); };

  const content = (
    <div className="pp-notif" data-testid="notification-panel">
      {upcoming.length === 0 ? (
        <div className="pp-notif__empty"><CalendarOutlined aria-hidden="true" /><div>{t('notifications.none')}</div></div>
      ) : (
        <>
          <div className="pp-notif__title">{t('notifications.upcoming', { count: upcoming.length })}</div>
          <div className="pp-notif__list">
            {upcoming.map((a) => {
              const d = dayjs(a.appointmentDate!);
              const today = dayjs().startOf('day');
              const isToday = d.startOf('day').isSame(today);
              const isTomorrow = d.startOf('day').isSame(today.add(1, 'day'));
              return (
                <button type="button" key={a.id} className="pp-notif__row" onClick={goTodos}>
                  <CalendarOutlined className="pp-notif__icon" aria-hidden="true" />
                  <span className="pp-notif__main">
                    <span className="pp-notif__name">
                      <span>{a.name}</span>
                      {isToday && <Chip tone="bad" size="sm">{t('tag.today')}</Chip>}
                      {isTomorrow && <Chip tone="warn" size="sm">{t('tag.tomorrow')}</Chip>}
                    </span>
                    <span className="pp-notif__meta">
                      {formatDate(d.toISOString())}
                      {a.appointmentTime && <> {'·'} <ClockCircleOutlined aria-hidden="true" /> {a.appointmentTime}</>}
                    </span>
                    {a.appointmentLocation && <span className="pp-notif__meta"><EnvironmentOutlined aria-hidden="true" /> {a.appointmentLocation}</span>}
                    {(a.alertDayBefore || a.alert30MinsBefore || a.alert15MinsBefore) && (
                      <span className="pp-notif__meta pp-notif__meta--warn"><BellOutlined aria-hidden="true" /> {t('notifications.alertsOn')}</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          <button type="button" className="pp-notif__all" onClick={goTodos}>{t('notifications.viewAll')} {'→'}</button>
        </>
      )}
    </div>
  );

  const trigger = (
    <Badge count={alertCount} size="small" offset={[-4, 4]}>
      <button type="button" className="pp-iconbtn" aria-label={t('nav.notifications')} aria-haspopup="dialog" data-testid={testId}
        onClick={isDesktop ? undefined : () => setOpen(true)}>
        <BellOutlined className={rocking ? 'pp-bell-rock' : undefined} />
      </button>
    </Badge>
  );

  if (!isDesktop) {
    return (
      <>
        {trigger}
        <ResponsiveModal open={open} onClose={() => setOpen(false)} title={t('nav.notifications')} testId="notification-sheet">{content}</ResponsiveModal>
      </>
    );
  }
  return <Popover content={content} title={null} trigger="click" open={open} onOpenChange={setOpen} placement="bottomRight" arrow={false}>{trigger}</Popover>;
}
