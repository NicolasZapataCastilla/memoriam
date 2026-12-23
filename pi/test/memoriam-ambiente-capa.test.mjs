import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";

const CAPA = join(import.meta.dirname, "..", "capa");
const { ambientePropio, MARCA } = await import(pathToFileURL(join(CAPA, "ambiente.ts")).href);

const engramDe = (env) => Object.fromEntries(Object.entries(env).filter(([clave]) => /^ENGRAM_/i.test(clave)));

test("quita la configuración de Engram de la persona y pasa la de Memoriam", () => {
  const env = {
    ENGRAM_BIN: "C:\\Users\\José Peña\\bin\\engram.exe",
    ENGRAM_URL: "http://127.0.0.1:7437",
    ENGRAM_PORT: "7437",
    ENGRAM_DATA_DIR: "C:\\Users\\José Peña\\.engram",
    ENGRAM_CLOUD_TOKEN: "token-de-la-nube",
    ENGRAM_CLOUD_AUTOSYNC: "1",
    engram_server_mode: "shared",
    ENGRAM_PROJECT: "otro",
    MEMORIAM_DATA_DIR: "C:\\Users\\José Peña\\memoria-de-prueba",
    MEMORIAM_PORT: "7999",
    MEMORIAM_BIN: "C:\\Users\\José Peña\\memoriam.exe",
    GH_TOKEN: "ghp_clave",
    Path: "C:\\Windows",
  };
  ambientePropio(env);
  assert.deepEqual(engramDe(env), { ENGRAM_DATA_DIR: "C:\\Users\\José Peña\\memoria-de-prueba", ENGRAM_PORT: "7999" });
  assert.equal(env[MARCA], "1");
  assert.equal(env.GH_TOKEN, "ghp_clave");
  assert.equal(env.MEMORIAM_BIN, "C:\\Users\\José Peña\\memoriam.exe");
  assert.equal(env.Path, "C:\\Windows");
});

test("sin configuración propia, Memoriam queda con la suya de siempre", () => {
  const env = { ENGRAM_DATA_DIR: "C:\\Users\\José Peña\\.engram", ENGRAM_URL: "http://127.0.0.1:7437", MEMORIAM_DATA_DIR: "" };
  ambientePropio(env);
  assert.deepEqual(engramDe(env), {});
});

test("con la marca puesta no cambia nada: el subagente sigue con la memoria de su proyecto", () => {
  const env = { [MARCA]: "1", ENGRAM_DATA_DIR: "C:\\Proyectos\\26_12_N01 Ejemplo\\0_Memoria\\.memoria", ENGRAM_SERVER_MODE: "session-owned" };
  const antes = { ...env };
  ambientePropio(env);
  assert.deepEqual(env, antes);
});

test("la capa limpia al cargar, antes de guardar la base general y de elegir el servidor por pestaña", () => {
  const dir = mkdtempSync(join(tmpdir(), "memoriam-capa-"));
  try {
    const guion = `
      const capa = await import(${JSON.stringify(pathToFileURL(join(CAPA, "capa.ts")).href)});
      const e = process.env;
      console.log(JSON.stringify({
        base: globalThis.__oaMemoriaBase?.valor ?? null,
        modo: e.ENGRAM_SERVER_MODE ?? null,
        url: e.ENGRAM_URL ?? null,
        nube: e.ENGRAM_CLOUD_TOKEN ?? null,
        marca: e.${MARCA} ?? null,
        exporta: typeof capa.default,
      }));`;
    const correr = (extra) => {
      const env = { ...process.env, USERPROFILE: dir, HOME: dir };
      for (const clave of Object.keys(env)) if (/^(ENGRAM_|MEMORIAM_)/i.test(clave)) delete env[clave];
      const r = spawnSync(process.execPath, ["--input-type=module", "-e", guion], { cwd: dir, env: { ...env, ...extra }, encoding: "utf8" });
      assert.equal(r.status, 0, r.stderr);
      return JSON.parse(r.stdout.trim().split("\n").at(-1));
    };
    assert.deepEqual(correr({ ENGRAM_URL: "http://127.0.0.1:7437", ENGRAM_DATA_DIR: join(dir, ".engram-de-la-persona"), ENGRAM_CLOUD_TOKEN: "t" }),
      { base: null, modo: "session-owned", url: null, nube: null, marca: "1", exporta: "function" });
    assert.deepEqual(correr({ ENGRAM_DATA_DIR: join(dir, "otra"), MEMORIAM_DATA_DIR: join(dir, "propia José") }),
      { base: join(dir, "propia José"), modo: "session-owned", url: null, nube: null, marca: "1", exporta: "function" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
