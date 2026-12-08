const http = require("node:http");
const { runPreflight } = require("./preflight");

const BACKENDS = [
  { id: "backend-music", label: "音乐服务", port: 3001 },
  { id: "backend-workbench", label: "AI 工作台服务", port: 3000 },
  { id: "backend-tools", label: "工具服务", port: 3002 },
  { id: "backend-fitness", label: "健身服务", port: 3003 },
  { id: "backend-outdoor", label: "户外服务", port: 3004 },
];

const FRONTENDS = [
  { id: "client-music", label: "音乐界面", port: 5173 },
  { id: "client-workbench", label: "工作台界面", port: 5174 },
  { id: "client-tools", label: "工具界面", port: 5175 },
  { id: "client-fitness", label: "健身界面", port: 5176 },
  { id: "client-outdoor", label: "户外界面", port: 5177 },
];

const WEIGHTS = { preflight: 8, backend: 40, frontend: 30, renderer: 10, ui: 12 };
const SERVICE_TIMEOUT_MS = 60_000;
const POLL_INTERVAL_MS = 350;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function httpOk(url, timeout = 1200) {
  return new Promise((resolve) => {
    const request = http.get(url, { timeout }, (response) => {
      response.resume();
      resolve(response.statusCode >= 200 && response.statusCode < 400);
    });
    request.on("timeout", () => {
      request.destroy();
      resolve(false);
    });
    request.on("error", () => resolve(false));
  });
}

class StartupController {
  constructor({ projectRoot, onProgress, onLog, onServicesReady }) {
    this.projectRoot = projectRoot;
    this.onProgress = onProgress;
    this.onLog = onLog;
    this.onServicesReady = onServicesReady;
    this.running = false;
    this.cancelled = false;
    this.timer = null;
    this.logs = [];
    this.reset();
  }

  reset() {
    this.startedAt = Date.now();
    this.stage = "preflight";
    this.title = "检查运行环境";
    this.detail = "Node.js / 服务端口 / 数据目录";
    this.percent = 0;
    this.error = null;
    this.environment = [];
    this.serviceChecks = new Map(
      [...BACKENDS, ...FRONTENDS].map((item) => [item.id, { id: item.id, label: item.label, status: "pending", detail: "等待中" }]),
    );
    this.backendReady = 0;
    this.frontendReady = 0;
    this.rendererWeight = 0;
    this.uiWeight = 0;
    this.preflightDone = false;
  }

  snapshot() {
    return {
      percent: Math.max(0, Math.min(100, Math.floor(this.percent))),
      stage: this.stage,
      title: this.title,
      detail: this.detail,
      error: this.error,
      environment: this.environment,
      services: [...this.serviceChecks.values()],
      elapsedMs: Date.now() - this.startedAt,
      logs: this.logs.slice(-6),
    };
  }

  emit() {
    this.onProgress?.(this.snapshot());
  }

  log(message) {
    const line = `${new Date().toLocaleTimeString("zh-CN", { hour12: false })} ${message}`;
    this.logs.push(line);
    this.onLog?.(line);
  }

  setService(id, patch) {
    const current = this.serviceChecks.get(id);
    if (!current) return;
    this.serviceChecks.set(id, { ...current, ...patch });
  }

  setEnvironment(check) {
    const index = this.environment.findIndex((item) => item.id === check.id);
    if (index >= 0) this.environment[index] = check;
    else this.environment.push(check);
    this.emit();
  }

  recompute() {
    const backendWeight = (this.backendReady / BACKENDS.length) * WEIGHTS.backend;
    const frontendWeight = (this.frontendReady / FRONTENDS.length) * WEIGHTS.frontend;
    const preflightWeight = this.preflightDone ? WEIGHTS.preflight : 0;
    const total = preflightWeight + backendWeight + frontendWeight + this.rendererWeight + this.uiWeight;
    this.percent = Math.min(100, total);
  }

  startClock() {
    this.stopClock();
    this.timer = setInterval(() => {
      this.emit();
    }, 1000);
  }

