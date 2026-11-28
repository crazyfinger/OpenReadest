import { FontReplacementRule } from '@/types/book';

const GENERIC_FONTS = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'inherit',
  'initial',
  'unset',
  'revert',
  'revert-layer',
  'fangsong',
  'kaiti',
  'heiti',
  'xiheiti',
  'songti',
  'arial',
  'helvetica',
  'times',
  'times new roman',
  'georgia',
  'courier',
  'courier new',
]);

const INTERNAL_PREFIXES = ['weread-', 'wechat-', 'openreadest-', 'theme-', 'foliate-', 'var(', '--'];

const extractFonts = (fontDeclaration: string, declaredFonts: Set<string>) => {
  fontDeclaration.split(',').forEach((f) => {
    const cleaned = f.trim().replace(/^['"]|['"]$/g, '');
    if (cleaned) declaredFonts.add(cleaned);
  });
};

/**
 * Scan chapter document for all font-family declarations from the ebook itself
 * and detect which fonts are missing (not available locally on the system/browser).
 */
export const detectMissingFonts = (
  doc: Document,
  existingRules: FontReplacementRule[] = [],
  knownCustomFonts: string[] = [],
): string[] => {
  const declaredFonts = new Set<string>();

  // 1. Scan inline style attributes: style="...font-family: '...';..."
  try {
    doc.querySelectorAll('[style*="font-family"]').forEach((el) => {
      const style = el.getAttribute('style') || '';
      const match = style.match(/font-family\s*:\s*([^;!]+)/i);
      if (match && match[1]) {
        extractFonts(match[1], declaredFonts);
      }
    });
  } catch (e) {
    console.warn('Failed to scan inline font-family:', e);
  }

  // 2. Scan book <style> tags (skip reader-injected stylesheets)
  try {
    doc.querySelectorAll('style').forEach((styleEl) => {
      const text = styleEl.textContent || '';
      // Skip Foliate/OpenReadest reader injected styles
      if (
        styleEl.id === 'foliate-css' ||
        styleEl.id === 'openreadest-css' ||
        text.includes('--serif:') ||
        text.includes('WeRead-')
      ) {
        return;
      }
      const matches = text.matchAll(/font-family\s*:\s*([^;!}]+)/gi);
      for (const m of matches) {
        if (m[1]) {
          extractFonts(m[1], declaredFonts);
        }
      }
    });
  } catch (e) {
    console.warn('Failed to scan style tags for font-family:', e);
  }

  // 3. Scan linked book stylesheets (e.g. stylesheets.css)
  try {
    doc.querySelectorAll('link[rel="stylesheet"]').forEach((linkEl) => {
      const sheet = (linkEl as HTMLLinkElement).sheet;
      if (sheet) {
        try {
          for (const rule of Array.from(sheet.cssRules || [])) {
            if (rule instanceof CSSStyleRule) {
              const ff = rule.style.fontFamily;
              if (ff) extractFonts(ff, declaredFonts);
            } else if (rule instanceof CSSFontFaceRule) {
              const ff = rule.style.fontFamily;
              if (ff) extractFonts(ff, declaredFonts);
            }
          }
        } catch {
          // Cross-origin restriction or unparsed sheet fallback
        }
      }
    });
  } catch (e) {
    console.warn('Failed to scan link stylesheets:', e);
  }

  const replacedFonts = new Set(
    existingRules.filter((r) => r.enabled).map((r) => r.originalFont.toLowerCase()),
  );
  const customFontsLower = new Set(knownCustomFonts.map((f) => f.toLowerCase()));

  const missingFonts: string[] = [];

  declaredFonts.forEach((font) => {
    const lower = font.toLowerCase();
    if (GENERIC_FONTS.has(lower)) return;
    if (INTERNAL_PREFIXES.some((p) => lower.startsWith(p))) return;
    if (replacedFonts.has(lower)) return;
    if (customFontsLower.has(lower)) return;

    // Check availability via standard FontFaceSet API
    if (doc.fonts && typeof doc.fonts.check === 'function') {
      try {
        const isAvailable = doc.fonts.check(`16px "${font}"`);
        if (!isAvailable) {
          missingFonts.push(font);
        }
      } catch {
        // Ignore check syntax errors
      }
    }
  });

  return missingFonts;
};
