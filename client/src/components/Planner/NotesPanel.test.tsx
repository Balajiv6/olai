import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within, fireEvent, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { MemoryRouter } from 'react-router-dom';
import { createRef } from 'react';
import '../../i18n';
import type { AppData } from '../../types';
import type { SpeechStartOptions } from '../../services/speech';

vi.mock('../../context/AppContext', () => ({ useAppData: vi.fn() }));
vi.mock('../../hooks/useResponsive', () => ({
  useResponsive: vi.fn(() => ({ isMobile: false, isTablet: false, isDesktop: true, width: 1024 })),
}));
const mock = vi.hoisted(() => ({ service: null as any }));
vi.mock('../../services/speech', async (orig) => ({ ...(await orig<typeof import('../../services/speech')>()), getSpeechService: () => mock.service }));
vi.mock('../../utils/format', () => ({ formatDate: vi.fn((v: string) => v) }));

import { useAppData } from '../../context/AppContext';
import NotesPanel, { tagTone } from './NotesPanel';
import type { PanelHandle } from './TaskBoard';
import { parseVoiceCommand } from '../../utils/voiceCommand';

const mockNote = { id: 'note1', title: 'Test Note', content: 'This is test content', category: 'Travel', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', isPinned: false };
const recipe = { id: 'note2', title: 'Recipe', content: 'Pasta recipe', category: 'Reference', createdAt: '2026-01-02T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z', isPinned: false };
const pinned = { id: 'note3', title: 'Passport', content: '', category: 'Important', createdAt: '2026-01-03T00:00:00Z', updatedAt: '2026-01-03T00:00:00Z', isPinned: true };

const mockData: Partial<AppData> = {
  notes: [mockNote],
  settings: {
    eurToInrRate: 90, displayCurrency: 'EUR', appName: 'Test', users: [],
    configDropdowns: { expenseCategories: [], todoCategories: [], personalInfoTypes: [], credentialTypes: [], fitnessFields: [], noteCategories: ['Travel', 'Reference', 'Important'], customCostCategories: [], benefitTypes: [], familyMembers: [] },
  } as any,
};

const updateData = vi.fn().mockResolvedValue(undefined);
const ctx = (data: Partial<AppData> | null) => ({ data: data as AppData | null, updateData, fetchData: vi.fn(), loading: false, error: null, isOffline: false, platform: 'web', clearData: vi.fn(), uploadFiles: vi.fn() }) as any;
const setNotes = (notes: unknown[]) => vi.mocked(useAppData).mockReturnValue(ctx({ ...mockData, notes: notes as any }));

const voice = { onKind: vi.fn(), onRedo: vi.fn() };
const onDictate = vi.fn();
const renderPanel = (ref?: React.Ref<PanelHandle>) => render(
  <MemoryRouter><App><NotesPanel ref={ref} voice={voice} onDictate={onDictate} /></App></MemoryRouter>,
);
// The panel has no add button of its own (the page header owns it), so tests open the editor through the handle.
const openAdd = async () => {
  const ref = createRef<PanelHandle>();
  const utils = renderPanel(ref);
  act(() => ref.current!.openAdd());
  await screen.findByRole('dialog');
  return { ref, ...utils };
};

describe('NotesPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mock.service = null;
    vi.mocked(useAppData).mockReturnValue(ctx(mockData));
  });

  it('has no page title and no floating add button (the Planner header owns them)', () => {
    renderPanel();
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    expect(screen.queryByTestId('fab-add-note')).not.toBeInTheDocument();
  });

  it('renders note cards with preview, category chip and no table', () => {
    renderPanel();
    const card = screen.getByTestId('note-card-note1');
    expect(card).toHaveTextContent('Test Note');
    expect(card).toHaveTextContent('This is test content');
    expect(card).toHaveTextContent('Travel');
    expect(document.querySelector('table')).toBeNull();
  });

  it('opens a prefilled add editor through the handle and cancels it', async () => {
    const user = userEvent.setup();
    await openAdd();
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByLabelText('Title')).toHaveValue('New Note');
    expect(within(dialog).queryByTestId('note-delete')).not.toBeInTheDocument();
    expect(within(dialog).queryByTestId('voice-heard')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /cancel/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('saves a new note with a collision-safe id', async () => {
    const user = userEvent.setup();
    await openAdd();
    const dialog = screen.getByRole('dialog');
    const title = within(dialog).getByLabelText('Title');
    await user.clear(title);
    await user.type(title, 'Packing list');
    await user.type(within(dialog).getByLabelText('Content'), 'Passport');
    await user.click(within(dialog).getByTestId('note-save'));
    await waitFor(() => expect(updateData).toHaveBeenCalled());
    const saved = updateData.mock.calls[0][0].notes.at(-1);
    expect(saved).toMatchObject({ title: 'Packing list', content: 'Passport', category: 'Travel', isPinned: false });
    expect(saved.id).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('validates the title before saving', async () => {
    const user = userEvent.setup();
    await openAdd();
    const dialog = screen.getByRole('dialog');
    await user.clear(within(dialog).getByLabelText('Title'));
    await user.click(within(dialog).getByTestId('note-save'));
    expect((await within(dialog).findAllByRole('alert')).length).toBeGreaterThan(0);
    expect(updateData).not.toHaveBeenCalled();
  });

  it('edits an existing note by tapping the card, with the pin switch', async () => {
    const user = userEvent.setup();
    renderPanel();
    await user.click(screen.getByTestId('note-card-note1'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Edit Note')).toBeInTheDocument();
    await user.click(within(dialog).getByTestId('note-pin-switch'));
    await user.click(within(dialog).getByTestId('note-save'));
    await waitFor(() => expect(updateData).toHaveBeenCalled());
    const updated = updateData.mock.calls[0][0].notes;
    expect(updated).toHaveLength(1);
    expect(updated[0].isPinned).toBe(true);
  });

  it('deletes from inside the editor after confirming', async () => {
    const user = userEvent.setup();
    renderPanel();
    await user.click(screen.getByTestId('note-card-note1'));
    await user.click(await screen.findByTestId('note-delete'));
    const okBtn = await waitFor(() => {
      const b = document.querySelector('.ant-modal-confirm-btns .ant-btn-dangerous') as HTMLElement;
      expect(b).toBeTruthy();
      return b;
    });
    await user.click(okBtn);
    await waitFor(() => expect(updateData).toHaveBeenCalledWith({ notes: [] }));
  });

  it('pins from the card without opening the editor', async () => {
    const user = userEvent.setup();
    renderPanel();
    await user.click(screen.getByTestId('note-pin-note1'));
    expect(updateData.mock.calls[0][0].notes[0].isPinned).toBe(true);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('copies note content from the card', async () => {
    const user = userEvent.setup();
    renderPanel();
    await user.click(screen.getByTestId('note-copy-note1'));
    expect(await screen.findByText('Copied')).toBeInTheDocument();
  });

  it('filters notes by search text and by the tag chip row', async () => {
    const user = userEvent.setup();
    setNotes([mockNote, recipe]);
    renderPanel();
    await user.type(screen.getByPlaceholderText(/search notes/i), 'Recipe');
    await waitFor(() => {
      expect(screen.getByText('Recipe')).toBeInTheDocument();
      expect(screen.queryByText('Test Note')).not.toBeInTheDocument();
    });
    await user.clear(screen.getByPlaceholderText(/search notes/i));
    await user.click(within(screen.getByTestId('notes-tag-Reference')).getByRole('button'));
    expect(screen.queryByText('Test Note')).not.toBeInTheDocument();
    await user.click(within(screen.getByTestId('notes-tag-all')).getByRole('button'));
    expect(screen.getByText('Test Note')).toBeInTheDocument();
  });

  it('a new note uses the selected tag as its category', async () => {
    const user = userEvent.setup();
    setNotes([mockNote, recipe]);
    const ref = createRef<PanelHandle>();
    renderPanel(ref);
    await user.click(within(screen.getByTestId('notes-tag-Reference')).getByRole('button'));
    act(() => ref.current!.openAdd());
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Content'), 'Body');
    await user.click(within(dialog).getByTestId('note-save'));
    await waitFor(() => expect(updateData).toHaveBeenCalled());
    expect(updateData.mock.calls[0][0].notes.at(-1).category).toBe('Reference');
  });

  it('shows pinned notes in their own row first', () => {
    setNotes([mockNote, pinned]);
    renderPanel();
    expect(within(screen.getByTestId('notes-pinned')).getByTestId('note-card-note3')).toHaveTextContent('No content');
    expect(within(screen.getByTestId('notes-masonry')).getByTestId('note-card-note1')).toBeInTheDocument();
  });

  it('falls back to default categories when none are configured', () => {
    vi.mocked(useAppData).mockReturnValue(ctx({ ...mockData, settings: { ...mockData.settings!, configDropdowns: { ...mockData.settings!.configDropdowns, noteCategories: [] } } }));
    renderPanel();
    expect(screen.getByTestId('notes-tag-Procedures')).toBeInTheDocument();
  });

  it('shows an empty state with Add note and Dictate', async () => {
    const user = userEvent.setup();
    setNotes([]);
    renderPanel();
    expect(screen.getByTestId('empty-state')).toHaveTextContent('No notes found');
    await user.click(screen.getByTestId('planner-empty-dictate'));
    expect(onDictate).toHaveBeenCalled();
    await user.click(screen.getByTestId('empty-state-action'));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('tagTone is stable and always one of the palette tones', () => {
    expect(tagTone('Travel')).toBe(tagTone('Travel'));
    expect(['accent', 'info', 'ok', 'warn']).toContain(tagTone('anything'));
  });

  describe('voice note from the Dictate flow', () => {
    it('opens a prefilled editor with the Heard bar, using the first configured category, and saves nothing yet', async () => {
      const ref = createRef<PanelHandle>();
      renderPanel(ref);
      const d = parseVoiceCommand('Note that the wifi password is on the fridge', new Date());
      act(() => ref.current!.openFromVoice(d, 'Note that the wifi password is on the fridge'));
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByTestId('voice-heard')).toHaveTextContent('Heard: "Note that the wifi password is on the fridge"');
      expect(within(dialog).getByLabelText('Title')).toHaveValue('The wifi password is on');
      expect(within(dialog).getByLabelText('Content')).toHaveValue('The wifi password is on the fridge');
      expect(updateData).not.toHaveBeenCalled();
      fireEvent.click(within(dialog).getByTestId('voice-kind-task'));
      expect(voice.onKind).toHaveBeenCalledWith('task', 'Note that the wifi password is on the fridge');
      fireEvent.click(within(dialog).getByTestId('voice-redo'));
      expect(voice.onRedo).toHaveBeenCalled();
      fireEvent.click(within(dialog).getByTestId('note-save'));
      await waitFor(() => expect(updateData).toHaveBeenCalled());
      expect(updateData.mock.calls[0][0].notes.at(-1)).toMatchObject({ title: 'The wifi password is on', category: 'Travel' });
    });
  });

  describe('dictation inside the editor', () => {
    let opts: SpeechStartOptions;
    const service = () => ({
      available: vi.fn().mockResolvedValue(true),
      start: vi.fn(async (o: SpeechStartOptions) => { opts = o; }),
      stop: vi.fn().mockResolvedValue(undefined),
      abort: vi.fn().mockResolvedValue(undefined),
    });

    it('disables the voice button when no speech engine exists', async () => {
      await openAdd();
      expect(screen.getByTestId('note-voice-btn')).toBeDisabled();
    });

    it('appends the heard text to the content and uses the app language', async () => {
      mock.service = service();
      const user = userEvent.setup();
      await openAdd();
      await user.type(screen.getByLabelText('Content'), 'Hello');
      await user.click(screen.getByTestId('note-voice-btn'));
      await waitFor(() => expect(mock.service.start).toHaveBeenCalled());
      expect(mock.service.start.mock.calls[0][0].lang).toBe('en-US');
      expect(screen.getByTestId('note-voice-btn')).toHaveTextContent('Stop Recording');
      act(() => opts.onFinal('world'));
      await waitFor(() => expect(screen.getByLabelText('Content')).toHaveValue('Hello world'));
      await waitFor(() => expect(screen.getByTestId('note-voice-btn')).toHaveTextContent('Voice Input'));
    });

    it('tapping again while listening stops the engine', async () => {
      mock.service = service();
      const user = userEvent.setup();
      await openAdd();
      await user.click(screen.getByTestId('note-voice-btn'));
      await waitFor(() => expect(mock.service.start).toHaveBeenCalled());
      await user.click(screen.getByTestId('note-voice-btn'));
      expect(mock.service.stop).toHaveBeenCalled();
    });

    it('reports a denied permission with the Settings hint', async () => {
      mock.service = service();
      const user = userEvent.setup();
      await openAdd();
      await user.click(screen.getByTestId('note-voice-btn'));
      await waitFor(() => expect(mock.service.start).toHaveBeenCalled());
      act(() => opts.onError('denied'));
      expect(await screen.findByText(/Enable it in Settings/)).toBeInTheDocument();
    });

    it('stops listening when the editor is closed', async () => {
      mock.service = service();
      const user = userEvent.setup();
      await openAdd();
      await user.click(screen.getByTestId('note-voice-btn'));
      await waitFor(() => expect(mock.service.start).toHaveBeenCalled());
      fireEvent.click(screen.getByTestId('note-modal-close'));
      await waitFor(() => expect(mock.service.abort).toHaveBeenCalled());
    });
  });
});

