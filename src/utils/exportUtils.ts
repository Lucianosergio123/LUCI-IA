import { escapeCsvCell, sanitizeWordDocumentHtml } from './sanitize';

function sanitizeFilenameBase(raw: string, fallback = 'luci-documento'): string {
  const cleaned = String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Extracts Markdown GFM tables into RFC-4180 CSV (semicolon separated for PT/Excel compatibility).
 */
export function extractMarkdownTablesCsv(markdown: string): string | null {
  const lines = String(markdown || '').split('\n');
  const tables: string[][][] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    const next = i + 1 < lines.length ? lines[i + 1].trim() : '';
    const isTableHeader = line.includes('|');
    const isSeparator = /^\|?[\s:|-]+\|[\s:|-]*$/.test(next) && next.includes('---');

    if (isTableHeader && isSeparator) {
      const parseRow = (rowLine: string) =>
        rowLine
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => cell.trim());

      const rows: string[][] = [parseRow(line)];
      i += 2;
      while (i < lines.length && lines[i].trim().includes('|')) {
        const rowText = lines[i].trim();
        if (!rowText) break;
        rows.push(parseRow(rowText));
        i++;
      }
      if (rows.length >= 2) {
        tables.push(rows);
      }
    } else {
      i++;
    }
  }

  if (tables.length === 0) return null;

  const csvSections = tables.map((rows) =>
    rows
      .map((row) =>
        row
          .map((cell) => {
            const clean = cell.replace(/\*\*(.*?)\*\*/g, '$1').replace(/`([^`]*)`/g, '$1');
            return escapeCsvCell(clean);
          })
          .join(';')
      )
      .join('\r\n')
  );

  return '\uFEFF' + csvSections.join('\r\n\r\n');
}

export function hasMarkdownTable(markdown: string): boolean {
  return extractMarkdownTablesCsv(markdown) !== null;
}

export function exportMarkdownDocument(markdown: string, titleHint = 'resposta-luci') {
  const base = sanitizeFilenameBase(titleHint);
  const stamp = new Date().toISOString().slice(0, 10);
  downloadTextFile(`${base}-${stamp}.md`, markdown, 'text/markdown;charset=utf-8');
}

export function exportCsvFromMarkdown(markdown: string, titleHint = 'tabela-luci'): boolean {
  const csv = extractMarkdownTablesCsv(markdown);
  if (!csv) return false;
  const base = sanitizeFilenameBase(titleHint);
  const stamp = new Date().toISOString().slice(0, 10);
  downloadTextFile(`${base}-${stamp}.csv`, csv, 'text/csv;charset=utf-8');
  return true;
}

function markdownToSimpleHtml(markdown: string): string {
  const lines = String(markdown || '').split('\n');
  const htmlParts: string[] = [];
  let inCode = false;
  let codeLines: string[] = [];
  let inList = false;

  const flushList = () => {
    if (inList) {
      htmlParts.push('</ul>');
      inList = false;
    }
  };

  const formatInline = (txt: string) =>
    escapeHtml(txt)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (trimmed.startsWith('```')) {
      flushList();
      if (!inCode) {
        inCode = true;
        codeLines = [];
      } else {
        htmlParts.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
        inCode = false;
      }
      continue;
    }

    if (inCode) {
      codeLines.push(raw);
      continue;
    }

    if (!trimmed) {
      flushList();
      continue;
    }

    if (trimmed.startsWith('### ')) {
      flushList();
      htmlParts.push(`<h3>${formatInline(trimmed.slice(4))}</h3>`);
    } else if (trimmed.startsWith('## ')) {
      flushList();
      htmlParts.push(`<h2>${formatInline(trimmed.slice(3))}</h2>`);
    } else if (trimmed.startsWith('# ')) {
      flushList();
      htmlParts.push(`<h1>${formatInline(trimmed.slice(2))}</h1>`);
    } else if (/^[-*•]\s+/.test(trimmed)) {
      if (!inList) {
        htmlParts.push('<ul>');
        inList = true;
      }
      htmlParts.push(`<li>${formatInline(trimmed.replace(/^[-*•]\s+/, ''))}</li>`);
    } else {
      flushList();
      htmlParts.push(`<p>${formatInline(trimmed)}</p>`);
    }
  }

  flushList();
  if (inCode && codeLines.length > 0) {
    htmlParts.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
  }

  return htmlParts.join('\n');
}

export function exportWordDocument(markdown: string, titleHint = 'documento-luci') {
  const base = sanitizeFilenameBase(titleHint);
  const stamp = new Date().toISOString().slice(0, 10);
  const bodyHtml = sanitizeWordDocumentHtml(markdownToSimpleHtml(markdown));
  const docHtml = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="pt">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(titleHint)}</title>
<style>
  body { font-family: Calibri, Arial, sans-serif; color: #1a202c; line-height: 1.6; max-width: 780px; margin: 24px auto; }
  h1, h2, h3 { color: #0f172a; margin-top: 18px; margin-bottom: 8px; }
  p { margin: 8px 0; }
  ul { margin: 8px 0 8px 20px; }
  li { margin: 4px 0; }
  code { font-family: Consolas, monospace; background: #f1f5f9; padding: 1px 4px; border-radius: 3px; font-size: 0.92em; }
  pre { background: #f8fafc; border: 1px solid #cbd5e1; padding: 12px; border-radius: 6px; white-space: pre-wrap; font-family: Consolas, monospace; font-size: 0.9em; }
  .meta { color: #64748b; font-size: 11px; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px; margin-bottom: 16px; }
</style>
</head>
<body>
  <div class="meta">Luci IA · Exportado em ${new Date().toLocaleString('pt-PT')}</div>
  ${bodyHtml}
</body>
</html>`;

  downloadTextFile(`${base}-${stamp}.doc`, docHtml, 'application/msword;charset=utf-8');
}

export function exportHomeLogsCsv(
  logs: Array<{
    createdAt: string;
    deviceName: string;
    action: string;
    actor: string;
    status: string;
    detail?: string;
  }>
) {
  const header = ['Data/Hora', 'Dispositivo', 'Ação', 'Origem', 'Estado', 'Detalhe'];
  const rows = logs.map((l) => [
    new Date(l.createdAt).toLocaleString('pt-PT'),
    l.deviceName,
    l.action,
    l.actor === 'luci' ? 'Luci IA' : 'Proprietário',
    l.status === 'success' ? 'Executado' : l.status === 'blocked' ? 'Bloqueado' : 'Erro',
    l.detail || '',
  ]);
  const csvBody = [header, ...rows]
    .map((r) => r.map((cell) => escapeCsvCell(cell)).join(';'))
    .join('\r\n');
  const stamp = new Date().toISOString().slice(0, 10);
  downloadTextFile(`luci-casa-auditoria-${stamp}.csv`, '\uFEFF' + csvBody, 'text/csv;charset=utf-8');
}

