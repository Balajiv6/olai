import { useState } from 'react';
import { InputNumber, type InputNumberProps } from 'antd';

export interface MoneyInputProps extends Omit<InputNumberProps<number>, 'value' | 'onChange' | 'precision'> {
  value: number;
  onChange: (value: number) => void;
  precision?: number;
}

/**
 * Two-decimal amount field that keeps what the user types while the field has focus. A controlled InputNumber with
 * `precision` re-renders "0.00" the moment it is cleared, so typed digits would append to it; here the field shows
 * the local draft (empty after clearing) until blur, and the parent still receives 0 for an empty field.
 */
export default function MoneyInput({ value, onChange, precision = 2, onFocus, onBlur, ...rest }: MoneyInputProps) {
  const [draft, setDraft] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  return (
    <InputNumber<number>
      {...rest}
      precision={editing ? undefined : precision}
      value={editing ? draft : value}
      onFocus={(e) => { setDraft(value); setEditing(true); onFocus?.(e); }}
      onBlur={(e) => { setEditing(false); onBlur?.(e); }}
      onChange={(v) => { setDraft(v); onChange(v ?? 0); }}
    />
  );
}
