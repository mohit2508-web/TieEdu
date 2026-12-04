// Copies the MediaPipe vision wasm into public/ so the on-device AI loads
// from exam.tieedu.in itself (no third-party CDN during an exam).
import fs from 'node:fs';
import path from 'node:path';

const src = path.join('node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const dst = path.join('public', 'mediapipe', 'wasm');
if (!fs.existsSync(src)) {
  console.warn('[copy-mediapipe] @mediapipe/tasks-vision is not installed; skipping.');
  process.exit(0);
}
fs.mkdirSync(dst, { recursive: true });
for (const f of fs.readdirSync(src)) fs.copyFileSync(path.join(src, f), path.join(dst, f));
console.log(`[copy-mediapipe] copied ${fs.readdirSync(dst).length} files to ${dst}`);
