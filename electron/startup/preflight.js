const { execFile } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const PROJECT_PORTS = [3000, 3001, 3002, 3003, 3004, 5173, 5174, 5175, 5176, 5177];

function run(file, args, timeout = 4000) {
  return new Promise((resolve) => {
    execFile(file, args, { windowsHide: true, timeout, encoding: "utf8" }, (error, stdout, stderr) => {
      resolve({ ok: !error, stdout: stdout || "", stderr: stderr || "" });
    });
  });
}

async function commandPath(names) {
  for (const name of names) {
    const result = await run("where.exe", [name], 2500);
    const first = result.stdout.split(/\r?\n/).map((line) => line.trim()).find(Boolean);
    if (result.ok && first) return first;
  }
  return "";
}

async function listeningPids(ports) {
  const result = await run("netstat.exe", ["-ano", "-p", "tcp"], 6000);
  const wanted = new Set(ports);
  const map = new Map();
  for (const line of result.stdout.split(/\r?\n/)) {
    if (!/LISTENING/i.test(line)) continue;
    const parts = line.trim().split(/\s+/);
    const port = Number((parts[1] || "").match(/:(\d+)$/)?.[1]);
    const pid = Number(parts.at(-1));
    if (!wanted.has(port) || !Number.isInteger(pid) || pid <= 0 || pid === process.pid) continue;
    if (!map.has(port)) map.set(port, pid);
  }
  return map;
}

function httpReachable(url, timeout = 1500) {
  return new Promise((resolve) => {
    const request = http.get(url, { timeout }, (response) => {
      response.resume();
      resolve(response.statusCode >= 200 && response.statusCode < 500);
    });
    request.on("timeout", () => {
      request.destroy();
      resolve(false);
    });
    request.on("error", () => resolve(false));
  });
}

function parseMajor(versionText) {
  const match = versionText.match(/v?(\d+)\./);
  return match ? Number(match[1]) : 0;
}

async function checkNode() {
  const result = await run("node.exe", ["-v"], 3000);
  if (!result.ok || !result.stdout.trim()) {
    return { id: "node", label: "Node.js", status: "error", detail: "未找到 node.exe，请先运行安装器" };
  }
  const version = result.stdout.trim();
  const major = parseMajor(version);
  if (major < 22) {
    return { id: "node", label: "Node.js", status: "error", detail: `${version}，需要 Node.js 22 或更高版本` };
  }
  return { id: "node", label: "Node.js", status: "ok", detail: version };
}

async function checkPorts() {
  const busy = await listeningPids(PROJECT_PORTS);
  if (busy.size === 0) return { id: "ports", label: "服务端口", status: "ok", detail: "3000–3004、5173–5177 均空闲" };

  const reused = [];
  const occupied = [];
  await Promise.all([...busy].map(async ([port, pid]) => {
    const alive = (await httpReachable(`http://127.0.0.1:${port}/api/health`)) || (await httpReachable(`http://127.0.0.1:${port}/`));
    if (alive) reused.push(`${port}(pid ${pid})`);
    else occupied.push(`${port}(pid ${pid})`);
  }));

  if (occupied.length === 0) {
    return { id: "ports", label: "服务端口", status: "ok", detail: `已有实例在运行：${reused.sort().join("、")}` };
  }
  return {
    id: "ports",
    label: "服务端口",
    status: "warn",
    detail: `被其他进程占用：${occupied.sort().join("、")}，若启动超时请重新运行安装器清理`,
  };
}

function checkDataAndVault(projectRoot) {
  const dataDir = path.join(projectRoot, "data");
  try {
    fs.accessSync(dataDir, fs.constants.W_OK);
  } catch {
    return [
      { id: "data", label: "数据目录", status: "error", detail: `${dataDir} 不可写` },
      { id: "vault", label: "加密仓库", status: "warn", detail: "数据目录不可写，无法检查" },
    ];
  }

  const vault = path.join(dataDir, "what.vault");
  if (!fs.existsSync(vault)) {
    return [
      { id: "data", label: "数据目录", status: "ok", detail: "data 可写" },
      { id: "vault", label: "加密仓库", status: "warn", detail: "尚未生成，首次解锁时会创建" },
    ];
  }
  try {
    fs.accessSync(vault, fs.constants.R_OK);
  } catch {
    return [
      { id: "data", label: "数据目录", status: "ok", detail: "data 可写" },
      { id: "vault", label: "加密仓库", status: "error", detail: "what.vault 不可读，请检查文件权限" },
    ];
  }
  return [
    { id: "data", label: "数据目录", status: "ok", detail: "data 可写" },
    { id: "vault", label: "加密仓库", status: "ok", detail: "what.vault 可读" },
  ];
}

async function checkOptionalTools() {
  const [mpv, ncm] = await Promise.all([commandPath(["mpv.com", "mpv.exe"]), commandPath(["ncm-cli.cmd", "ncm-cli"])]);
  return [
    mpv
      ? { id: "mpv", label: "mpv 播放器", status: "ok", detail: mpv }
      : { id: "mpv", label: "mpv 播放器", status: "warn", detail: "未找到，音乐将无法播放" },
    ncm
      ? { id: "ncm", label: "ncm-cli", status: "ok", detail: ncm }
      : { id: "ncm", label: "ncm-cli", status: "warn", detail: "未找到，网易云数据不可用" },
  ];
}

function checkEnvFiles(projectRoot) {
  const files = ["Music/server/.env", "workbench/server/.env"];
  const missing = files.filter((file) => !fs.existsSync(path.join(projectRoot, file)));
  if (missing.length === 0) return { id: "env", label: "环境配置", status: "ok", detail: "配置文件已存在" };
  return { id: "env", label: "环境配置", status: "warn", detail: `缺少 ${missing.join("、")}，可在账号与服务设置中补齐` };
}

async function runPreflight({ projectRoot, onCheck, onLog }) {
  const checks = [];
  const report = (check) => {
    checks.push(check);
    onCheck?.(check);
    return check;
  };

  const node = report(await checkNode());
  const ports = report(await checkPorts());
  const [data, vault] = checkDataAndVault(projectRoot).map(report);

  for (const check of await checkOptionalTools()) report(check);
  report(checkEnvFiles(projectRoot));

  return {
    ok: ![node, ports, data, vault].some((check) => check.status === "error"),
    checks,
  };
}

module.exports = { PROJECT_PORTS, runPreflight };
