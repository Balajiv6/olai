import { useMemo, useState, type ReactNode } from 'react';
import { App, Button, Upload } from 'antd';
import {
  DownloadOutlined, DeleteOutlined, EyeInvisibleOutlined, EyeOutlined, FilePdfOutlined, ShareAltOutlined, UploadOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { PersonalInfoItem } from '../../../types';
import { Chip, EmptyState, ResponsiveModal } from '../../ui';
import { OwnerFilter, VaultCell, VaultGroup, VaultScreen } from '../VaultScreen';
import {
  filterByOwner, getRoutingCodeMeta, groupBy, hydrateBankTemplateFields, initialsOf, isBankInfoType, maskValue, normalizeBankItem,
  validateBankTemplateFields,
} from '../../../utils/profileForms';
import { PersonalInfoForm } from '../forms';
import { useReveal } from '../useReveal';
import { newId } from '../../../utils/id';

type Props = {
  items: PersonalInfoItem[];
  types: string[];
  owners: string[];
  countries: { value: string }[];
  pinVerified: boolean;
  /** Opens the "verify PIN" dialog; bank details stay hidden until it succeeds. */
  requestPin: () => void;
  onItemsChange: (items: PersonalInfoItem[]) => void;
  /** Removes the record (and its attachment file). */
  onDeleteItem: (item: PersonalInfoItem) => void;
  onUpload: (file: File, itemId: string) => Promise<unknown>;
  onDownload: (filename: string) => void;
  onDeleteAttachment: (filename: string, itemId: string) => void;
  onShare: (item: PersonalInfoItem) => void;
  onPdf: () => void;
  onBack: () => void;
};

const emptyDraft = (): PersonalInfoItem => ({
  id: '', name: '', value: '', type: 'Other', belongsTo: '',
  bankCountry: 'India', bankName: '', nameAsPerBank: '', accountNumber: '', bankRoutingCode: '',
  bankRoutingCodeLabel: 'IFSC Code', iban: '', swiftBic: '', ifscCode: '', branchName: '',
});


/** Full text of a record, shown only while revealed. */
function detailLines(item: PersonalInfoItem, noDetails: string): ReactNode {
  if (!isBankInfoType(item.type)) return item.value ? <span className="pp-reveal__text">{item.value}</span> : <span className="pp-muted">{noDetails}</span>;
  const { routingLabel, routingValue } = getRoutingCodeMeta(item);
  const rows: [string, string | undefined][] = [
    ['Country', item.bankCountry], ['Bank', item.bankName], ['Name', item.nameAsPerBank], ['Acc', item.accountNumber],
    ['Branch', item.branchName], [routingLabel, routingValue], ['IBAN', item.iban], ['SWIFT/BIC', item.swiftBic],
  ];
  const shown = rows.filter(([, v]) => v);
  if (shown.length === 0) return <span className="pp-muted">{noDetails}</span>;
  return shown.map(([k, v]) => <div key={k} className="pp-reveal__row"><span className="pp-muted">{k}</span> {v}</div>);
}

export default function PersonalInfoSubPage(props: Props) {
  const { items, types, owners, countries, pinVerified, requestPin, onItemsChange, onDeleteItem, onUpload, onDownload, onDeleteAttachment, onShare, onPdf, onBack } = props;
  const { t } = useTranslation();
  const { message, modal } = App.useApp();
  const reveal = useReveal();
  const [draft, setDraft] = useState<PersonalInfoItem | null>(null);
  const [mode, setMode] = useState<'add' | 'edit'>('add');
  const [owner, setOwner] = useState<string | null>(null);

  const uniqueTypes = useMemo(() => Array.from(new Set([...types, ...items.map((i) => i.type).filter(Boolean)])), [types, items]);
  const groups = useMemo(() => groupBy(filterByOwner(items, owner), (i) => i.type, t('settingsUi.unassigned')), [items, owner, t]);
  const live = draft ? items.find((i) => i.id === draft.id) : undefined;

  const openAdd = () => { setMode('add'); setDraft(emptyDraft()); };
  // Bank records expose account number / IBAN in the form and in the reveal, so they need the PIN first.
  const locked = (item: PersonalInfoItem) => isBankInfoType(item.type) && !pinVerified;
  const openEdit = (item: PersonalInfoItem) => {
    if (locked(item)) { requestPin(); return; }
    setMode('edit');
    setDraft(hydrateBankTemplateFields({ ...item }));
  };
  const onReveal = (item: PersonalInfoItem) => {
    if (locked(item)) { requestPin(); return; }
    reveal.toggle(item.id);
  };
  const close = () => setDraft(null);
  const patch = (p: Partial<PersonalInfoItem>) => setDraft((d) => (d ? { ...d, ...p } : d));

  const save = () => {
    if (!draft) return;
    if (!draft.name.trim()) { message.warning(t('settingsUi.enterName')); return; }
    let item: PersonalInfoItem = { ...draft, name: draft.name.trim() };
    if (isBankInfoType(item.type)) {
      const err = validateBankTemplateFields(item);
      if (err) { message.warning(err); return; }
      item = normalizeBankItem(item);
    }
    if (mode === 'add') {
      onItemsChange([...items, { ...item, id: newId() }]);
      message.success('Personal info added successfully!');
    } else {
      onItemsChange(items.map((p) => (p.id === item.id ? item : p)));
      message.success('Personal info updated successfully!');
    }
    close();
  };

  const confirmDelete = () => {
    if (!draft) return;
    const target = items.find((i) => i.id === draft.id);
    if (!target) return;
    modal.confirm({
      title: t('settingsUi.deleteItem'),
      content: t('common.deleteConfirm'),
      okText: t('common.delete'),
      okButtonProps: { danger: true },
      cancelText: t('common.cancel'),
      onOk: () => { onDeleteItem(target); close(); },
    });
  };

  const footer = (
    <div className="pp-modal-actions">
      {mode === 'edit' && (
        <Button danger icon={<DeleteOutlined />} onClick={confirmDelete} data-testid="pi-delete">{t('common.delete')}</Button>
      )}
      <span className="pp-modal-actions__spacer" />
      <Button onClick={close}>{t('common.cancel')}</Button>
      <Button type="primary" onClick={save} data-testid="pi-save">{t('common.save')}</Button>
    </div>
  );

  return (
    <VaultScreen
      testId="personal-subpage"
      title={t('profile.personalInfo')}
      subtitle={t('settingsUi.hintRecords', { count: items.length })}
      onBack={onBack}
      onAdd={openAdd}
      addLabel={t('settingsUi.addPersonal')}
      extraActions={(
        <button type="button" className="pp-vnav__btn" aria-label={t('settingsUi.pdf')} data-testid="vault-pdf" onClick={onPdf}><FilePdfOutlined aria-hidden="true" /></button>
      )}
      filter={<OwnerFilter owners={owners} value={owner} onChange={setOwner} />}
    >
      {items.length === 0 ? (
        <EmptyState icon={<EyeInvisibleOutlined />} title={t('settingsUi.emptyPersonal')} description={t('settingsUi.emptyPersonalHint')} actionLabel={t('settingsUi.addPersonal')} onAction={openAdd} />
      ) : (
        groups.map(([group, list]) => (
          <VaultGroup key={group} title={group}>
            {list.map((item) => {
              const open = reveal.isRevealed(item.id) && !locked(item);
              const bank = isBankInfoType(item.type);
              const subtitle = bank
                ? [item.bankName, maskValue(item.accountNumber)].filter(Boolean).join(' · ')
                : maskValue(item.value);
              return (
                <VaultCell
                  key={item.id}
                  testId={`pi-card-${item.id}`}
                  leading={<span className="pp-tile-initials">{initialsOf(item.name)}</span>}
                  title={item.name}
                  subtitle={open ? undefined : subtitle || <span className="pp-muted">{t('settingsUi.noDetails')}</span>}
                  onClick={() => openEdit(item)}
                  detail={open ? <div className="pp-reveal" data-testid={`pi-detail-${item.id}`}>{detailLines(item, t('settingsUi.noDetails'))}</div> : undefined}
                  tags={(item.belongsTo || item.attachmentFilename) ? (
                    <>
                      {item.belongsTo && <Chip size="sm" tone="info">{item.belongsTo}</Chip>}
                      {item.attachmentFilename && <Chip size="sm" tone="ok" icon={<DownloadOutlined />}>{t('settingsUi.attachment')}</Chip>}
                    </>
                  ) : undefined}
                  actions={(
                    <>
                      <button type="button" className="pp-iconbtn" data-testid={`pi-reveal-${item.id}`} aria-label={open ? t('settingsUi.hide') : t('settingsUi.reveal')} aria-pressed={open} onClick={() => onReveal(item)}>
                        {open ? <EyeInvisibleOutlined /> : <EyeOutlined />}
                      </button>
                      <button type="button" className="pp-iconbtn" data-testid={`pi-share-${item.id}`} aria-label={t('common.share')} onClick={() => onShare(item)}>
                        <ShareAltOutlined />
                      </button>
                    </>
                  )}
                />
              );
            })}
          </VaultGroup>
        ))
      )}

      <ResponsiveModal
        open={draft !== null}
        onClose={close}
        title={mode === 'add' ? t('settingsUi.addPersonal') : t('settingsUi.editPersonal')}
        size="md"
        footer={footer}
        testId="pi-modal"
      >
        {draft && (
          <>
            <PersonalInfoForm value={draft} onChange={patch} types={uniqueTypes} owners={owners} countries={countries} />
            {mode === 'edit' && (
              <div className="pp-form__attach" data-testid="pi-attachment">
                <span className="pp-field__label">{t('settingsUi.attachment')}</span>
                {live?.attachmentFilename ? (
                  <div className="pp-form__row">
                    <Button icon={<DownloadOutlined />} onClick={() => onDownload(live.attachmentFilename!)}>
                      {live.attachmentFilename.replace(/^\d+-/, '').substring(0, 24)}
                    </Button>
                    <Button danger icon={<DeleteOutlined />} aria-label={t('settingsUi.removeAttachment')} onClick={() => onDeleteAttachment(live.attachmentFilename!, live.id)} />
                  </div>
                ) : (
                  <Upload beforeUpload={(file) => { void onUpload(file, draft.id); return false; }} showUploadList={false} maxCount={1}>
                    <Button icon={<UploadOutlined />}>{t('settingsUi.upload')}</Button>
                  </Upload>
                )}
              </div>
            )}
          </>
        )}
      </ResponsiveModal>
    </VaultScreen>
  );
}
