export function narration(page, level) {
  return page.blocks.map(block => block.versions[level].sentences.map(s => s.text).join(' ')).join('\n\n');
}
