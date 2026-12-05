// Firestore security rules (firestore.rules) tested against the emulator.
import { readFileSync } from 'node:fs';
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import {
  initializeTestEnvironment, assertSucceeds, assertFails,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';

let env;

const approved = { email: 'petmatejda@gmail.com', email_verified: true };
const db = (uid, token) => (uid ? env.authenticatedContext(uid, token) : env.unauthenticatedContext()).firestore();
const member = () => db('member', approved);

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-blp',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});

afterAll(async () => { await env?.cleanup(); });

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const admin = ctx.firestore();
    await setDoc(doc(admin, 'jobs/job-1'), { name: 'Zakázka' });
    await setDoc(doc(admin, 'auditLogs/log-1'), { action: 'a', timestamp: '2026-11-01' });
    await setDoc(doc(admin, 'photos/p1'), { dataUrl: 'data:image/jpeg;base64,AAA' });
    await setDoc(doc(admin, 'inventory_store/blp_main_store'), { jobs: [] });
  });
});

describe('přístup k datům', () => {
  it('nepřihlášený nic nepřečte ani nezapíše', async () => {
    await assertFails(getDoc(doc(db(null), 'jobs/job-1')));
    await assertFails(setDoc(doc(db(null), 'jobs/x'), { name: 'x' }));
  });

  it('schválený ověřený e-mail čte i zapisuje zakázky, položky, katalog, spotřebák', async () => {
    await assertSucceeds(getDoc(doc(member(), 'jobs/job-1')));
    for (const col of ['jobs', 'jobItems', 'catalog', 'consumables', 'vehicles']) {
      await assertSucceeds(setDoc(doc(member(), `${col}/new`), { name: 'x' }));
    }
  });

  it('velikost písmen v e-mailu nevadí', async () => {
    await assertSucceeds(getDoc(doc(db('u', { email: 'PetMatejda@Gmail.com', email_verified: true }), 'jobs/job-1')));
  });

  it('neověřený e-mail ze seznamu nemá přístup', async () => {
    await assertFails(getDoc(doc(db('u', { email: 'petmatejda@gmail.com', email_verified: false }), 'jobs/job-1')));
  });

  it('ověřený e-mail mimo seznam nemá přístup', async () => {
    await assertFails(getDoc(doc(db('u', { email: 'cizi@example.com', email_verified: true }), 'jobs/job-1')));
  });

  it('neznámá kolekce je zakázaná i schváleným', async () => {
    await assertFails(setDoc(doc(member(), 'whatever/x'), { a: 1 }));
  });
});

describe('auditní log je neměnný', () => {
  it('nový záznam jde přidat', async () => {
    await assertSucceeds(setDoc(doc(member(), 'auditLogs/log-2'), { action: 'b', timestamp: '2026-11-02' }));
  });
  it('existující záznam nejde změnit ani smazat', async () => {
    await assertFails(updateDoc(doc(member(), 'auditLogs/log-1'), { action: 'přepsáno' }));
    await assertFails(deleteDoc(doc(member(), 'auditLogs/log-1')));
  });
  it('opakovaný zápis stejných dat (opakovaná migrace) projde', async () => {
    await assertSucceeds(setDoc(doc(member(), 'auditLogs/log-1'), { action: 'a', timestamp: '2026-11-01' }));
  });
});

describe('sklad', () => {
  it('schválený uživatel čte a zapisuje stav skladu, kusy a inventury', async () => {
    for (const col of ['stockLevels', 'stockUnits', 'stocktakes', 'stocktakeLines']) {
      await assertSucceeds(setDoc(doc(member(), `${col}/x`), { a: 1 }));
      await assertSucceeds(getDoc(doc(member(), `${col}/x`)));
    }
  });
  it('cizí účet sklad nevidí', async () => {
    await assertFails(getDoc(doc(db('u', { email: 'cizi@example.com', email_verified: true }), 'stockLevels/x')));
  });
  it('pohyby skladu jdou jen přidávat', async () => {
    await assertSucceeds(setDoc(doc(member(), 'movements/m1'), { type: 'RECEIPT', qty: 1 }));
    await assertFails(updateDoc(doc(member(), 'movements/m1'), { qty: 99 }));
    await assertFails(deleteDoc(doc(member(), 'movements/m1')));
  });
});

