import type { ReactElement } from 'react';
import {
  BankOutlined, BookOutlined, CarOutlined, CreditCardOutlined, GiftOutlined, HeartOutlined, HomeOutlined, MedicineBoxOutlined,
  ShoppingOutlined, WalletOutlined,
} from '@ant-design/icons';
import type { IconToken, ToneToken } from '../../types';
import type { Tone } from '../ui';

/** Allow-list of group icons (token -> antd icon). Unknown tokens fall back to the wallet. */
const ICONS: Record<IconToken, ReactElement> = {
  home: <HomeOutlined />,
  card: <CreditCardOutlined />,
  bank: <BankOutlined />,
  heart: <HeartOutlined />,
  shopping: <ShoppingOutlined />,
  car: <CarOutlined />,
  medical: <MedicineBoxOutlined />,
  book: <BookOutlined />,
  gift: <GiftOutlined />,
  wallet: <WalletOutlined />,
};

export const GROUP_ICON_TOKENS = Object.keys(ICONS) as IconToken[];
export const GROUP_COLOR_TOKENS: ToneToken[] = ['a', 'ok', 'warn', 'bad', 'info', 'neutral'];

export const groupIcon = (token: IconToken | undefined): ReactElement => ICONS[token as IconToken] ?? ICONS.wallet;

/** Design-token colour of a group as a `Tone` (the accent token is called `a` in the data, `accent` in the UI kit). */
export const groupTone = (token: ToneToken | undefined): Tone => (token === 'a' ? 'accent' : token ?? 'neutral');
