/* Chapter 7 in 3D: pre-equilibrium emission. One scene per step of js/ch/preeq.js, which supplies the text and controls.
 * setup(S) mirrors that chapter's state and buttons (the particle-hole chain, the 300-reaction run, the cluster replays,
 * the arrangement counter); each scene's enter(S) does what the 2D step does on entry. Scenes are in js/p3d/preeq/. */
import { rng } from './engine.js?v=414fe9c9';
import { startRun } from './preeq/common.js?v=414fe9c9';
import sea from './preeq/s1.js?v=414fe9c9';
import pairs from './preeq/s2.js?v=414fe9c9';
import fork from './preeq/s3.js?v=414fe9c9';
import tail from './preeq/s4.js?v=414fe9c9';
import pauli from './preeq/s5.js?v=414fe9c9';
import cluster from './preeq/s6.js?v=414fe9c9';
import second from './preeq/s7.js?v=414fe9c9';

function resetChain(S) { S.chain = [{ kind: 'n', y: 1, hole: false }]; S.set('n', 1); S.bumps = 0; S.collideT = -10; S.chainV = (S.chainV || 0) + 1; }

export default {
  setup(S) {
    S.to('E', 20, true); S.to('U', 12, true); S.set('n', 1);
    resetChain(S); S.clT = -10; S.clK = 'd'; S.run = null;
    S.on('collide', () => {
      const chain = S.chain;
      if (chain.filter((x) => !x.hole).length >= 6) return;
      const r = rng((performance.now() | 0) + 3); const kind = r() < 0.5 ? 'p' : 'n';
      const n = chain.length + 2;
      // energy shares: the top particle sinks as the pair count rises (keep the old heights to animate the drop)
      let top = -1; chain.forEach((x, i) => { delete x.born; x.y0 = x.y; if (!x.hole && (top < 0 || x.y > chain[top].y)) top = i; });
      chain.forEach((x) => { if (!x.hole) x.y *= 0.72; else x.y *= 0.9; });
      chain.push({ kind, y: 0.4 * Math.pow(0.8, (n - 3) / 2), hole: false, born: true }, { kind, y: -0.12 - 0.1 * r() - 0.03 * n, hole: true, born: true });
      S.set('n', n); S.collideT = S.time; S.striker = top; S.bumps = (S.bumps || 0) + 1; S.bumpKind = kind; S.chainV++;
    });
    S.on('reset', () => resetChain(S));
    S.on('pickup', () => { S.clT = S.time; S.clK = 'd'; });
    S.on('knock', () => { S.clT = S.time; S.clK = 'a'; });
    S.on('run', () => startRun(S, S.target.E, 0));
    S.on('addpair', () => { S.ph = Math.min(3, (S.ph || 1) + 1); S.cntT = S.time; });
    S.on('droppair', () => { S.ph = Math.max(1, (S.ph || 1) - 1); S.cntT = S.time; });
    S.ph = 1; S.cntT = 0;
  },
  steps: [sea, pairs, fork, tail, pauli, cluster, second],
};
