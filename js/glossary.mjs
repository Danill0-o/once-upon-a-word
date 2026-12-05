/**
 * Resolve UTF-16 character offsets for a glossary entry within a sentence.
 * Returns null if the entry cannot be resolved cleanly.
 */
export function resolveAnchor(text, entry) {
  if (typeof text !== 'string' || !entry || typeof entry.surface !== 'string' || !entry.surface.length) {
    return null;
  }
  const { surface, occurrence, start, end } = entry;
  let offset = start;
  if (occurrence !== undefined) {
    if (!Number.isSafeInteger(occurrence) || occurrence < 1) return null;
    let cursor = 0;
    for (let i = 0; i < occurrence; i++) {
      offset = text.indexOf(surface, cursor);
      if (offset < 0) return null;
      cursor = offset + surface.length;
    }
    const limit = offset + surface.length;
    if ((start !== undefined || end !== undefined) && (start !== offset || end !== limit)) {
      return null;
    }
    return { start: offset, end: limit };
  }
  if (!Number.isSafeInteger(offset) || offset < 0) return null;
  const limit = offset + surface.length;
  if (end !== undefined && end !== limit) return null;
  if (text.slice(offset, limit) !== surface) return null;
  return { start: offset, end: limit };
}

/**
 * Resolve all glossary entries belonging to a single sentence, ordered by
 * longest span first (multi-word expressions prioritized), then start offset.
 */
export function resolveSentenceGlossary(sentence, glossaryEntries = []) {
  if (!sentence || !Array.isArray(glossaryEntries)) return [];
  const resolved = [];
  for (const entry of glossaryEntries) {
    if (entry.sentenceId !== sentence.id) continue;
    const range = resolveAnchor(sentence.text, entry);
    if (!range) continue;
    resolved.push({ ...entry, start: range.start, end: range.end });
  }
  resolved.sort((a, b) => (b.end - b.start) - (a.end - a.start) || a.start - b.start);
  return resolved;
}

/**
 * Split sentence text into contiguous verbatim slices covering all emphasis
 * and glossary boundaries without injecting or altering characters.
 */
export function segmentSentence(text, emphasis = [], resolvedGlossary = []) {
  if (typeof text !== 'string' || !text.length) return [];
  const points = new Set([0, text.length]);
  for (const range of emphasis) {
    if (range && Number.isSafeInteger(range.start) && Number.isSafeInteger(range.end)
        && range.start >= 0 && range.end > range.start && range.end <= text.length) {
      points.add(range.start);
      points.add(range.end);
    }
  }
  for (const entry of resolvedGlossary) {
    if (entry && Number.isSafeInteger(entry.start) && Number.isSafeInteger(entry.end)
        && entry.start >= 0 && entry.end > entry.start && entry.end <= text.length) {
      points.add(entry.start);
      points.add(entry.end);
    }
  }
  const boundaries = Array.from(points).sort((a, b) => a - b);
  const slices = [];
  for (let i = 0; i < boundaries.length - 1; i++) {
    const start = boundaries[i];
    const end = boundaries[i + 1];
    if (start >= end) continue;
    const italic = emphasis.some(r => start >= r.start && end <= r.end);
    const glossaryIndexes = [];
    for (let g = 0; g < resolvedGlossary.length; g++) {
      const entry = resolvedGlossary[g];
      if (start >= entry.start && end <= entry.end) {
        glossaryIndexes.push(g);
      }
    }
    slices.push({
      start,
      end,
      text: text.slice(start, end),
      italic,
      glossaryIndexes
    });
  }
  return slices;
}

/**
 * Find all resolved glossary entries covering a UTF-16 offset, longest span first.
 */
export function findGlossaryAtOffset(resolvedGlossary, offset) {
  if (!Array.isArray(resolvedGlossary) || !Number.isSafeInteger(offset)) return [];
  return resolvedGlossary
    .filter(entry => offset >= entry.start && offset < entry.end)
    .sort((a, b) => (b.end - b.start) - (a.end - a.start) || a.start - b.start);
}

function trimRange(text, start, end) {
  let s = Math.max(0, start);
  let e = Math.min(text.length, end);
  while (s < e && /\s/u.test(text[s])) s++;
  while (e > s && /\s/u.test(text[e - 1])) e--;
  return { start: s, end: e };
}

/**
 * Look up contextual glossary, block glossary, book terminology, or sentence
 * translations for a user tap or text selection inside a page.
 */
