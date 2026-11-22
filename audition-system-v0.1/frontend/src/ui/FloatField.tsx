import { useId, type InputHTMLAttributes } from 'react';

interface FloatFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string | undefined;
}

export function FloatField({ label, error, id, ...rest }: FloatFieldProps) {
  const generated = useId();
  const field_id = id ?? generated;
  const error_id = `${field_id}-error`;
  return (
    <div className="float-field">
      <input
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
