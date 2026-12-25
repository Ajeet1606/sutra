let pendingScanFile: File | null = null;
let pendingScanConsumed = false;

export function setPendingScanFile(file: File | null): void {
  pendingScanFile = file;
  pendingScanConsumed = false;
}

export function getPendingScanFile(): File | null {
  return pendingScanFile;
}

/**
 * Marks the pending scan as handled for OCR once, while still allowing
 * React Strict Mode double-mounts to read the file for preview.
 */
export function markPendingScanStarted(): File | null {
  if (!pendingScanFile || pendingScanConsumed) return null;
  pendingScanConsumed = true;
  return pendingScanFile;
}

export function clearPendingScanFile(): void {
  pendingScanFile = null;
  pendingScanConsumed = false;
}