export function lookupSelection({ page, level, selection, terminology = [] }) {
  if (!page || !Array.isArray(page.blocks) || !selection || !Array.isArray(selection.hits)) {
    return null;
  }
  const blockMap = new Map(page.blocks.map(block => [block.id, block]));
  const hits = [];
  for (const hit of selection.hits) {
    const block = blockMap.get(hit.blockId);
    const version = block?.versions?.[level];
    const sentence = version?.sentences?.find(s => s.id === hit.sentenceId);
    if (!block || !version || !sentence) continue;
    hits.push({
      block,
      version,
      sentence,
      start: hit.start,
      end: hit.end
    });
  }
  if (!hits.length) return null;

  const surface = (selection.text ?? '').trim()
    || hits.map(h => h.sentence.text.slice(h.start, h.end)).join(' ').trim();

  if (hits.length === 1) {
    const { block, version, sentence, start, end } = hits[0];
    const resolved = resolveSentenceGlossary(sentence, version.glossary);
    let matches = [];
    let matchedSurface = surface;

    if (start === end) {
      matches = findGlossaryAtOffset(resolved, start);
      if (matches.length) matchedSurface = matches[0].surface;
    } else {
      const trimmed = trimRange(sentence.text, start, end);
      matches = resolved.filter(e => e.start === trimmed.start && e.end === trimmed.end);
      if (matches.length) matchedSurface = sentence.text.slice(trimmed.start, trimmed.end);
    }

    if (matches.length) {
      return {
        kind: 'glossary',
        label: 'Significado neste contexto',
        surface: matchedSurface,
        matches,
        sentence
      };
    }

    const query = surface.toLowerCase();
    if (query) {
      const blockMatches = [];
      const seen = new Set();
      for (const entry of version.glossary) {
        if (entry.surface.trim().toLowerCase() === query) {
          const key = entry.surface.toLowerCase() + '::' + entry.pt.toLowerCase();
          if (!seen.has(key)) {
            seen.add(key);
            blockMatches.push(entry);
          }
        }
      }
      if (blockMatches.length) {
        return {
          kind: 'block-glossary',
          label: 'Glossário do bloco (outra ocorrência)',
          surface,
          matches: blockMatches,
          sentence
        };
      }

      const termMatches = (Array.isArray(terminology) ? terminology : [])
        .filter(term => typeof term.en === 'string' && term.en.trim().toLowerCase() === query);
      if (termMatches.length) {
        return {
          kind: 'terminology',
          label: 'Terminologia da obra (sentido geral)',
          surface,
          matches: termMatches,
          sentence
        };
      }
    }
  }

  const sentences = [];
  const seenSentences = new Set();
  for (const hit of hits) {
    const key = hit.block.id + ':' + hit.sentence.id;
    if (!seenSentences.has(key)) {
      seenSentences.add(key);
      sentences.push(hit.sentence);
    }
  }

  const allFullSentences = hits.every(hit => {
    const selected = hit.sentence.text.slice(hit.start, hit.end).trim();
    return selected.length > 0 && selected === hit.sentence.text.trim();
  });

  if (allFullSentences) {
    return {
      kind: 'sentences',
      label: sentences.length > 1 ? 'Tradução das frases' : 'Tradução da frase',
      surface,
      sentences
    };
  }

  return {
    kind: 'partial',
    label: sentences.length > 1
      ? 'Tradução das frases que contêm o trecho'
      : 'Tradução da frase completa',
    notice: 'Tradução específica ainda não preparada.',
    surface,
    sentences
  };
}

/**
 * Collect unique contextual glossary entries for a page at the given level,
 * preserving order of first appearance.
 */
export function pageGlossaryTerms(page, level) {
  if (!page || !Array.isArray(page.blocks)) return [];
  const items = [];
  const seen = new Set();
  for (const block of page.blocks) {
    const version = block.versions?.[level];
    if (!version) continue;
    const sentenceMap = new Map(version.sentences.map(s => [s.id, s]));
    for (const sentence of version.sentences) {
      const resolved = resolveSentenceGlossary(sentence, version.glossary);
      for (const entry of resolved) {
        const key = entry.surface.toLowerCase() + '::' + entry.pt.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        items.push({
          blockId: block.id,
          sentenceId: sentence.id,
          entry,
          sentence: sentenceMap.get(entry.sentenceId)
        });
      }
    }
  }
  return items;
}
