import { describe, it, expect } from 'vitest';
import { projectGoal } from './goalAchievement';

const m = (ymStr: string) => `${ymStr}-15T12:00:00.000Z`;

describe('projectGoal', () => {
  it('counts the unfulfilled part of a month that already has a partial actual', () => {
    const r = projectGoal({
      targetAmount: 1300, amountSavedSoFar: 600,
      monthlyPlan: [{ month: m('2027-03'), amount: 1300 }],
      actualPlan: [{ month: m('2027-03'), amount: 600 }],
    });
    expect(r.achievementMonth).toBe(m('2027-03'));
    expect(r.achievementAmount).toBe(1300);
    expect(r.shortfall).toBe(0);
  });
  it('does not double count a fully met month', () => {
    const r = projectGoal({
      targetAmount: 2000, amountSavedSoFar: 1000,
      monthlyPlan: [{ month: m('2026-11'), amount: 1000 }, { month: m('2026-12'), amount: 1000 }],
      actualPlan: [{ month: m('2026-11'), amount: 1000 }],
    });
    expect(r.achievementMonth).toBe(m('2026-12'));
    expect(r.plannedRemaining).toBe(1000);
  });
  it('reports a shortfall when the plan is too small', () => {
    const r = projectGoal({ targetAmount: 54000, amountSavedSoFar: 0, monthlyPlan: [{ month: m('2027-04'), amount: 15400 }] });
    expect(r.achievementMonth).toBeNull();
    expect(r.shortfall).toBe(38600);
    expect(r.hasPlan).toBe(true);
  });
  it('handles a goal with no plan', () => {
    const r = projectGoal({ targetAmount: 500, amountSavedSoFar: 100 });
    expect(r.hasPlan).toBe(false);
    expect(r.shortfall).toBe(400);
    expect(r.achievementMonth).toBeNull();
  });
  it('ignores actuals above plan (never negative)', () => {
    const r = projectGoal({
      targetAmount: 1000, amountSavedSoFar: 900,
      monthlyPlan: [{ month: m('2027-01'), amount: 500 }],
      actualPlan: [{ month: m('2027-01'), amount: 900 }],
    });
    expect(r.plannedRemaining).toBe(0);
    expect(r.shortfall).toBe(100);
  });
});
