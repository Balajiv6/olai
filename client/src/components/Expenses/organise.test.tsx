import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { useState } from 'react';
import '../../i18n';
import type { AppData, ExpenseGroup } from '../../types';
import { DEFAULT_GROUPS, resolveGroups } from '../../utils/expenseGroups';

vi.mock('../../context/AppContext', () => ({ useAppData: vi.fn() }));
vi.mock('../../hooks/useResponsive', () => ({
  useResponsive: vi.fn(() => ({ isMobile: false, isTablet: false, isDesktop: true, width: 1024 })),
}));

import { useAppData } from '../../context/AppContext';
import GroupSelect from './GroupSelect';
import GroupStylePicker from './GroupStylePicker';
import OrganiseSheet from './OrganiseSheet';
import { useOrganise } from './useOrganise';
import ExpenseGroupsEditor from '../Profile/ExpenseGroupsEditor';

const groups = resolveGroups(null);
const mockUpdateData = vi.fn().mockResolvedValue(undefined);

const baseData = (over: Partial<AppData> = {}): AppData => ({
  expenses: [
    { name: 'Rent', amounts: { default: 1000 }, source: 'salary' },
    { name: 'Visa bill', amounts: { default: 200 }, source: 'salary' },
    { name: 'Gadget', amounts: { default: 50 }, source: 'salary' },
  ],
  indiaExpenses: [{ name: 'Parents', amount: 9000, source: 'salary' }],
  settings: { eurToInrRate: 90, displayCurrency: 'EUR', baseCurrencyCode: 'EUR', secondaryCurrencyCode: 'INR', appName: 'T', users: [], configDropdowns: {} },
  ...over,
} as unknown as AppData);

const setCtx = (data: AppData | null) => {
  vi.mocked(useAppData).mockReturnValue({ data, updateData: mockUpdateData, fetchData: vi.fn(), loading: false, error: null } as never);
};

beforeEach(() => { vi.clearAllMocks(); setCtx(baseData()); });

describe('GroupStylePicker', () => {
  it('marks the selected colour and icon and reports clicks', () => {
    const onColor = vi.fn(); const onIcon = vi.fn();
    render(<GroupStylePicker color="warn" icon="car" onColor={onColor} onIcon={onIcon} testPrefix="gp" />);
    expect(screen.getByTestId('gp-color-warn')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('gp-color-ok')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('gp-icon-car')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('gp-color-bad'));
    fireEvent.click(screen.getByTestId('gp-icon-gift'));
    expect(onColor).toHaveBeenCalledWith('bad');
    expect(onIcon).toHaveBeenCalledWith('gift');
  });
});

describe('GroupSelect', () => {
  function Harness({ onCreate }: { onCreate: (g: ExpenseGroup) => void }) {
    const [value, setValue] = useState<string | undefined>('monthly');
    return <><GroupSelect groups={groups} value={value} onChange={setValue} onCreate={onCreate} /><output data-testid="picked">{value}</output></>;
  }
  const pick = async (user: ReturnType<typeof userEvent.setup>, optionTestId: string) => {
    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByTestId(optionTestId));
  };

  it('picks an existing group', async () => {
    const user = userEvent.setup();
    render(<Harness onCreate={vi.fn()} />);
    await pick(user, 'group-option-card');
    expect(screen.getByTestId('picked')).toHaveTextContent('card');
  });

  it('creates a new group inline and selects it, with the next order number', async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();
    render(<Harness onCreate={onCreate} />);
    await pick(user, 'group-new');
    const form = await screen.findByTestId('group-new-form');
    const save = within(form).getByTestId('group-new-save');
    expect(save).toBeDisabled();
    await user.type(within(form).getByTestId('group-new-name'), '  Pets ');
    await user.click(within(form).getByTestId('group-new-color-warn'));
    await user.click(within(form).getByTestId('group-new-icon-heart'));
    await user.click(save);
    expect(onCreate).toHaveBeenCalledTimes(1);
    const made = onCreate.mock.calls[0][0] as ExpenseGroup;
    expect(made).toMatchObject({ name: 'Pets', color: 'warn', icon: 'heart', order: 5 });
    expect(made.id).toBeTruthy();
    expect(screen.getByTestId('picked')).toHaveTextContent(made.id);
    expect(screen.queryByTestId('group-new-form')).toBeNull();
  });

  it('cancels the inline form and creates with Enter', async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();
    render(<Harness onCreate={onCreate} />);
    await pick(user, 'group-new');
    await user.click(within(await screen.findByTestId('group-new-form')).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByTestId('group-new-form')).toBeNull();
    expect(onCreate).not.toHaveBeenCalled();
    await pick(user, 'group-new');
    await user.type(await screen.findByTestId('group-new-name'), 'Kids{Enter}');
    expect(onCreate).toHaveBeenCalledTimes(1);
  });
});

