import React, { useEffect, useState, lazy, Suspense } from 'react';
import { useInventory } from '../../context/InventoryContext';
import { AlertsSummary } from '../alerts/AlertsSummary';
import { TodaySummary } from './TodaySummary';
import { useLongPress } from '../../hooks/useLongPress';
import { useBackLayer, afterLayerClosed } from '../../hooks/useBackLayer';
import { phaseOf, phaseSummary } from '../../domain/labels';
import { jobWhen, sortJobsForHome } from '../../domain/today';
import { isoDate } from '../../domain/attendance';
import { Plus, X, FolderOpen, Calendar, User, AlertTriangle, Lock, MoreVertical, Package, Truck, ChevronRight, ChevronLeft, Warehouse, Archive, SquareKanban, ScanLine, FolderPlus, ShoppingCart } from 'lucide-react';

// The task form lives with the Úkoly screen; it is loaded when "Nový úkol" is first used.
const TaskSheet = lazy(() => import('../tasks/TaskSheet').then((m) => ({ default: m.TaskSheet })));

const WHEN_TONE = {
  now: 'bg-primary text-on-primary border-primary',
  soon: 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-500/50',
  later: 'border-outline-variant text-on-surface-variant',
  past: 'border-outline-variant text-on-surface-variant',
};

const formatDate = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric' });
};

const JobCardItem = ({ job, isSelected, today }) => {
  const { allJobItems, setCurrentJobId, setActiveTab, setContextMenu, vehicles } = useInventory();
  const jobVehicles = vehicles.filter((v) => job.vehicleIds?.includes(v.id));

  const items = allJobItems.filter((i) => i.jobId === job.id);
  const isArchived = job.status === 'ARCHIVED';
  const isDerigging = job.mode === 'DERIGGING';
  const phase = phaseOf(job.mode);
  const s = phaseSummary(items, job.mode);
  const progress = s.percent;
  const isRestock = job.mode === 'RESTOCK';
  const when = isArchived ? null : jobWhen(job, today);

  const open = () => { setCurrentJobId(job.id); setActiveTab('packing'); };
  const openMenu = () => setContextMenu({ type: 'JOB', target: job });
  const { cancelLongPress, ...longPress } = useLongPress((e) => { e.stopPropagation(); openMenu(); }, open);

  return (
    <article className={`bg-card-bg rounded-2xl border overflow-hidden shadow-md relative select-none ${
      isSelected ? 'border-primary ring-1 ring-primary/40' : 'border-outline-variant'
    }`}>
      <div
        {...longPress}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter') open(); }}
        aria-label={`Otevřít zakázku ${job.name}`}
        className="pl-4 pr-2 py-3 flex flex-col gap-2 cursor-pointer active:bg-surface-container/40"
      >
        <div className="flex justify-between items-start gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-bold text-on-surface leading-snug break-words">
              {job.name}
              {when && <span className={`ml-2 inline-block align-middle px-2 py-0.5 rounded-lg border text-xs font-bold whitespace-nowrap ${WHEN_TONE[when.tone]}`}>{when.label}</span>}
            </h3>
            <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-on-surface-variant">
              <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> {formatDate(job.riggingDate || job.date)} – {formatDate(job.deriggingDate || job.date)}</span>
              {job.client && <span className="text-primary font-medium">{job.client}</span>}
              {job.assignedGaffer && <span className="flex items-center gap-1"><User className="w-3.5 h-3.5" /> {job.assignedGaffer}</span>}
              {job.blpResponsible && <span className="flex items-center gap-1"><User className="w-3.5 h-3.5 text-primary" /> BLP: {job.blpResponsible}</span>}
              {jobVehicles.length > 0 && <span className="flex items-center gap-1"><Truck className="w-3.5 h-3.5" /> {jobVehicles.map((v) => v.name).join(', ')}</span>}
            </p>
          </div>
          <button
            type="button"
            onMouseDown={(e) => e.stopPropagation()}
            onMouseUp={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); openMenu(); }}
            className="w-11 h-11 -mt-1.5 shrink-0 rounded-xl flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high"
            aria-label={`Možnosti zakázky ${job.name}`}
          >
            <MoreVertical className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-2 pr-2 text-sm">
          <span className={`font-bold flex items-center gap-1.5 shrink-0 ${
            isArchived ? 'text-on-surface-variant' : isRestock ? 'text-violet-700 dark:text-violet-300' : isDerigging ? 'text-cyan-700 dark:text-cyan-300' : 'text-emerald-700 dark:text-emerald-300'
          }`}>
            {isArchived ? <Lock className="w-4 h-4" /> : isRestock ? <Warehouse className="w-4 h-4" /> : isDerigging ? <Truck className="w-4 h-4" /> : <Package className="w-4 h-4" />}
            {isArchived ? 'Archiv' : phase.name}
          </span>
          <div className="flex-1 h-2.5 bg-surface-container-highest rounded-full overflow-hidden border border-outline-variant"
            role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)} aria-label={phase.progressLabel}>
            <div className={`h-full rounded-full transition-all duration-300 ${isRestock ? 'bg-violet-500' : isDerigging ? 'bg-cyan-500' : 'bg-emerald-500'}`} style={{ width: `${progress}%` }} />
          </div>
          <span className="font-mono font-bold text-on-surface shrink-0">{s.donePieces}/{s.totalPieces} ks</span>
          {s.damaged.length > 0 && (
            <span className="flex items-center gap-1 text-error font-semibold shrink-0"><AlertTriangle className="w-4 h-4" /> {s.damaged.length}</span>
          )}
          <ChevronRight className="w-5 h-5 text-outline shrink-0" />
        </div>
      </div>
    </article>
  );
};

