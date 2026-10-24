/**
 * 从流式文本里增量提取完整的 JSON 对象。
 * 模型的输出是形如 [{...},{...}] 的数组，每收到一个完整的 {...} 就吐出来，
 * 这样浏览器可以在模型还在写后面的页时先把前面的页渲染出来。
 */
export function createObjectStreamExtractor() {
  let buffer = '';

  return {
    push(chunk: string): string[] {
      buffer += chunk;
      const objects: string[] = [];

      for (;;) {
        const start = buffer.indexOf('{');
        if (start < 0) {
          // 还没出现对象起点，仅保留可能的空白/数组括号
          buffer = '';
          return objects;
        }
        if (start > 0) buffer = buffer.slice(start);

        const end = findClosingBrace(buffer);
        if (end < 0) return objects;

        objects.push(buffer.slice(0, end + 1));
        buffer = buffer.slice(end + 1);
      }
    },
  };
}

function findClosingBrace(text: string): number {
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
      continue;
    }
    if (char === '{') depth++;
    else if (char === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}
