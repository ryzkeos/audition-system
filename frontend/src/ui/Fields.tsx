import { useId, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Icon } from './Icon';

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  options: Array<{ value: string | number; label: string }>;
  error?: string | undefined;
}

export function SelectField({ label, options, error, id, ...rest }: SelectFieldProps) {
  const generated = useId();
  const field_id = id ?? generated;
  const error_id = `${field_id}-error`;
  return (
    <div className="float-field select-field">
      <select
        {...rest}
        id={field_id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? error_id : undefined}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <label htmlFor={field_id}>{label}</label>
      <span className="select-chevron">
        <Icon name="chevron-down" />
      </span>
      {error ? (
        <p id={error_id} className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface TextAreaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  error?: string | undefined;
}

export function TextAreaField({ label, error, id, ...rest }: TextAreaFieldProps) {
  const generated = useId();
  const field_id = id ?? generated;
  const error_id = `${field_id}-error`;
  return (
    <div className="float-field textarea-field">
      <textarea
        rows={4}
        {...rest}
        id={field_id}
        placeholder=" "
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? error_id : undefined}
      />
      <label htmlFor={field_id}>{label}</label>
      {error ? (
        <p id={error_id} className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
