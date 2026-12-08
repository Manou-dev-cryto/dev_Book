import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import {
  notebookInputSchema,
  resourceCreateSchema,
  resourceUrlSchema,
  uuidSchema,
} from './devbook.ts';

describe('backend request validation', () => {
  it('trims and validates notebook fields while rejecting client ownership fields', () => {
    assert.deepEqual(
      notebookInputSchema.parse({ title: '  DevBook  ', description: 'links' }),
      { title: 'DevBook', description: 'links' }
    );
    assert.equal(
      notebookInputSchema.safeParse({
        title: 'DevBook',
        user_id: 'attacker-controlled',
      }).success,
      false
    );
    assert.equal(notebookInputSchema.safeParse({ title: '   ' }).success, false);
  });

  it('only accepts HTTP(S) resource URLs', () => {
    assert.equal(
      resourceUrlSchema.safeParse('https://example.com').success,
      true
    );
    assert.equal(
      resourceUrlSchema.safeParse('javascript:alert(1)').success,
      false
    );
    assert.equal(
      resourceUrlSchema.safeParse('file:///etc/passwd').success,
      false
    );
    assert.equal(resourceUrlSchema.safeParse('not-a-url').success, false);
  });

  it('validates resource category and six-slot positions', () => {
    const resource = {
      title: 'Docs',
      url: 'https://example.com/docs',
      description: '',
      category: 'Documentation',
      position: 6,
    };
    assert.equal(resourceCreateSchema.safeParse(resource).success, true);
    assert.equal(
      resourceCreateSchema.safeParse({ ...resource, position: 7 }).success,
      false
    );
    assert.equal(
      resourceCreateSchema.safeParse({ ...resource, position: 0 }).success,
      false
    );
    assert.equal(
      resourceCreateSchema.safeParse({ ...resource, category: 'Unknown' })
        .success,
      false
    );
    assert.equal(
      resourceCreateSchema.safeParse({
        ...resource,
        user_id: 'attacker-controlled',
      }).success,
      false
    );
    assert.equal(
      resourceCreateSchema.safeParse({
        ...resource,
        imageUrl: 'javascript:alert(1)',
      }).success,
      false
    );
  });

  it('accepts UUID identifiers and rejects malformed IDs', () => {
    assert.equal(
      uuidSchema.safeParse('8f1b8c2a-ff08-4cc7-9e97-1b4e7424c1fb').success,
      true
    );
    assert.equal(uuidSchema.safeParse('42').success, false);
  });
});
