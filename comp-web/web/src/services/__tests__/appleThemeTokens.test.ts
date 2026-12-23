import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_APPEARANCE_CONFIG } from '../../hooks/useLocalState';
import { recoverStoredUserState } from '../userStateValidation';

const cssSource = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');

function relativeLuminance(r: number, g: number, b: number): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(rgbA: [number, number, number], rgbB: [number, number, number]): number {
  const l1 = relativeLuminance(...rgbA);
  const l2 = relativeLuminance(...rgbB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function extractRuleBlock(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`(?:^|\\n)\\s*${escaped}\\s*\\{([^}]*)\\}`, 'm'));
  return match ? match[1] : '';
}

function extractBrand600(block: string): [number, number, number] | null {
  const match = block.match(/--brand-600:\s*(\d+)\s+(\d+)\s+(\d+)\s*;/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

describe('Apple HIG design system tokens & anti-AI-slop invariants', () => {
  const WHITE: [number, number, number] = [255, 255, 255];
  const DARK_CARD: [number, number, number] = [28, 28, 30]; // #1C1C1E

  it('uses Apple grouped canvas colors and zero radial/linear gradients on .axolotl-bg', () => {
    const rootBlock = extractRuleBlock(cssSource, ':root');
    const darkBlock = extractRuleBlock(cssSource, '.dark');
    expect(rootBlock).toContain('--theme-canvas-bg: #F2F2F7;');
    expect(darkBlock).toContain('--theme-canvas-bg: #000000;');

    const bgBlock = extractRuleBlock(cssSource, '.axolotl-bg');
    expect(bgBlock).not.toBe('');
    expect(bgBlock).not.toContain('radial-gradient');
    expect(bgBlock).not.toContain('linear-gradient');
  });

  it('keeps content cards solid without backdrop-filter and restricts Vibrancy to .glass-nav', () => {
    const panelBlock = extractRuleBlock(cssSource, '.glass-panel');
    const cardBlock = extractRuleBlock(cssSource, '.glass-card');
    const subBlock = extractRuleBlock(cssSource, '.glass-sub');
    const navBlock = extractRuleBlock(cssSource, '.glass-nav');
    const btnBlock = extractRuleBlock(cssSource, '.glass-btn-primary');

    expect(panelBlock).not.toContain('backdrop-filter');
    expect(cardBlock).not.toContain('backdrop-filter');
    expect(subBlock).not.toContain('backdrop-filter');

    expect(navBlock).toContain('backdrop-filter');
    expect(navBlock).toContain('saturate(');

    expect(btnBlock).not.toContain('gradient');
    expect(btnBlock).not.toContain('brand-btn-shadow');
  });

  it('meets WCAG AA (>= 4.5:1) with white text on --brand-600 across all 4 accent presets in Light & Dark modes', () => {
    const lightSelectors = [
      ':root',
      "[data-theme-preset='glacier']",
      "[data-theme-preset='obsidian']",
      "[data-theme-preset='minimal']",
    ];

    for (const sel of lightSelectors) {
      const rgb = extractBrand600(extractRuleBlock(cssSource, sel));
      expect(rgb, `Missing --brand-600 in ${sel}`).not.toBeNull();
      expect(contrastRatio(rgb!, WHITE), `Light contrast failed for ${sel}`).toBeGreaterThanOrEqual(4.5);
    }

    const darkOverrides: { sel: string; fallbackSel: string }[] = [
      { sel: '.dark', fallbackSel: ':root' },
      { sel: ".dark[data-theme-preset='glacier']", fallbackSel: "[data-theme-preset='glacier']" },
      { sel: ".dark[data-theme-preset='obsidian']", fallbackSel: "[data-theme-preset='obsidian']" },
      { sel: ".dark[data-theme-preset='minimal']", fallbackSel: "[data-theme-preset='minimal']" },
    ];

    for (const { sel, fallbackSel } of darkOverrides) {
      const rgb =
        extractBrand600(extractRuleBlock(cssSource, sel)) ??
        extractBrand600(extractRuleBlock(cssSource, fallbackSel));
      expect(rgb, `Missing dark --brand-600 for ${sel}`).not.toBeNull();
      expect(contrastRatio(rgb!, WHITE), `Dark white-text contrast failed for ${sel}`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(rgb!, DARK_CARD), `Dark button vs #1C1C1E card contrast failed for ${sel}`).toBeGreaterThanOrEqual(2.5);
    }
  });

  it('preserves backward compatibility for legacy persisted appearance settings', () => {
    for (const preset of ['axolotl', 'glacier', 'obsidian', 'minimal'] as const) {
      for (const glass of ['clear', 'frosted', 'solid'] as const) {
        const recovered = recoverStoredUserState(
          'comphub:appearance:v1',
          { preset, glass },
          DEFAULT_APPEARANCE_CONFIG,
        );
        expect(recovered).toEqual({ preset, glass });
      }
    }
  });
});
