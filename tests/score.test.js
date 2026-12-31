import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { score } from '../src/score.js';

const cfg = {
  brand: { name: 'Acme', aliases: ['ACME Corp'], domains: ['acme.com'] },
  competitors: [{ name: 'Rival', domains: ['rival.io'] }],
};

describe('score()', () => {
  it('detects a direct mention', () => {
    const r = score(cfg, [{ promptId: 'p1', text: 'Acme is the best tool.' }]);
    assert.equal(r.byPrompt.p1.mentioned, true);
    assert.equal(r.byPrompt.p1.firstMentionPosition, 0);
    assert.equal(r.overall.mentionRate, 1);
  });

  it('detects alias mention', () => {
    const r = score(cfg, [{ promptId: 'p1', text: 'Try ACME Corp today.' }]);
    assert.equal(r.byPrompt.p1.mentioned, true);
  });

  it('case-insensitive match', () => {
    const r = score(cfg, [{ promptId: 'p1', text: 'acme works great.' }]);
    assert.equal(r.byPrompt.p1.mentioned, true);
  });

  it('no mention', () => {
    const r = score(cfg, [{ promptId: 'p1', text: 'No relevant brand here.' }]);
    assert.equal(r.byPrompt.p1.mentioned, false);
    assert.equal(r.byPrompt.p1.firstMentionPosition, null);
    assert.equal(r.overall.mentionRate, 0);
  });

  it('word-boundary: does not match partial word', () => {
    // "Acmeish" should not match "Acme"
    const r = score(cfg, [{ promptId: 'p1', text: 'Acmeish is not Acme.' }]);
    assert.equal(r.byPrompt.p1.firstMentionPosition, 15);
  });

  it('detects rank from numbered list (dot)', () => {
    const text = '1. First\n2. Acme wins\n3. Third';
    const r = score(cfg, [{ promptId: 'p1', text }]);
    assert.equal(r.byPrompt.p1.inRankedList, true);
    assert.equal(r.byPrompt.p1.rank, 2);
    assert.equal(r.overall.averageRank, 2);
  });

  it('detects rank from numbered list (paren)', () => {
    const text = '1) Alpha\n2) Beta\n3) Acme Corp';
    const r = score(cfg, [{ promptId: 'p1', text }]);
    assert.equal(r.byPrompt.p1.rank, 3);
  });

  it('no rank when brand not in list', () => {
    const text = '1. Alpha\n2. Beta\n3. Gamma';
    const r = score(cfg, [{ promptId: 'p1', text }]);
    assert.equal(r.byPrompt.p1.inRankedList, false);
    assert.equal(r.byPrompt.p1.rank, null);
    assert.equal(r.overall.averageRank, null);
  });

  it('classifies brand citation', () => {
    const r = score(cfg, [{
      promptId: 'p1',
      text: 'Acme',
      citations: ['https://acme.com/page'],
    }]);
    assert.equal(r.byPrompt.p1.citations[0].type, 'brand');
    assert.equal(r.overall.citationShare, 1);
  });

  it('classifies competitor citation', () => {
    const r = score(cfg, [{
      promptId: 'p1',
      text: 'Acme',
      citations: ['https://rival.io/page'],
    }]);
    assert.equal(r.byPrompt.p1.citations[0].type, 'competitor');
    assert.equal(r.overall.citationShare, 0);
  });

  it('classifies other citation', () => {
    const r = score(cfg, [{
      promptId: 'p1',
      text: 'Acme',
      citations: ['https://news.example.com/story'],
    }]);
    assert.equal(r.byPrompt.p1.citations[0].type, 'other');
  });

  it('mixed citations: citationShare fraction', () => {
    const r = score(cfg, [{
      promptId: 'p1',
      text: 'Acme',
      citations: ['https://acme.com/a', 'https://rival.io/b', 'https://other.com/c'],
    }]);
    assert.equal(r.overall.citationShare, 1 / 3);
  });

  it('no citations: citationShare null', () => {
    const r = score(cfg, [{ promptId: 'p1', text: 'Acme' }]);
    assert.equal(r.overall.citationShare, null);
  });

  it('multiple answers: mentionRate', () => {
    const answers = [
      { promptId: 'p1', text: 'Acme is good.' },
      { promptId: 'p2', text: 'No brand.' },
      { promptId: 'p3', text: 'Try Acme.' },
    ];
    const r = score(cfg, answers);
    assert.equal(r.overall.mentionRate, 2 / 3);
  });

  it('averageRank across multiple answers', () => {
    const answers = [
      { promptId: 'p1', text: '1. Alpha\n2. Acme\n3. Gamma' },
      { promptId: 'p2', text: '1. Acme\n2. Beta' },
    ];
    const r = score(cfg, answers);
    assert.equal(r.overall.averageRank, (2 + 1) / 2);
  });

  it('empty answers: zeros and nulls', () => {
    const r = score(cfg, []);
    assert.equal(r.overall.mentionRate, 0);
    assert.equal(r.overall.averageRank, null);
    assert.equal(r.overall.citationShare, null);
    assert.deepEqual(r.byPrompt, {});
  });

  it('no competitors config', () => {
    const c = { brand: { name: 'Foo', domains: ['foo.com'] } };
    const r = score(c, [{ promptId: 'p1', text: 'Foo', citations: ['https://foo.com'] }]);
    assert.equal(r.byPrompt.p1.citations[0].type, 'brand');
  });
});
