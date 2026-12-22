import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '../../i18n';
import type { SpeechStartOptions } from '../../services/speech';

vi.mock('../../hooks/useResponsive', () => ({
  useResponsive: vi.fn(() => ({ isMobile: false, isTablet: false, isDesktop: true, width: 1200 })),
}));
const mock = vi.hoisted(() => ({ service: null as any }));
vi.mock('../../services/speech', async (orig) => ({ ...(await orig<typeof import('../../services/speech')>()), getSpeechService: () => mock.service }));

import DictateSheet from './DictateSheet';

let opts: SpeechStartOptions;
const makeService = () => ({
  available: vi.fn().mockResolvedValue(true),
  start: vi.fn(async (o: SpeechStartOptions) => { opts = o; }),
  stop: vi.fn().mockResolvedValue(undefined),
  abort: vi.fn().mockResolvedValue(undefined),
});

const setup = (props: Partial<React.ComponentProps<typeof DictateSheet>> = {}) => {
  const onSubmit = vi.fn(() => true);
  const onClose = vi.fn();
  const onLive = vi.fn();
  const utils = render(<DictateSheet open onClose={onClose} lang="en-US" onSubmit={onSubmit} onLive={onLive} {...props} />);
  return { onSubmit, onClose, onLive, ...utils };
};