// "+" bottom right: the things people add most, in one place.
const AddMenu = ({ onNewTask }) => {
  const { setIsNewJobModalOpen, setIsScannerModalOpen, currentJob, setActiveTab, setNavFocus } = useInventory();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  useBackLayer(open, close);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  const go = (fn) => () => { close(); afterLayerClosed(fn); };
  const canScan = currentJob && currentJob.status !== 'ARCHIVED';

  const Item = ({ icon: Icon, label, hint, onClick }) => (
    <button type="button" role="menuitem" onClick={onClick}
      className="w-full min-h-[56px] px-3 py-2 rounded-xl flex items-center gap-3 text-left active:bg-surface-container-high hover:bg-surface-container-high">
      <Icon className="w-5 h-5 text-primary shrink-0" />
      <span className="min-w-0">
        <span className="block text-base font-semibold text-on-surface">{label}</span>
        {hint && <span className="block text-sm text-on-surface-variant truncate">{hint}</span>}
      </span>
    </button>
  );

  return (
    <>
      {open && <button type="button" aria-label="Zavřít nabídku" onClick={close} className="fixed inset-0 z-30 bg-black/40 animate-fade-in" />}
      <div className="fixed right-4 z-30 flex flex-col items-end gap-2" style={{ bottom: 'calc(4.5rem + env(safe-area-inset-bottom) + 0.5rem)' }}>
        {open && (
          <div role="menu" aria-label="Přidat" className="w-72 max-w-[calc(100vw-2rem)] p-1.5 rounded-2xl bg-surface-container border border-outline-variant shadow-2xl animate-fade-in">
            <Item icon={SquareKanban} label="Nový úkol" hint="Co je potřeba udělat" onClick={go(onNewTask)} />
            <Item icon={ShoppingCart} label="Koupit" hint="Něco došlo – na nákupní seznam" onClick={go(() => { setNavFocus({ type: 'shoppingAdd' }); setActiveTab('shopping'); })} />
            <Item icon={FolderPlus} label="Nová zakázka" onClick={go(() => setIsNewJobModalOpen(true))} />
            {canScan && <Item icon={ScanLine} label="Skenovat" hint={currentJob.name} onClick={go(() => setIsScannerModalOpen(true))} />}
          </div>
        )}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={open}
          className="h-14 pl-4 pr-5 rounded-2xl bg-primary text-on-primary font-bold text-base flex items-center gap-2 shadow-2xl active:scale-95"
        >
          {open ? <X className="w-6 h-6 stroke-[2.5]" /> : <Plus className="w-6 h-6 stroke-[2.5]" />} {open ? 'Zavřít' : 'Přidat'}
        </button>
      </div>
    </>
  );
};

export const JobDashboard = () => {
  const { jobs, currentJobId, setIsNewJobModalOpen } = useInventory();
  const [showArchive, setShowArchive] = useState(false);
  const [newTask, setNewTask] = useState(false);
  const today = isoDate(new Date());

  const active = sortJobsForHome(jobs.filter((j) => j.status === 'ACTIVE'));
  const archived = jobs.filter((j) => j.status === 'ARCHIVED'); // newest first (context order)
  const list = showArchive ? archived : active;

  return (
    // Phone: one column – today, what needs attention, the jobs.
    // Computer (lg): today and alerts on the left, the jobs on the right.
    <div className="max-w-4xl lg:max-w-5xl mx-auto px-4 py-4 pb-36 flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:gap-6 lg:items-start">
      <div className="flex flex-col gap-4 min-w-0">
        <TodaySummary />
        <AlertsSummary />
      </div>

      <div className="flex flex-col gap-4 min-w-0">
      <div className="flex items-center justify-between gap-2 -mb-2">
        <h2 className="font-bold text-on-surface">{showArchive ? `Archiv zakázek (${archived.length})` : `Zakázky (${active.length})`}</h2>
        {showArchive && (
          <button type="button" onClick={() => setShowArchive(false)} className="h-11 -my-2 px-1 text-sm font-semibold text-primary flex items-center gap-0.5">
            <ChevronLeft className="w-4 h-4" /> Aktivní
          </button>
        )}
      </div>

      <div className="flex flex-col gap-2.5">
        {list.length === 0 ? (
          <div className="bg-card-bg border border-outline-variant rounded-2xl p-8 text-center text-on-surface-variant flex flex-col items-center gap-3">
            <FolderOpen className="w-12 h-12 text-outline/50" />
            <p className="text-base">{showArchive ? 'Archiv je prázdný.' : 'Žádné aktivní zakázky.'}</p>
            {!showArchive && (
              <button onClick={() => setIsNewJobModalOpen(true)} className="h-12 px-5 rounded-xl bg-primary text-on-primary font-semibold">
                Založit zakázku
              </button>
            )}
          </div>
        ) : (
          list.map((job) => <JobCardItem key={job.id} job={job} isSelected={job.id === currentJobId} today={today} />)
        )}
      </div>

      {/* The archive is needed rarely: a link under the jobs instead of a switch above them. */}
      {!showArchive && archived.length > 0 && (
        <button type="button" onClick={() => setShowArchive(true)}
          className="h-11 rounded-xl border border-outline-variant bg-card-bg text-sm font-semibold text-on-surface-variant flex items-center justify-center gap-1.5">
          <Archive className="w-4 h-4" /> Archiv zakázek ({archived.length})
        </button>
      )}

      </div>

      <AddMenu onNewTask={() => setNewTask(true)} />
      {newTask && <Suspense fallback={null}><TaskSheet task={null} onClose={() => setNewTask(false)} /></Suspense>}
    </div>
  );
};
