import { useCallback, useRef, useState } from 'react';
import { CalendarPopup } from './CalendarPopup';
import { FloatField } from './FloatField';
import { Icon } from './Icon';

type FieldProps = Omit<Parameters<typeof FloatField>[0], 'type' | 'trailing' | 'inputRef' | 'floated'>;

export function set_input_value(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

export function DateField(props: FieldProps) {
  const input = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <div className="date-field">
      <FloatField
        {...props}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={10}
        floated
        inputRef={input}
        trailing={
          <button
            type="button"
            className="field-btn"
            aria-label={`Pick ${props.label}`}
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            <Icon name="calendar" />
          </button>
        }
      />
      {open ? (
        <CalendarPopup
          value={String(props.value ?? '')}
          onClose={close}
          onPick={(date) => {
            if (input.current) set_input_value(input.current, date);
            setOpen(false);
            input.current?.focus();
          }}
        />
      ) : null}
    </div>
  );
}
