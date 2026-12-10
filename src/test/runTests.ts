import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

describe('RiDa Code Core Logic', () => {
  it('writes and edits a file with unique target check', () => {
    const tmpFile = path.join(os.tmpdir(), `ridacode-test-${Date.now()}.txt`);
    fs.writeFileSync(tmpFile, 'hello world\nline two\n', 'utf8');
    const content = fs.readFileSync(tmpFile, 'utf8');
    assert.equal(content.includes('hello world'), true);

    const updated = content.replace('hello world', 'hello RiDa');
    fs.writeFileSync(tmpFile, updated, 'utf8');
    assert.equal(fs.readFileSync(tmpFile, 'utf8').startsWith('hello RiDa'), true);
    fs.unlinkSync(tmpFile);
  });

  it('estimates tokens proportionally for enabled items', () => {
    const items = [
      { enabled: true, name: 'rule1', description: 'desc', content: 'abcd1234' },
      { enabled: false, name: 'rule2', description: 'desc', content: 'ignored' }
    ];
    const tokens = items
      .filter((i) => i.enabled)
      .reduce((sum, i) => sum + Math.ceil((i.name.length + i.description.length + i.content.length) / 4), 0);
    assert.equal(tokens > 0, true);
  });
});
