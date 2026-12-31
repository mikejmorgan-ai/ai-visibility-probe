# Scoring formula

`score(config, answers)` takes a brand config and an array of LLM answers and returns
per-prompt detail plus three overall metrics.

---

## Per-prompt fields

For each answer the scorer returns:

| Field | Type | Meaning |
|---|---|---|
| `mentioned` | boolean | True if the brand or any alias appears in the text |
| `firstMentionPosition` | number \| null | Character index of the first brand/alias match; null if not mentioned |
| `inRankedList` | boolean | True if the brand appears in a numbered list item (e.g. `1. BrandName`) |
| `rank` | number \| null | The list rank (1-indexed) of the first list item containing the brand; null if not ranked |
| `citations` | array | Each citation URL classified as `"brand"`, `"competitor"` or `"other"` |

---

## Overall metrics

Computed across all answers:

### Mention rate

```
mention_rate = (number of answers where mentioned === true) / (total answers)
```

Range: [0, 1]. Higher means the brand is mentioned in more of the LLM responses.

### Average rank

```
average_rank = sum(rank_i for each answer where rank is not null)
             / (number of answers where rank is not null)
```

Returns `null` when the brand never appears in a ranked list across all answers.
Lower is better (rank 1 means first in the list).

### Citation share

```
citation_share = (brand citations across all answers)
               / (total citations across all answers)
```

Returns `null` when no answers contain citations.
Range: [0, 1]. Higher means the brand's own URLs are cited more than competitors' or unrelated URLs.

---

## Mention detection

Names matched: `config.brand.name` and each entry in `config.brand.aliases`.

Matching rules:
- Case-insensitive (`/i` flag).
- Word-boundary aware: a match only counts if not immediately preceded or followed by an alphanumeric character or underscore. This prevents "ExampleCorp" from matching "Example Co".
- Special regex characters in names are escaped before pattern construction.

## Ranked list detection

A ranked list item is a line matching:

```
^\s*<digit(s)>[.)]\s+<content>$
```

e.g. `1. ExampleCo` or `3) Rival Inc`. The brand is considered ranked if its mention pattern
matches anywhere within `<content>`. The rank number is the integer parsed from `<digits>`.
Only the first matching list item is used per answer.

## Citation classification

For each URL in `answer.citations`:

1. If the URL (lowercased) contains any domain from `config.brand.domains` → `"brand"`.
2. Else if it contains any domain from any entry in `config.competitors[*].domains` → `"competitor"`.
3. Otherwise → `"other"`.
