import { useId, useState } from 'react';
import { format } from 'date-fns';
import { useSessionStore } from '../../store/useSessionStore';
import { useTaskStore } from '../../store/useTaskStore';
import { formatDuration, toLocalTimestamp } from '../../utils/sessionInsights';
import type { SessionOutcome, SessionRating, SessionRecord, TimerMode } from '../../types';

const PAGE_SIZE = 20;

const MODE_LABEL: Record<TimerMode, string> = { pomodoro: 'Focus', short: 'Short break', long: 'Long break', flow: 'Flow' };
const OUTCOME_LABEL: Record<SessionOutcome, string> = { completed: 'Completed', abandoned: 'Stopped early', skipped: 'Skipped' };
const RATING_LABEL: Record<SessionRating, string> = { focused: 'Focused', 'so-so': 'So-so', distracted: 'Distracted' };

const inputClass =
  'w-full min-w-0 bg-black/20 text-white px-3 py-2 rounded-xl text-sm border border-(--surface-border) focus:outline-none focus:border-white/50';
const buttonClass = 'bg-white/15 hover:bg-white/25 text-white text-xs font-medium px-3 py-2 rounded-xl transition-colors';

interface FormValues {
  date: string;
  time: string;
  minutes: string;
  mode: TimerMode;
  outcome: SessionOutcome;
  taskId: string;
  rating: SessionRating | '';
  note: string;
}

interface SessionFormProps {
  initial: FormValues;
  submitLabel: string;
  onSubmit: (values: { start: number; durationSec: number } & FormValues) => void;
  onCancel?: () => void;
  showRating?: boolean;
}

const SessionForm = ({ initial, submitLabel, onSubmit, onCancel, showRating }: SessionFormProps) => {
  const id = useId();
  const tasks = useTaskStore((state) => state.tasks);
  const [values, setValues] = useState<FormValues>(initial);
  const [error, setError] = useState<string | null>(null);
  const update = <K extends keyof FormValues>(key: K, value: FormValues[K]) =>
    setValues((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const start = toLocalTimestamp(values.date, values.time);
    const minutes = Number(values.minutes);
    if (start === null) return setError('Enter a valid date and start time.');
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 1440) return setError('Duration must be 1 to 1440 minutes.');
    if (start > Date.now()) return setError('A session cannot start in the future.');
    setError(null);
    onSubmit({ ...values, start, durationSec: Math.round(minutes * 60) });
  };

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-2 text-xs" noValidate>
      <label className="flex flex-col gap-1">
        <span className="text-white/80">Date</span>
        <input type="date" required value={values.date} onChange={(e) => update('date', e.target.value)} className={inputClass} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-white/80">Start time</span>
        <input type="time" required value={values.time} onChange={(e) => update('time', e.target.value)} className={inputClass} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-white/80">Duration (minutes)</span>
        <input type="number" min={1} max={1440} required value={values.minutes} onChange={(e) => update('minutes', e.target.value)} className={inputClass} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-white/80">Type</span>
        <select value={values.mode} onChange={(e) => update('mode', e.target.value as TimerMode)} className={inputClass}>
          {(Object.keys(MODE_LABEL) as TimerMode[]).map((mode) => (
            <option key={mode} value={mode} className="bg-(--surface-menu)">{MODE_LABEL[mode]}</option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-white/80">Task</span>
        <select value={values.taskId} onChange={(e) => update('taskId', e.target.value)} className={inputClass}>
          <option value="" className="bg-(--surface-menu)">No task</option>
          {tasks.map((t) => (
            <option key={t.id} value={t.id} className="bg-(--surface-menu)">{t.title}</option>
          ))}
          {values.taskId && !tasks.some((t) => t.id === values.taskId) && (
            <option value={values.taskId} className="bg-(--surface-menu)">(deleted task)</option>
          )}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-white/80">Outcome</span>
        <select value={values.outcome} onChange={(e) => update('outcome', e.target.value as SessionOutcome)} className={inputClass}>
          {(Object.keys(OUTCOME_LABEL) as SessionOutcome[]).map((o) => (
            <option key={o} value={o} className="bg-(--surface-menu)">{OUTCOME_LABEL[o]}</option>
          ))}
        </select>
      </label>
      {showRating && (
        <label className="flex flex-col gap-1">
          <span className="text-white/80">Rating</span>
          <select value={values.rating} onChange={(e) => update('rating', e.target.value as SessionRating | '')} className={inputClass}>
            <option value="" className="bg-(--surface-menu)">No rating</option>
            {(Object.keys(RATING_LABEL) as SessionRating[]).map((r) => (
              <option key={r} value={r} className="bg-(--surface-menu)">{RATING_LABEL[r]}</option>
            ))}
          </select>
        </label>
      )}
      <label className="col-span-2 flex flex-col gap-1">
        <span className="text-white/80">Note (optional)</span>
        <input type="text" maxLength={500} value={values.note} onChange={(e) => update('note', e.target.value)} className={inputClass} />
      </label>
      {error && (
        <p id={`${id}-error`} role="alert" className="col-span-2 text-(--danger-text)">{error}</p>
      )}
      <div className="col-span-2 flex justify-end gap-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className={buttonClass}>Cancel</button>
        )}
        <button type="submit" className="bg-white text-black hover:bg-(--button-light-hover) text-xs font-semibold px-3 py-2 rounded-xl transition-colors">
          {submitLabel}
        </button>
      </div>
    </form>
  );
};