  stopClock() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async start() {
    if (this.running) return;
    this.running = true;
    this.cancelled = false;
    this.reset();
    this.startClock();
    this.emit();

    try {
      this.log("开始检查运行环境");
      const result = await runPreflight({
        projectRoot: this.projectRoot,
        onCheck: (check) => {
          this.setEnvironment(check);
          this.log(`${check.status === "ok" ? "通过" : check.status === "warn" ? "提醒" : "失败"}：${check.label} — ${check.detail}`);
        },
        onLog: (message) => this.log(message),
      });

      if (this.cancelled) return;
      this.preflightDone = true;
      if (!result.ok) {
        this.stage = "error";
        this.title = "运行环境检查未通过";
        this.detail = "请按提示修复后重试";
        this.percent = WEIGHTS.preflight;
        this.error = {
          message: "运行环境检查未通过",
          items: this.environment.filter((item) => item.status === "error").map((item) => `${item.label}：${item.detail}`),
        };
        this.emit();
        return;
      }

      this.recompute();
      this.stage = "backend";
      this.title = "正在启动本地服务";
      this.detail = `后端 0/${BACKENDS.length}`;
      this.emit();

      const backendDeadline = Date.now() + SERVICE_TIMEOUT_MS;
      await Promise.all(BACKENDS.map((item) => this.waitBackend(item, backendDeadline)));
      if (this.cancelled) return;

      this.stage = "frontend";
      this.title = "正在启动界面服务";
      this.detail = `前端 0/${FRONTENDS.length}`;
      this.emit();

      const frontendDeadline = Date.now() + SERVICE_TIMEOUT_MS;
      await Promise.all(FRONTENDS.map((item) => this.waitFrontend(item, frontendDeadline)));
      if (this.cancelled) return;

      const failedServices = [...this.serviceChecks.values()].filter((item) => item.status !== "ok");
      if (failedServices.length > 0) {
        this.stage = "error";
        this.title = "部分服务启动超时";
        this.detail = failedServices.map((item) => item.label).join("、");
        this.error = {
          message: "以下服务未在 60 秒内就绪",
          items: failedServices.map((item) => `${item.label}：${item.detail}`),
        };
        this.emit();
        return;
      }

      this.recompute();
      this.stage = "renderer";
      this.title = "服务已就绪，正在载入工作台";
      this.detail = "即将进入密码页";
      this.log("全部后端与前端服务已就绪");
      this.emit();
      this.onServicesReady?.();
    } catch (error) {
      this.stage = "error";
      this.title = "启动失败";
      this.error = { message: error instanceof Error ? error.message : String(error), items: [] };
      this.emit();
    } finally {
      this.running = false;
    }
  }

  async waitBackend(item, deadline) {
    this.setService(item.id, { status: "running", detail: "启动中" });
    this.emit();
    const url = `http://127.0.0.1:${item.port}/api/health`;
    while (!this.cancelled && Date.now() < deadline) {
      if (await httpOk(url)) {
        this.backendReady += 1;
        this.setService(item.id, { status: "ok", detail: `${item.port} 已就绪` });
        this.detail = `后端 ${this.backendReady}/${BACKENDS.length}`;
        this.log(`${item.label} 已就绪（${item.port}）`);
        this.recompute();
        this.emit();
        return true;
      }
      await sleep(POLL_INTERVAL_MS);
    }
    if (this.cancelled) return false;
    this.setService(item.id, { status: "error", detail: "60 秒内未就绪" });
    this.log(`${item.label} 启动超时（${item.port}）`);
    this.emit();
    return false;
  }

  async waitFrontend(item, deadline) {
    this.setService(item.id, { status: "running", detail: "等待端口" });
    this.emit();
    // Vite 默认监听 localhost（可能只绑定 ::1），因此前端探测必须走 localhost。
    const url = `http://localhost:${item.port}/`;
    while (!this.cancelled && Date.now() < deadline) {
      if (await httpOk(url)) {
        this.frontendReady += 1;
        this.setService(item.id, { status: "ok", detail: `${item.port} 可访问` });
        this.detail = `前端 ${this.frontendReady}/${FRONTENDS.length}`;
        this.log(`${item.label} 已就绪（${item.port}）`);
        this.recompute();
        this.emit();
        return true;
      }
      await sleep(POLL_INTERVAL_MS);
    }
    if (this.cancelled) return false;
    this.setService(item.id, { status: "error", detail: "60 秒内未响应" });
    this.log(`${item.label} 启动超时（${item.port}）`);
    this.emit();
    return false;
  }

  markAppLoaded() {
    if (this.cancelled || this.stage !== "renderer") return;
    this.rendererWeight = WEIGHTS.renderer;
    this.stage = "ui";
    this.title = "正在准备工作台";
    this.detail = "等待界面完成首次渲染";
    this.recompute();
    this.emit();
  }

  markRendererReady(fallback = false) {
    if (this.cancelled) return;
    this.rendererWeight = WEIGHTS.renderer;
    this.uiWeight = WEIGHTS.ui;
    this.stage = "ready";
    this.title = "准备完成";
    this.detail = fallback ? "界面已加载" : "可以开始使用";
    this.percent = 100;
    this.stopClock();
    this.log("工作台界面已就绪");
    this.emit();
  }

  fail(message) {
    if (this.cancelled) return;
    this.stage = "error";
    this.title = "启动失败";
    this.detail = message;
    this.error = { message, items: [] };
    this.stopClock();
    this.log(message);
    this.emit();
  }

  async retry() {
    this.cancel();
    await sleep(50);
    this.running = false;
    return this.start();
  }

  cancel() {
    this.cancelled = true;
    this.stopClock();
    this.running = false;
  }
}

module.exports = { StartupController, BACKENDS, FRONTENDS, WEIGHTS };
