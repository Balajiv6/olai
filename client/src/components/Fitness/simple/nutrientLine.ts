import type { TFunction } from 'i18next';
import { fibreTarget, type Nutrients } from '../../../utils/diet/nutrition';

type Targets = { kcal: number; proteinG: number; carbsG: number; fatG: number };

/** "Protein 30 g · Carbs 60 g · Fat 12 g · Fibre 8 g", as "30 / 150 g" when a target is given. */
export function nutrientLine(t: TFunction, n: Nutrients, target?: Targets): string {
  const part = (label: string, value: number, goal?: number) => `${label} ${Math.round(value)}${goal ? ` / ${Math.round(goal)}` : ''} g`;
  return [
    part(t('fitGoal.protein'), n.proteinG, target?.proteinG),
    part(t('fitGoal.carbs'), n.carbsG, target?.carbsG),
    part(t('fitGoal.fat'), n.fatG, target?.fatG),
    part(t('fitGoal.fibre'), n.fibreG, target ? fibreTarget(target.kcal) : undefined),
  ].join(' · ');
}
