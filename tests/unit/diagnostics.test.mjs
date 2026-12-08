import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { Diagnostics } from '../../scripts/lib/diagnostics.mjs';

describe('Diagnostics', () => {
  const sample = () => {
    const diagnostics = new Diagnostics();
    diagnostics.warn('Prompt has no images', 'content/a/b.txt');
    diagnostics.error('Broken: 100%\nsee docs', 'content/a:b,c.json');
    diagnostics.error('Shallow clone');
    return diagnostics;
  };
  const report = (diagnostics, github) => {
    const lines = [];
    diagnostics.report({ github, log: (line) => lines.push(line) });
    return lines;
  };

  it('separates errors from warnings', () => {
    const diagnostics = sample();
    assert.equal(diagnostics.errors.length, 2);
    assert.deepEqual(diagnostics.warnings, [
      { level: 'warning', message: 'Prompt has no images', file: 'content/a/b.txt' },
    ]);
  });

  it('prints aligned lines in a terminal', () => {
    assert.deepEqual(report(sample(), false), [
      'warn   content/a/b.txt: Prompt has no images',
      'error  content/a:b,c.json: Broken: 100%\nsee docs',
      'error  Shallow clone',
    ]);
  });

  it('prints escaped GitHub Actions annotations', () => {
    assert.deepEqual(report(sample(), true), [
      '::warning file=content/a/b.txt::Prompt has no images',
      '::error file=content/a%3Ab%2Cc.json::Broken: 100%25%0Asee docs',
      '::error::Shallow clone',
    ]);
  });
});
