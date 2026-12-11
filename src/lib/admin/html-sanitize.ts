const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'h1',
  'h2',
  'h3',
  'h4',
  'ul',
  'ol',
  'li',
  'blockquote',
  'code',
  'pre',
  'a',
  'hr',
]);

const STRIP_CONTENT_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'form',
  'input',
  'textarea',
  'button',
  'select',
  'base',
  'link',
  'meta',
  'template',
  'noscript',
  'frame',
  'frameset',
  'applet',
]);

export function escapeHtml(val: string): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isSafeRedirectTarget(raw: string): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return !/[\r\n\0]/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function sanitizeSafeHref(raw: string): string | null {
  const trimmed = raw.trim().replace(/[\r\n\0]/g, '');
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'http:' ||
      parsed.protocol === 'https:' ||
      parsed.protocol === 'mailto:' ||
      parsed.protocol === 'tel:'
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

const SAFE_DATA_IMAGE_RE =
  /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

export function sanitizeImageUrl(
  raw: string,
  options?: { allowDataImage?: boolean }
): string | null {
  const trimmed = String(raw || '').trim().replace(/[\r\n\0]/g, '');
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  if (options?.allowDataImage && SAFE_DATA_IMAGE_RE.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Pure TypeScript allowlist sanitizer safe for both Node.js server mutations and React UI rendering.
 * Neutralizes dangerous tags, slash/nested tag obfuscation, inline event handlers, style expressions, and unsafe URI schemes.
 */
export function sanitizeRichHtml(input: string): string {
  if (!input || typeof input !== 'string') return '';

  let cleaned = input.replace(/\0/g, '').replace(/<!--[\s\S]*?-->/g, '');

  // Iteratively strip dangerous element blocks to defeat nested tricks like <scr<script>ipt> or <svg/onload=...>
  for (let pass = 0; pass < 3; pass++) {
    const before = cleaned;
    for (const tag of STRIP_CONTENT_TAGS) {
      const re = new RegExp(`<${tag}(?:[\\s/>][^>]*)?>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi');
      cleaned = cleaned.replace(re, '');
      const selfRe = new RegExp(`<\\/?${tag}(?:[\\s/>][^>]*)?>`, 'gi');
      cleaned = cleaned.replace(selfRe, '');
    }
    if (cleaned === before) break;
  }

  // Filter every remaining tag against ALLOWED_TAGS (supporting both whitespace and `/` attribute delimiters)
  cleaned = cleaned.replace(/<\/?([a-zA-Z0-9:-]+)(?:([\s/][^>]*))?>/g, (full, rawTag: string, rawAttrs = '') => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) {
      return '';
    }
    const isClosing = full.startsWith('</');
    if (isClosing) {
      return `</${tag}>`;
    }
    if (tag === 'br' || tag === 'hr') {
      return `<${tag} />`;
    }
    if (tag === 'a') {
      const hrefMatch =
        rawAttrs.match(/href\s*=\s*"([^"]*)"/i) ||
        rawAttrs.match(/href\s*=\s*'([^']*)'/i) ||
        rawAttrs.match(/href\s*=\s*([^\s/>]+)/i);
      const safeHref = hrefMatch ? sanitizeSafeHref(hrefMatch[1]) : null;
      if (!safeHref) {
        return '<a rel="noopener noreferrer">';
      }
      return `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer">`;
    }
    return `<${tag}>`;
  });

  // Neutralize any remaining unclosed or malformed `<` sequences that could re-open a tag
  cleaned = cleaned.replace(
    /<(?!(?:\/?(?:p|br|strong|b|em|i|u|s|h1|h2|h3|h4|ul|ol|li|blockquote|code|pre|a|hr)(?:\s|>|\/?>)))/gi,
    '&lt;'
  );

  return cleaned.trim();
}

export function sanitizePlainText(input: string): string {
  return String(input || '')
    .replace(/\0/g, '')
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
