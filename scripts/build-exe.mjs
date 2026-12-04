import { execSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const tauriDir = path.join(rootDir, 'src-tauri');
const iconsDir = path.join(tauriDir, 'icons');
const releaseOutDir = path.join(rootDir, 'release');

function log(msg) {
  console.log(`[build-exe] ${msg}`);
}

function fail(msg) {
  console.error(`\n[build-exe] ERROR: ${msg}\n`);
  process.exit(1);
}

function hasCmd(cmd, args = ['--version']) {
  const res = spawnSync(cmd, args, { stdio: 'ignore', shell: process.platform === 'win32' });
  return res.status === 0;
}

function ensureWindowsIcon() {
  const icoPath = path.join(iconsDir, 'icon.ico');
  if (fs.existsSync(icoPath)) return;

  fs.mkdirSync(iconsDir, { recursive: true });
  // Build a valid 32x32 RGBA ICO (dark obsidian with antique gold diamond emblem) so Tauri 2 compiles cleanly without external assets
  const size = 32;
  const pixelBytes = size * size * 4;
  const andMaskBytes = (size / 8) * size;
  const dibHeaderSize = 40;
  const imageDataSize = dibHeaderSize + pixelBytes + andMaskBytes;
  const buf = Buffer.alloc(6 + 16 + imageDataSize);

  // ICONDIR
  buf.writeUInt16LE(0, 0);
  buf.writeUInt16LE(1, 2);
  buf.writeUInt16LE(1, 4);

  // ICONDIRENTRY
  buf.writeUInt8(size, 6);
  buf.writeUInt8(size, 7);
  buf.writeUInt8(0, 8);
  buf.writeUInt8(0, 9);
  buf.writeUInt16LE(1, 10);
  buf.writeUInt16LE(32, 12);
  buf.writeUInt32LE(imageDataSize, 14);
  buf.writeUInt32LE(22, 18);

  // BITMAPINFOHEADER
  let off = 22;
  buf.writeUInt32LE(dibHeaderSize, off);
  buf.writeInt32LE(size, off + 4);
  buf.writeInt32LE(size * 2, off + 8);
  buf.writeUInt16LE(1, off + 12);
  buf.writeUInt16LE(32, off + 14);
  buf.writeUInt32LE(0, off + 16);
  buf.writeUInt32LE(pixelBytes + andMaskBytes, off + 20);
  off += dibHeaderSize;

  // BGRA pixels (bottom-up)
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  for (let y = size - 1; y >= 0; y--) {
    for (let x = 0; x < size; x++) {
      const dx = Math.abs(x - cx);
      const dy = Math.abs(y - cy);
      const dist = dx + dy;
      let r = 10, g = 12, b = 20, a = 255;
      if (dx > 13.5 || dy > 13.5) {
        r = 165; g = 132; b = 74;
      } else if (dist <= 7.5 && dist >= 4.5) {
        r = 232; g = 196; b = 122;
      } else if (dist <= 2.5) {
        r = 248; g = 222; b = 158;
      }
      buf.writeUInt8(b, off);
      buf.writeUInt8(g, off + 1);
      buf.writeUInt8(r, off + 2);
      buf.writeUInt8(a, off + 3);
      off += 4;
    }
  }

  fs.writeFileSync(icoPath, buf);
  log(`Generated fallback application icon at ${path.relative(rootDir, icoPath)}`);
}

function findFiles(dir, predicate, results = []) {
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) findFiles(full, predicate, results);
    else if (predicate(full)) results.push(full);
  }
  return results;
}

if (!hasCmd('node')) fail('Node.js is required. Install Node.js 20+ from https://nodejs.org/');
if (!hasCmd('cargo') || !hasCmd('rustc')) {
  fail('Rust & Cargo are required to build the .exe. Install via https://rustup.rs/ (MSVC toolchain on Windows).');
}

if (process.platform !== 'win32') {
  log('Warning: Current OS is not Windows. Native .exe builds should be executed on Windows (or via a Windows MSVC cross-toolchain).');
}

if (!fs.existsSync(path.join(rootDir, 'node_modules'))) {
  log('Installing npm dependencies...');
  execSync('npm install', { cwd: rootDir, stdio: 'inherit' });
}

ensureWindowsIcon();

log('Building production web bundle (tsc && vite build)...');
execSync('npm run build', { cwd: rootDir, stdio: 'inherit' });

log('Building Tauri desktop .exe...');
const args = ['--yes', '@tauri-apps/cli@2', 'build'];
if (process.platform === 'win32') {
  args.push('--bundles', 'nsis');
}

const buildRes = spawnSync('npx', args, {
  cwd: rootDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

if (buildRes.status !== 0) {
  log('NSIS bundle failed or was skipped; attempting standalone .exe build (--no-bundle)...');
  execSync('npx --yes @tauri-apps/cli@2 build --no-bundle', { cwd: rootDir, stdio: 'inherit' });
}

fs.mkdirSync(releaseOutDir, { recursive: true });
const targetRelease = path.join(tauriDir, 'target', 'release');
const standaloneExe = path.join(targetRelease, 'project-alpha.exe');
let copiedAny = false;

if (fs.existsSync(standaloneExe)) {
  const dest = path.join(releaseOutDir, 'AshenCovenant.exe');
  fs.copyFileSync(standaloneExe, dest);
  log(`Standalone EXE ready: ${dest}`);
  copiedAny = true;
}

const installerExes = findFiles(path.join(targetRelease, 'bundle'), (f) => f.toLowerCase().endsWith('.exe'));
for (const inst of installerExes) {
  const dest = path.join(releaseOutDir, path.basename(inst));
  fs.copyFileSync(inst, dest);
  log(`Installer EXE ready: ${dest}`);
  copiedAny = true;
}

if (!copiedAny) {
  log(`Build finished. Check ${targetRelease} for output binaries.`);
}
