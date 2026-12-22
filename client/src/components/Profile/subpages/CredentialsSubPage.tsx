import { useMemo, useState, type ReactNode } from 'react';
import { App, Button } from 'antd';
import { CopyOutlined, DeleteOutlined, EyeInvisibleOutlined, EyeOutlined, FilePdfOutlined, KeyOutlined, LockOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { CredentialItem } from '../../../types';
import { ItemCard, Chip, FabAdd, PageHeader, EmptyState, SectionTitle, ResponsiveModal } from '../../ui';
import { groupBy, initialsOf, isCardCredentialType, normalizeCredentialByType } from '../../../utils/profileForms';
import { validatePIN, validateUsername } from '../../../utils/validation';
import { CredentialForm } from '../forms';
import { copyText, useReveal } from '../useReveal';
import { newId } from '../../../utils/id';

type Props = {
  items: CredentialItem[];
  types: string[];
  owners: string[];
  pinVerified: boolean;
  /** Opens the "verify PIN" dialog; secrets stay hidden until it succeeds. */
  requestPin: () => void;
  onItemsChange: (items: CredentialItem[]) => void;
  onPdf: () => void;
  onBack: () => void;
};

const MASK = '••••••••';
const emptyDraft = (): CredentialItem => ({ id: '', name: '', username: '', password: '', pin: '', type: 'Other', belongsTo: '', cardNumber: '', cvv: '', expiryDate: '' });
/** The one secret that the copy button puts on the clipboard. */
export const primarySecret = (c: CredentialItem): string => (isCardCredentialType(c.type) ? c.cardNumber || '' : c.password || '');

type RowLabels = { card: string; exp: string; cvv: string; pin: string; user: string; userId: string; pass: string };

function secretRows(c: CredentialItem, open: boolean, userKey: 'User' | 'UserID', l: RowLabels): ReactNode {
  const userLabel = userKey === 'UserID' ? l.userId : l.user;
  // [testid key, visible label, value, masked value]
  const rows: [string, string, string | undefined, string][] = isCardCredentialType(c.type)
    ? [['Card', l.card, c.cardNumber, `•••• •••• •••• ${c.cardNumber?.slice(-4) || '****'}`], ['Exp', l.exp, c.expiryDate, '••/••'], ['CVV', l.cvv, c.cvv, '•••'], ['PIN', l.pin, c.pin, '••••']]
    : [[userKey, userLabel, c.username, c.username || ''], ['Pass', l.pass, c.password, MASK]];
  return rows.filter(([, , v]) => v).map(([k, label, v, masked]) => (
    <div key={k} className="pp-reveal__row"><span className="pp-muted">{label}</span> <span data-testid={`cred-secret-${c.id}-${k}`}>{open || k === userKey ? v : masked}</span></div>
  ));
}

export default function CredentialsSubPage(props: Props) {
  const { items, types, owners, pinVerified, requestPin, onItemsChange, onPdf, onBack } = props;
  const { t } = useTranslation();
  const { message, modal } = App.useApp();
  const reveal = useReveal();
  const [draft, setDraft] = useState<CredentialItem | null>(null);
  const [mode, setMode] = useState<'add' | 'edit'>('add');

  const rowLabels: RowLabels = {
    card: t('settingsUi.rowCard'), exp: t('settingsUi.rowExp'), cvv: t('settingsUi.rowCvv'), pin: t('settingsUi.rowPin'),
    user: t('settingsUi.rowUser'), userId: t('settingsUi.rowUserId'), pass: t('settingsUi.rowPass'),
  };
  const uniqueTypes = useMemo(() => Array.from(new Set([...types, ...items.map((i) => i.type).filter(Boolean)])), [types, items]);
  const groups = useMemo(() => groupBy(items, (i) => i.type, t('settingsUi.unassigned')), [items, t]);

  const openAdd = () => { setMode('add'); setDraft(emptyDraft()); };
  // The edit form shows the card number, password and PIN in clear, so it needs the same PIN check as reveal/copy.
  const openEdit = (c: CredentialItem) => {
    if (!pinVerified) { requestPin(); return; }
    setMode('edit');
    setDraft({ ...c });
  };
  const close = () => setDraft(null);
  const patch = (p: Partial<CredentialItem>) => setDraft((d) => (d ? { ...d, ...p } : d));

  const onReveal = (id: string) => {
    if (!pinVerified) { requestPin(); return; }
    reveal.toggle(id);
  };

  const onCopy = async (c: CredentialItem) => {
    if (!pinVerified) { requestPin(); return; }
    const ok = await copyText(primarySecret(c));
    if (ok) message.success(t('settingsUi.copied')); else message.error(t('settingsUi.copyFailed'));
  };

  const save = () => {
    if (!draft || !draft.name.trim()) { message.warning(t('settingsUi.enterName')); return; }
    const item = normalizeCredentialByType({ ...draft, name: draft.name.trim() });
    if (isCardCredentialType(item.type)) {
      const v = validatePIN(item.pin || '');
      if (!v.isValid) { message.warning(v.error || t('settingsUi.invalidPin')); return; }
    } else {
      const u = validateUsername(item.username || '');
      if (!u.isValid) { message.warning(u.error || t('settingsUi.invalidUsername')); return; }
      if (!item.password?.trim()) { message.warning(t('settingsUi.passwordRequired')); return; }
    }
    if (mode === 'add') onItemsChange([...items, { ...item, id: newId() }]);
    else onItemsChange(items.map((c) => (c.id === item.id ? item : c)));
    close();
  };

  const confirmDelete = () => {
    if (!draft) return;
    const id = draft.id;
    modal.confirm({
      title: t('settingsUi.deleteItem'),
      content: t('common.deleteConfirm'),
      okText: t('common.delete'),
      okButtonProps: { danger: true },
      cancelText: t('common.cancel'),
      onOk: () => { onItemsChange(items.filter((c) => c.id !== id)); close(); },
    });
  };

  const footer = (
    <div className="pp-modal-actions">
      {mode === 'edit' && <Button danger icon={<DeleteOutlined />} onClick={confirmDelete} data-testid="cred-delete">{t('common.delete')}</Button>}
      <span className="pp-modal-actions__spacer" />
      <Button onClick={close}>{t('common.cancel')}</Button>
      <Button type="primary" onClick={save} data-testid="cred-save">{t('common.save')}</Button>
    </div>
  );

  return (
    <div className="pp-subpage" data-testid="credentials-subpage">
      <PageHeader
        back={onBack}
        title={t('profile.credentials')}
        subtitle={pinVerified ? t('settingsUi.hintLogins', { count: items.length }) : t('settingsUi.verifyToReveal')}
        actions={<Button icon={<FilePdfOutlined />} onClick={onPdf} aria-label={t('settingsUi.pdf')}>{t('settingsUi.pdf')}</Button>}
      />

      {!pinVerified && items.length > 0 && (
        <div className="pp-notice" role="status">
          <LockOutlined aria-hidden="true" /> <span>{t('settingsUi.verifyToReveal')}</span>
          <Button size="small" type="link" onClick={requestPin} data-testid="cred-verify">{t('settingsUi.verifyAction')}</Button>
        </div>
      )}

      {items.length === 0 ? (
        <EmptyState icon={<KeyOutlined />} title={t('settingsUi.emptyCreds')} description={t('settingsUi.emptyCredsHint')} actionLabel={t('settingsUi.addCredential')} onAction={openAdd} />
      ) : (
        groups.map(([group, list]) => (
          <section key={group}>
            <SectionTitle title={group} />
            <div className="pp-grid">
              {list.map((c) => {
                const open = pinVerified && reveal.isRevealed(c.id);
                return (
                  <ItemCard
                    key={c.id}
                    testId={`cred-card-${c.id}`}
                    leading={<span className="pp-tile-initials">{initialsOf(c.name)}</span>}
                    title={c.name}
                    tone="accent"
                    onClick={() => openEdit(c)}
                    visual={(
                      <>
                        <div className="pp-reveal">{secretRows(c, open, c.type === 'Bank' ? 'UserID' : 'User', rowLabels)}</div>
                        <div className="pp-chiprow">
                          <Chip size="sm">{c.type || t('settingsUi.unassigned')}</Chip>
                          {c.belongsTo && <Chip size="sm" tone="info">{c.belongsTo}</Chip>}
                        </div>
                      </>
                    )}
                    actions={(
                      <>
                        <button type="button" className="pp-iconbtn" data-testid={`cred-reveal-${c.id}`} aria-label={open ? t('settingsUi.hide') : t('settingsUi.reveal')} aria-pressed={open} onClick={() => onReveal(c.id)}>
                          {open ? <EyeInvisibleOutlined /> : <EyeOutlined />}
                        </button>
                        <button type="button" className="pp-iconbtn" data-testid={`cred-copy-${c.id}`} aria-label={t('settingsUi.copy')} onClick={() => { void onCopy(c); }}>
                          <CopyOutlined />
                        </button>
                      </>
                    )}
                  />
                );
              })}
            </div>
          </section>
        ))
      )}

      <FabAdd label={t('settingsUi.addCredential')} onClick={openAdd} testId="fab-add-cred" />

      <ResponsiveModal open={draft !== null} onClose={close} title={mode === 'add' ? t('settingsUi.addCredential') : t('settingsUi.editCredential')} size="md" footer={footer} testId="cred-modal">
        {draft && <CredentialForm value={draft} onChange={patch} types={uniqueTypes} owners={owners} />}
      </ResponsiveModal>
    </div>
  );
}
