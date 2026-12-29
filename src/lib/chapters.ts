import type { BookChapter } from "@/types/book";

export function stripGutenbergBoilerplate(raw: string): string {
  let text = raw.replace(/\r\n/g, "\n");
  const startMatch = text.match(
    /\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG[\s\S]*?\*\*\*/i
  );
  if (startMatch && startMatch.index !== undefined) {
    text = text.slice(startMatch.index + startMatch[0].length);
  }
  const endMatch = text.match(
    /\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG[\s\S]*/i
  );
  if (endMatch && endMatch.index !== undefined) {
    text = text.slice(0, endMatch.index);
  }
  return text.trim();
}

export function splitBookIntoChapters(
  rawText: string,
  bookTitle: string
): BookChapter[] {
  const cleaned = stripGutenbergBoilerplate(rawText);
  if (!cleaned) {
    return [];
  }

  const lines = cleaned.split("\n");
  const chapterRegex =
    /^(?:#{1,3}\s+.+|(?:CHAPTER|BOOK|PART|ACT|CANTO|SECTION|STORY)\s+(?:[IVXLCDM]+|\d+)(?:[.:—–-].*)?|(?:I{1,3}|IV|VI{0,3}|IX|X{1,3}I{0,3}|XL|L)\.\s+[A-Z][A-Za-z0-9\s,'’:-]{2,})$/;

  const chapters: BookChapter[] = [];
  let currentTitle = `${bookTitle} · Chapter 1`;
  let buffer: string[] = [];
  let bufferLen = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (chapterRegex.test(trimmed) && bufferLen > 250) {
      chapters.push({
        id: `ch-${chapters.length + 1}`,
        title: currentTitle.slice(0, 80),
        content: buffer.join("\n").trim(),
      });
      currentTitle = trimmed.replace(/^#{1,3}\s+/, "");
      buffer = [];
      bufferLen = 0;
    } else {
      buffer.push(line);
      bufferLen += trimmed.length + 1;
    }
  }

  if (bufferLen > 0 && buffer.join("").trim()) {
    chapters.push({
      id: `ch-${chapters.length + 1}`,
      title: currentTitle.slice(0, 80),
      content: buffer.join("\n").trim(),
    });
  }

  if (chapters.length <= 1 && cleaned.length > 9000) {
    const words = cleaned.split(/\s+/);
    const chunked: BookChapter[] = [];
    const wordsPerChapter = 1800;
    for (
      let i = 0;
      i < words.length && chunked.length < 24;
      i += wordsPerChapter
    ) {
      const slice = words.slice(i, i + wordsPerChapter).join(" ");
      chunked.push({
        id: `ch-${chunked.length + 1}`,
        title: `Section ${chunked.length + 1}`,
        content: slice,
      });
    }
    return chunked;
  }

  return chapters.slice(0, 30);
}
