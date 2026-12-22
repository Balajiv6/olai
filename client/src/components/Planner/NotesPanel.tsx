import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { App, Button, Input, Select, Switch } from 'antd';
import { PushpinOutlined, PushpinFilled, SearchOutlined, CopyOutlined, AudioOutlined, FileTextOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { useAppData } from '../../context/AppContext';
import { useDictation } from '../../hooks/useDictation';
import { speechLang } from '../../services/speech';
import type { NoteItem } from '../../types';
import { formatDate } from '../../utils/format';
import { newId } from '../../utils/id';
import { validateNoteTitle, validateNoteContent } from '../../utils/validation';
import type { VoiceDraft } from '../../utils/voiceCommand';
import { draftFromVoice } from '../../utils/voiceDraft';
import { ItemCard, Chip, EmptyState, ResponsiveModal, SectionTitle } from '../ui';
import type { Tone } from '../ui';
import FormField from '../shared/FormField';
import type { PanelHandle, VoiceBarCallbacks } from './TaskBoard';
import VoiceConfirmBar from './VoiceConfirmBar';
import { VOICE_ERROR_KEY } from './voiceErrors';
import './notes.css';

const { TextArea } = Input;

const DEFAULT_CATEGORIES = ['Travel', 'Reference', 'Important', 'Procedures', 'Other'];
const TAG_TONES: Tone[] = ['accent', 'info', 'ok', 'warn'];

/** Stable tone per tag text (tag text is always shown too). */
export const tagTone = (tag: string): Tone => {
  let h = 0;
  for (let i = 0; i < tag.length; i += 1) h = (h * 31 + tag.charCodeAt(i)) >>> 0;
  return TAG_TONES[h % TAG_TONES.length];
};

/** Dictation inside the note editor: the heard sentence is appended to the content. */
function NoteVoiceButton({ lang, onAppend }: { lang: string; onAppend: (text: string) => void }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const appendRef = useRef(onAppend);
  appendRef.current = onAppend;
  const d = useDictation({ lang, onFinal: (text) => { appendRef.current(text); } });
  const busy = d.state === 'listening' || d.state === 'asking';
  const { state, error, cancel } = d;
  useEffect(() => {
    if (state === 'processing') cancel();
    else if (state === 'error' && error) { message.error(t(VOICE_ERROR_KEY[error])); cancel(); }
  }, [state, error, cancel, message, t]);
  return (
    <Button
      type={busy ? 'primary' : 'default'}
      danger={busy}
      size="small"
      icon={<AudioOutlined />}
      onClick={() => { if (busy) d.stop(); else void d.start(); }}
      disabled={!d.supported}
      title={d.supported ? undefined : t('notesPage.voiceOnlySupported')}
      data-testid="note-voice-btn"
    >
      {busy ? t('notesPage.stopRecording') : t('notesPage.voiceInput')}
    </Button>
  );
}

export interface NotesPanelProps {
  voice: VoiceBarCallbacks;
  onDictate: () => void;
}

/** Notes tab of the Planner: search, tag chips, pinned row, masonry and the editor (design spec 18.13). */
const NotesPanel = forwardRef<PanelHandle, NotesPanelProps>(function NotesPanel({ voice, onDictate }, ref) {
  const { message, modal } = App.useApp();
  const { t, i18n } = useTranslation();
  const { data, updateData } = useAppData();
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchText, setSearchText] = useState('');
  const [editingNote, setEditingNote] = useState<NoteItem | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [noteErrors, setNoteErrors] = useState({ title: '', content: '' });
  const [voiceInfo, setVoiceInfo] = useState<{ heard: string; low: boolean } | null>(null);

  const notes: NoteItem[] = useMemo(() => data?.notes || [], [data?.notes]);
  const configCategories = data?.settings?.configDropdowns?.noteCategories;
  const categories = configCategories?.length ? configCategories : DEFAULT_CATEGORIES;
  const lang = speechLang(i18n.language, data?.settings?.locale);

  const filteredNotes = useMemo(() => {
    let result = [...notes];
    if (selectedCategory !== 'all') result = result.filter((n) => n.category === selectedCategory);
    if (searchText.trim()) {
      const search = searchText.toLowerCase();
      result = result.filter((n) => n.title.toLowerCase().includes(search) || n.content.toLowerCase().includes(search));
    }
    result.sort((a, b) => {
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
    return result;
  }, [notes, selectedCategory, searchText]);

  const pinnedNotes = filteredNotes.filter((n) => n.isPinned);
  const otherNotes = filteredNotes.filter((n) => !n.isPinned);

  const handleAddNote = useCallback(() => {
    const now = dayjs().toISOString();
    setNoteErrors({ title: '', content: '' });
    setIsNew(true);
    setVoiceInfo(null);
    setEditingNote({
      id: newId(),
      title: t('notesPage.newNoteTitle'),
      content: '',
      category: selectedCategory !== 'all' ? selectedCategory : categories[0],
      createdAt: now,
      updatedAt: now,
      isPinned: false,
    });
  }, [t, selectedCategory, categories]);

  const openFromVoice = useCallback((d: VoiceDraft, heard: string) => {
    const { note } = draftFromVoice(d, new Date(), true, categories[0]);
    if (!note) return;
    setNoteErrors({ title: '', content: '' });
    setIsNew(true);
    setVoiceInfo({ heard, low: d.confidence === 'low' });
    setEditingNote({ ...note, id: newId() });
  }, [categories]);

  useImperativeHandle(ref, () => ({ openAdd: handleAddNote, openFromVoice }), [handleAddNote, openFromVoice]);

  const handleEditNote = (note: NoteItem) => {
    setNoteErrors({ title: '', content: '' });
    setIsNew(false);
    setVoiceInfo(null);
    setEditingNote({ ...note });
  };

  const closeModal = () => { setEditingNote(null); setVoiceInfo(null); };

  const handleSaveNote = () => {
    if (!editingNote) return;
    setNoteErrors({ title: '', content: '' });
    const titleValidation = validateNoteTitle(editingNote.title || '');
    const contentValidation = validateNoteContent(editingNote.content || '');
    if (!titleValidation.isValid || !contentValidation.isValid) {
      setNoteErrors({ title: titleValidation.error || '', content: contentValidation.error || '' });
      return;
    }
    const updatedNote = { ...editingNote, updatedAt: dayjs().toISOString() };
    const existingIndex = notes.findIndex((n) => n.id === updatedNote.id);
    if (existingIndex >= 0) {
      const updated = [...notes];
      updated[existingIndex] = updatedNote;
      updateData({ notes: updated });
    } else {
      updateData({ notes: [...notes, updatedNote] });
    }
    closeModal();
  };

  const handleDeleteNote = () => {
    if (!editingNote) return;
    const id = editingNote.id;
    modal.confirm({
      title: t('notesPage.deleteTitle'),
      okText: t('common.delete'),
      cancelText: t('common.cancel'),
      okButtonProps: { danger: true },
      onOk: () => {
        updateData({ notes: notes.filter((n) => n.id !== id) });
        closeModal();
      },
    });
  };

  const handleTogglePin = (id: string) => {
    updateData({ notes: notes.map((n) => (n.id === id ? { ...n, isPinned: !n.isPinned } : n)) });
  };

  const handleCopyContent = (content: string) => {
    navigator.clipboard?.writeText(content).then(() => message.success(t('notesPage.copied'))).catch(() => {});
  };

  const renderNote = (note: NoteItem) => (
    <ItemCard
      key={note.id}
      testId={`note-card-${note.id}`}
      title={note.title}
      leading={note.isPinned ? <PushpinFilled /> : <FileTextOutlined />}
      tone={note.isPinned ? 'accent' : 'neutral'}
      onClick={() => handleEditNote(note)}
      actions={(
        <>
          <button
            type="button"
            className={`pp-notes__icon-btn${note.isPinned ? ' pp-notes__icon-btn--on' : ''}`}
            aria-label={note.isPinned ? t('notesPage.unpin') : t('notesPage.pin')}
            aria-pressed={!!note.isPinned}
            data-testid={`note-pin-${note.id}`}
            onClick={() => handleTogglePin(note.id)}
          >
            {note.isPinned ? <PushpinFilled /> : <PushpinOutlined />}
          </button>
          <button
            type="button"
            className="pp-notes__icon-btn"
            aria-label={t('notesPage.copy')}
            data-testid={`note-copy-${note.id}`}
            onClick={() => handleCopyContent(note.content)}
          >
            <CopyOutlined />
          </button>
        </>
      )}
      visual={(
        <>
          <div className={`pp-notes__preview${note.content ? '' : ' pp-notes__preview--empty'}`}>{note.content || t('notesPage.noContent')}</div>
          <div className="pp-notes__meta">
            <Chip size="sm" tone={tagTone(note.category)}>{note.category}</Chip>
            <span className="pp-notes__date">
              {t('notesPage.updated', { date: formatDate(note.updatedAt, { day: 'numeric', month: 'short', year: 'numeric' }) })}
            </span>
          </div>
        </>
      )}
    />
  );

  return (
    <div className="pp-notes" data-testid="notes-panel">
      <Input
        placeholder={t('notesPage.searchPlaceholder')}
        aria-label={t('notesPage.searchPlaceholder')}
        prefix={<SearchOutlined />}
        value={searchText}
        onChange={(e) => setSearchText(e.target.value)}
        allowClear
        size="large"
        data-testid="notes-search"
      />
      <div className="pp-notes__tags" role="group" aria-label={t('notesPage.filterByCategory')}>
        <span data-testid="notes-tag-all"><Chip selected={selectedCategory === 'all'} onClick={() => setSelectedCategory('all')}>{t('notesPage.all')}</Chip></span>
        {categories.map((c) => (
          <span key={c} data-testid={`notes-tag-${c}`}>
            <Chip tone={tagTone(c)} selected={selectedCategory === c} onClick={() => setSelectedCategory(c)}>{c}</Chip>
          </span>
        ))}
      </div>

      {filteredNotes.length === 0 ? (
        <>
          <EmptyState
            icon={<FileTextOutlined />}
            title={t('notesPage.emptyTitle')}
            description={t('notesPage.emptyDesc')}
            actionLabel={t('notesPage.addNote')}
            onAction={handleAddNote}
          />
          <div className="pp-kb-empty-actions">
            <Button icon={<AudioOutlined />} data-testid="planner-empty-dictate" onClick={onDictate}>{t('planner.dictate')}</Button>
          </div>
        </>
      ) : (
        <>
          {pinnedNotes.length > 0 && (
            <section data-testid="notes-pinned">
              <SectionTitle title={t('notesPage.pinned')} />
              <div className="pp-notes__pinned">{pinnedNotes.map(renderNote)}</div>
            </section>
          )}
          {otherNotes.length > 0 && (
            <section>
              {pinnedNotes.length > 0 && <SectionTitle title={t('notesPage.allNotes')} />}
              <div className="pp-notes__masonry" data-testid="notes-masonry">{otherNotes.map(renderNote)}</div>
            </section>
          )}
        </>
      )}

      <ResponsiveModal
        open={!!editingNote}
        onClose={closeModal}
        title={t(isNew ? 'notesPage.addNote' : 'notesPage.editNote')}
        size="lg"
        detents="full"
        testId="note-modal"
        footer={(
          <div className="pp-form-actions">
            {!isNew && (
              <Button danger className="pp-form-actions__danger" onClick={handleDeleteNote} data-testid="note-delete">{t('notesPage.deleteNote')}</Button>
            )}
            <Button onClick={closeModal}>{t('common.cancel')}</Button>
            <Button type="primary" onClick={handleSaveNote} data-testid="note-save">{t('common.save')}</Button>
          </div>
        )}
      >
        {editingNote && (
          <div>
            {voiceInfo && (
              <VoiceConfirmBar heard={voiceInfo.heard} kind="note" low={voiceInfo.low} onKind={(k) => voice.onKind(k, voiceInfo.heard)} onRedo={voice.onRedo} />
            )}
            <FormField label={t('notesPage.noteTitle')} error={noteErrors.title} htmlFor="note-title">
              <Input
                id="note-title"
                value={editingNote.title}
                status={noteErrors.title ? 'error' : undefined}
                onChange={(e) => { setEditingNote({ ...editingNote, title: e.target.value }); setNoteErrors((p) => ({ ...p, title: '' })); }}
                placeholder={t('notesPage.titlePlaceholder')}
              />
            </FormField>
            <div className="pp-field-row">
              <FormField label={t('notesPage.category')}>
                <Select
                  value={editingNote.category}
                  onChange={(v) => setEditingNote({ ...editingNote, category: v })}
                  options={categories.map((c) => ({ value: c, label: c }))}
                />
              </FormField>
              <FormField label={t('notesPage.pin')}>
                <div className="pp-notes__pin-row">
                  <Switch
                    checked={!!editingNote.isPinned}
                    onChange={(v) => setEditingNote({ ...editingNote, isPinned: v })}
                    aria-label={t('notesPage.pin')}
                    data-testid="note-pin-switch"
                  />
                </div>
              </FormField>
            </div>
            <FormField label={t('notesPage.content')} error={noteErrors.content} htmlFor="note-content">
              <div className="pp-notes__content-head">
                <NoteVoiceButton
                  lang={lang}
                  onAppend={(text) => setEditingNote((cur) => (cur ? { ...cur, content: cur.content + (cur.content ? ' ' : '') + text } : cur))}
                />
              </div>
              <TextArea
                id="note-content"
                value={editingNote.content}
                status={noteErrors.content ? 'error' : undefined}
                onChange={(e) => { setEditingNote({ ...editingNote, content: e.target.value }); setNoteErrors((p) => ({ ...p, content: '' })); }}
                placeholder={t('notesPage.contentPlaceholder')}
                rows={12}
                style={{ fontFamily: 'inherit' }}
              />
            </FormField>
          </div>
        )}
      </ResponsiveModal>
    </div>
  );
});

export default NotesPanel;
