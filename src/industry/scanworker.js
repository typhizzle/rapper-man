// Background thread for the weekly population scan (keeps the game smooth while 12.56M careers are counted).
import { scanAll, transferList } from './scan.js';

self.onmessage = (e) => {
  const { job, params } = e.data;
  try {
    let last = 0;
    const r = scanAll(params, (p) => { if (p - last > 0.05) { last = p; self.postMessage({ job, progress: p }); } });
    self.postMessage({ job, result: r }, transferList(r));
  } catch (err) { self.postMessage({ job, error: String(err && err.stack || err) }); }
};
