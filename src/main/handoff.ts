import { promises as fs } from 'node:fs';
import path from 'node:path';

export async function buildHandoffMessage(slug: string, outputRoot: string): Promise<string> {
  const dir = path.join(outputRoot, slug);
  let listing: string[] = [];
  try {
    listing = (await fs.readdir(dir)).filter((file) => !file.startsWith('.'));
  } catch {
    listing = [];
  }
  const artifacts = listing.length > 0 ? listing.join(', ') : '(none yet)';
  return `Resuming deck at output/${slug}/presentation.html. Read it before any edits. Existing artifacts: ${artifacts}.`;
}