describe('fotky', () => {
  it('JPEG fotku jde uložit', async () => {
    await assertSucceeds(setDoc(doc(member(), 'photos/p2'), { dataUrl: 'data:image/jpeg;base64,BBB', kind: 'damage' }));
  });
  it('jiný obsah než JPEG obrázek je odmítnut', async () => {
    await assertFails(setDoc(doc(member(), 'photos/p3'), { dataUrl: '<script>alert(1)</script>' }));
    await assertFails(setDoc(doc(member(), 'photos/p4'), { kind: 'damage' }));
  });
  it('příliš velká fotka je odmítnuta', async () => {
    await assertFails(setDoc(doc(member(), 'photos/p5'), { dataUrl: 'data:image/jpeg;base64,' + 'A'.repeat(1_000_000) }));
  });
  it('uloženou fotku nejde přepsat ani smazat', async () => {
    await assertFails(setDoc(doc(member(), 'photos/p1'), { dataUrl: 'data:image/jpeg;base64,CCC' }));
    await assertFails(deleteDoc(doc(member(), 'photos/p1')));
  });
});

describe('starý sdílený dokument a profily', () => {
  it('starý dokument jde číst, ale ne zapisovat', async () => {
    await assertSucceeds(getDoc(doc(member(), 'inventory_store/blp_main_store')));
    await assertFails(setDoc(doc(member(), 'inventory_store/blp_main_store'), { jobs: ['x'] }));
  });
  it('uživatel zapisuje jen vlastní profil', async () => {
    await assertSucceeds(setDoc(doc(db('me', { email: 'cizi@example.com', email_verified: true }), 'users/me'), { name: 'Já' }));
    await assertFails(setDoc(doc(member(), 'users/someone-else'), { name: 'X' }));
  });
});

describe('docházka', () => {
  const entry = (uid) => ({ uid, userName: 'Petr', date: '2026-11-16', type: 'SKLAD', from: '08:00', to: '16:00' });
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'attendance/mine'), entry('member'));
      await setDoc(doc(ctx.firestore(), 'attendance/theirs'), entry('someone-else'));
    });
  });
  it('všichni schválení čtou docházku celého týmu', async () => {
    await assertSucceeds(getDoc(doc(member(), 'attendance/theirs')));
    await assertFails(getDoc(doc(db('u', { email: 'cizi@example.com', email_verified: true }), 'attendance/mine')));
  });
  it('vlastní záznam jde založit, opravit i smazat', async () => {
    await assertSucceeds(setDoc(doc(member(), 'attendance/new'), entry('member')));
    await assertSucceeds(updateDoc(doc(member(), 'attendance/mine'), { to: '17:00' }));
    await assertSucceeds(deleteDoc(doc(member(), 'attendance/mine')));
  });
  it('cizí záznam nejde založit, opravit, přivlastnit ani smazat', async () => {
    await assertFails(setDoc(doc(member(), 'attendance/fake'), entry('someone-else')));
    await assertFails(updateDoc(doc(member(), 'attendance/theirs'), { to: '17:00' }));
    await assertFails(updateDoc(doc(member(), 'attendance/theirs'), { uid: 'member' }));
    await assertFails(updateDoc(doc(member(), 'attendance/mine'), { uid: 'someone-else' }));
    await assertFails(deleteDoc(doc(member(), 'attendance/theirs')));
  });
});

describe('úkoly', () => {
  const task = (createdBy) => ({ title: 'Nabít V-mount', status: 'TODO', createdBy, createdByName: 'Petr' });
  const stranger = () => db('u', { email: 'cizi@example.com', email_verified: true });
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'tasks/mine'), task('member'));
      await setDoc(doc(ctx.firestore(), 'tasks/theirs'), task('someone-else'));
    });
  });
  it('schválení čtou, zakládají pod svým jménem a přesouvají i cizí úkoly', async () => {
    await assertSucceeds(getDoc(doc(member(), 'tasks/theirs')));
    await assertSucceeds(setDoc(doc(member(), 'tasks/new'), task('member')));
    await assertSucceeds(updateDoc(doc(member(), 'tasks/theirs'), { status: 'DOING', assigneeUid: 'member' }));
    await assertFails(getDoc(doc(stranger(), 'tasks/mine')));
  });
  it('autora nejde podvrhnout ani změnit', async () => {
    await assertFails(setDoc(doc(member(), 'tasks/fake'), task('someone-else')));
    await assertFails(updateDoc(doc(member(), 'tasks/theirs'), { createdBy: 'member' }));
  });
  it('smazat může jen autor', async () => {
    await assertFails(deleteDoc(doc(member(), 'tasks/theirs')));
    await assertSucceeds(deleteDoc(doc(member(), 'tasks/mine')));
  });
});

