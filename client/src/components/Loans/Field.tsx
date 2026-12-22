import type { ReactNode } from 'react';

/** Label + control + inline error text (labels are always visible and tied to the control by id). */
export default function Field({ id, label, error, wide, children }: { id: string; label: ReactNode; error?: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`ln-field${wide ? ' ln-field--wide' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error && <span className="ln-error" role="alert">{error}</span>}
    </div>
  );
}
