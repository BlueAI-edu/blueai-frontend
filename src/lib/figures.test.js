import { getFigures, getPartFigures, removeFigure, removePartFigure, addFigure } from './figures';

const f = (caption) => ({ type: 'image', content: 'data:x', caption });

test('reads the list, or falls back to the single field for older questions', () => {
  expect(getFigures({ stimuli: [f('Figure 1'), f('Figure 2')], stimulusBlock: f('Figure 1') }).map((x) => x.caption)).toEqual(['Figure 1', 'Figure 2']);
  expect(getFigures({ stimulusBlock: f('Old') })).toEqual([f('Old')]);
  expect(getFigures({})).toEqual([]);
  expect(getPartFigures({ partStimulus: f('P') })).toEqual([f('P')]);
  expect(getPartFigures({ partStimuli: [], partStimulus: null })).toEqual([]);
});

test('removing keeps the single field equal to the first figure', () => {
  const q = removeFigure({ stimuli: [f('Figure 1'), f('Figure 2')], stimulusBlock: f('Figure 1') }, 0);
  expect(q.stimuli).toEqual([f('Figure 2')]);
  expect(q.stimulusBlock).toEqual(f('Figure 2'));
  const empty = removeFigure({ stimulusBlock: f('Only') }, 0);
  expect(empty.stimuli).toEqual([]);
  expect(empty.stimulusBlock).toBeNull();
  const p = removePartFigure({ partStimuli: [f('A'), f('B')], partStimulus: f('A') }, 1);
  expect(p.partStimuli).toEqual([f('A')]);
  expect(p.partStimulus).toEqual(f('A'));
});

test('adding appends and keeps the first as the single field', () => {
  const q = addFigure({}, f('New'));
  expect(q.stimuli).toEqual([f('New')]);
  expect(q.stimulusBlock).toEqual(f('New'));
});
