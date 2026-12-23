import { describe, it, expect } from 'vitest';
import type { AppData, FitnessPlanData } from '../../types';
import { sanitizeBackup } from '../importSanitize';
import { withEuroSchema, withoutCredentials } from '../exportData';
import { classifyBackupText, decryptEnvelope, sealJson } from '../backupCrypto';
import { buildShareBundle, mergeShareBundle, parseShareBundle, SHARE_CATEGORIES } from '../shareBundle';
import { buildDemoData } from '../demoData';
import { sanitizeFitnessPlan } from './sanitize';

const plan: FitnessPlanData = {
  diet: {
    days: [{ id: 'd1', name: 'Day 1', meals: [{ id: 'm1', name: 'Breakfast', time: '08:00', items: [{ foodId: 'oats', grams: 50 }, { foodId: 'mine', grams: 100 }] }] }],
    customFoods: [{ id: 'mine', name: 'PLAN_MARKER curry', kcal: 150, proteinG: 10, carbsG: 8, fatG: 9 }],
    targets: [{ from: '2030-01-01', kcal: 2400, proteinG: 166, carbsG: 286, fatG: 66, goal: 'recomp' }],
  },
  training: { days: [{ id: 'push', name: 'Push', weekdays: [1], exercises: [{ id: 'e1', name: 'Bench', sets: 3, reps: '8' }] }] },
  log: [{ date: '2030-01-07', dayId: 'push', exerciseId: 'e1', exercise: 'Bench', set: 1, done: true }],
};
const data = {
  income: [], expenses: [], expensePeriods: [], savingsGoals: [], goals: [], todos: [], notes: [], events: [], credentials: [{ id: 'c' }],
  fitnessPlan: plan, settings: { userName: 'Me', users: [], configDropdowns: {} },
} as unknown as AppData;

describe('fitness plan in backups', () => {
  it('survives an encrypted backup export and import unchanged', async () => {
    const sealed = await sealJson(withEuroSchema(withoutCredentials(data)), 'correct-horse-battery');
    const c = classifyBackupText(sealed.text);
    expect(c.kind).toBe('encrypted');
    if (c.kind !== 'encrypted') return;
    const clean = sanitizeBackup(JSON.parse(await decryptEnvelope(c.envelope, 'correct-horse-battery')));
    expect(clean?.data.fitnessPlan).toEqual(plan);
    expect(clean?.dropped).not.toContain('fitnessPlan');
  });
  it('a hostile plan in a backup is cleaned by the same whitelist', () => {
    const clean = sanitizeBackup({ fitnessPlan: { diet: { days: [{ meals: [{ items: [{ foodId: 'nope', grams: 1 }] }] }] }, evil: 1, log: 'x' } });
    expect(clean?.data.fitnessPlan).toEqual(sanitizeFitnessPlan({ diet: { days: [{ meals: [{ items: [{ foodId: 'nope', grams: 1 }] }] }] } }).plan);
    expect(clean?.data.fitnessPlan?.diet?.days[0].meals[0].items).toEqual([]);
    expect(sanitizeBackup({ fitnessPlan: [1, 2] })?.dropped ?? ['fitnessPlan']).toContain('fitnessPlan');
  });
});

describe('fitness plan is private', () => {
  it('is never part of a family share, whatever categories are picked', () => {
    const bundle = buildShareBundle(data, SHARE_CATEGORIES, 'Me');
    expect(JSON.stringify(bundle)).not.toContain('PLAN_MARKER');
    const forged = parseShareBundle({ ...bundle, items: { ...bundle.items, fitnessPlan: plan } });
    const receiver = { ...data, fitnessPlan: undefined } as AppData;
    const { patch } = mergeShareBundle(receiver, forged!);
    expect('fitnessPlan' in patch).toBe(false);
  });
  it('demo data carries a small generic plan and never the real one', () => {
    const demo = buildDemoData(data, new Date(2031, 4, 15));
    expect(JSON.stringify(demo)).not.toContain('PLAN_MARKER');
    expect(demo.fitnessPlan?.diet?.days.length).toBeGreaterThan(0);
    expect(demo.fitnessPlan?.training?.days.length).toBeGreaterThan(0);
    expect(sanitizeFitnessPlan(demo.fitnessPlan).dropped).toBe(0);
  });
});