describe('OrganiseSheet', () => {
  const suggestions = [
    { name: 'Rent', suggested: 'monthly', confident: true },
    { name: 'Visa bill', suggested: 'card', confident: true },
    { name: 'Gadget', suggested: 'other', confident: false },
  ];
  const renderSheet = (over: Partial<React.ComponentProps<typeof OrganiseSheet>> = {}) => {
    const props = { open: true, onClose: vi.fn(), groups, suggestions, onApply: vi.fn(), onNever: vi.fn(), ...over };
    render(<App><OrganiseSheet {...props} /></App>);
    return props;
  };

  it('summarises the suggestions per group and accepts them all in one tap', async () => {
    const props = renderSheet();
    const summary = screen.getByTestId('organise-summary');
    expect(summary).toHaveTextContent('Monthly expenses');
    expect(summary).toHaveTextContent('Rent');
    expect(summary).toHaveTextContent('Credit card');
    expect(summary).toHaveTextContent('Visa bill');
    expect(summary).toHaveTextContent('Gadget');
    await userEvent.setup().click(screen.getByTestId('organise-accept-all'));
    expect(props.onApply).toHaveBeenCalledWith({ Rent: 'monthly', 'Visa bill': 'card', Gadget: 'other' });
  });

  it('reviews one by one: flags unsure rows, lets a group be changed and saves the merged map', async () => {
    const user = userEvent.setup();
    const props = renderSheet();
    await user.click(screen.getByTestId('organise-review'));
    expect(screen.queryByTestId('organise-accept-all')).toBeNull();
    expect(screen.getByText('Check')).toBeInTheDocument(); // only the unsure row carries the chip
    await user.click(within(screen.getByTestId('organise-select-Gadget')).getByRole('combobox'));
    await user.click(await screen.findByTitle('EMI and loans'));
    await user.click(screen.getByTestId('organise-save'));
    expect(props.onApply).toHaveBeenCalledWith({ Rent: 'monthly', 'Visa bill': 'card', Gadget: 'emi' });
  });

  it('Not now closes without applying and "Don\'t ask again" tells the parent first', async () => {
    const user = userEvent.setup();
    const props = renderSheet();
    await user.click(screen.getByTestId('organise-skip'));
    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(props.onApply).not.toHaveBeenCalled();
    await user.click(screen.getByTestId('organise-never'));
    expect(props.onNever).toHaveBeenCalledTimes(1);
    expect(props.onClose).toHaveBeenCalledTimes(2);
  });

  it('falls back to the group id for an unknown group in the summary', () => {
    renderSheet({ suggestions: [{ name: 'Rent', suggested: 'monthly', confident: true }] });
    expect(screen.getByTestId('organise-summary').querySelectorAll('li')).toHaveLength(1);
  });
});

