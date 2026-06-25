import { tiptapToMarkdown, tiptapWordCount, titleFromTiptapState } from './beehiivTiptap.js';

describe('beehiivTiptap', () => {
  it('titleFromTiptapState prefers h1 then first heading', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Section' }],
        },
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'Main Title' }],
        },
      ],
    };
    expect(titleFromTiptapState(doc)).toBe('Main Title');
  });

  it('converts imageBlock nodes with src', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'imageBlock',
          attrs: {
            src: 'https://beehiiv-images-production.s3.amazonaws.com/example.png',
            alt: 'Chart',
          },
          content: [{ type: 'figcaption', content: [{ type: 'text', text: 'Source: ACME' }] }],
        },
      ],
    };
    const md = tiptapToMarkdown(doc);
    expect(md).toContain('![Chart](https://beehiiv-images-production.s3.amazonaws.com/example.png)');
    expect(md).toContain('*Source: ACME*');
  });

  it('converts paragraph and heading', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Hello' }],
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'World' }],
        },
      ],
    };
    const md = tiptapToMarkdown(doc);
    expect(md).toContain('## Hello');
    expect(md).toContain('World');
    expect(tiptapWordCount(doc)).toBeGreaterThanOrEqual(2);
  });
});
