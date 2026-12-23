import { TeamOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { initialsOf } from '../../../utils/profileForms';
import { EmptyState } from '../../ui';
import { VaultCell, VaultGroup, VaultScreen } from '../VaultScreen';

export const MAX_FAMILY_MEMBERS = 5;

type Props = {
  members: string[];
  /** How many personal info records and credentials carry each person's tag. */
  usage: (name: string) => number;
  onAdd: () => void;
  onEdit: (index: number) => void;
  onBack: () => void;
};

/** Family members: the person tags for personal info and credentials (1 to 5). Tap a person to rename or remove them. */
export default function FamilySubPage({ members, usage, onAdd, onEdit, onBack }: Props) {
  const { t } = useTranslation();
  const full = members.length >= MAX_FAMILY_MEMBERS;
  return (
    <VaultScreen
      testId="family-subpage"
      title={t('profile.familyMembers')}
      subtitle={t('profile.familyMembersHint')}
      onBack={onBack}
      onAdd={onAdd}
      addLabel={full ? t('profile.addFamilyMemberMax') : t('profile.addFamilyMember')}
      addDisabled={full}
    >
      {members.length === 0 ? (
        <EmptyState icon={<TeamOutlined />} title={t('profile.familyMembers')} actionLabel={t('profile.addFamilyMember')} onAction={onAdd} />
      ) : (
        <VaultGroup title={t('settingsUi.hintMembers', { count: members.length, max: MAX_FAMILY_MEMBERS })}>
          {members.map((name, index) => (
            <VaultCell
              key={`${name}-${index}`}
              testId={`family-cell-${index}`}
              leading={<span className="pp-tile-initials">{initialsOf(name)}</span>}
              title={name}
              subtitle={t('settingsUi.familyTagged', { count: usage(name) })}
              onClick={() => onEdit(index)}
            />
          ))}
        </VaultGroup>
      )}
    </VaultScreen>
  );
}
