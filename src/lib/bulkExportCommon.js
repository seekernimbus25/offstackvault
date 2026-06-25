/** Shared bulk export frontmatter for Substack and Beehiiv. */

export function addBulkExportFrontmatter(markdown, meta) {
  const platform = meta.platform || 'substack';
  const lines = [
    '---',
    `downloader_platform: ${platform}`,
    `downloader_slug: ${meta.slug}`,
    `downloader_post_id: ${meta.post_id ?? meta.slug}`,
    `downloader_body_chars: ${meta.body_html_chars ?? meta.body_chars ?? 0}`,
    `downloader_markdown_chars: ${meta.markdown_total_chars}`,
    `downloader_export_status: ${meta.export_status}`,
    `downloader_short_body_warning: ${meta.short_body_warning}`,
    `downloader_browser_capture: ${meta.browser_capture ?? false}`,
    // Legacy aliases for folder-resume tooling
    `substackdownloader_slug: ${meta.slug}`,
    `substackdownloader_export_status: ${meta.export_status}`,
    `substackdownloader_browser_capture: ${meta.browser_capture ?? false}`,
    '---',
    '',
  ];
  if (meta.api_word_count != null) {
    lines.splice(
      lines.length - 3,
      0,
      `downloader_api_word_count: ${meta.api_word_count}`,
      `downloader_exported_body_word_count: ${meta.exported_body_word_count}`,
      `downloader_word_count_discrepancy: ${meta.word_count_discrepancy}`,
      `downloader_word_count_ratio: ${meta.word_count_ratio ?? 'null'}`
    );
  }
  return `${lines.join('\n')}${markdown}`;
}

export const BULK_MANIFEST_FILENAME = 'downloader-export-manifest.json';
export const LEGACY_MANIFEST_FILENAME = 'substackdownloader-export-manifest.json';

/** Slugify a title for use in download filenames. */
export function slugifyForFilename(text) {
  return String(text || 'article')
    .replace(/[^a-z0-9]+/gi, '-')
    .toLowerCase()
    .replace(/^-|-$/g, '');
}

/**
 * Match bulk export naming: YYYY-MM-DD-slug.ext when date and slug are known,
 * otherwise fall back to a slugified title.
 */
export function buildArticleDownloadFilename({ title, date, slug, format = 'md' }) {
  const ext = format === 'md' ? 'md' : format;
  const d = String(date || '').slice(0, 10);
  const cleanSlug = slug ? String(slug).trim() : '';
  if (d && cleanSlug) return `${d}-${cleanSlug}.${ext}`;
  const base = slugifyForFilename(title) || cleanSlug || 'article';
  return `${base}.${ext}`;
}
