"use client";

import { parseBulletLines } from "@/lib/format";

interface MarkdownContentProps {
  text: string;
  compact?: boolean;
  onToggleChecklistLine?: (lineIndex: number, nextChecked: boolean) => void;
}

export function MarkdownContent({
  text,
  compact = false,
  onToggleChecklistLine,
}: MarkdownContentProps) {
  const blocks = parseBulletLines(text);
  const rawLines = text.split("\n");

  const resolveRawIndex = (content: string) => {
    return rawLines.findIndex((line) => line.includes(content));
  };

  if (blocks.length === 1 && blocks[0].kind === "text") {
    return (
      <p className="font-body text-body-md text-on-surface-card text-pretty leading-relaxed">
        {blocks[0].content}
      </p>
    );
  }

  return (
    <div className={`flex flex-col ${compact ? "gap-sm" : "gap-md"}`}>
      {blocks.map((block, idx) => {
        if (block.kind === "heading") {
          return (
            <h3
              key={idx}
              className="font-headline text-headline-md text-on-surface text-balance"
            >
              {block.content}
            </h3>
          );
        }
        if (block.kind === "checklist") {
          const rawIdx = resolveRawIndex(block.content);
          return (
            <label
              key={idx}
              className="flex items-start gap-sm font-body text-body-md text-on-surface cursor-pointer"
            >
              <input
                type="checkbox"
                checked={Boolean(block.checked)}
                onChange={(e) => {
                  e.stopPropagation();
                  if (onToggleChecklistLine && rawIdx >= 0) {
                    onToggleChecklistLine(rawIdx, e.target.checked);
                  }
                }}
                readOnly={!onToggleChecklistLine}
                className="mt-1 h-4 w-4 rounded-sm border border-outline accent-primary shrink-0 cursor-pointer"
              />
              <span
                className={`text-pretty ${
                  block.checked ? "line-through text-on-surface-muted" : ""
                }`}
              >
                {block.content}
              </span>
            </label>
          );
        }
        if (block.kind === "bullet") {
          return (
            <div
              key={idx}
              className="flex items-start gap-sm font-body text-body-md text-on-surface-card"
            >
              <span className="text-on-surface-muted select-none mt-0.5">•</span>
              <span className="text-pretty">{block.content}</span>
            </div>
          );
        }
        return (
          <p
            key={idx}
            className="font-body text-body-md text-on-surface-card text-pretty"
          >
            {block.content}
          </p>
        );
      })}
    </div>
  );
}
