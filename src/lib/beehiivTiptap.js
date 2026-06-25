/**
 * Convert Beehiiv TipTap JSON (post_tiptap_state) to Markdown.
 */

function escapeMd(text) {
  return String(text || '').replace(/\*/g, '\\*');
}

function applyMarks(text, marks) {
  if (!marks?.length) return text;
  let out = text;
  for (const mark of marks) {
    if (mark.type === 'bold') out = `**${out}**`;
    else if (mark.type === 'italic') out = `*${out}*`;
    else if (mark.type === 'code') out = `\`${out}\``;
    else if (mark.type === 'link' && mark.attrs?.href) {
      out = `[${out}](${mark.attrs.href})`;
    }
  }
  return out;
}

function renderInline(node) {
  if (!node) return '';
  if (node.type === 'text') return applyMarks(escapeMd(node.text), node.marks);
  if (node.type === 'hardBreak') return '\n';
  if (Array.isArray(node.content)) return node.content.map(renderInline).join('');
  return '';
}

function renderImageMarkdown(node) {
  const attrs = node.attrs || {};
  const src = String(attrs.src || '').trim();
  if (!src) return '';
  const alt = String(attrs.alt || attrs.title || '').trim() || 'Image';
  const lines = [`![${alt}](${src})`];
  for (const child of node.content || []) {
    if (child.type !== 'figcaption') continue;
    const caption = renderInline(child).trim();
    if (caption) lines.push(`*${caption}*`);
  }
  return lines.join('\n');
}

function renderBlock(node, depth = 0) {
  if (!node || typeof node !== 'object') return '';

  switch (node.type) {
    case 'doc':
    case 'section':
      return (node.content || []).map((c) => renderBlock(c, depth)).filter(Boolean).join('\n\n');
    case 'paragraph':
      return renderInline(node).trim() || '';
    case 'heading': {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level) || 2));
      const text = renderInline(node).trim();
      return text ? `${'#'.repeat(level)} ${text}` : '';
    }
    case 'bulletList':
      return (node.content || [])
        .map((li) => renderListItem(li, depth, 'bullet'))
        .filter(Boolean)
        .join('\n');
    case 'orderedList':
      return (node.content || [])
        .map((li, i) => renderListItem(li, depth, 'ordered', i + 1))
        .filter(Boolean)
        .join('\n');
    case 'blockquote':
      return (node.content || [])
        .map((c) => renderBlock(c, depth))
        .filter(Boolean)
        .map((line) => `> ${line.replace(/\n/g, '\n> ')}`)
        .join('\n');
    case 'codeBlock': {
      const lang = node.attrs?.language || '';
      const text = (node.content || []).map((c) => c.text || '').join('');
      return `\`\`\`${lang}\n${text}\n\`\`\``;
    }
    case 'horizontalRule':
      return '---';
    case 'imageBlock':
    case 'image':
      return renderImageMarkdown(node);
    case 'figcaption':
      return renderInline(node).trim();
    case 'emoji': {
      const emoji = node.attrs?.emoji || node.attrs?.name || '';
      return emoji ? String(emoji) : renderInline(node).trim();
    }
    default:
      if (Array.isArray(node.content)) {
        return node.content.map((c) => renderBlock(c, depth)).filter(Boolean).join('\n\n');
      }
      return '';
  }
}

function renderListItem(li, depth, kind, index = 1) {
  const indent = '  '.repeat(depth);
  const prefix = kind === 'ordered' ? `${index}.` : '-';
  const parts = (li.content || []).map((c) => {
    if (c.type === 'paragraph') return renderInline(c).trim();
    if (c.type === 'bulletList' || c.type === 'orderedList') {
      return '\n' + renderBlock(c, depth + 1);
    }
    return renderBlock(c, depth);
  });
  const body = parts.filter(Boolean).join('\n');
  if (!body) return '';
  const nested = body.includes('\n');
  return nested ? `${indent}${prefix} ${body}` : `${indent}${prefix} ${body}`;
}

export function titleFromTiptapState(tiptapState) {
  if (!tiptapState) return null;
  const headings = [];
  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'heading') {
      const text = (node.content || []).map((c) => c.text || '').join('').trim();
      if (text) headings.push({ level: Number(node.attrs?.level) || 2, text });
    }
    (node.content || []).forEach(walk);
  }
  walk(tiptapState);
  const h1 = headings.find((h) => h.level === 1);
  if (h1) return h1.text;
  return headings[0]?.text || null;
}

/**
 * @param {object} tiptapState
 * @returns {string}
 */
export function tiptapToMarkdown(tiptapState) {
  if (!tiptapState) return '';
  return renderBlock(tiptapState).replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * @param {object} tiptapState
 * @returns {number}
 */
export function tiptapWordCount(tiptapState) {
  const md = tiptapToMarkdown(tiptapState);
  return md.split(/\s+/).filter(Boolean).length;
}
