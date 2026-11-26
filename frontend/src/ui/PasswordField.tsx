import { useState } from 'react';
import { FloatField } from './FloatField';
import { Icon } from './Icon';
import { Modal } from './Modal';

type FieldProps = Omit<Parameters<typeof FloatField>[0], 'type' | 'trailing'>;

export function PasswordField({ help = false, ...props }: FieldProps & { help?: boolean }) {
  const [shown, setShown] = useState(false);
  const [help_open, setHelpOpen] = useState(false);
  return (
    <>
      <FloatField
        {...props}
        type={shown ? 'text' : 'password'}
        trailing={
          <>
            {help ? (
              <button type="button" className="field-btn" aria-label="Password Help" onClick={() => setHelpOpen(true)}>
                <Icon name="help" />
              </button>
            ) : null}
            <button
              type="button"
              className="field-btn"
              aria-label={shown ? 'Hide Password' : 'Show Password'}
              aria-pressed={shown}
              onClick={() => setShown((v) => !v)}
            >
              <Icon name={shown ? 'eye-off' : 'eye'} />
            </button>
          </>
        }
      />
      {help_open ? (
        <Modal
          title="Password Help"
          onClose={() => setHelpOpen(false)}
          footer={
            <button type="button" className="btn" onClick={() => setHelpOpen(false)}>
              Got It
            </button>
          }
        >
          <ul className="help-list">
            <li>Use at least 8 characters, up to 128.</li>
            <li>A mix of letters, numbers and symbols is harder to guess.</li>
            <li>Avoid your name, email or a password you use on other sites.</li>
            <li>Passwords are stored hashed, nobody can read them.</li>
            <li>Use the eye button to check what you typed.</li>
          </ul>
        </Modal>
      ) : null}
    </>
  );
}
