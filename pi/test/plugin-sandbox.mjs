import { existsSync } from "node:fs";
import { cp, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const PLUGIN_SOURCES = ["index.ts", "compaction-recovery.js", "memory-tool-chrome.js", "private-redaction.js", "entre-marcas.js", "candado.js", "reemplazado.js", "vigencia.js", "runtime-contract.js", "runtime-contract.json"];

export const RUNTIME_STUB_MARKER = "engram-pi test runtime stub";

export const PLUGIN_ROOT = ROOT;

export const ENGINE_ROOT = existsSync(join(ROOT, "..", "motor", "go.mod")) ? join(ROOT, "..", "motor") : join(ROOT, "..", "..");
export const ENGINE_ROOT_URL = pathToFileURL(join(ENGINE_ROOT, "/"));

const GO_NAME = process.platform === "win32" ? "go.exe" : "go";
const PORTABLE_GO = join(ROOT, "..", "herramientas", "go", "bin");
const goOnPath = (process.env.PATH ?? "").split(delimiter).some((dir) => dir && existsSync(join(dir, GO_NAME)));
if (!goOnPath && existsSync(join(PORTABLE_GO, GO_NAME))) {
  process.env.PATH = `${PORTABLE_GO}${delimiter}${process.env.PATH ?? ""}`;
  process.env.GOTOOLCHAIN ??= "local";
  process.env.CGO_ENABLED ??= "0";
  process.env.GOCACHE ??= join(ROOT, "..", "herramientas", "gocache");
  process.env.GOPATH ??= join(ROOT, "..", "herramientas", "gopath");
}

export async function createPluginSandbox(parent, { controlledDelay, realTypeBox = false } = {}) {
  const sandbox = join(parent, "plugin");
  await mkdir(sandbox, { recursive: true });
  for (const file of PLUGIN_SOURCES) {
    await copyFile(join(ROOT, file), join(sandbox, file));
  }

  await writeFile(join(sandbox, "sandbox-timers.mjs"), `
const pending = new Map();
const controlledDelay = ${JSON.stringify(controlledDelay ?? null)};
export function setTimeout(callback, delay, ...args) {
  let handle;
  const run = () => { pending.delete(handle); callback(...args); };
  handle = delay === controlledDelay ? { unref() { return this; } } : globalThis.setTimeout(run, delay);
  pending.set(handle, { delay, run });
  return handle;
}
export function clearTimeout(handle) {
  pending.delete(handle);
  globalThis.clearTimeout(handle);
}
export const clock = {
  pending: () => [...pending.values()].filter(({ delay }) => delay === controlledDelay).length,
  async advance() {
    for (const { delay, run } of [...pending.values()]) if (delay === controlledDelay) run();
    await new Promise((resolve) => globalThis.setImmediate(resolve));
  },
  dispose() {
    for (const handle of pending.keys()) clearTimeout(handle);
  },
};
`);
  const entry = join(sandbox, "index.ts");
  await writeFile(entry, 'import { setTimeout, clearTimeout } from "./sandbox-timers.mjs";\n' + await readFile(entry, "utf8"));

  const modules = join(sandbox, "node_modules");
  await mkdir(join(modules, "@earendil-works", "pi-tui"), { recursive: true });
  await writeFile(
    join(modules, "@earendil-works", "pi-tui", "package.json"),
    JSON.stringify({ type: "module", exports: "./index.js" }),
  );
  await writeFile(
    join(modules, "@earendil-works", "pi-tui", "index.js"),
    `// ${RUNTIME_STUB_MARKER}
export class Text { constructor(text) { this.text = text; } }
`,
  );

  if (realTypeBox) {
    const dependency = join(ROOT, "node_modules", "typebox");
    const manifest = JSON.parse(await readFile(join(dependency, "package.json"), "utf8"));
    if (manifest.name !== "typebox" || manifest.version !== "1.3.34") throw new Error("Real test TypeBox unavailable");
    await cp(dependency, join(modules, "typebox"), { recursive: true });
    return sandbox;
  }
  await mkdir(join(modules, "typebox"), { recursive: true });
  await writeFile(
    join(modules, "typebox", "package.json"),
    JSON.stringify({ type: "module", exports: "./index.js" }),
  );
  await writeFile(
    join(modules, "typebox", "index.js"),
    `// ${RUNTIME_STUB_MARKER}
const schema = (kind) => (...args) => ({ kind, args });
export const Type = new Proxy({}, { get: (_target, prop) => schema(String(prop)) });
`,
  );
  return sandbox;
}

export async function importPluginFromSandbox(sandbox) {
  const { default: registerEngram } = await import(pathToFileURL(join(sandbox, "index.ts")).href);
  return registerEngram;
}

export async function withPluginSandbox(prefix, body, options) {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  let clock;
  try {
    const sandbox = await createPluginSandbox(dir, options);
    ({ clock } = await import(pathToFileURL(join(sandbox, "sandbox-timers.mjs")).href));
    return await body({ dir, sandbox, clock });
  } finally {
    clock?.dispose();
    await rm(dir, { recursive: true, force: true });
  }
}
