import type { ReactNode } from 'react';
import { BankOutlined, CheckCircleFilled } from '@ant-design/icons';
import { Switch, message } from 'antd';
import { useTranslation } from 'react-i18next';
import { useAppData } from '../../context/AppContext';
import { MODULES, isModuleOn, type ModuleDef } from '../../utils/modules';
import { SettingsRow, SettingsSection } from '../ui';

const ICONS: Record<ModuleDef['icon'], ReactNode> = { bank: <BankOutlined /> };

/** Settings > Modules: one iOS-style switch per optional module. Saves at once; turning a module off never deletes its data. */
export default function ModulesSheet() {
  const { t } = useTranslation();
  const { data, updateData } = useAppData();
  if (!data) return null;

  const toggle = (m: ModuleDef, on: boolean) => {
    void updateData({ settings: { ...data.settings, modules: { ...(data.settings.modules ?? {}), [m.id]: on } } });
    message.success(t(on ? 'modules.nowOn' : 'modules.nowOff', { name: t(m.labelKey) }));
  };

  return (
    <div data-testid="modules-sheet">
      <SettingsSection title={t('modules.sectionTitle')} testId="section-modules">
        {MODULES.map((m) => {
          const on = isModuleOn(data, m.id);
          const kept = !!m.hasData?.(data);
          return (
            <SettingsRow
              key={m.id}
              testId={`module-row-${m.id}`}
              icon={ICONS[m.icon]}
              title={t(m.labelKey)}
              hint={<>{t(m.hintKey)}{kept && <span className="pp-srow__kept" data-testid={`module-kept-${m.id}`}> <CheckCircleFilled aria-hidden="true" /> {t('modules.dataKept')}</span>}</>}
              control={<Switch checked={on} onChange={(v) => toggle(m, v)} aria-label={t(m.labelKey)} data-testid={`module-switch-${m.id}`}
                checkedChildren={t('settingsUi.statusOn')} unCheckedChildren={t('settingsUi.statusOff')} />}
            />
          );
        })}
      </SettingsSection>
    </div>
  );
}