describe('nákup', () => {
  const item = (addedBy) => ({ name: 'Kafe', note: '', addedBy, addedByName: 'Petr', boughtAt: '' });
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'shopping/theirs'), item('someone-else'));
    });
  });
  it('schválení čtou, přidávají pod svým jménem, odškrtávají a mažou i cizí položky', async () => {
    await assertSucceeds(getDoc(doc(member(), 'shopping/theirs')));
    await assertSucceeds(setDoc(doc(member(), 'shopping/new'), item('member')));
    await assertSucceeds(updateDoc(doc(member(), 'shopping/theirs'), { boughtAt: '2026-12-07T10:00:00.000Z', boughtByUid: 'member' }));
    await assertSucceeds(deleteDoc(doc(member(), 'shopping/theirs')));
  });
  it('cizí nečtou a autora nejde podvrhnout ani změnit', async () => {
    await assertFails(getDoc(doc(db('u', { email: 'cizi@example.com', email_verified: true }), 'shopping/theirs')));
    await assertFails(setDoc(doc(member(), 'shopping/fake'), item('someone-else')));
    await assertFails(updateDoc(doc(member(), 'shopping/theirs'), { addedBy: 'member' }));
  });
});

describe.each(['gameScores', 'quizScores', 'flatScores'])('hry – žebříček %s', (col) => {
  const score = (uid, best, week = '2026-W47') => ({ uid, userName: 'Petr', week, best, plays: 1 });
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `${col}/member_2026-W47`), score('member', 40));
      await setDoc(doc(ctx.firestore(), `${col}/someone-else_2026-W47`), score('someone-else', 60));
    });
  });
  it('žebříček čtou jen schválení', async () => {
    await assertSucceeds(getDoc(doc(member(), `${col}/someone-else_2026-W47`)));
    await assertFails(getDoc(doc(db('u', { email: 'cizi@example.com', email_verified: true }), `${col}/member_2026-W47`)));
  });
  it('vlastní výsledek jde založit a zlepšit', async () => {
    await assertSucceeds(setDoc(doc(member(), `${col}/member_all`), score('member', 40, 'all')));
    await assertSucceeds(setDoc(doc(member(), `${col}/member_2026-W47`), { uid: 'member', week: '2026-W47', best: 55.5 }, { merge: true }));
    await assertSucceeds(setDoc(doc(member(), `${col}/member_2026-W47`), { uid: 'member', week: '2026-W47', plays: 3 }, { merge: true }));
  });
  it('rekord nejde zhoršit, smazat ani zapsat nesmyslně', async () => {
    await assertFails(setDoc(doc(member(), `${col}/member_2026-W47`), { uid: 'member', week: '2026-W47', best: 10 }, { merge: true }));
    await assertFails(deleteDoc(doc(member(), `${col}/member_2026-W47`)));
    await assertFails(setDoc(doc(member(), `${col}/member_2026-W48`), score('member', 'hodně', '2026-W48')));
    await assertFails(setDoc(doc(member(), `${col}/member_2026-W48`), score('member', 1e9, '2026-W48')));
    await assertFails(setDoc(doc(member(), `${col}/member_2026-W48`), score('member', 30, '2026-W47'))); // id neodpovídá týdnu
  });
  it('cizí výsledek nejde založit ani přepsat', async () => {
    await assertFails(setDoc(doc(member(), `${col}/someone-else_2026-W48`), score('someone-else', 99, '2026-W48')));
    await assertFails(updateDoc(doc(member(), `${col}/someone-else_2026-W47`), { best: 999 }));
    await assertFails(updateDoc(doc(member(), `${col}/someone-else_2026-W47`), { uid: 'member', best: 999 }));
  });
});
