import { describe, expect, it } from 'vitest';
import { extractText } from './extract-text';

describe('extractText', () => {
  it('drops scripts, styles, noscript, svg, head and comments', () => {
    const html = `<html><head><title>T</title></head><body><!-- hidden --><script>var x=1</script>
      <style>p{}</style><noscript>nojs</noscript><svg><text>vec</text></svg><p>Hello</p></body></html>`;
    expect(extractText(html)).toBe('Hello');
  });
  it('prefers main, then article', () => {
    expect(extractText('<nav>menu</nav><main>Core <b>text</b></main><footer>f</footer>')).toBe('Core text');
    expect(extractText('<p>a</p><article>Story</article>')).toBe('Story');
  });
  it('decodes entities and collapses whitespace', () => {
    expect(extractText('<p>A &amp; B &lt;c&gt; &quot;d&quot; it&#39;s&nbsp;&#233; &#x41;</p>\n\n  <p>x</p>')).toBe('A & B <c> "d" it\'s é A x');
  });
  it('does not double-decode', () => {
    expect(extractText('<p>&amp;lt;</p>')).toBe('&lt;');
  });
  it('caps at 12000 chars', () => {
    expect(extractText(`<p>${'a'.repeat(20000)}</p>`)).toHaveLength(12000);
  });
});
