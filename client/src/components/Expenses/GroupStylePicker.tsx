import { useTranslation } from 'react-i18next';
import type { IconToken, ToneToken } from '../../types';
import { GROUP_COLOR_TOKENS, GROUP_ICON_TOKENS, groupIcon, groupTone } from './groupVisuals';

export interface GroupStylePickerProps {
  color: ToneToken;
  icon: IconToken;
  onColor: (c: ToneToken) => void;
  onIcon: (i: IconToken) => void;
  /** Test id prefix: `<prefix>-color-<token>` and `<prefix>-icon-<token>`. */
  testPrefix: string;
}

/** Colour swatches and icon grid (design tokens and an icon allow-list, never free colours). */
export default function GroupStylePicker({ color, icon, onColor, onIcon, testPrefix }: GroupStylePickerProps) {
  const { t } = useTranslation();
  return (
    <div className="pp-exp-gstyle">
      <div className="pp-exp-gstyle__row" role="group" aria-label={t('expensesPage.groupColor')}>
        {GROUP_COLOR_TOKENS.map((c) => (
          <button
            key={c}
            type="button"
            className={`pp-exp-gstyle__swatch pp-tone-${groupTone(c)}`}
            data-testid={`${testPrefix}-color-${c}`}
            aria-pressed={color === c}
            aria-label={t(`expensesPage.colors.${c}`)}
            title={t(`expensesPage.colors.${c}`)}
            onClick={() => onColor(c)}
          />
        ))}
      </div>
      <div className="pp-exp-gstyle__row" role="group" aria-label={t('expensesPage.groupIcon')}>
        {GROUP_ICON_TOKENS.map((i) => (
          <button
            key={i}
            type="button"
            className={`pp-exp-gstyle__icon pp-tone-${groupTone(color)}`}
            data-testid={`${testPrefix}-icon-${i}`}
            aria-pressed={icon === i}
            aria-label={t(`expensesPage.icons.${i}`)}
            title={t(`expensesPage.icons.${i}`)}
            onClick={() => onIcon(i)}
          >
            {groupIcon(i)}
          </button>
        ))}
      </div>
    </div>
  );
}
