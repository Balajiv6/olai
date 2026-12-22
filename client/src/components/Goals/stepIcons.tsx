import { AimOutlined, FireOutlined, FlagOutlined, ProfileOutlined, WalletOutlined } from '@ant-design/icons';
import type { ReactElement } from 'react';
import type { PlanStepKind } from '../../types';

/** Glyph of each step kind (kind chips always carry a glyph and a word). */
export const stepIcon = (kind: PlanStepKind): ReactElement => ({
  step: <FlagOutlined />, task: <ProfileOutlined />, amount: <WalletOutlined />, target: <AimOutlined />,
}[kind]);

/** Glyph of each progress style. */
export const STYLE_ICON = { measured: <AimOutlined />, milestone: <FlagOutlined />, habit: <FireOutlined /> };
