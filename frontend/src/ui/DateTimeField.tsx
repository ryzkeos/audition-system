import { DateField } from './DateField';
import { SelectField } from './Fields';

const HOURS = Array.from({ length: 24 }, (_, i) => ({ value: String(i).padStart(2, '0'), label: String(i).padStart(2, '0') }));
const MINUTES = ['00', '15', '30', '45'].map((m) => ({ value: m, label: m }));

export function DateTimeField({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | undefined;
}) {
  const [date = '', time = ''] = value.split('T');
  const [raw_hour = '', raw_minute = ''] = time.split(':');
  const hour = raw_hour || '09';
  const minute = raw_minute || '00';
  const minute_options = MINUTES.some((m) => m.value === minute) ? MINUTES : [...MINUTES, { value: minute, label: minute }];
  return (
    <div className="datetime-field">
      <DateField
        label={`${label} Date`}
        value={date}
        error={error}
        onChange={(e) => onChange(e.target.value === '' ? '' : `${e.target.value}T${hour}:${minute}`)}
      />
      <SelectField
        label="Hour"
        value={hour}
        options={HOURS}
        disabled={date === ''}
        onChange={(e) => onChange(`${date}T${e.target.value}:${minute}`)}
      />
      <SelectField
        label="Minute"
        value={minute}
        options={minute_options}
        disabled={date === ''}
        onChange={(e) => onChange(`${date}T${hour}:${e.target.value}`)}
      />
    </div>
  );
}
