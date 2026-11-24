import { useRef, type KeyboardEvent } from 'react';
import { Modal } from '../../ui/Modal';

export interface MenuAction {
  key: string;
  label: string;
  danger?: boolean;
  disabled?: boolean;
  hint?: string;
}

interface ActionMenuProps {
  title: string;
  actions: MenuAction[];
  onPick: (key: string) => void;
  onClose: () => void;
}

export function ActionMenu({ title, actions, onPick, onClose }: ActionMenuProps) {
  const list = useRef<HTMLUListElement | null>(null);

  function on_keydown(event: KeyboardEvent<HTMLUListElement>) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const items = Array.from(list.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') ?? []);
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === 'ArrowDown' ? index + 1 : index - 1;
    items[(next + items.length) % items.length]?.focus();
  }

  return (
    <Modal title={title} onClose={onClose} variant="sheet">
      <ul className="menu-list" role="menu" aria-label={`Actions for ${title}`} ref={list} onKeyDown={on_keydown}>
        {actions.map((action, index) => (
          <li key={action.key} role="none">
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              data-danger={action.danger ? 'true' : undefined}
              data-autofocus={index === 0 ? '' : undefined}
              disabled={action.disabled}
              title={action.hint}
              onClick={() => onPick(action.key)}
            >
              {action.label}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
