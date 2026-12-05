// Smoke test: Přehled renders with sample data (no browser needed).
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';

const today = new Date();
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plus = (n) => { const d = new Date(today); d.setDate(d.getDate() + n); return iso(d); };

const ctx = {
  currentUser: { id: 'me', name: 'Petr' },
  currentJobId: 'j2',
  currentJob: { id: 'j2', name: 'Burza', status: 'ACTIVE' },
  jobs: [
    { id: 'j1', name: 'Pozdější', status: 'ACTIVE', mode: 'LOADING', riggingDate: plus(5), deriggingDate: plus(6) },
    { id: 'j2', name: 'Burza', status: 'ACTIVE', mode: 'DERIGGING', riggingDate: plus(0), deriggingDate: plus(0), client: 'Indep', vehicleIds: ['v1'] },
    { id: 'j3', name: 'Stará', status: 'ARCHIVED', mode: 'RESTOCK', riggingDate: plus(-30) },
  ],
  allJobItems: [{ id: 'i1', jobId: 'j2', name: 'Tuba', status: 'LOADED', quantityRequested: 4, quantityLoaded: 4 }],
  vehicles: [{ id: 'v1', name: 'Transporter' }],
  tasks: [
    { id: 't1', title: 'Nabít V-mount', status: 'TODO', assigneeUid: 'me', dueDate: plus(-2), assignedByUid: 'j', assignedByName: 'Jarda', assigneeSeenAt: '' },
    { id: 't2', title: 'Objednat gaffu', status: 'DOING', assigneeUid: 'me' },
    { id: 't3', title: 'Cizí', status: 'TODO', assigneeUid: 'j' },
  ],
  attendance: [], productionCalendar: null, alerts: [],
  moveTask: vi.fn(), setActiveTab: vi.fn(), setNavFocus: vi.fn(), setCurrentJobId: vi.fn(),
  setContextMenu: vi.fn(), setIsNewJobModalOpen: vi.fn(), setIsScannerModalOpen: vi.fn(), openTarget: vi.fn(),
};
vi.mock('../src/context/InventoryContext', () => ({ useInventory: () => ctx }));
vi.mock('../src/components/common/Dialogs', () => ({ useDialogs: () => ({ toast: vi.fn() }), Sheet: () => null }));
vi.mock('../src/components/personal/EntrySheet', () => ({ EntrySheet: () => null }));

describe('Přehled – vykreslení', () => {
  it('shows my tasks with Hotovo, jobs earliest first with a "when" chip, the archive link and Přidat', async () => {
    const { JobDashboard } = await import('../src/components/dashboard/JobDashboard.jsx');
    const html = renderToString(<JobDashboard />);
    expect(html).toContain('Moje úkoly');
    expect(html).toContain('Nabít V-mount');
    expect(html).toContain('Hotovo');
    expect(html).toMatch(/nový úkol<!-- --> od Jarda|nový úkol.*od Jarda/);
    expect(html).not.toContain('Cizí');
    expect(html.indexOf('Burza')).toBeLessThan(html.indexOf('Pozdější'));
    expect(html).toContain('dnes');
    expect(html).toMatch(/za.*5.*dní/);
    expect(html).toContain('Archiv zakázek (');
    expect(html).not.toContain('Stará');
    expect(html).toContain('Přidat');
  });
});
