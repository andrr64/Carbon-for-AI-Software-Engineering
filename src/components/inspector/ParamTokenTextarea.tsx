import { forwardRef, useMemo } from 'react';
import type { EndpointParam } from '@/shared/types';
import { cn } from '@/lib/utils';

export interface ParamTextSegment {
  text: string;
  kind: 'text' | 'body' | 'path' | 'query';
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function tokenizeParamDescription(
  text: string,
  params: EndpointParam[],
): ParamTextSegment[] {
  if (!text) return [];

  const tokenKinds = new Map<string, 'body' | 'path' | 'query'>();
  for (const param of params) {
    const cleanName = param.name.trim();
    if (!cleanName) continue;
    const token =
      param.in === 'body'
        ? `{${cleanName}}`
        : `${param.in === 'path' ? ':' : '?'}${cleanName}`;
    tokenKinds.set(token, param.in);
  }

  if (tokenKinds.size === 0) {
    return [{ text, kind: 'text' }];
  }

  const sortedTokens = Array.from(tokenKinds.keys()).sort((a, b) => b.length - a.length);
  const pattern = new RegExp(
    `(?<![A-Za-z0-9_])(?:${sortedTokens.map(escapeRegExp).join('|')})(?![A-Za-z0-9_-])`,
    'g',
  );

  const segments: ParamTextSegment[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(pattern)) {
    const token = match[0];
    const start = match.index ?? 0;
    if (start > lastIndex) {
      segments.push({ text: text.slice(lastIndex, start), kind: 'text' });
    }
    segments.push({
      text: token,
      kind: tokenKinds.get(token) ?? 'text',
    });
    lastIndex = start + token.length;
  }

  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex), kind: 'text' });
  }

  return segments;
}

interface ParamTokenTextareaProps {
  id?: string;
  value: string;
  onChange: (next: string) => void;
  params: EndpointParam[];
  placeholder?: string;
  className?: string;
}

const SHARED_TEXT_CLASSES =
  'col-start-1 row-start-1 w-full px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap break-words';

export const ParamTokenTextarea = forwardRef<HTMLTextAreaElement, ParamTokenTextareaProps>(
  function ParamTokenTextarea({ id, value, onChange, params, placeholder, className }, ref) {
    const segments = useMemo(() => tokenizeParamDescription(value, params), [value, params]);

    return (
      <div
        className={cn(
          'max-h-[240px] w-full overflow-y-auto rounded-lg border border-input bg-background shadow-xs transition-colors focus-within:ring-2 focus-within:ring-ring',
          className,
        )}
      >
        <div className="grid min-h-[120px] w-full">
          <div
            aria-hidden="true"
            className={cn(SHARED_TEXT_CLASSES, 'pointer-events-none select-none text-foreground')}
          >
            {segments.map((seg, i) => {
              if (seg.kind === 'body') {
                return (
                  <span
                    key={i}
                    className="rounded-[3px] bg-emerald-500/15 py-[1px] text-emerald-900 ring-1 ring-emerald-500/45 box-decoration-clone dark:bg-emerald-400/20 dark:text-emerald-200 dark:ring-emerald-400/50"
                  >
                    {seg.text}
                  </span>
                );
              }
              if (seg.kind === 'path') {
                return (
                  <span
                    key={i}
                    className="rounded-[3px] bg-sky-500/15 py-[1px] text-sky-900 ring-1 ring-sky-500/45 box-decoration-clone dark:bg-sky-400/20 dark:text-sky-200 dark:ring-sky-400/50"
                  >
                    {seg.text}
                  </span>
                );
              }
              if (seg.kind === 'query') {
                return (
                  <span
                    key={i}
                    className="rounded-[3px] bg-violet-500/15 py-[1px] text-violet-900 ring-1 ring-violet-500/45 box-decoration-clone dark:bg-violet-400/20 dark:text-violet-200 dark:ring-violet-400/50"
                  >
                    {seg.text}
                  </span>
                );
              }
              return <span key={i}>{seg.text}</span>;
            })}
            {value.endsWith('\n') ? '\u200b' : null}
          </div>

          <textarea
            ref={ref}
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            spellCheck={false}
            className={cn(
              SHARED_TEXT_CLASSES,
              'resize-none overflow-hidden bg-transparent text-transparent caret-foreground placeholder:text-muted-foreground selection:bg-primary/20 focus:outline-none focus-visible:outline-none',
            )}
          />
        </div>
      </div>
    );
  },
);
