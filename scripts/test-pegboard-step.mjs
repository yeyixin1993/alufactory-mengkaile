import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: {
    contents: `
      import React from 'react';
      import { renderToStaticMarkup } from 'react-dom/server';
      import { MemoryRouter } from 'react-router-dom';
      import PegboardCad from './components/PegboardCad';
      export const render = language => renderToStaticMarkup(
        <MemoryRouter><PegboardCad language={language} /></MemoryRouter>);
      export { pegStepCuts, pegboardStepSolid } from './utils/pegboardStep';
      export { buildPegboardPlan, defaultPegSpec } from './utils/pegboardPlan';
    `,
    resolveDir: process.cwd(), loader: 'tsx',
  },
  bundle: true, platform: 'node', format: 'cjs', write: false, define: { 'import.meta.env': '{}' },
});
const module = { exports: {} };
new Function('require', 'module', 'exports', outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const api = module.exports;
for (const language of ['cn', 'en', 'jp']) {
  const html = api.render(language);
  assert.match(html, /<option value="step" selected="">\.step/);
  assert.match(html, /<option value="stp">\.stp/);
  assert.match(html, /data-testid="peg-step-export"/);
  assert.doesNotMatch(html, /\.dae/i);
}
const aluminum = api.defaultPegSpec('aluminum');
const samples = [
  aluminum,
  { ...aluminum, thickness: 5, pattern: 'square' },
  { ...api.defaultPegSpec('iron'), pattern: 'round', pitch: 25 },
  { ...api.defaultPegSpec('marine'), thickness: 5, diameter: 16.5, pitch: 80.5, width: 589, height: 130 },
  { ...aluminum, mount: { type: 'keyhole' } },
  { ...aluminum, mount: { type: 'side' } },
];
const models = samples.map(spec => {
  const plan = api.buildPegboardPlan(spec);
  const part = api.pegboardStepSolid(plan);
  const { cutWidth, cutHeight, thickness, inset, holeWidth, holeHeight, radius, pattern } = plan;
  assert.equal(part.length, thickness);
  assert.deepEqual(part.center, [cutWidth / 2, thickness / 2, cutHeight / 2]);
  assert.deepEqual(part.outline[0], [-cutWidth / 2, -cutHeight / 2]);
  assert.deepEqual(part.outline[2], [cutWidth / 2, cutHeight / 2]);
  const designer = api.pegStepCuts(spec.width, spec.height, spec);
  const round = pattern === 'round';
  const patternHoles = round ? part.holes.slice(0, plan.holes.length) : part.roundedCuts;
  assert.deepEqual(patternHoles, round ? designer.holes : designer.roundedCuts);
  assert.equal(patternHoles.length, plan.holes.length);
  for (const [i, hole] of patternHoles.entries()) {
    assert.equal(hole.y + cutWidth / 2, plan.holes[i].x - inset);
    assert.equal(hole.z + cutHeight / 2, plan.holes[i].y - inset);
    assert.equal(hole.radius, radius);
    if (!round) assert.deepEqual([hole.width, hole.height], [holeWidth, holeHeight]);
  }
  const mounts = (part.holes ?? []).slice(round ? plan.holes.length : 0);
  assert.deepEqual(mounts, plan.through.map(({ x, y }) => ({ y: x - spec.width / 2, z: y - spec.height / 2, radius: 3 })));
  const openingArea = holeWidth * holeHeight - (4 - Math.PI) * radius ** 2;
  const volume = thickness * (cutWidth * cutHeight - openingArea * plan.holes.length - 9 * Math.PI * mounts.length);
  return { part, volume, bounds: [0, 0, 0, cutWidth, thickness, cutHeight] };
});
assert.throws(() => api.pegStepCuts(12, 12, aluminum));
console.log('PASS: STEP panel envelope, centered IKEA slots, R1 squares, round holes, through mounts and frame exclusion.');

// Set STEP_PYTHON to the backend interpreter for a native solid round trip.
if (process.env.STEP_PYTHON) {
  execFileSync(process.env.STEP_PYTHON, ['-c', `
import json, math, sys, tempfile
from pathlib import Path
from flask import Flask
from OCP.BRepBndLib import BRepBndLib
from OCP.BRepGProp import BRepGProp
from OCP.Bnd import Bnd_Box
from OCP.GProp import GProp_GProps
from OCP.IFSelect import IFSelect_RetDone
from OCP.STEPControl import STEPControl_Reader
from OCP.TopAbs import TopAbs_SOLID
from OCP.TopExp import TopExp_Explorer
sys.path.insert(0, 'alufactory-backend/app')
from routes.designer_step import step_bp
app = Flask(__name__)
app.register_blueprint(step_bp)
with app.test_client() as client, tempfile.TemporaryDirectory() as folder:
    path = Path(folder, 'panel.stp')
    for case in json.load(sys.stdin):
        result = client.post('/api/designer/step/export', json={'parts': [case['part']]})
        assert result.status_code == 200, result.get_json()
        assert result.mimetype == 'model/step'
        path.write_bytes(result.data)
        reader = STEPControl_Reader()
        assert reader.ReadFile(str(path)) == IFSelect_RetDone
        assert reader.TransferRoots()
        solids = TopExp_Explorer(reader.OneShape(), TopAbs_SOLID)
        assert solids.More()
        solid = solids.Current()
        solids.Next()
        assert not solids.More()
        box = Bnd_Box()
        BRepBndLib.AddOptimal_s(solid, box, False, False)
        assert all(abs(a - b) < 1e-5 for a, b in zip(case['bounds'], box.Get())), box.Get()
        props = GProp_GProps()
        BRepGProp.VolumeProperties_s(solid, props)
        assert math.isclose(props.Mass(), case['volume'], rel_tol=1e-8), props.Mass()
`], { input: JSON.stringify(models.slice(0, 4)), stdio: ['pipe', 'ignore', 'inherit'] });
  console.log('PASS: STEP export API, independent single-solid readback, millimetre bounds and cut volume.');
}
