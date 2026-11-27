import type { Transformer } from './types';

export const footnoteTransformer: Transformer = {
  name: 'footnote',

  transform: async (ctx) => {
    let result = ctx.content;
    // Add epubtype-footnote class to aside/section/div/ol/ul that contain chapter-end footnotes
    result = result.replace(
      /<(aside|section|div|ol|ul)\b([^>]*\b(?:epub:type|role|class)\s*=\s*["'][^"']*(?:footnote|endnote|rearnote)[^"']*["'][^>]*)>/gi,
      (match, tag, attrs) => {
        if (/class\s*=\s*["']/i.test(attrs)) {
          if (/epubtype-footnote/i.test(attrs)) return match;
          return `<${tag} ${attrs.replace(/class\s*=\s*["']/i, 'class="epubtype-footnote ')}>`;
        }
        return `<${tag} class="epubtype-footnote" ${attrs}>`;
      },
    );
    return result;
  },
};