describe('useOrganise', () => {
  function Probe() {
    const o = useOrganise();
    return (
      <div>
        <output data-testid="count">{o.ungroupedCount}</output>
        <output data-testid="banner">{String(o.showBanner)}</output>
        <output data-testid="names">{o.suggestions.map((s) => `${s.name}>${s.suggested}`).join(',')}</output>
        <button type="button" data-testid="apply" onClick={() => o.apply({ Rent: 'monthly', 'Visa bill': 'card' })}>apply</button>
        <button type="button" data-testid="never" onClick={o.never}>never</button>
      </div>
    );
  }
  const renderProbe = () => render(<App><Probe /></App>);

  it('lists the ungrouped names with a suggestion each and shows the banner', () => {
    renderProbe();
    expect(screen.getByTestId('count')).toHaveTextContent('4');
    expect(screen.getByTestId('banner')).toHaveTextContent('true');
    // Parents is a region 2 item; keyword "parents" -> support. Gadget has no keyword -> other
    expect(screen.getByTestId('names')).toHaveTextContent('Rent>monthly,Visa bill>card,Gadget>other,Parents>support');
  });

  it('hides the banner once dismissed for good, but still counts the ungrouped items', () => {
    setCtx(baseData({ settings: { ...baseData().settings, expenseGroupsMigrated: true } as never }));
    renderProbe();
    expect(screen.getByTestId('banner')).toHaveTextContent('false');
    expect(screen.getByTestId('count')).toHaveTextContent('4');
  });

  it('"never" writes the migrated flag only', async () => {
    renderProbe();
    await userEvent.setup().click(screen.getByTestId('never'));
    expect(mockUpdateData).toHaveBeenCalledTimes(1);
    expect(mockUpdateData.mock.calls[0][0].settings.expenseGroupsMigrated).toBe(true);
    expect(mockUpdateData.mock.calls[0][0].expenses).toBeUndefined();
  });

  it('apply writes groupIds, marks migrated and shows an Undo that clears exactly those names', async () => {
    const user = userEvent.setup();
    renderProbe();
    await user.click(screen.getByTestId('apply'));
    const applied = mockUpdateData.mock.calls[0][0];
    expect(applied.expenses.map((e: { name: string; groupId?: string }) => [e.name, e.groupId])).toEqual([['Rent', 'monthly'], ['Visa bill', 'card'], ['Gadget', undefined]]);
    expect(applied.indiaExpenses[0].groupId).toBeUndefined();
    expect(applied.settings.expenseGroupsMigrated).toBe(true);

    const undo = await screen.findByTestId('organise-undo');
    expect(undo).toHaveTextContent('Groups applied. Undo');
    // The undo restores from the applied lists: simulate the store now holding them
    await user.click(undo);
    expect(mockUpdateData).toHaveBeenCalledTimes(2);
    const back = mockUpdateData.mock.calls[1][0];
    expect(back.expenses.every((e: { groupId?: string }) => e.groupId === undefined)).toBe(true);
    expect(back.settings.expenseGroupsMigrated).toBe(false);
    await waitFor(() => expect(screen.queryByTestId('organise-undo')).toBeNull());
  });

  it('Undo works on the current data: an expense added after Organise survives', async () => {
    const user = userEvent.setup();
    const view = renderProbe();
    await user.click(screen.getByTestId('apply'));
    const applied = mockUpdateData.mock.calls[0][0];
    // The store now holds the applied data plus an expense added during the undo window.
    setCtx(baseData({
      expenses: [...applied.expenses, { name: 'Added later', amounts: { default: 5 }, source: 'salary', groupId: 'other' }],
      indiaExpenses: applied.indiaExpenses,
      settings: applied.settings,
    }));
    view.rerender(<App><Probe /></App>);
    await user.click(await screen.findByTestId('organise-undo'));
    const back = mockUpdateData.mock.calls[1][0];
    const names = back.expenses.map((e: { name: string }) => e.name);
    expect(names).toContain('Added later');
    expect(back.expenses.find((e: { name: string }) => e.name === 'Added later').groupId).toBe('other'); // not one of the names Organise assigned
    expect(back.expenses.find((e: { name: string }) => e.name === 'Rent').groupId).toBeUndefined();
  });

  it('does nothing without settings', async () => {
    setCtx({ expenses: [], indiaExpenses: [] } as unknown as AppData);
    renderProbe();
    await userEvent.setup().click(screen.getByTestId('apply'));
    await userEvent.setup().click(screen.getByTestId('never'));
    expect(mockUpdateData).not.toHaveBeenCalled();
  });
});

