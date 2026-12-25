import { materializeLightCustomScene } from '../components/DIYDesigner';
import { getLightCustomPreset } from '../utils/lightCustomPresets';
import { designerPegError } from '../utils/designerPegboard';
import { boardCutoutContours, inspectBoardCutoutDependencies } from '../utils/boardCutouts';
import { withinMarineSheet } from '../utils/marinePanelSplit';
const open = getLightCustomPreset('open-rack').defaults;
const r = materializeLightCustomScene({ ...open, sidePanels: { left: true, right: true, back: true }, sidePanelType: 'pegboard' });
const metal = r.items.filter(i => i.kind === 'plate' || i.kind === 'pegboard');
metal.forEach(i => {
  const cuts = i.boardCutouts;
  console.log(i.kind, 'w', i.width, 'h', i.height, 'hasCuts', !!cuts, 'cutsLen', (cuts as any)?.length, 'pegErr', designerPegError(i as any), 'marineExceed', i.kind==='marine_board' && !withinMarineSheet(i.width||0,i.height||0));
});
