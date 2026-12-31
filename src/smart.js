// On-device "smart" helpers — pure, framework-free, no network and no keys.
// Everything here is classic text statistics (TF-IDF cosine, keyword
// extraction, weighted/fuzzy matching) over the user's own notes, computed
// locally in the browser. Nothing leaves the device.

const STOPWORDS = new Set((
  'a an the and or but if then else when while of at by for with about into through after over between out against during without before under around among ' +
  'i you he she it we they me him her us them my your his its our their mine yours ours theirs this that these those am is are was were be been being have has had ' +
  'having do does did doing would should could ought will shall can may might must as so than too very just not no nor only own same don should now ' +
  'to from in on off up down again further once here there all any both each few more most other some such how what which who whom why'
).split(' '));

const round4 = (x) => Math.round(x * 10000) / 10000;

function stem(term) {
  // Very light plural normalisation so "notes" and "note" meet.
  if (term.length > 4 && term.endsWith('ies')) return `${term.slice(0, -3)}y`;
  if (term.length > 3 && term.endsWith('s') && !term.endsWith('ss')) return term.slice(0, -1);
  return term;
}

/** Lowercase word tokens, stopwords removed, light plural stemming. */
export function tokenize(text) {
  const raw = String(text || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const out = [];
  for (const word of raw) {
    if (word.length < 2 || /^\d+$/.test(word) || STOPWORDS.has(word)) continue;
    out.push(stem(word));
  }
  return out;
}

// Most representative surface form per stem, so suggestions read as the
// user wrote them ("kubernetes", "hooks") rather than as stems.
function surfaceForms(note) {
  const best = new Map();
  const scan = (text, weight) => {
    for (const word of String(text || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []) {
      if (word.length < 2 || /^\d+$/.test(word) || STOPWORDS.has(word)) continue;
      const key = stem(word);
      const prev = best.get(key);
      if (!prev || weight > prev.weight) best.set(key, { word, weight });
    }
  };
  scan(note?.title, 3);
  // Locked notes: title only — body/tags must not leak via suggestions.
  if (!note?.locked) {
    for (const tag of noteTags(note)) scan(tag.replace(/-/g, ' '), 2);
    scan(note?.body, 1);
  }
  return new Map([...best].map(([k, v]) => [k, v.word]));
}

function noteTags(note) {
  const raw = Array.isArray(note?.tags) ? note.tags : String(note?.tags || '').split(',');
  const seen = new Set(); const out = [];
  for (const t of raw) {
    const tag = String(t).trim().toLowerCase().replace(/^#/, '').replace(/\s+/g, '-').slice(0, 32);
    if (tag && !seen.has(tag)) { seen.add(tag); out.push(tag); }
  }
  return out;
}

// Weighted term counts for a note: title counts most, then tags, then body.
function termCounts(note, { includeTags = true } = {}) {
  const counts = new Map();
  const add = (tokens, weight) => {
    for (const t of tokens) counts.set(t, (counts.get(t) || 0) + weight);
  };
  add(tokenize(note?.title), 3);
  if (!note?.locked) {
    if (includeTags) for (const tag of noteTags(note)) add(tokenize(tag.replace(/-/g, ' ')), 2);
    add(tokenize(note?.body), 1);
  }
  return counts;
}

function idfTable(docsCounts) {
  const df = new Map();
  for (const counts of docsCounts) for (const term of counts.keys()) df.set(term, (df.get(term) || 0) + 1);
  const n = docsCounts.length;
  return (term) => Math.log((n + 1) / ((df.get(term) || 0) + 1)) + 1;
}

function tfidfVector(counts, idf) {
  const vec = new Map();
  for (const [term, count] of counts) vec.set(term, (1 + Math.log(count)) * idf(term));
  return vec;
}

function cosine(a, b) {
  let dot = 0; let normA = 0; let normB = 0;
  for (const v of a.values()) normA += v * v;
  for (const v of b.values()) normB += v * v;
  if (!normA || !normB) return 0;
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  for (const [term, v] of small) if (big.has(term)) dot += v * big.get(term);
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

const byScoreThenTag = (a, b) => b.score - a.score || a.tag.localeCompare(b.tag);

/**
 * Suggest tags for a note: keywords extracted from its own title/body
 * (TF scored against the rest of the corpus) plus existing tags carried by
 * textually similar notes. Never suggests a tag already on the note.
 * Returns [{ tag, score, reason }], best first, capped (default 6).
 */
export function suggestTags(note, allNotes = [], { limit = 6 } = {}) {
  if (!note) return [];
  const own = new Set(noteTags(note));
  const others = (allNotes || []).filter((n) => n && n.id !== note.id && !n.trashed);
  const ownCounts = termCounts(note, { includeTags: false });
  if (ownCounts.size === 0) return [];

  const otherCounts = others.map((n) => termCounts(n, { includeTags: false }));
  const idf = idfTable(otherCounts);
  const candidates = new Map(); // tag -> { tag, score, reason }
  const bump = (tag, score, reason) => {
    if (!tag || own.has(tag) || score <= 0) return;
    const prev = candidates.get(tag);
    if (prev) {
      prev.score += score;
      if (score > prev.best) { prev.best = score; prev.reason = reason; }
    } else {
      candidates.set(tag, { tag, score, reason, best: score });
    }
  };

  // 1) Existing tags: from similar notes, and tags whose words appear here.
  const ownVec = tfidfVector(ownCounts, idf);
  const tagUseCount = new Map();
  for (const n of others) for (const t of (n.locked ? [] : noteTags(n))) tagUseCount.set(t, (tagUseCount.get(t) || 0) + 1);
  others.forEach((other, i) => {
    const sim = cosine(ownVec, tfidfVector(otherCounts[i], idf));
    if (sim < 0.05) return;
    for (const tag of (other.locked ? [] : noteTags(other))) bump(tag, sim * 2.4, 'used on similar notes');
  });
  for (const [tag, uses] of tagUseCount) {
    const parts = tokenize(tag.replace(/-/g, ' '));
    if (parts.length && parts.every((p) => ownCounts.has(p))) {
      bump(tag, 2.2 + Math.log1p(uses) * 0.15, 'matches words in this note');
    }
  }

  // 2) Keyword extraction from this note, TF scored against the corpus.
  const surface = surfaceForms(note);
  for (const [term, count] of ownCounts) {
    if (term.length < 3 || own.has(term)) continue;
    const score = (1 + Math.log(count)) * idf(term);
    // An extracted keyword that is already an existing tag is a reuse
    // candidate, so it merges into (and boosts) that tag instead.
    const existing = tagUseCount.has(term) ? term
      : tagUseCount.has(surface.get(term)) ? surface.get(term) : null;
    bump(existing || surface.get(term) || term, existing ? score * 0.6 : score,
      existing ? 'keyword here, already a tag elsewhere' : 'keyword in this note');
  }

  return [...candidates.values()]
    .map(({ tag, score, reason }) => ({ tag, score: round4(score), reason }))
    .sort(byScoreThenTag)
    .slice(0, Math.max(0, limit));
}

/**
 * Rank other notes by TF-IDF cosine similarity over title/body/tags.
 * Excludes the note itself and trashed notes. Each result carries the
 * shared terms/tags behind the ranking, as an honest reason.
 * Returns [{ note, score, sharedTerms, sharedTags, reason }].
 */
export function relatedNotes(note, allNotes = [], limit = 5) {
  if (!note) return [];
  const others = (allNotes || []).filter((n) => n && n.id !== note.id && !n.trashed);
  if (!others.length) return [];
  const ownCounts = termCounts(note);
  if (ownCounts.size === 0) return [];
  const otherCounts = others.map((n) => termCounts(n));
  const idf = idfTable([ownCounts, ...otherCounts]);
  const ownVec = tfidfVector(ownCounts, idf);
  const ownTags = new Set(noteTags(note));

  const results = [];
  others.forEach((other, i) => {
    const vec = tfidfVector(otherCounts[i], idf);
    const score = cosine(ownVec, vec);
    if (score <= 0.01) return;
    const surface = surfaceForms(note);
    const sharedTerms = [...ownVec.keys()]
      .filter((t) => vec.has(t))
      .sort((a, b) => ownVec.get(b) * vec.get(b) - ownVec.get(a) * vec.get(a) || a.localeCompare(b))
      .slice(0, 5)
      .map((t) => surface.get(t) || t);
    const sharedTags = (other.locked ? [] : noteTags(other)).filter((t) => ownTags.has(t)).sort();
    const bits = [];
    if (sharedTags.length) bits.push(`shared tag${sharedTags.length > 1 ? 's' : ''}: ${sharedTags.map((t) => `#${t}`).join(', ')}`);
    if (sharedTerms.length) bits.push(`shared words: ${sharedTerms.join(', ')}`);
    results.push({
      note: other,
      score: round4(score),
      sharedTerms,
      sharedTags,
      reason: 'Similar note',
    });
  });
  return results
    .sort((a, b) => b.score - a.score
      || (b.note.updatedAt || 0) - (a.note.updatedAt || 0)
      || String(a.note.id).localeCompare(String(b.note.id)))
    .slice(0, Math.max(0, limit));
}

// Optimal-string-alignment distance (Levenshtein + adjacent transposition),
// capped: returns > max as soon as it is provably over budget.
export function editDistance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(rows[i - 1][j] + 1, row[j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, rows[i - 2][j - 2] + 1);
      }
      row.push(v); rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return max + 1;
    rows.push(row);
  }
  return rows[a.length][b.length];
}

function typoBudget(term) {
  if (term.length >= 8) return 2;
  if (term.length >= 4) return 1;
  return 0;
}

// Best match quality of one query term against one field's tokens.
// exact > prefix > substring > typo; 0 means no match.
function fieldMatch(term, tokens, rawText) {
  let best = 0; let kind = null;
  for (const token of tokens) {
    if (token === term) return { quality: 1, kind: 'exact' };
    if (term.length >= 2 && token.startsWith(term) && best < 0.7) { best = 0.7; kind = 'prefix'; }
  }
  if (best) return { quality: best, kind };
  if (term.length >= 3 && rawText.includes(term)) return { quality: 0.55, kind: 'substring' };
  const budget = typoBudget(term);
  if (budget) {
    for (const token of tokens) {
      if (editDistance(term, token, budget) <= budget) return { quality: 0.4, kind: 'typo' };
    }
  }
  return { quality: 0, kind: null };
}

const FIELD_WEIGHTS = [['title', 10], ['tags', 9], ['body', 3]];

// Search tokens keep numbers and single letters ("note 7", "plan b") —
// tokenize() drops them for tag suggestions, but a user searching for
// them must still find the note.
function searchTokens(text) {
  return (String(text || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).map(stem);
}

/**
 * Ranked multi-term search. Every query term must match somewhere
 * (exact, prefix, substring, or a small typo); title and tag matches
 * outweigh body matches. Returns [{ note, score, matches }] best first,
 * ties keep input order. An empty query returns the input order, score 0.
 * The plain substring searchNotes() in store.js is unchanged.
 */
export function smartSearch(notes = [], query = '') {
  const list = notes || [];
  const terms = (String(query || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).map(stem)
    .filter((t) => t.length > 1 || /\d/.test(t) || !STOPWORDS.has(t));
  if (!terms.length) return list.map((note) => ({ note, score: 0, matches: [] }));
  const phrase = terms.join(' ');

  const results = [];
  list.forEach((note, index) => {
    const tags = note?.locked ? [] : noteTags(note);
    const fields = {
      title: { tokens: searchTokens(note?.title), raw: String(note?.title || '').toLowerCase() },
      tags: {
        tokens: [...tags, ...tags.flatMap((t) => tokenize(t.replace(/-/g, ' ')))],
        raw: tags.join(' '),
      },
      body: note?.locked
        ? { tokens: [], raw: '' }
        : { tokens: searchTokens(note?.body), raw: String(note?.body || '').toLowerCase() },
    };
    let score = 0;
    const matches = [];
    for (const term of terms) {
      let bestForTerm = 0; let bestMatch = null;
      for (const [field, weight] of FIELD_WEIGHTS) {
        const { quality, kind } = fieldMatch(term, fields[field].tokens, fields[field].raw);
        const weighted = quality * weight;
        if (weighted > bestForTerm) { bestForTerm = weighted; bestMatch = { term, field, kind }; }
      }
      if (!bestForTerm) return; // every term must match
      score += bestForTerm;
      matches.push(bestMatch);
    }
    if (terms.length > 1) {
      if (fields.title.raw.includes(phrase)) score += 8;
      else if (fields.tags.raw.includes(phrase.replace(/ /g, '-'))) score += 6;
      else if (fields.body.raw.includes(phrase)) score += 3;
    }
    results.push({ note, score: round4(score), matches, index });
  });
  return results
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ note, score, matches }) => ({ note, score, matches }));
}
