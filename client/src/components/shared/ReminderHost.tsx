import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import ReminderBanner from './ReminderBanner';
import ReminderService from '../../services/ReminderService';
import { useReminderEngine } from '../../hooks/useReminderEngine';
import { useReminderPlan, useReminderSync } from '../../hooks/useReminderSync';
import { useCalendarSync } from '../../hooks/useCalendarSync';

/** App-wide reminder plumbing: native schedule sync, web timer engine, tap handling and the in-app banner. */
export default function ReminderHost() {
  const navigate = useNavigate();
  const { items, master } = useReminderPlan();
  const native = ReminderService.isNative();
  useReminderSync(items, native);
  useReminderEngine(items, !native && master);
  useCalendarSync(native ? items.length : 0);
  useEffect(() => ReminderService.onTap((x) => navigate(x.kind === 'calendar' ? '/planner?tab=calendar' : x.kind === 'water' ? '/fitness?sheet=water' : '/fitness')), [navigate]);
  return <ReminderBanner />;
}
