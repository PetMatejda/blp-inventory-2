// Android / browser Back button support.
//
// Every open overlay (sheet, drawer, scanner, a tab other than the home tab)
// registers a "layer". Each layer owns one browser-history entry, so Back
// closes the top layer instead of leaving the app:
//   useBackLayer(isOpen, close)
// Closing a layer from the UI removes its history entry again.
import { useEffect, useRef } from 'react';

const stack = [];
let ignorePops = 0;
let listening = false;

let waiting = []; // run once the history step of a closed layer is done

const flushWaiting = () => {
  const fns = waiting;
  waiting = [];
  fns.forEach((fn) => fn());
};

// History steps run strictly one after another. `history.back()` is
// asynchronous and its target is fixed at the moment of the call, so a
// `pushState` made while a step back is still on its way (one sheet closes,
// the next opens in the same moment – "Upravit" in a menu, save in a form) was
// eaten by it: the new layer had no entry of its own and closing it stepped
// out of the app, to whatever page was open before (the guide, the sign-in).
const ops = [];
let stepping = false; // a history.back() is on its way
let stepTimer = null;

const runOps = () => {
  while (!stepping && ops.length) ops.shift()();
};

const stepDone = () => {
  clearTimeout(stepTimer);
  stepping = false;
  ignorePops = Math.max(0, ignorePops - 1);
  if (ignorePops === 0) flushWaiting();
  runOps();
};

const stepBack = () => {
  stepping = true;
  // Safety net: if the browser never reports the step, do not block the rest.
  stepTimer = setTimeout(stepDone, 800);
  window.history.back();
};

const onPopState = () => {
  if (stepping) { stepDone(); return; }
  // A real Back press: close the top layer that owns a history entry.
  for (let i = stack.length - 1; i >= 0; i -= 1) {
    if (!stack[i].pushed) continue;
    const [top] = stack.splice(i, 1);
    top.close();
    return;
  }
};

const pushLayer = (close) => {
  if (!listening) {
    window.addEventListener('popstate', onPopState);
    listening = true;
  }
  const entry = { close, pushed: false };
  stack.push(entry);
  ops.push(() => {
    if (!stack.includes(entry)) return; // closed before its turn came
    window.history.pushState({ blpLayer: stack.length }, '');
    entry.pushed = true;
  });
  runOps();
  return () => {
    const i = stack.indexOf(entry);
    if (i === -1) return; // already closed by Back
    stack.splice(i, 1);
    if (!entry.pushed) return; // never got an entry, nothing to take back
    ignorePops += 1;
    ops.push(stepBack);
    runOps();
  };
};

export const useBackLayer = (active, onClose) => {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!active) return undefined;
    return pushLayer(() => closeRef.current?.());
  }, [active]);
};

/**
 * Close a layer and go somewhere else: `close(); afterLayerClosed(() => setActiveTab(...))`.
 * Closing steps back in the history asynchronously; opening a new tab at the
 * same moment pushes an entry that the step back then eats, and one later Back
 * press is lost. This waits for the step back (at most 500 ms) before `fn`.
 */
export const afterLayerClosed = (fn) => {
  // setTimeout: let React run the closing layer's effect cleanup first.
  setTimeout(() => {
    if (ignorePops === 0) { fn(); return; }
    waiting.push(fn);
    setTimeout(() => {
      if (!waiting.includes(fn)) return;
      waiting = waiting.filter((f) => f !== fn);
      fn();
    }, 500);
  }, 0);
};