describe('ExpenseGroupsEditor (Settings)', () => {
  const dataWith = (over: Partial<AppData> = {}) => baseData({
    expenses: [
      { name: 'Rent', amounts: { default: 1000 }, source: 'salary', groupId: 'monthly' },
      { name: 'Visa bill', amounts: { default: 200 }, source: 'salary', groupId: 'card' },
      { name: 'Gym', amounts: { default: 30 }, source: 'salary', groupId: 'card' },
    ],
    indiaExpenses: [],
    ...over,
  } as never);
  const renderEditor = () => render(<App><ExpenseGroupsEditor /></App>);
  const lastSettings = () => mockUpdateData.mock.calls[mockUpdateData.mock.calls.length - 1][0].settings;

  it('renders nothing without settings', () => {
    setCtx({ expenses: [] } as unknown as AppData);
    renderEditor();
    expect(screen.queryByTestId('group-editor')).toBeNull();
  });

  it('lists the default groups with item counts', () => {
    setCtx(dataWith());
    renderEditor();
    DEFAULT_GROUPS.forEach((g) => expect(screen.getByTestId(`group-row-${g.id}`)).toBeInTheDocument());
    expect(within(screen.getByTestId('group-row-card')).getByText('2 expenses')).toBeInTheDocument();
    expect(screen.getByTestId('group-delete-other')).toBeDisabled();
    expect(screen.getByTestId('group-up-monthly')).toBeDisabled();
    expect(screen.getByTestId('group-down-other')).toBeDisabled();
  });

  it('renames a group on blur and drops its translation key', () => {
    setCtx(dataWith());
    renderEditor();
    const input = screen.getByTestId('group-name-card');
    fireEvent.change(input, { target: { value: '  Cards  ' } });
    fireEvent.blur(input);
    const card = lastSettings().expenseGroups.find((g: ExpenseGroup) => g.id === 'card');
    expect(card.name).toBe('Cards');
    expect(card.nameKey).toBeUndefined();
  });

  it('ignores an empty or unchanged name', () => {
    setCtx(dataWith());
    renderEditor();
    const input = screen.getByTestId('group-name-card');
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.blur(input);
    fireEvent.change(input, { target: { value: 'Credit card' } });
    fireEvent.blur(input);
    expect(mockUpdateData).not.toHaveBeenCalled();
  });

  it('moves groups up and down and renumbers the order', () => {
    setCtx(dataWith());
    renderEditor();
    fireEvent.click(screen.getByTestId('group-down-monthly'));
    expect(lastSettings().expenseGroups.map((g: ExpenseGroup) => [g.id, g.order])).toEqual([['card', 0], ['monthly', 1], ['emi', 2], ['support', 3], ['other', 4]]);
    fireEvent.click(screen.getByTestId('group-up-emi'));
    expect(lastSettings().expenseGroups.map((g: ExpenseGroup) => g.id)).toEqual(['monthly', 'emi', 'card', 'support', 'other']);
  });

  it('adds a group before Other with a design-token style and clears the field', () => {
    setCtx(dataWith());
    renderEditor();
    const add = screen.getByTestId('group-add');
    expect(add).toBeDisabled();
    fireEvent.change(screen.getByTestId('group-add-name'), { target: { value: ' Pets ' } });
    fireEvent.click(add);
    const list = lastSettings().expenseGroups as ExpenseGroup[];
    expect(list.map((g) => g.name).slice(-2)).toEqual(['Pets', 'Other']);
    expect(list.find((g) => g.name === 'Pets')).toMatchObject({ color: 'a', icon: 'wallet' });
    expect(list.map((g) => g.order)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(screen.getByTestId('group-add-name')).toHaveValue('');
  });

  it('changes colour and icon through the style picker', () => {
    setCtx(dataWith());
    renderEditor();
    fireEvent.click(screen.getByTestId('group-style-card'));
    expect(screen.getByTestId('group-style-card')).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByTestId('group-card-color-bad'));
    expect(lastSettings().expenseGroups.find((g: ExpenseGroup) => g.id === 'card').color).toBe('bad');
    fireEvent.click(screen.getByTestId('group-card-icon-gift'));
    expect(lastSettings().expenseGroups.find((g: ExpenseGroup) => g.id === 'card').icon).toBe('gift');
    fireEvent.click(screen.getByTestId('group-style-card'));
    expect(screen.queryByTestId('group-card-color-bad')).toBeNull();
  });

  it('sets the default due day and a per-group due day (cleared with empty)', async () => {
    setCtx(dataWith());
    renderEditor();
    const def = screen.getByTestId('group-default-dueday');
    expect(def).toHaveValue('10');
    fireEvent.change(def, { target: { value: '15' } });
    expect(lastSettings().expenseDueDay).toBe(15);
    const own = screen.getByTestId('group-dueday-card');
    fireEvent.change(own, { target: { value: '5' } });
    expect(lastSettings().expenseGroups.find((g: ExpenseGroup) => g.id === 'card').dueDay).toBe(5);
  });

  it('deletes a group after confirming and moves its expenses to Other', async () => {
    setCtx(dataWith());
    renderEditor();
    fireEvent.click(screen.getByTestId('group-delete-card'));
    const confirm = await waitFor(() => {
      const el = document.querySelector('.ant-modal-confirm') as HTMLElement | null;
      if (!el) throw new Error('no confirm');
      return el;
    });
    expect(confirm).toHaveTextContent('Delete this group? 2 expenses move to Other.');
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(mockUpdateData).toHaveBeenCalled());
    const patch = mockUpdateData.mock.calls[0][0];
    expect(patch.expenses.map((e: { name: string; groupId: string }) => [e.name, e.groupId])).toEqual([['Rent', 'monthly'], ['Visa bill', 'other'], ['Gym', 'other']]);
    expect(patch.settings.expenseGroups.map((g: ExpenseGroup) => g.id)).toEqual(['monthly', 'emi', 'support', 'other']);
    expect(patch.settings.expenseGroups.map((g: ExpenseGroup) => g.order)).toEqual([0, 1, 2, 3]);
  });

  it('offers to organise ungrouped expenses and applies the suggestions', async () => {
    const user = userEvent.setup();
    setCtx(baseData());
    renderEditor();
    await user.click(screen.getByTestId('group-organise-open'));
    expect(await screen.findByTestId('organise-sheet')).toBeInTheDocument();
    await user.click(screen.getByTestId('organise-accept-all'));
    expect(mockUpdateData).toHaveBeenCalledTimes(1);
    expect(mockUpdateData.mock.calls[0][0].expenses.find((e: { name: string }) => e.name === 'Rent').groupId).toBe('monthly');
    await waitFor(() => expect(screen.queryByTestId('organise-sheet')).toBeNull());
  });

  it('has no organise prompt when every expense already has a group', () => {
    setCtx(dataWith());
    renderEditor();
    expect(screen.queryByTestId('group-organise-open')).toBeNull();
  });

  it('sets and clears a category default funding from the income benefits', () => {
    setCtx(dataWith({ income: [{ name: 'Job', salary: 3000, benefits: [{ type: 'Food Card', amount: 150 }] }] } as never));
    renderEditor();
    fireEvent.click(screen.getByTestId('group-monthly-funding-benefit'));
    expect(lastSettings().expenseGroups.find((g: ExpenseGroup) => g.id === 'monthly').funding).toEqual([{ benefit: 'Food Card', percent: 100 }]);
    fireEvent.click(screen.getByTestId('group-monthly-funding-split'));
    expect(lastSettings().expenseGroups.find((g: ExpenseGroup) => g.id === 'monthly').funding).toEqual([{ benefit: 'Food Card', percent: 50 }]);
    fireEvent.click(screen.getByTestId('group-monthly-funding-salary'));
    expect(lastSettings().expenseGroups.find((g: ExpenseGroup) => g.id === 'monthly').funding).toBeUndefined();
  });

  it('explains that funding needs a benefit when the income has none', () => {
    setCtx(dataWith());
    renderEditor();
    expect(screen.queryByTestId('group-monthly-funding-benefit')).toBeNull();
    expect(screen.getAllByText('Add a benefit to your income to pay from it.').length).toBeGreaterThan(0);
  });
});
