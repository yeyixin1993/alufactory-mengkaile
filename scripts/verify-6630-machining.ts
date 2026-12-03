import assert from 'node:assert/strict';
import { getProfileGrooveCount, getProfileTapPortCountForSide, getHoleExitSide, getHoleDisplayGrooveIndex, displayGrooveToPhysical, describeHolePassage } from '../utils/profileMachining';
import type { DrillHole, ProfileSide } from '../types';
const sides: ProfileSide[] = ['A','B','C','D'];
assert.deepEqual(sides.map(s => getProfileGrooveCount('6630R', s)), [1,2,2,1]);
assert.deepEqual(sides.map(s => getProfileTapPortCountForSide('6630R', s)), [0,3,3,0]);
for (const [side, row, exit, exitRow] of [['A',0,'C',0],['C',0,'A',0],['B',1,'D',0],['D',0,'B',1],['B',0,null,0],['C',1,null,0]] as const) {
  for (const physical of [false, true]) {
    const h = { id: 'test', side, grooveIndex: row, ...(physical ? {physicalGrooveIndex: displayGrooveToPhysical(side,row,getProfileGrooveCount('6630R',side))} : {}), positionMm: 50, type: 'through', diameterMm: 6 } as DrillHole;
    assert.equal(getHoleExitSide(h,'6630R'),exit);
    assert.equal(getHoleDisplayGrooveIndex(h,side,'6630R'),row);
    if (exit) assert.equal(getHoleDisplayGrooveIndex(h,exit,'6630R'),exitRow);
    else assert(describeHolePassage(h,'6630R','cn').includes('无对面映射'));
  }
}
assert.deepEqual(sides.map(s => getProfileTapPortCountForSide('2047',s)),[0,3,0,3]);
console.log('PASS: 6630R face rows, tapping, bidirectional reflection and unpaired rows');
