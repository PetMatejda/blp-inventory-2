// "Přidat" bottom right (Přehled and Úkoly): the things people add most, in one
// place. `jobs={false}` leaves out the job entries (on the task board).
import React, { useEffect, useState } from 'react';
import { Plus, X, SquareKanban, ScanLine, FolderPlus, ShoppingCart } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import { useBackLayer, afterLayerClosed } from '../../hooks/useBackLayer';

export const AddMenu = ({ onNewTask, jobs = true }) => {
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
            {jobs && <Item icon={FolderPlus} label="Nová zakázka" onClick={go(() => setIsNewJobModalOpen(true))} />}
            {jobs && canScan && <Item icon={ScanLine} label="Skenovat" hint={currentJob.name} onClick={go(() => setIsScannerModalOpen(true))} />}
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
