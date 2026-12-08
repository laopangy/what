/**
 * Release project service ports before starting the stack.
 * A single netstat snapshot replaces ten per-port child processes.
 */
const { execFileSync, spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const PORTS = [3000, 3001, 3002, 3003, 3004, 5173, 5174, 5175, 5176, 5177];
const MPV_PID_FILE = path.join(os.tmpdir(), "what-music-mpv.pid");

function listeningPids() {
  let output = "";
  try {
    output = execFileSync("netstat.exe", ["-ano", "-p", "tcp"], { encoding: "utf8", timeout: 8000 });
  } catch {
    return new Map();
  }

  const wanted = new Set(PORTS);
  const pids = new Map();
  for (const line of output.split(/\r?\n/)) {
    if (!/LISTENING/i.test(line)) continue;
    const parts = line.trim().split(/\s+/);
    const localAddress = parts[1] || "";
    const pid = Number(parts.at(-1));
    const port = Number(localAddress.match(/:(\d+)$/)?.[1]);
    if (!wanted.has(port) || !Number.isInteger(pid) || pid <= 0 || pid === process.pid) continue;
    if (!pids.has(pid)) pids.set(pid, port);
  }
  return pids;
}

function killTree(pid) {
  return new Promise((resolve) => {
    const child = spawn("taskkill.exe", ["/PID", String(pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
    child.once("exit", resolve);
    child.once("error", resolve);
  });
}

function ownedMpvPid() {
  try {
    const record = JSON.parse(fs.readFileSync(MPV_PID_FILE, "utf8"));
    const pid = Number(record?.pid);
    const startedAt = Number(record?.startedAt);
    const recent = Number.isFinite(startedAt) && Date.now() - startedAt < 7 * 24 * 60 * 60 * 1000;
    return Number.isInteger(pid) && pid > 0 && recent ? pid : null;
  } catch {
    return null;
  }
}

async function main() {
  const pids = listeningPids();
  if (pids.size > 0) {
    await Promise.all([...pids.keys()].map(killTree));
    const summary = [...pids].map(([pid, port]) => `${port}(pid ${pid})`).join(", ");
    console.log(`[clean-ports] 已释放: ${summary}`);
  }

  const mpvPid = ownedMpvPid();
  if (mpvPid) {
    await killTree(mpvPid);
    try {
      fs.unlinkSync(MPV_PID_FILE);
    } catch {
      /* removed by Music server */
    }
    console.log(`[clean-ports] 已关闭上次残留的播放器进程 ${mpvPid}`);
  }
}

main().catch(() => process.exit(0));
