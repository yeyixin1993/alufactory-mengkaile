import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';

const root = process.cwd();
const backend = path.join(root, 'alufactory-backend');
const python = path.join(backend, '.venv-local', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const vite = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');

// Vite proxies both /api and /admin to this port. Do not send browser
// sessions to a different service that happens to be listening there.
async function backendReady() {
  let response;
  try {
    response = await fetch('http://127.0.0.1:5001/api/health', {
      redirect: 'error', signal: AbortSignal.timeout(1500),
    });
  } catch (error) {
    if (error.cause?.code === 'ECONNREFUSED') return false;
    throw new Error('Cannot check the local backend on port 5001.', { cause: error });
  }
  const health = await response.json().catch(() => null);
  if (!response.ok || health?.status !== 'ok' || health.message !== 'Alufactory Backend is running') {
    throw new Error('Port 5001 did not return a healthy Alufactory backend. Check the process using it.');
  }
  return true;
}

const children = [];
let stopping = false;

const stop = (exitCode = 0) => {
  if (stopping) return;
  stopping = true;
  children.forEach((child) => {
    if (!child.killed) child.kill('SIGTERM');
  });
  setTimeout(() => process.exit(exitCode), 250);
};

const start = (command, args, cwd = root) => {
  const child = spawn(command, args, { cwd, stdio: 'inherit', env: { ...process.env, LOCAL_BACKEND_PORT: '5001' } });
  children.push(child);
  child.on('error', (error) => {
    console.error(error);
    stop(1);
  });
  child.on('exit', (code, signal) => {
    if (stopping) return;
    if (code !== 0 || command === python) {
      console.error(`${path.basename(command)} stopped unexpectedly (${signal || code}).`);
      stop(code || 1);
    } else stop(0);
  });
  return child;
};

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

try {
  if (await backendReady()) {
    console.log('Using the existing Alufactory backend on 127.0.0.1:5001.');
  } else {
    if (!existsSync(python)) {
      throw new Error('Local backend environment is missing. Run npm run setup:local first, or npm run dev:frontend for Vite alone.');
    }
    start(python, ['run_local.py'], backend);
    const deadline = Date.now() + 30_000;
    while (!stopping && !(await backendReady())) {
      if (Date.now() > deadline) throw new Error('Local backend did not become ready on port 5001.');
      await delay(200);
    }
  }
  if (!stopping) start(process.execPath, [vite, ...process.argv.slice(2)]);
} catch (error) {
  console.error(error);
  stop(1);
}
