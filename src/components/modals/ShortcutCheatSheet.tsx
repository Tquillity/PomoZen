import { Modal } from '../common/Modal';
import { useUIStore } from '../../store/useUIStore';
import { SHORTCUTS } from '../../utils/shortcuts';

/** "?" overlay listing every keyboard shortcut. */
export const ShortcutCheatSheet = () => {
  const isOpen = useUIStore((state) => state.isCheatSheetOpen);
  const close = useUIStore((state) => state.closeCheatSheet);

  return (
    <Modal isOpen={isOpen} onClose={close} title="Keyboard shortcuts">
      <table className="w-full text-sm">
        <caption className="sr-only">Keyboard shortcuts</caption>
        <thead className="sr-only">
          <tr>
            <th scope="col">Keys</th>
            <th scope="col">Action</th>
          </tr>
        </thead>
        <tbody>
          {SHORTCUTS.map((shortcut) => (
            <tr key={shortcut.id} className="border-b border-white/10 last:border-0">
              <td className="py-2 pr-4 whitespace-nowrap align-top">
                {shortcut.keys.map((key, index) => (
                  <span key={key}>
                    {index > 0 && <span aria-hidden="true" className="px-1 text-white/70">+</span>}
                    <kbd className="rounded-md border border-white/25 bg-black/20 px-1.5 py-0.5 font-mono text-xs">
                      {key}
                    </kbd>
                  </span>
                ))}
              </td>
              <td className="py-2 text-white/90">{shortcut.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-white/80">
        Shortcuts are paused while you type in a field or a dialog is open.
      </p>
    </Modal>
  );
};
