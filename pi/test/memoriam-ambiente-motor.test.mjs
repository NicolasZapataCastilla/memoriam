import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { PLUGIN_ROOT, withPluginSandbox } from "./plugin-sandbox.mjs";

const AMBIENTE_DE_LA_PERSONA = {
  Path: "C:\\Windows\\system32;C:\\Users\\José Peña\\bin",
  SystemRoot: "C:\\Windows",
  TEMP: "C:\\Users\\José Peña\\AppData\\Local\\Temp",
  USERPROFILE: "C:\\Users\\José Peña",
  LOCALAPPDATA: "C:\\Users\\José Peña\\AppData\\Local",
  LC_ALL: "es_PE.UTF-8",
  GIT_CEILING_DIRECTORIES: "C:\\Users",
  ENGRAM_DATA_DIR: "C:\\Users\\José Peña\\.engram",
  ENGRAM_SERVER_MODE: "session-owned",
  ENGRAM_CLOUD_TOKEN: "token-de-la-nube",
  ENGRAM_CLOUD_SERVER: "https://nube.ejemplo.invalid",
  ENGRAM_CLOUD_AUTOSYNC: "1",
  engram_cloud_allowed_projects: "todo",
  GH_TOKEN: "ghp_clave",
  GITHUB_TOKEN: "ghp_otra",
  ANTHROPIC_API_KEY: "sk-ant-clave",
  OPENAI_API_KEY: "sk-clave",
  NODE_OPTIONS: "--require C:\\otro.js",
  MEMORIAM_REDACTOR: "otro-modelo",
  PI_CODING_AGENT_DIR: "C:\\Users\\José Peña\\.organizacion-agentica\\agent",
};

test("el motor recibe las del sistema y las ENGRAM_* de Memoriam, sin nube ni claves", async () => {
  await withPluginSandbox("memoriam-ambiente-", async ({ sandbox }) => {
    const { motorEnv, detachedServeEnv } = await import(pathToFileURL(join(sandbox, "index.ts")).href);
    const env = motorEnv(AMBIENTE_DE_LA_PERSONA, { ENGRAM_TOKEN: "token-de-la-pestaña" });
    assert.deepEqual(Object.keys(env).sort(), [
      "ENGRAM_DATA_DIR", "ENGRAM_SERVER_MODE", "ENGRAM_TOKEN", "GIT_CEILING_DIRECTORIES", "LC_ALL", "LOCALAPPDATA", "NODE_OPTIONS", "Path", "SystemRoot", "TEMP", "USERPROFILE",
    ].sort());
    assert.equal(env.Path, AMBIENTE_DE_LA_PERSONA.Path, "los nombres conservan sus mayúsculas");
    assert.equal(env.ENGRAM_DATA_DIR, "C:\\Users\\José Peña\\.engram");
    assert.equal(env.ENGRAM_TOKEN, "token-de-la-pestaña");
    assert.equal(env.NODE_OPTIONS, AMBIENTE_DE_LA_PERSONA.NODE_OPTIONS);
    const suelto = detachedServeEnv({ ...AMBIENTE_DE_LA_PERSONA, TEMP: "C:\\Users\\José Peña\\AppData\\Local\\Temp\\gpAb12cd" });
    for (const clave of ["ENGRAM_CLOUD_TOKEN", "ENGRAM_CLOUD_SERVER", "ENGRAM_CLOUD_AUTOSYNC", "engram_cloud_allowed_projects", "GH_TOKEN", "GITHUB_TOKEN", "ANTHROPIC_API_KEY", "OPENAI_API_KEY", "MEMORIAM_REDACTOR", "TEMP"]) {
      assert.equal(suelto[clave], undefined, clave);
    }
    assert.equal(suelto.ENGRAM_DATA_DIR, "C:\\Users\\José Peña\\.engram");
  });
});

test("las cuatro veces que el conector corre el motor, le pasa el ambiente corto", () => {
  const codigo = readFileSync(join(PLUGIN_ROOT, "index.ts"), "utf8");
  const llamadas = [...codigo.matchAll(/spawn(?:Sync)?\(ENGRAM_BIN,[^\n]*(?:\n[^\n]*){0,3}/g)].map((m) => m[0]);
  assert.equal(llamadas.length, 4, llamadas.join("\n---\n"));
  for (const llamada of llamadas) assert.match(llamada, /env: (?:motorEnv\(process\.env|detachedServeEnv\(process\.env\))/, llamada);
  assert.doesNotMatch(codigo, /ENGRAM_CLOUD_AUTOSYNC: "1"/);
});
