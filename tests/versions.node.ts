import assert from 'node:assert/strict';
import { test } from 'node:test';
import { articleHref, versionLinks } from '../lib/versions.ts';

const versions = [
  { id: '2.0', slugs: new Set(['official/intro', 'official/new']) },
  { id: '1.0', slugs: new Set(['official/intro', 'official/legacy']) },
];

test('unversioned article links keep their URL when a new release becomes latest', () => {
  assert.equal(articleHref('official/intro'), '/official/intro/');
  assert.equal(articleHref('official/intro', '1.0'), '/versions/1.0/official/intro/');
});

test('switching versions keeps the same article where it exists', () => {
  assert.deepEqual(versionLinks(versions, '2.0', 'official/intro'), [
    { id: '2.0', href: '/versions/2.0/official/intro/', latest: true, current: true, fallback: false },
    { id: '1.0', href: '/versions/1.0/official/intro/', latest: false, current: false, fallback: false },
  ]);
});

test('switching to a version without the article opens its own contents page', () => {
  assert.deepEqual(versionLinks(versions, '1.0', 'official/legacy')[0], {
    id: '2.0', href: '/versions/2.0/', latest: true, current: false, fallback: true,
  });
});