describe('DictateSheet', () => {
  beforeEach(() => { vi.useFakeTimers(); mock.service = makeService(); });
  afterEach(() => { vi.useRealTimers(); });

  it('starts listening at once, shows the state word, the example and the privacy line', async () => {
    const { onLive } = setup();
    await act(async () => { await Promise.resolve(); });
    expect(mock.service.start).toHaveBeenCalledWith(expect.objectContaining({ lang: 'en-US' }));
    expect(screen.getByTestId('dictate-orb')).toHaveAttribute('data-state', 'listening');
    expect(screen.getByTestId('dictate-state')).toHaveTextContent('Listening...');
    expect(screen.getByTestId('dictate-sheet')).toHaveTextContent('Remind me to call the school tomorrow at 5 pm');
    expect(screen.getByTestId('dictate-privacy')).toHaveTextContent('Olai never stores audio');
    expect(onLive).toHaveBeenLastCalledWith(true);
  });

  it('shows the live transcript in a polite live region', async () => {
    setup();
    await act(async () => { await Promise.resolve(); });
    act(() => opts.onPartial('buy some'));
    expect(screen.getByTestId('dictate-transcript')).toHaveTextContent('buy some');
    expect(screen.getByTestId('dictate-transcript')).toHaveAttribute('aria-live', 'polite');
  });

  it('a final result shows Understood for 400ms and then hands the sentence over', async () => {
    const { onSubmit } = setup();
    await act(async () => { await Promise.resolve(); });
    act(() => opts.onFinal('buy milk'));
    expect(screen.getByTestId('dictate-orb')).toHaveAttribute('data-state', 'understood');
    expect(screen.getByTestId('dictate-state')).toHaveTextContent('Understood');
    expect(onSubmit).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(400); });
    expect(onSubmit).toHaveBeenCalledWith('buy milk');
  });

  it('the Done button stops the engine', async () => {
    setup();
    await act(async () => { await Promise.resolve(); });
    fireEvent.click(screen.getByTestId('dictate-stop'));
    expect(mock.service.stop).toHaveBeenCalled();
  });

  it('when the parser finds nothing the sheet stays and says so', async () => {
    const { onSubmit } = setup();
    onSubmit.mockReturnValue(false);
    await act(async () => { await Promise.resolve(); });
    act(() => opts.onFinal('um'));
    act(() => { vi.advanceTimersByTime(400); });
    expect(screen.getByTestId('dictate-nothing')).toHaveTextContent('Nothing to add yet.');
    expect(screen.getByTestId('dictate-orb')).toHaveAttribute('data-state', 'idle');
  });

  it.each([
    ['denied', 'permission was denied', false],
    ['no-speech', 'did not hear anything', true],
    ['network', 'could not be reached', true],
    ['lang', 'not supported for voice', false],
  ] as const)('error %s shows its message (retry offered: %s)', async (code, text, retry) => {
    setup();
    await act(async () => { await Promise.resolve(); });
    act(() => opts.onError(code));
    expect(screen.getByTestId('dictate-error')).toHaveTextContent(text);
    expect(screen.getByTestId('dictate-orb')).toHaveAttribute('data-state', 'error');
    expect(!!screen.queryByTestId('dictate-retry')).toBe(retry);
    expect(screen.getByTestId('dictate-type-toggle')).toHaveTextContent('Type instead');
  });

  it('Try again starts a new session', async () => {
    setup();
    await act(async () => { await Promise.resolve(); });
    act(() => opts.onError('no-speech'));
    await act(async () => { fireEvent.click(screen.getByTestId('dictate-retry')); await Promise.resolve(); });
    expect(mock.service.start).toHaveBeenCalledTimes(2);
  });

  it('Type instead swaps the orb for a text box and Fill the form submits the typed sentence', async () => {
    const { onSubmit } = setup();
    await act(async () => { await Promise.resolve(); });
    fireEvent.click(screen.getByTestId('dictate-type-toggle'));
    expect(mock.service.abort).toHaveBeenCalled();
    expect(screen.queryByTestId('dictate-orb')).not.toBeInTheDocument();
    fireEvent.change(screen.getByTestId('dictate-text'), { target: { value: 'Dentist Friday at 10:30' } });
    fireEvent.click(screen.getByTestId('dictate-go'));
    expect(onSubmit).toHaveBeenCalledWith('Dentist Friday at 10:30');
  });

  it('typing mode can go back to dictation', async () => {
    setup();
    await act(async () => { await Promise.resolve(); });
    fireEvent.click(screen.getByTestId('dictate-type-toggle'));
    await act(async () => { fireEvent.click(screen.getByTestId('dictate-type-toggle')); await Promise.resolve(); });
    expect(screen.getByTestId('dictate-orb')).toBeInTheDocument();
    expect(mock.service.start).toHaveBeenCalledTimes(2);
  });

  it('opens straight in typing mode when no speech engine exists', () => {
    mock.service = null;
    setup();
    expect(screen.getByTestId('dictate-unsupported')).toBeInTheDocument();
    expect(screen.getByTestId('dictate-text')).toBeInTheDocument();
    expect(screen.queryByTestId('dictate-orb')).not.toBeInTheDocument();
    expect(screen.getByTestId('dictate-privacy')).toBeInTheDocument();
  });

  it('is plain about languages without a parser lexicon', async () => {
    setup({ partialLanguage: true });
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByTestId('dictate-english-only')).toHaveTextContent('works in English for now');
  });

  it('Escape closes and cancels listening', async () => {
    const { onClose } = setup();
    await act(async () => { await Promise.resolve(); });
    fireEvent.keyDown(screen.getByTestId('dictate-sheet'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });

  it('Cancel aborts the engine and closes', async () => {
    const { onClose } = setup();
    await act(async () => { await Promise.resolve(); });
    fireEvent.click(screen.getByTestId('dictate-cancel'));
    expect(mock.service.abort).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('unmounting while listening aborts and reports not live', async () => {
    const { unmount, onLive } = setup();
    await act(async () => { await Promise.resolve(); });
    unmount();
    expect(mock.service.abort).toHaveBeenCalled();
    expect(onLive).toHaveBeenLastCalledWith(false);
  });

  it('renders nothing when closed', () => {
    setup({ open: false });
    expect(screen.queryByTestId('dictate-sheet')).not.toBeInTheDocument();
    expect(mock.service.start).not.toHaveBeenCalled();
  });
});
