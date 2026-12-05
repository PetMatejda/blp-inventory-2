// One task on the board. Swipe right = one step forward, left = one step back
// (same threshold, buzz and "Vrátit" as the packing cards). Tap = detail.
// On a computer (columns side by side) the card is dragged to a column instead.
// The grip on the right is dragged up / down to change the order (= priority).
import React, { useRef, useState } from 'react';
import { Link2, Check, UserPlus, ArrowRight, ArrowLeft, CalendarClock, GripVertical, Truck, ShoppingCart } from 'lucide-react';
import { TASK_META, swipeLabel, initials, dueInfo, isShoppingTask } from '../../domain/tasks';

const SWIPE_THRESHOLD = 72;
const fmtDate = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getDate()}. ${d.getMonth() + 1}.`;
};

export const Avatar = ({ name, mine = false }) => (
  <span className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-[11px] font-bold shrink-0 ${mine ? 'bg-secondary-container text-on-secondary-container' : 'bg-primary-container text-on-primary-container'}`} aria-hidden="true">
    {initials(name)}
  </span>
);

export const TaskCard = ({ task, uid, jobName, today, isNew = false, onOpen, onMove, draggable = false, reorder = null }) => {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef(null); // { x, y, horiz }
  const crossed = useRef(false);
  const swiped = useRef(false);

  // Dragging the grip: the card follows the finger; TasksScreen shows where it lands.
  const [dy, setDy] = useState(0);
  const grip = useRef(null); // page Y where the drag started
  const pageY = (e) => e.clientY + window.scrollY;
  const gripDown = (e) => {
    if (e.button > 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    grip.current = pageY(e);
  };
  const gripMove = (e) => {
    if (grip.current === null) return;
    // Near the screen edge the page scrolls along.
    if (e.clientY < 90) window.scrollBy(0, -14);
    else if (e.clientY > window.innerHeight - 110) window.scrollBy(0, 14);
    setDy(pageY(e) - grip.current);
    reorder.onMove(task, e.clientY);
  };
  const gripEnd = (drop) => (e) => {
    if (grip.current === null) return;
    grip.current = null;
    setDy(0);
    reorder.onEnd(task, drop ? e.clientY : null);
  };
  const gripKey = (e) => {
    const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    reorder.onNudge(task, step);
  };

  const meta = TASK_META[task.status] || TASK_META.TODO;
  const fwd = swipeLabel(task, 1);
  const back = swipeLabel(task, -1);
  const mine = task.assigneeUid && task.assigneeUid === uid;
  const due = today ? dueInfo(task, today) : null;

  // Pointer swipe; `touch-action: pan-y` leaves vertical scrolling to the browser.
  const onPointerDown = (e) => {
    // On a computer the mouse drags the card to a column; a finger on a touch screen still swipes.
    if (e.button > 0 || (draggable && e.pointerType === 'mouse')) return;
    start.current = { x: e.clientX, y: e.clientY, horiz: null };
    swiped.current = false;
  };
  const onPointerMove = (e) => {
    const s = start.current;
    if (!s) return;
    const mx = e.clientX - s.x;
    const my = e.clientY - s.y;
    if (s.horiz === null) {
      if (Math.abs(mx) < 6 && Math.abs(my) < 6) return;
      s.horiz = Math.abs(mx) > Math.abs(my);
      if (!s.horiz) { start.current = null; return; }
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setDragging(true);
    }
    // A way that leads nowhere only gives a little.
    const allowed = mx > 0 ? fwd : back;
    const off = allowed ? Math.max(-130, Math.min(130, mx)) : Math.max(-24, Math.min(24, mx / 4));
    const isCrossed = !!allowed && Math.abs(off) > SWIPE_THRESHOLD;
    if (isCrossed && !crossed.current && navigator.vibrate) navigator.vibrate(15);
    crossed.current = isCrossed;
    setDx(off);
  };
  const onPointerUp = () => {
    const s = start.current;
    start.current = null;
    if (s?.horiz) {
      swiped.current = true;
      if (dx > SWIPE_THRESHOLD && fwd) onMove(task, 1);
      else if (dx < -SWIPE_THRESHOLD && back) onMove(task, -1);
    }
    crossed.current = false;
    setDragging(false);
    setDx(0);
  };

  const open = () => { if (!swiped.current) onOpen(task); swiped.current = false; };
  const stop = (fn) => (e) => { e.stopPropagation(); fn(); };

  const showForward = dx > 0;
  const hintColor = showForward ? (TASK_META[task.status === 'TODO' ? 'DOING' : 'DONE']?.color) : '';

  return (
    <div className={`relative rounded-2xl overflow-hidden bg-surface-container select-none ${dy ? 'z-20 shadow-xl opacity-95' : ''}`}
      style={dy ? { transform: `translateY(${dy}px)` } : undefined}>
      {dx !== 0 && (
        <div className="absolute inset-0 flex items-center px-4 text-sm font-bold" aria-hidden="true"
          style={showForward && fwd
            ? { backgroundColor: `${hintColor}33`, color: hintColor, justifyContent: 'flex-start' }
            : { justifyContent: 'flex-end' }}>
          {showForward && fwd && <span className="flex items-center gap-1.5"><ArrowRight className="w-4 h-4" /> {fwd}</span>}
          {!showForward && back && <span className="flex items-center gap-1.5 text-on-surface-variant">{back} <ArrowLeft className="w-4 h-4" /></span>}
        </div>
      )}

      <div
        role="button"
        tabIndex={0}
        aria-label={`${isNew ? 'Nový úkol: ' : ''}${task.title}, ${meta.label}${task.assigneeName ? `, ${task.assigneeName}` : ', nepřiřazeno'}${due ? `, ${due.label}` : ''}. ${isShoppingTask(task) ? 'Otevřít nákupní seznam.' : task.auto ? 'Otevřít vůz.' : 'Otevřít detail.'}`}
        onClick={open}
        onKeyDown={(e) => { if (e.key === 'Enter') onOpen(task); }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        draggable={draggable}
        onDragStart={draggable ? (e) => {
          if (grip.current !== null) { e.preventDefault(); return; }
          e.dataTransfer.setData('text/task-id', task.id);
          e.dataTransfer.effectAllowed = 'move';
          reorder?.onDragId?.(task.id);
        } : undefined}
        onDragEnd={draggable ? () => reorder?.onDragId?.(null) : undefined}
        className={`relative flex bg-card-bg rounded-2xl overflow-hidden border border-outline-variant/60 cursor-pointer ${dragging ? '' : 'transition-transform duration-200'} ${task.status === 'DONE' ? 'opacity-80' : ''}`}
        style={{ transform: `translateX(${dx}px)`, touchAction: 'pan-y' }}
      >
        <span className="w-1.5 shrink-0 self-stretch" style={{ backgroundColor: meta.color }} aria-hidden="true" />
        <div className="flex-1 min-w-0 p-3 flex flex-col gap-1.5">
          {isNew && (
            <span className="self-start px-2 py-0.5 rounded-lg bg-primary text-on-primary text-xs font-bold">
              Nové{task.assignedByName ? ` od ${task.assignedByName}` : ''}
            </span>
          )}
          <h3 className={`font-bold text-base leading-snug break-words ${task.status === 'DONE' ? 'text-on-surface-variant' : 'text-on-surface'}`}>{task.title}</h3>
          {task.note && <p className="text-sm text-on-surface-variant line-clamp-2 break-words">{task.note}</p>}

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-on-surface-variant">
            {task.status === 'DONE' ? (
              <span className="flex items-center gap-1"><Check className="w-4 h-4 text-secondary" /> {task.doneByName || task.assigneeName || '—'} · {fmtDate(task.doneAt)}</span>
            ) : task.assigneeUid ? (
              <span className="flex items-center gap-1.5"><Avatar name={task.assigneeName} mine={mine} /> {mine ? 'Já' : task.assigneeName}{task.status === 'DOING' && task.statusAt ? ` · od ${fmtDate(task.statusAt)}` : ''}</span>
            ) : (
              <span className="px-2 py-0.5 rounded-lg border border-outline-variant text-xs font-semibold">nikdo</span>
            )}
            {due && (
              <span className={`flex items-center gap-1 px-2 py-0.5 rounded-lg border text-xs font-bold ${due.overdue ? 'bg-error text-on-error border-error' : due.soon ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-500/50' : 'border-outline-variant text-on-surface-variant'}`}>
                <CalendarClock className="w-3.5 h-3.5 shrink-0" /> {due.label}
              </span>
            )}
            {isShoppingTask(task) && task.status !== 'DONE' ? (
              <span className="flex items-center gap-1 px-2 py-0.5 rounded-lg border border-outline-variant text-xs font-semibold"><ShoppingCart className="w-3.5 h-3.5 shrink-0" /> otevřít seznam</span>
            ) : task.auto ? (
              <span className="flex items-center gap-1 px-2 py-0.5 rounded-lg border border-outline-variant text-xs font-semibold"><Truck className="w-3.5 h-3.5 shrink-0" /> automaticky z Aut</span>
            ) : task.status === 'TODO' && <span>zadal {task.createdByName || '—'} · {fmtDate(task.createdAt)}</span>}
            {jobName && (
              <span className="flex items-center gap-1 px-2 py-0.5 rounded-lg border border-primary/40 text-primary text-xs font-semibold max-w-full truncate">
                <Link2 className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{jobName}</span>
              </span>
            )}
          </div>

          {task.status === 'TODO' && !task.assigneeUid && (
            <button
              type="button"
              onClick={stop(() => onMove(task, 1))}
              onPointerDown={(e) => e.stopPropagation()}
              className="self-end h-11 px-3 -mb-1 rounded-xl border border-outline-variant bg-surface-container text-on-surface text-sm font-semibold flex items-center gap-1.5 active:scale-95"
            >
              <UserPlus className="w-4 h-4 text-secondary" /> Vezmu si to
            </button>
          )}
        </div>
        {reorder && (
          <button
            type="button"
            aria-label={`Změnit pořadí: ${task.title}. Táhni nahoru nebo dolů, nebo použij šipky.`}
            title="Táhni nahoru nebo dolů"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.preventDefault()}
            onPointerDown={gripDown}
            onPointerMove={gripMove}
            onPointerUp={gripEnd(true)}
            onPointerCancel={gripEnd(false)}
            onKeyDown={gripKey}
            className="w-11 shrink-0 self-stretch flex items-center justify-center text-outline border-l border-outline-variant/40 cursor-grab active:cursor-grabbing active:bg-surface-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
            style={{ touchAction: 'none' }}
          >
            <GripVertical className="w-5 h-5" />
          </button>
        )}
      </div>
    </div>
  );
};