const valuesFromSession = (s: SessionRecord): FormValues => ({
  date: format(new Date(s.start), 'yyyy-MM-dd'),
  time: format(new Date(s.start), 'HH:mm'),
  minutes: String(Math.max(1, Math.round(s.durationSec / 60))),
  mode: s.mode,
  outcome: s.outcome,
  taskId: s.taskId ?? '',
  rating: s.rating ?? '',
  note: s.note ?? '',
});

const blankValues = (): FormValues => {
  const start = new Date(Date.now() - 25 * 60 * 1000);
  return {
    date: format(start, 'yyyy-MM-dd'),
    time: format(start, 'HH:mm'),
    minutes: '25',
    mode: 'pomodoro',
    outcome: 'completed',
    taskId: '',
    rating: '',
    note: '',
  };
};

export const SessionLogPanel = () => {
  const sessions = useSessionStore((state) => state.sessions);
  const addManualSession = useSessionStore((state) => state.addManualSession);
  const updateSession = useSessionStore((state) => state.updateSession);
  const deleteSession = useSessionStore((state) => state.deleteSession);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [status, setStatus] = useState('');

  const newestFirst = [...sessions].reverse();
  const shown = newestFirst.slice(0, visible);

  const handleExportCsv = async () => {
    const { exportSessionsCsv } = await import('../../services/storage.service');
    exportSessionsCsv();
  };

  return (
    <div className="app-modal-stack">
      <section className="app-modal-section" aria-labelledby="session-log-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="session-log-title" className="app-modal-section-title">Session Log</h3>
          <div className="flex gap-2">
            <button type="button" className={buttonClass} onClick={() => { setIsAdding((v) => !v); setEditingId(null); }} aria-expanded={isAdding}>
              {isAdding ? 'Close form' : 'Log a session'}
            </button>
            <button type="button" className={buttonClass} onClick={handleExportCsv} disabled={sessions.length === 0}>
              Export CSV
            </button>
          </div>
        </div>
        <p className="sr-only" role="status" aria-live="polite">{status}</p>

        {isAdding && (
          <div className="app-subsurface rounded-[24px] p-4">
            <SessionForm
              initial={blankValues()}
              submitLabel="Add session"
              onCancel={() => setIsAdding(false)}
              onSubmit={(v) => {
                addManualSession({
                  start: v.start,
                  durationSec: v.durationSec,
                  mode: v.mode,
                  outcome: v.outcome,
                  taskId: v.taskId || undefined,
                  note: v.note,
                });
                setIsAdding(false);
                setStatus('Session added.');
              }}
            />
          </div>
        )}

        {sessions.length === 0 ? (
          <p className="app-subsurface rounded-[24px] p-4 text-sm text-white/80">
            No sessions logged yet. Sessions are recorded automatically from now on; older days only have daily counts.
          </p>
        ) : (
          <ul className="flex flex-col gap-2" aria-label="Logged sessions, newest first">
            {shown.map((s) => (
              <li key={s.id} className="app-subsurface rounded-2xl p-3 text-sm">
                {editingId === s.id ? (
                  <SessionForm
                    initial={valuesFromSession(s)}
                    submitLabel="Save"
                    showRating
                    onCancel={() => setEditingId(null)}
                    onSubmit={(v) => {
                      updateSession(s.id, {
                        start: v.start,
                        durationSec: v.durationSec,
                        mode: v.mode,
                        outcome: v.outcome,
                        taskId: v.taskId || undefined,
                        rating: v.rating || undefined,
                        note: v.note,
                      });
                      setEditingId(null);
                      setStatus('Session updated.');
                    }}
                  />
                ) : (
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium">
                        {MODE_LABEL[s.mode]} · {formatDuration(s.durationSec)}
                        <span className="ml-2 text-xs text-white/70">{OUTCOME_LABEL[s.outcome]}{s.manual ? ' · logged manually' : ''}</span>
                      </p>
                      <p className="text-xs text-white/70">
                        <time dateTime={new Date(s.start).toISOString()}>{format(new Date(s.start), 'EEE, MMM d yyyy, HH:mm')}</time>
                        {s.taskTitle ? ` · ${s.taskTitle}` : ''}
                        {s.rating ? ` · ${RATING_LABEL[s.rating]}` : ''}
                      </p>
                      {s.note && <p className="mt-1 text-xs text-white/80 break-words">{s.note}</p>}
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        className="text-xs text-white/80 hover:text-white px-2 py-1 rounded-lg hover:bg-white/10"
                        onClick={() => { setEditingId(s.id); setIsAdding(false); }}
                        aria-label={`Edit ${MODE_LABEL[s.mode]} session on ${format(new Date(s.start), 'MMM d, HH:mm')}`}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="text-xs text-(--danger-text) px-2 py-1 rounded-lg hover:bg-(--danger-bg-soft)"
                        onClick={() => {
                          if (confirm('Delete this session from the log?')) {
                            deleteSession(s.id);
                            setStatus('Session deleted.');
                          }
                        }}
                        aria-label={`Delete ${MODE_LABEL[s.mode]} session on ${format(new Date(s.start), 'MMM d, HH:mm')}`}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {newestFirst.length > visible && (
          <button type="button" className={buttonClass} onClick={() => setVisible((v) => v + PAGE_SIZE)}>
            Show more ({newestFirst.length - visible} older)
          </button>
        )}
      </section>
    </div>
  );
};
