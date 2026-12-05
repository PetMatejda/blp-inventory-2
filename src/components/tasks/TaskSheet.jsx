// New task / task detail: what, a note, who does it, an optional job.
import React, { useState } from 'react';
import { Check, Plus, Trash2, Link2, Users, CalendarClock, X } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import { Sheet, useDialogs } from '../common/Dialogs';
import { Field, inputCls, SheetButtons } from '../common/FormField';
import { TASK_META, TASK_STATUSES, TITLE_MAX, NOTE_MAX, validateTask } from '../../domain/tasks';

const fmt = (iso) => (iso ? new Date(iso).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

const Chip = ({ active, onClick, children }) => (
  <button type="button" role="radio" aria-checked={active} onClick={onClick}
    className={`min-h-[44px] px-3 rounded-xl border text-sm font-semibold active:scale-95 ${active ? 'bg-primary-container text-on-primary-container border-primary/40' : 'bg-surface-container text-on-surface border-outline-variant'}`}>
    {children}
  </button>
);

/** task = existing task (detail) or null (new). */
export const TaskSheet = ({ task, onClose }) => {
  const { team, currentUser, jobs, createTask, updateTask, moveTask, deleteTask } = useInventory();
  const { toast } = useDialogs();
  const [form, setForm] = useState(() => ({
    title: task?.title || '',
    note: task?.note || '',
    assigneeUid: task?.assigneeUid || '',
    assigneeName: task?.assigneeName || '',
    jobId: task?.jobId || '',
    dueDate: task?.dueDate || '',
    status: TASK_STATUSES.includes(task?.status) ? task.status : 'TODO',
  }));
  const oldStatus = TASK_STATUSES.includes(task?.status) ? task.status : 'TODO';
  const [error, setError] = useState('');
  const set = (patch) => { setForm((f) => ({ ...f, ...patch })); setError(''); };

  const me = currentUser?.id;
  const others = team.filter((m) => m.uid !== me);
  // A person who left the team list still shows on old tasks.
  const extra = form.assigneeUid && form.assigneeUid !== me && !team.some((m) => m.uid === form.assigneeUid)
    ? [{ uid: form.assigneeUid, name: form.assigneeName || '—' }] : [];
  const activeJobs = jobs.filter((j) => j.status === 'ACTIVE' || j.id === form.jobId);
  const canDelete = task && (!task.createdBy || task.createdBy === me);

  const submit = (e) => {
    e.preventDefault();
    const moving = task && form.status !== oldStatus;
    // Same as on the board: a task nobody has goes to the person who moves it out of "K udělání".
    const input = moving && form.status !== 'TODO' && !form.assigneeUid && me
      ? { ...form, assigneeUid: me, assigneeName: currentUser.name || '' }
      : form;
    const error = validateTask(input);
    if (error) { setError(error); return; }
    // Move first (it reads the stored task), then the edited fields on top.
    if (moving) moveTask(task.id, form.status);
    const r = task ? updateTask(task.id, input) : createTask(input);
    if (r.error) { setError(r.error); return; }
    toast({ text: task ? 'Úkol uložen' : `Přidáno do K udělání: ${r.task.title}` });
    onClose();
  };

  const remove = () => {
    const r = deleteTask(task.id);
    if (r.error) { setError(r.error); return; }
    onClose();
    toast({ text: `Smazáno: ${task.title}`, actionLabel: 'Vrátit', onAction: r.undo });
  };

  return (
    <Sheet
      title={task ? 'Úkol' : 'Nový úkol'}
      subtitle={task ? `${TASK_META[task.status]?.label || ''} · zadal ${task.createdByName || '—'} ${fmt(task.createdAt)}` : undefined}
      onClose={onClose}
      footer={<SheetButtons onCancel={onClose} form="task-form" submitLabel={task ? 'Uložit' : 'Přidat úkol'} icon={task ? Check : Plus} tone="secondary" />}
    >
      <form id="task-form" onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Co je potřeba udělat" required>
          <input
            className={inputCls}
            value={form.title}
            onChange={(e) => set({ title: e.target.value })}
            maxLength={TITLE_MAX}
            placeholder="Nabít baterky V-mount"
            autoFocus={!task}
            enterKeyHint="done"
          />
        </Field>
        <Field label="Poznámka">
          <textarea
            className={`${inputCls} h-24 py-2 resize-none`}
            value={form.note}
            onChange={(e) => set({ note: e.target.value })}
            maxLength={NOTE_MAX}
            placeholder="Nepovinné"
          />
        </Field>

        <div>
          <span className="flex items-center gap-1.5 text-sm font-semibold text-on-surface-variant mb-1.5"><Users className="w-4 h-4" /> Kdo to udělá</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Kdo to udělá">
            <Chip active={!form.assigneeUid} onClick={() => set({ assigneeUid: '', assigneeName: '' })}>Kdokoli</Chip>
            {me && <Chip active={form.assigneeUid === me} onClick={() => set({ assigneeUid: me, assigneeName: currentUser.name || '' })}>Já</Chip>}
            {[...extra, ...others].map((m) => (
              <Chip key={m.uid} active={form.assigneeUid === m.uid} onClick={() => set({ assigneeUid: m.uid, assigneeName: m.name })}>{m.name}</Chip>
            ))}
          </div>
          <p className="text-sm text-on-surface-variant mt-1.5">„Kdokoli“ = kdo má čas, klepne na „Vezmu si to“.</p>
        </div>

        {task && (
          <div>
            <span className="block text-sm font-semibold text-on-surface-variant mb-1.5">Stav</span>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Stav">
              {TASK_STATUSES.map((s) => (
                <Chip key={s} active={form.status === s} onClick={() => set({ status: s })}>
                  <span className="inline-block w-2.5 h-2.5 rounded-full mr-1.5" style={{ backgroundColor: TASK_META[s].color }} aria-hidden="true" />
                  {TASK_META[s].label}
                </Chip>
              ))}
            </div>
          </div>
        )}

        <div>
          <Field label="Termín" icon={CalendarClock}>
            <input type="date" className={inputCls} value={form.dueDate} onChange={(e) => set({ dueDate: e.target.value })} />
          </Field>
          {form.dueDate ? (
            <button type="button" onClick={() => set({ dueDate: '' })}
              className="mt-1.5 h-11 px-3 rounded-xl border border-outline-variant bg-surface-container text-on-surface text-sm font-semibold flex items-center gap-1.5 active:scale-95">
              <X className="w-4 h-4" /> Bez termínu
            </button>
          ) : (
            <p className="text-sm text-on-surface-variant mt-1.5">Nepovinné. Po termínu se úkol objeví v Upozornění.</p>
          )}
        </div>

        <Field label="Zakázka" icon={Link2}>
          <select className={inputCls} value={form.jobId} onChange={(e) => set({ jobId: e.target.value })}>
            <option value="">Bez zakázky</option>
            {activeJobs.map((j) => <option key={j.id} value={j.id}>{j.name}{j.status === 'ARCHIVED' ? ' (archiv)' : ''}</option>)}
          </select>
        </Field>

        {task?.status === 'DONE' && (
          <p className="text-sm text-on-surface-variant">Hotovo: {task.doneByName || '—'} {fmt(task.doneAt)}</p>
        )}
        {error && <p role="alert" className="text-sm font-semibold text-error">{error}</p>}

        {canDelete && (
          <button type="button" onClick={remove}
            className="h-12 rounded-xl border border-error/40 text-error text-base font-semibold flex items-center justify-center gap-2 active:scale-[0.98]">
            <Trash2 className="w-5 h-5" /> Smazat úkol
          </button>
        )}
      </form>
    </Sheet>
  );
};
