// Side menu behind the profile button (top left): the places used less often
// than the bottom bar – shopping list, vehicles, calendar, games, change history, settings, guide.
import React, { useEffect, useState } from 'react';
import { ShoppingCart, Truck, CalendarDays, Gamepad2, History, Settings, BookOpen, ChevronRight, ExternalLink, User, X } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import { useBackLayer, afterLayerClosed } from '../../hooks/useBackLayer';
import { shoppingSummary } from '../../domain/shopping';
import { fleetAlerts, todayIso } from '../../domain/vehicles';

const Row = ({ icon: Icon, label, hint, onClick, href, badge, critical }) => {
  const cls = 'w-full min-h-[56px] px-3 py-2 rounded-xl flex items-center gap-3 text-left active:bg-surface-container-high hover:bg-surface-container-high';
  const body = (
    <>
      <Icon className="w-5 h-5 text-primary shrink-0" />
      <span className="flex-1 min-w-0">
        <span className="block text-base font-semibold text-on-surface">{label}</span>
        {hint && <span className="block text-sm text-on-surface-variant truncate">{hint}</span>}
      </span>
      {badge > 0 && (
        <span className={`min-w-[22px] h-[22px] px-1.5 rounded-full text-xs font-bold font-mono flex items-center justify-center ${critical ? 'bg-error text-on-error' : 'bg-amber-500 text-black'}`}>{badge}</span>
      )}
      {href ? <ExternalLink className="w-4 h-4 text-outline shrink-0" /> : <ChevronRight className="w-5 h-5 text-outline shrink-0" />}
    </>
  );
  return href
    ? <a href={href} target="_blank" rel="noopener" className={cls} onClick={onClick}>{body}</a>
    : <button type="button" className={cls} onClick={onClick}>{body}</button>;
};

export const SideMenu = ({ open, onClose }) => {
  const { currentUser, vehicles, shopping, setActiveTab, setNavFocus, setIsSettingsModalOpen } = useInventory();
  const [avatarError, setAvatarError] = useState(false);
  useBackLayer(open, onClose);
  // Escape closes the menu on a computer.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;

  // The quiet place for vehicle deadlines: every car with something coming up
  // (the bell only speaks up in the last week, see domain/alerts.js).
  const fleet = fleetAlerts(vehicles, todayIso());
  const vehicleBadge = fleet.length;
  const vehicleCritical = fleet.some((f) => f.alerts.some((s) => s.level !== 'warn'));
  const toBuy = shoppingSummary(shopping);
  const go = (fn) => () => { onClose(); afterLayerClosed(fn); };

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Menu">
      <nav className="relative z-10 w-[84%] max-w-xs h-full bg-surface-container border-r border-outline-variant shadow-2xl pt-safe-top flex flex-col animate-drawer-in overflow-y-auto">
        <div className="flex items-center gap-3 p-4 border-b border-outline-variant">
          <div className="w-12 h-12 rounded-full bg-surface-container-high border border-outline-variant overflow-hidden flex items-center justify-center shrink-0">
            {currentUser?.avatar && !avatarError
              ? <img src={currentUser.avatar} alt="" className="w-full h-full object-cover" onError={() => setAvatarError(true)} />
              : <User className="w-6 h-6 text-primary" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-base text-on-surface truncate">{currentUser?.name || 'Nepřihlášen'}</p>
            {currentUser?.email && <p className="text-sm text-on-surface-variant truncate">{currentUser.email}</p>}
          </div>
          <button onClick={onClose} aria-label="Zavřít menu" className="w-11 h-11 -mr-2 rounded-xl flex items-center justify-center text-on-surface-variant active:scale-90">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-2 flex flex-col gap-0.5">
          <Row icon={ShoppingCart} label="Nákup" hint={toBuy.count ? toBuy.preview : 'Co na firmě došlo'} badge={toBuy.count} onClick={go(() => setActiveTab('shopping'))} />
          <Row icon={Truck} label="Auta" hint="STK, dálniční známky, vozový park" badge={vehicleBadge}
            critical={vehicleCritical} onClick={go(() => setActiveTab('vehicles'))} />
          <Row icon={CalendarDays} label="Kalendář jobů" hint="Co se bude dělat" onClick={go(() => { setNavFocus({ type: 'calendar' }); setActiveTab('personal'); })} />
          <Row icon={Gamepad2} label="Hry" hint="Na čekání na place" onClick={go(() => { setNavFocus({ type: 'games' }); setActiveTab('personal'); })} />
          <Row icon={History} label="Historie změn" hint="Kdo, kdy a co změnil" onClick={go(() => setActiveTab('history'))} />
        </div>

        <div className="mt-auto p-2 pb-6 flex flex-col gap-0.5 border-t border-outline-variant">
          <Row icon={Settings} label="Nastavení" hint="Jméno, vzhled, ukládání, odhlášení" onClick={go(() => setIsSettingsModalOpen(true))} />
          <Row icon={BookOpen} label="Návod k aplikaci" href="/navod.html" onClick={onClose} />
        </div>
      </nav>
      <button type="button" aria-label="Zavřít menu" onClick={onClose} className="flex-1 bg-black/50 animate-fade-in" />
    </div>
  );
};
