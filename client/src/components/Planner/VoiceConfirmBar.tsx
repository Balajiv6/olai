import { AudioOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useTranslation } from 'react-i18next';
import { SegmentedTabs } from '../ui';
import type { VoiceKind } from '../../utils/voiceCommand';

export interface VoiceConfirmBarProps {
  heard: string;
  kind: VoiceKind;
  low: boolean;
  onKind: (kind: VoiceKind) => void;
  onRedo: () => void;
}

/** Pinned above the add form after dictation: what was heard, a Task/Appointment/Note switch, Dictate again (design spec 18.10). */
export default function VoiceConfirmBar({ heard, kind, low, onKind, onRedo }: VoiceConfirmBarProps) {
  const { t } = useTranslation();
  return (
    <div className="pp-kb-voicebar" data-testid="voice-confirm">
      <p className="pp-kb-voicebar__heard" data-testid="voice-heard">{t('planner.heard', { text: heard })}</p>
      <div className="pp-kb-voicebar__row">
        <span className="pp-kb-voicebar__label">{t('planner.createAs')}</span>
        <div data-testid="voice-kind" className="pp-kb-voicebar__kind">
          <SegmentedTabs
            size="sm"
            ariaLabel={t('planner.createAs')}
            value={kind}
            onChange={(v) => onKind(v as VoiceKind)}
            options={[
              { value: 'task', label: t('planner.kindTask'), testId: 'voice-kind-task' },
              { value: 'appointment', label: t('planner.kindAppt'), testId: 'voice-kind-appointment' },
              { value: 'note', label: t('planner.kindNote'), testId: 'voice-kind-note' },
            ]}
          />
        </div>
        <Button size="small" icon={<AudioOutlined />} onClick={onRedo} data-testid="voice-redo">{t('planner.redo')}</Button>
      </div>
      {low && <p className="pp-kb-voicebar__low" role="status">{t('planner.voiceLowConfidence')}</p>}
    </div>
  );
}
