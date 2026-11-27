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
]);

/**
 * Scan chapter document for all font-family declarations and detect which fonts
 * are missing (not available locally on the system/browser).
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

  // 2. Scan <style> tags
  try {
    doc.querySelectorAll('style').forEach((styleEl) => {
      const text = styleEl.textContent || '';
      const matches = text.matchAll(/font-family\s*:\s*([^;!}]+)/gi);
      for (const m of matches) {
        if (m[1]) {
          m[1].split(',').forEach((f) => {
            const cleaned = f.trim().replace(/^['"]|['"]$/g, '');
            if (cleaned) declaredFonts.add(cleaned);
          });
        }
      }
    });
  } catch (e) {
    console.warn('Failed to scan style tags for font-family:', e);
  }

  const replacedFonts = new Set(
    existingRules.filter((r) => r.enabled).map((r) => r.originalFont.toLowerCase()),
  );
  const customFontsLower = new Set(knownCustomFonts.map((f) => f.toLowerCase()));

  const missingFonts: string[] = [];

  declaredFonts.forEach((font) => {
    const lower = font.toLowerCase();
    if (GENERIC_FONTS.has(lower) || lower.startsWith('var(') || lower.startsWith('--')) return;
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
