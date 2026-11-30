import { useCommitmentStore } from '../../store/useCommitmentStore';
import { cancelGiveUp, confirmGiveUp } from '../../services/focusActions';
import { Modal } from '../common/Modal';

const ACTION_LABELS = {
  reset: 'Reset',
  skip: 'Skip',
  switch: 'Switch',
} as const;

/** Commitment mode: confirm before a focus session is given up. */
export const GiveUpModal = () => {
  const pending = useCommitmentStore((state) => state.pending);

  return (
    <Modal isOpen={pending !== null} onClose={cancelGiveUp} title="Give up this session?">
      <p className="text-white/80 text-sm sm:text-base leading-relaxed mb-6">
        You committed to this focus session. If you give up now, the time you focused is
        logged as an unfinished session and does not count as a completed pomodoro.
      </p>
      <div className="flex flex-wrap justify-end gap-3">
        <button
          type="button"
          onClick={cancelGiveUp}
          className="px-4 py-2 rounded-lg bg-white text-(--theme-primary) font-semibold hover:bg-(--button-light-hover) transition-colors cursor-pointer"
        >
          Keep going
        </button>
        <button
          type="button"
          onClick={confirmGiveUp}
          className="px-4 py-2 rounded-lg bg-white/10 text-white hover:bg-white/20 transition-colors cursor-pointer"
        >
          Give up{pending ? ` and ${ACTION_LABELS[pending.kind].toLowerCase()}` : ''}
        </button>
      </div>
    </Modal>
  );
};
