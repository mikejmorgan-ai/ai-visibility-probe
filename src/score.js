/**
 * Builds a word-boundary-aware, case-insensitive regex for a list of names.
 * Uses negative lookbehind/lookahead instead of \b so it handles multi-word
 * names and names ending in non-word characters like "example.com".
 */
function buildPattern(names) {
  const escaped = names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  // (?<![\\w]) / (?![\\w]) gives word-boundary semantics without anchoring on \w
  return new RegExp(`(?<![\\w])(?:${escaped.join('|')})(?![\\w])`, 'gi');
}

function detectMention(text, pattern) {
  pattern.lastIndex = 0;
  const match = pattern.exec(text);
  pattern.lastIndex = 0;
  if (!match) return { mentioned: false, firstMentionPosition: null };
  return { mentioned: true, firstMentionPosition: match.index };
}

function detectRank(text, pattern) {
  // Matches numbered list items: "1. ..." or "1) ..."
  const listItem = /^\s*(\d+)[.)]\s+(.+)$/gm;
  for (const item of text.matchAll(listItem)) {
    const [, rankStr, content] = item;
    pattern.lastIndex = 0;
    if (pattern.test(content)) {
      pattern.lastIndex = 0;
      return parseInt(rankStr, 10);
    }
    pattern.lastIndex = 0;
  }
  return null;
}

function classifyUrl(url, brandDomains, competitorDomains) {
  const lower = url.toLowerCase();
  if (brandDomains.some(d => lower.includes(d.toLowerCase()))) return 'brand';
  if (competitorDomains.some(d => lower.includes(d.toLowerCase()))) return 'competitor';
  return 'other';
}

/**
 * Score a set of LLM answers for brand visibility.
 *
 * @param {{ brand: { name: string, aliases?: string[], domains?: string[] },
 *            competitors?: Array<{ name: string, domains?: string[] }> }} config
 * @param {Array<{ promptId: string, text: string, citations?: string[] }>} answers
 * @returns {{ byPrompt: object, overall: { mentionRate: number, averageRank: number|null, citationShare: number|null } }}
 */
export function score(config, answers) {
  const brandNames = [config.brand.name, ...(config.brand.aliases ?? [])];
  const brandDomains = config.brand.domains ?? [];
  const competitorDomains = (config.competitors ?? []).flatMap(c => c.domains ?? []);
  const pattern = buildPattern(brandNames);

  let totalMentions = 0;
  let rankCount = 0;
  let rankSum = 0;
  let totalCitations = 0;
  let brandCitationCount = 0;

  const byPrompt = {};

  for (const answer of answers) {
    const { promptId, text, citations = [] } = answer;

    const p = new RegExp(pattern.source, 'gi');
    const mentionResult = detectMention(text, p);
    const rank = detectRank(text, new RegExp(pattern.source, 'gi'));

    const classifiedCitations = citations.map(url => ({
      url,
      type: classifyUrl(url, brandDomains, competitorDomains),
    }));

    byPrompt[promptId] = {
      mentioned: mentionResult.mentioned,
      firstMentionPosition: mentionResult.firstMentionPosition,
      inRankedList: rank !== null,
      rank,
      citations: classifiedCitations,
    };

    if (mentionResult.mentioned) totalMentions++;
    if (rank !== null) { rankCount++; rankSum += rank; }
    totalCitations += citations.length;
    brandCitationCount += classifiedCitations.filter(c => c.type === 'brand').length;
  }

  const n = answers.length;
  return {
    byPrompt,
    overall: {
      mentionRate: n > 0 ? totalMentions / n : 0,
      averageRank: rankCount > 0 ? rankSum / rankCount : null,
      citationShare: totalCitations > 0 ? brandCitationCount / totalCitations : null,
    },
  };
}
