const MAX_CHARS = 12_000;
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ' };

const decode = (s: string) =>
  s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|nbsp));/gi, (m, dec, hex, name) => {
    if (name) return NAMED[name.toLowerCase()];
    const cp = dec ? Number(dec) : parseInt(hex, 16);
    return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ' ';
  });

// shortcut: regex-based, not a real HTML parser; fine for feeding an LLM, upgrade if mangled pages matter.
export const extractText = (html: string): string => {
  let s = html.replace(/<!--[\s\S]*?-->/g, ' ');
  for (const tag of ['script', 'style', 'noscript', 'svg', 'head'])
    s = s.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?</${tag}\\s*>`, 'gi'), ' ');
  for (const tag of ['main', 'article']) {
    const m = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}\\s*>`, 'i').exec(s);
    if (m) { s = m[1]; break; }
  }
  return decode(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, MAX_CHARS);
};
