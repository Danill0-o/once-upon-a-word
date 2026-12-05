import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

function parseThemes(css) {
  const blocks = [
    ['light', css.match(/:root\s*\{([^}]*)\}/)],
    ['sepia', css.match(/\[data-theme="sepia"\]\s*\{([^}]*)\}/)],
    ['dark', css.match(/\[data-theme="dark"\]\s*\{([^}]*)\}/)]
  ];
  const themes = {};
  for (const [name, match] of blocks) {
    assert.ok(match, `bloco CSS do tema ${name} encontrado`);
    const vars = {};
    for (const [, key, hex] of match[1].matchAll(/(--[a-z-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) {
      vars[key] = hex.toLowerCase();
    }
    themes[name] = vars;
  }
  return themes;
}

function srgbChannel(hexPair) {
  const c = Number.parseInt(hexPair, 16) / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex) {
  const r = srgbChannel(hex.slice(1, 3));
  const g = srgbChannel(hex.slice(3, 5));
  const b = srgbChannel(hex.slice(5, 7));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg, bg) {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

test('todos os pares de texto e controles nos 3 temas atendem contraste WCAG AA/AAA', async () => {
  const css = await readFile(new URL('../css/base.css', import.meta.url), 'utf8');
  const themes = parseThemes(css);

  for (const [name, vars] of Object.entries(themes)) {
    const check = (fgKey, bgKey, minRatio) => {
      const fg = vars[fgKey];
      const bg = vars[bgKey];
      assert.ok(fg && bg, `${name}: variáveis ${fgKey} e ${bgKey} definidas`);
      const ratio = contrastRatio(fg, bg);
      assert.ok(
        ratio >= minRatio,
        `${name}: ${fgKey} (${fg}) sobre ${bgKey} (${bg}) teve contraste ${ratio.toFixed(2)}:1 (esperado >= ${minRatio}:1)`
      );
    };

    // Texto principal de leitura: WCAG AAA (>= 7.0:1)
    check('--text', '--bg', 7.0);
    check('--text', '--surface', 7.0);
    check('--text', '--surface-soft', 7.0);
    check('--text', '--cue-bg', 7.0);

    // Texto secundário, traduções e rótulos dourados: WCAG AA (>= 4.5:1)
    check('--text-muted', '--bg', 4.5);
    check('--text-muted', '--surface', 4.5);
    check('--text-muted', '--surface-soft', 4.5);
    check('--gold-text', '--bg', 4.5);
    check('--gold-text', '--surface', 4.5);
    check('--gold-text', '--surface-soft', 4.5);

    // Acento e botões primários: WCAG AA (>= 4.5:1)
    check('--accent', '--bg', 4.5);
    check('--accent', '--surface', 4.5);
    check('--accent-contrast', '--accent', 4.5);

    // Barra superior e player fixo escuro: WCAG AA (>= 4.5:1)
    check('--chrome-text', '--chrome-bg', 4.5);
    check('--chrome-muted', '--chrome-bg', 4.5);
    check('--chrome-gold', '--chrome-bg', 4.5);
    check('--chrome-bg', '--chrome-gold', 4.5);
  }
});
