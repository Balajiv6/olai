import type { ReactNode } from 'react';
import './formField.css';

export interface FormFieldProps {
  label: ReactNode;
  children: ReactNode;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  /** Stable id of the control, ties the label to it. */
  htmlFor?: string;
}

/** Label + control + error text for pop-up forms. Colours come from theme tokens only. */
export default function FormField({ label, children, error, hint, required, htmlFor }: FormFieldProps) {
  return (
    <div className="pp-field">
      <label className="pp-field__label" htmlFor={htmlFor}>{label}{required ? ' *' : ''}</label>
      {children}
      {hint && !error && <div className="pp-field__hint">{hint}</div>}
      {error && <div className="pp-field__error" role="alert">{error}</div>}
    </div>
  );
}
