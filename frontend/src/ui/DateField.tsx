import { useRef } from 'react';
import { FloatField } from './FloatField';
import { Icon } from './Icon';

type FieldProps = Omit<Parameters<typeof FloatField>[0], 'type' | 'trailing' | 'inputRef' | 'floated'>;

export function DateField(props: FieldProps) {
  const input = useRef<HTMLInputElement | null>(null);
  return (
    <FloatField
      {...props}
      type="date"
      floated
      inputRef={input}
      trailing={
        <button
          type="button"
          className="field-btn"
          aria-label={`Pick ${props.label}`}
          onClick={() => {
            const el = input.current;
            if (!el) return;
            if (typeof el.showPicker === 'function') el.showPicker();
            else el.focus();
          }}
        >
          <Icon name="calendar" />
        </button>
      }
    />
  );
}
