const fs = require('fs');

const text = fs.readFileSync(process.argv[2], 'utf8');
let slides = 0;
let warnings = 0;
let doneCount = null;
const errors = [];
const types = [];
let firstTitle = null;

for (const line of text.split('\n')) {
  const trimmed = line.trim();
  if (!trimmed.startsWith('data:')) continue;
  const payload = trimmed.slice(5).trim();
  if (!payload || payload === '[DONE]') continue;
  let event;
  try {
    event = JSON.parse(payload);
  } catch {
    continue;
  }
  if (event.type === 'slide') {
    slides += 1;
    if (slides === 1) firstTitle = event.slide?.title ?? null;
    types.push(event.slide?.contentType);
  } else if (event.type === 'warning') {
    warnings += 1;
  } else if (event.type === 'done') {
    doneCount = event.count ?? null;
  } else if (event.type === 'error') {
    errors.push(`${event.code || 'ERR'}:${event.message || ''}`);
  }
}

console.log(JSON.stringify({ slides, warnings, doneCount, errors, firstTitle, types }));
