import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { sanitizeSafeUrl } from '../utils/sanitize';

interface MarkdownTextProps {
  content: string;
}

const CodeBlock: React.FC<{ language?: string; code: string }> = ({ language, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard?.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-[#242c3b] bg-[#0a0c10]">
      <div className="flex items-center justify-between px-3.5 py-2 bg-[#10141c] border-b border-[#1d2432]">
        <span className="font-mono text-[11px] text-[#8A939E]">
          {language || 'código'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#8A939E] hover:text-[#B4FF39] transition-colors"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#B4FF39]" />
              <span className="text-[#B4FF39]">Copiado</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copiar</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-[13px] leading-relaxed font-mono text-[#E8ECEF]">
        <code>{code}</code>
      </pre>
    </div>
  );
};

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex =
    /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|\*[^*\n]+\*)/g;

  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let part = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(text.slice(lastIdx, match.index));
    }

    const token = match[0];
    const key = `${keyPrefix}_${part++}`;

    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-[#F6F8FA]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="font-mono text-[13px] px-1.5 py-0.5 rounded bg-[#1a202c] text-[#B4FF39] border border-[#263042]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      const safeHref = linkMatch ? sanitizeSafeUrl(linkMatch[2]) : '';
      if (linkMatch && safeHref) {
        nodes.push(
          <a
            key={key}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#5cc8ff] underline decoration-[#5cc8ff]/40 underline-offset-2 hover:text-[#98dcff] transition-colors"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic text-[#D8E1EB]">
          {token.slice(1, -1)}
        </em>
      );
    }

    lastIdx = match.index + token.length;
  }

  if (lastIdx < text.length) {
    nodes.push(text.slice(lastIdx));
  }

  return nodes.length > 0 ? nodes : [text];
}

function renderMarkdownBlocks(block: string, blockIdx: number): React.ReactNode {
  const lines = block.split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = headingMatch[2];
      const key = `h_${blockIdx}_${i}`;
      if (level === 1) {
        elements.push(
          <h3 key={key} className="font-display text-lg font-semibold text-[#F4F7FA] mt-3 mb-1.5">
            {renderInline(headingText, key)}
          </h3>
        );
      } else if (level === 2) {
        elements.push(
          <h4 key={key} className="text-[15px] font-semibold text-[#F2F5F8] mt-3 mb-1">
            {renderInline(headingText, key)}
          </h4>
        );
      } else {
        elements.push(
          <h5 key={key} className="text-sm font-semibold text-[#B4FF39] mt-2.5 mb-1">
            {renderInline(headingText, key)}
          </h5>
        );
      }
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      elements.push(<hr key={`hr_${blockIdx}_${i}`} className="my-3 border-[#212836]" />);
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2));
        i++;
      }
      elements.push(
        <blockquote
          key={`bq_${blockIdx}_${i}`}
          className="my-2.5 px-3.5 py-2.5 rounded-xl bg-[#0e1219] border border-[#242d3e] text-[#CBD5E1] text-[14px] leading-relaxed"
        >
          {renderInline(quoteLines.join(' '), `bq_${blockIdx}_${i}`)}
        </blockquote>
      );
      continue;
    }

    // Markdown table
    if (
      trimmed.startsWith('|') &&
      i + 1 < lines.length &&
      /^\|?[\s:-]+\|/.test(lines[i + 1].trim())
    ) {
      const parseRow = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());

      const headers = parseRow(lines[i]);
      i += 2; // skip header & separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]));
        i++;
      }

      elements.push(
        <div
          key={`tbl_${blockIdx}_${i}`}
          className="my-3 overflow-x-auto rounded-xl border border-[#222a38] bg-[#0c0f15]"
        >
          <table className="w-full text-left border-collapse text-[13px] tabular-nums">
            <thead>
              <tr className="border-b border-[#222a38] bg-[#131822]">
                {headers.map((h, hi) => (
                  <th key={hi} className="px-3 py-2 font-semibold text-[#F2F5F8]">
                    {renderInline(h, `th_${blockIdx}_${i}_${hi}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri} className="border-b last:border-b-0 border-[#1b2230]">
                  {r.map((cell, ci) => (
                    <td key={ci} className="px-3 py-2 text-[#DCE3EC]">
                      {renderInline(cell, `td_${blockIdx}_${i}_${ri}_${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i++;
      }
      elements.push(
        <ul key={`ul_${blockIdx}_${i}`} className="my-2 space-y-1.5 pl-5 list-disc marker:text-[#B4FF39]/80">
          {items.map((item, idx) => (
            <li key={idx} className="text-[15px] leading-[1.68] text-[#ECEFF4]">
              {renderInline(item, `uli_${blockIdx}_${i}_${idx}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      elements.push(
        <ol key={`ol_${blockIdx}_${i}`} className="my-2 space-y-1.5 pl-5 list-decimal marker:text-[#5cc8ff] marker:font-mono marker:text-xs">
          {items.map((item, idx) => (
            <li key={idx} className="text-[15px] leading-[1.68] text-[#ECEFF4]">
              {renderInline(item, `oli_${blockIdx}_${i}_${idx}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph (collect consecutive plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,3}\s+|[-*•]\s+|\d+\.\s+|>\s+|---|\*\*\*|\|)/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    if (paraLines.length > 0) {
      elements.push(
        <p key={`p_${blockIdx}_${i}`} className="text-[15px] leading-[1.7] text-[#ECEFF4] my-1.5 first:mt-0 last:mb-0">
          {renderInline(paraLines.join(' '), `p_${blockIdx}_${i}`)}
        </p>
      );
    }
  }

  return elements;
}

export const MarkdownText: React.FC<MarkdownTextProps> = ({ content }) => {
  const parts: Array<{ type: 'text' | 'code'; content: string; language?: string }> = [];
  const codeRegex = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = codeRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', content: content.slice(lastIndex, match.index) });
    }
    parts.push({
      type: 'code',
      language: match[1] || undefined,
      content: match[2].replace(/\n$/, ''),
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < content.length) {
    parts.push({ type: 'text', content: content.slice(lastIndex) });
  }

  return (
    <div className="space-y-1.5 break-words">
      {parts.map((part, idx) =>
        part.type === 'code' ? (
          <CodeBlock key={`cb_${idx}`} language={part.language} code={part.content} />
        ) : (
          <React.Fragment key={`txt_${idx}`}>
            {renderMarkdownBlocks(part.content, idx)}
          </React.Fragment>
        )
      )}
    </div>
  );
};
