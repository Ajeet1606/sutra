"use client";

import { parseBulletLines } from "@/lib/format";

interface MarkdownContentProps {
  text: string;
  compact?: boolean;
  bulletsAsChecklist?: boolean;
  onToggleChecklistLine?: (lineIndex: number, nextChecked: boolean) => void;
}

export function MarkdownContent({
  text,
  compact = false,
  bulletsAsChecklist = false,
  onToggleChecklistLine,
}: MarkdownContentProps) {
  const blocks = parseBulletLines(text);

  if (blocks.length === 1 && blocks[0].kind === "text") {
    return (
      <p className="font-body text-body-md text-on-surface-card text-pretty leading-relaxed">
        {blocks[0].content}
      </p>
    );
  }

  return (
    <div className={`flex flex-col ${compact ? "gap-sm" : "gap-md"}`}>
      {blocks.map((block) => {
        if (block.kind === "heading") {
          return (
            <h3
              key={block.lineIndex}
              className="font-headline text-headline-md text-on-surface text-balance"
            >
              {block.content}
            </h3>
          );
        }

        if (block.kind === "checklist" || (block.kind === "bullet" && bulletsAsChecklist)) {
          const isChecked = block.kind === "checklist" ? Boolean(block.checked) : false;
          return (
            <label
              key={block.lineIndex}
              onClick={(e) => {
                // Keep checkbox clicks inside Link cards from navigating away
                if (onToggleChecklistLine) e.stopPropagation();
              }}
              className="flex items-start gap-sm font-body text-body-md text-on-surface cursor-pointer"
            >
              <input
                type="checkbox"
                checked={isChecked}
                onChange={(e) => {
                  e.stopPropagation();
                  if (onToggleChecklistLine) {
                    onToggleChecklistLine(block.lineIndex, e.target.checked);
                  }
                }}
                readOnly={!onToggleChecklistLine}
                className="mt-1 h-4 w-4 rounded-sm border border-outline accent-primary shrink-0 cursor-pointer"
              />
              <span
                className={`text-pretty ${
                  isChecked ? "line-through text-on-surface-muted" : ""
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
              key={block.lineIndex}
              className="flex items-start gap-sm font-body text-body-md text-on-surface-card"
            >
              <span className="text-on-surface-muted select-none mt-0.5">•</span>
              <span className="text-pretty">{block.content}</span>
            </div>
          );
        }

        return (
          <p
            key={block.lineIndex}
            className="font-body text-body-md text-on-surface-card text-pretty"
          >
            {block.content}
          </p>
        );
      })}
    </div>
  );
}
