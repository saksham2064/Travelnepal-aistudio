import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface MessageContentProps {
  content: string;
}

type Block =
  | { type: 'code'; language: string; code: string }
  | { type: 'text'; text: string };

function splitCodeBlocks(input: string): Block[] {
  const blocks: Block[] = [];
  const regex = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      blocks.push({ type: 'text', text: input.slice(lastIndex, match.index) });
    }
    blocks.push({
      type: 'code',
      language: match[1] || 'text',
      code: match[2].replace(/\n$/, ''),
    });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    // Handle an unclosed fenced code block while streaming
    const remainder = input.slice(lastIndex);
    const openFence = remainder.match(/```([a-zA-Z0-9_-]*)\n?([\s\S]*)$/);
    if (openFence && openFence.index !== undefined) {
      if (openFence.index > 0) {
        blocks.push({ type: 'text', text: remainder.slice(0, openFence.index) });
      }
      blocks.push({
        type: 'code',
        language: openFence[1] || 'text',
        code: openFence[2],
      });
    } else {
      blocks.push({ type: 'text', text: remainder });
    }
  }

  return blocks;
}

function renderInline(line: string, keyPrefix: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(line)) !== null) {
    if (match.index > last) {
      tokens.push(line.slice(last, match.index));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={`${keyPrefix}-c-${idx++}`}
          className="font-mono text-[0.87em] px-1.5 py-0.5 rounded bg-stone-100 text-stone-900 border border-stone-200/80"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={`${keyPrefix}-b-${idx++}`} className="font-semibold text-stone-900">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={`${keyPrefix}-i-${idx++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    last = pattern.lastIndex;
  }

  if (last < line.length) {
    tokens.push(line.slice(last));
  }

  return tokens;
}

const CodeBlock: React.FC<{ language: string; code: string }> = ({ language, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="my-3 rounded-lg border border-stone-200 bg-stone-950 text-stone-100 overflow-hidden">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-stone-800 bg-stone-900/90 text-xs text-stone-400">
        <span className="font-mono">{language}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 text-stone-300 hover:text-white transition-colors"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-[13px] leading-relaxed font-mono">
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const MessageContent: React.FC<MessageContentProps> = ({ content }) => {
  const blocks = splitCodeBlocks(content);

  return (
    <div className="space-y-2.5 text-[15px] leading-[1.68] text-stone-800">
      {blocks.map((block, bIdx) => {
        if (block.type === 'code') {
          return <CodeBlock key={`code-${bIdx}`} language={block.language} code={block.code} />;
        }

        const paragraphs = block.text.split(/\n{2,}/).filter((p) => p.trim().length > 0);
        return (
          <React.Fragment key={`text-${bIdx}`}>
            {paragraphs.map((para, pIdx) => {
              const lines = para.split('\n');
              const isBulletList = lines.every((l) => /^\s*[-*•]\s+/.test(l));
              const isNumberList = lines.every((l) => /^\s*\d+\.\s+/.test(l));

              if (isBulletList) {
                return (
                  <ul key={`ul-${pIdx}`} className="list-disc pl-5 space-y-1">
                    {lines.map((line, lIdx) => (
                      <li key={`li-${lIdx}`}>
                        {renderInline(line.replace(/^\s*[-*•]\s+/, ''), `${bIdx}-${pIdx}-${lIdx}`)}
                      </li>
                    ))}
                  </ul>
                );
              }

              if (isNumberList) {
                return (
                  <ol key={`ol-${pIdx}`} className="list-decimal pl-5 space-y-1">
                    {lines.map((line, lIdx) => (
                      <li key={`oli-${lIdx}`}>
                        {renderInline(line.replace(/^\s*\d+\.\s+/, ''), `${bIdx}-${pIdx}-${lIdx}`)}
                      </li>
                    ))}
                  </ol>
                );
              }

              const headingMatch = para.trim().match(/^(#{1,3})\s+(.+)$/);
              if (headingMatch && lines.length === 1) {
                return (
                  <h3 key={`h-${pIdx}`} className="font-display font-semibold text-stone-900 text-base pt-1">
                    {renderInline(headingMatch[2], `${bIdx}-${pIdx}-h`)}
                  </h3>
                );
              }

              return (
                <p key={`p-${pIdx}`} className="whitespace-pre-wrap break-words">
                  {lines.map((line, lIdx) => (
                    <React.Fragment key={`ln-${lIdx}`}>
                      {renderInline(line, `${bIdx}-${pIdx}-${lIdx}`)}
                      {lIdx < lines.length - 1 && <br />}
                    </React.Fragment>
                  ))}
                </p>
              );
            })}
          </React.Fragment>
        );
      })}
    </div>
  );
};
