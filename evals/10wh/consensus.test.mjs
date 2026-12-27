import assert from 'node:assert/strict';
import test from 'node:test';
import { missingWords, vote } from './consensus.mjs';

test('preserva a âncora no empate e aceita substituição por maioria', () => {
  assert.deepEqual(vote(['a', 'x'], ['b', 'y'], ['c', 'y']), ['a', 'y']);
});

test('aceita inserções nas duas pontas e remoções por maioria', () => {
  const agreed = ['um', 'dois', 'a', 'b', 'fim'];
  assert.deepEqual(vote(['a', 'erro', 'b'], agreed, agreed), agreed);
  assert.deepEqual(vote([], ['x'], ['y']), []);
  assert.deepEqual(vote(['a'], [], []), []);
});

test('conta cada ocorrência ausente e ignora a ordem no limite inferior', () => {
  assert.equal(missingWords(['b', 'x', 'a', 'x'], [['a'], ['b']]), 2);
});
