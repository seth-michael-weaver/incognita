/* Steps 2-5 share one set-up: the beamline with a sample across the top, the transmission chart under it, a readout
 * under the chart. The scene files add what their step needs (the magnified sample, the widths, the fit). */
import { THREE, C, SMALL, dynLabel, line } from '../engine.js?v=842dc8ba';
import { INK, SOFT, Beam, Chart, E0, mc, tUs, fmtUs, put } from './common.js?v=842dc8ba';

export const BY = 10.8;
export const CAM = SMALL ? [[1, 3.4, 35], [1, 2.2, 0]] : [[1.5, 5, 38.5], [1.2, 2.6, 0]];
export const LEGEND = SMALL ? [['dash', C.alpha, 'cross-section shape'], ['line', C.accent, 'detector, on average'], ['dot', C.ink, 'simulated counts']]
  : [['dash', C.alpha, 'cross-section shape (scaled)'], ['line', C.accent, 'what the detector records'], ['dot', C.ink, 'simulated counts']];

export function rig(g, o = {}) {
  const ch = Object.assign({ x0: -13, x1: 15, y0: -6, y1: 6, legend: LEGEND }, o.chart || {});
  const beam = new Beam(g, { y: BY, xs: -13, lenMin: 12, lenMax: 28, R: 0.9, sample: true, seed: 64 + (o.seed || 0) });
  const chart = new Chart(g, ch);
  // the flight path, and when 6.7 eV arrives
  const ly = BY + 2.9, dim = line([[0, ly, 0], [1, ly, 0]], C.soft, 0.7), dimT = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 4 }, () => new THREE.Vector3())), new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.7 }));
  const lL = dynLabel({ size: 0.9, anchor: 'center', color: INK, weight: 600 }); g.add(dim, dimT, lL);
  const lRead = put(dynLabel({ size: 0.95, anchor: 'center', color: INK, weight: 600, serif: true }), (ch.x0 + ch.x1) / 2, ch.y0 - 3.4, 0.1); g.add(lRead);
  let lk = '';
  return {
    beam, chart, lRead, pickables: [...beam.pickables, chart.hit],
    update(S, dt) {
      beam.update(S, dt); chart.update(S, dt, beam.arrivals);
      const P = beam.P, k = P.xd.toFixed(3);
      if (k !== lk) {
        lk = k; const dp = dim.geometry.attributes.position; dp.setXYZ(0, beam.xs, ly, 0); dp.setXYZ(1, P.xd, ly, 0); dp.needsUpdate = true; dim.geometry.computeBoundingSphere();
        const tp = dimT.geometry.attributes.position; tp.setXYZ(0, beam.xs, ly - 0.3, 0); tp.setXYZ(1, beam.xs, ly + 0.3, 0); tp.setXYZ(2, P.xd, ly - 0.3, 0); tp.setXYZ(3, P.xd, ly + 0.3, 0); tp.needsUpdate = true; dimT.geometry.computeBoundingSphere();
      }
      put(lL.set(SMALL ? `L = ${S.L.toFixed(0)} m · ${E0} eV after ${fmtUs(tUs(S.L, E0))}` : `L = ${S.L.toFixed(0)} m · ${E0} eV arrives after ${fmtUs(tUs(S.L, E0))}`), (beam.xs + P.xd) / 2, ly + 0.6, 0.2);
    },
    /** the 2D chapter's readout for the thickness steps */
    thickRead(S) { const d = mc.depth; lRead.set(`sample ${S.thk.toFixed(0)} µm · dip ${(100 * d).toFixed(0)} % deep${d > 0.97 ? ': black in the centre' : ''}`); },
    tip(hit, S) { if (!hit) return ''; return hit.object === chart.hit ? chart.tip(hit, S) : beam.tip(hit.object, S); },
  };
}
