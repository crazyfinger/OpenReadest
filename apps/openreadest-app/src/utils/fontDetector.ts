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

const INTERNAL_PREFIXES = ['var(', '--'];

export const extractFontsFromCssText = (cssText: string, declaredFonts: Set<string>) => {
  if (!cssText) return;
  // 1. font-family: "...", "...";
  const matches = cssText.matchAll(/font-family\s*:\s*([^;!}]+)/gi);
  for (const m of matches) {
    if (m[1]) {
      m[1].split(',').forEach((f) => {
        const cleaned = f.trim().replace(/^['"]|['"]$/g, '');
        if (
          cleaned &&
          !GENERIC_FONTS.has(cleaned.toLowerCase()) &&
          !INTERNAL_PREFIXES.some((p) => cleaned.toLowerCase().startsWith(p))
        ) {
          declaredFonts.add(cleaned);
        }
      });
    }
  }
};

/**
 * Extract all declared fonts from a bookDoc by reading its manifest CSS stylesheets
 */
export const extractBookDeclaredFonts = async (bookDoc: any): Promise<string[]> => {
  const declaredFonts = new Set<string>();
  if (!bookDoc) return [];

  try {
    const manifest = bookDoc.resources?.manifest || bookDoc.manifest || [];
    for (const item of manifest) {
      const href = item.href || '';
      const mediaType = item.mediaType || '';
      if (mediaType === 'text/css' || href.endsWith('.css')) {
        let cssText = '';
        if (typeof item.loadText === 'function') {
          cssText = await item.loadText();
        } else if (typeof bookDoc.loadText === 'function') {
          cssText = await bookDoc.loadText(href);
        }
        if (cssText && typeof cssText === 'string') {
          extractFontsFromCssText(cssText, declaredFonts);
        }
      }
    }
  } catch (e) {
    console.warn('Failed to extract declared fonts from bookDoc manifest:', e);
  }

  return Array.from(declaredFonts).sort();
};

/**
 * Filter which declared fonts are actually missing on the system / browser
 */
export const filterMissingFonts = (
  declaredFonts: string[],
  existingRules: FontReplacementRule[] = [],
  knownCustomFonts: string[] = [],
  targetDoc?: Document | null,
): string[] => {
  const replacedFonts = new Set(
    existingRules.filter((r) => r.enabled).map((r) => r.originalFont.toLowerCase()),
  );
  const customFontsLower = new Set(knownCustomFonts.map((f) => f.toLowerCase()));
  const missingFonts: string[] = [];
  const doc = targetDoc || (typeof document !== 'undefined' ? document : null);

  declaredFonts.forEach((font) => {
    const lower = font.toLowerCase();
    if (GENERIC_FONTS.has(lower)) return;
    if (INTERNAL_PREFIXES.some((p) => lower.startsWith(p))) return;
    if (replacedFonts.has(lower)) return;
    if (customFontsLower.has(lower)) return;

    if (doc?.fonts && typeof doc.fonts.check === 'function') {
      try {
        const isAvailable = doc.fonts.check(`16px "${font}"`);
        if (!isAvailable) {
          missingFonts.push(font);
        }
      } catch {
        missingFonts.push(font);
      }
    } else {
      missingFonts.push(font);
    }
  });

  return missingFonts;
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
        match[1].split(',').forEach((f) => {
          const cleaned = f.trim().replace(/^['"]|['"]$/g, '');
          if (cleaned) declaredFonts.add(cleaned);
        });
      }
    });
  } catch (e) {
    console.warn('Failed to scan inline font-family:', e);
  }

  // 2. Scan book <style> tags (skip reader-injected stylesheets)
  try {
    doc.querySelectorAll('style').forEach((styleEl) => {
      const text = styleEl.textContent || '';
      if (
        styleEl.id === 'foliate-css' ||
        styleEl.id === 'openreadest-css' ||
        text.includes('--serif:')
      ) {
        return;
      }
      extractFontsFromCssText(text, declaredFonts);
    });
  } catch (e) {
    console.warn('Failed to scan style tags for font-family:', e);
  }

  return filterMissingFonts(
    Array.from(declaredFonts),
    existingRules,
    knownCustomFonts,
    doc,
  );
};
