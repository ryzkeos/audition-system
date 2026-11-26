import { useId, type InputHTMLAttributes, type ReactNode, type Ref } from 'react';

interface FloatFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string | undefined;
  trailing?: ReactNode;
  floated?: boolean;
  inputRef?: Ref<HTMLInputElement>;
}

export function FloatField({ label, error, id, trailing, floated, inputRef, ...rest }: FloatFieldProps) {
  const generated = useId();
  const field_id = id ?? generated;
  const error_id = `${field_id}-error`;
  const classes = ['float-field', trailing ? 'has-trailing' : '', floated ? 'is-floated' : ''].filter(Boolean).join(' ');
  return (
    <div className={classes}>
      <input
        {...rest}
        ref={inputRef}
        id={field_id}
        placeholder=" "
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? error_id : undefined}
      />
      <label htmlFor={field_id}>{label}</label>
      {trailing ? <div className="float-trailing">{trailing}</div> : null}
      {error ? (
        <p id={error_id} className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
