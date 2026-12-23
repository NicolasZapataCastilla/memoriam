import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { withPluginSandbox } from "./plugin-sandbox.mjs";

const MOTOR = join(import.meta.dirname, "..", "..", "dist", "memoriam.exe");
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function puertoLibre() {
  const s = createServer();
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  const { port } = s.address();
  await new Promise((r) => s.close(r));
  return port;
}

async function arrancar(env) {
  const motor = spawn(MOTOR, ["serve"], { env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  let salida = "";
  motor.stdout.on("data", (d) => (salida += d));
  motor.stderr.on("data", (d) => (salida += d));
  try {
    let listo = false;
    for (let i = 0; i < 75 && !listo; i++) {
      try { listo = (await fetch(`http://127.0.0.1:${env.ENGRAM_PORT}/health`)).ok; } catch {}
      if (!listo) await esperar(200);
    }
    assert.ok(listo, `el motor no respondió:\n${salida}`);
    await esperar(500);
    return salida;
  } finally {
    motor.kill();
    await new Promise((r) => (motor.exitCode !== null ? r() : motor.once("exit", r)));
  }
}

test("con la nube de Engram configurada, el motor de Memoriam no sincroniza", { skip: !existsSync(MOTOR) && "sin el motor compilado" }, async () => {
  const nube = createServer((s) => s.destroy());
  await new Promise((r) => nube.listen(0, "127.0.0.1", r));
  const urlNube = `https://127.0.0.1:${nube.address().port}`;
  const datos = mkdtempSync(join(tmpdir(), "memoriam-nube José "));
  try {
    writeFileSync(join(datos, "cloud.json"), JSON.stringify({ server_url: urlNube, token: "token-de-la-nube" }));
    const persona = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ENGRAM_|MEMORIAM_)/i.test(k)));
    Object.assign(persona, {
      ENGRAM_DATA_DIR: datos,
      ENGRAM_CLOUD_AUTOSYNC: "1",
      ENGRAM_CLOUD_SERVER: urlNube,
      ENGRAM_CLOUD_TOKEN: "token-de-la-nube",
    });
    await withPluginSandbox("memoriam-nube-", async ({ sandbox }) => {
      const { detachedServeEnv } = await import(pathToFileURL(join(sandbox, "index.ts")).href);
      const conMemoriam = await arrancar({ ...detachedServeEnv(persona), ENGRAM_PORT: String(await puertoLibre()) });
      assert.doesNotMatch(conMemoriam, /\[autosync\]/, conMemoriam);
    });
    const conLaOrdenVieja = await arrancar({ ...persona, ENGRAM_PORT: String(await puertoLibre()) });
    assert.match(conLaOrdenVieja, /\[autosync\] started/, conLaOrdenVieja);
  } finally {
    nube.close();
    rmSync(datos, { recursive: true, force: true });
  }
});
