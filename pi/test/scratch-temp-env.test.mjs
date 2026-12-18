import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { withPluginSandbox } from "./plugin-sandbox.mjs";

test("the detached serve environment drops session-scratch temp variables and keeps the rest", async () => {
  await withPluginSandbox("engram-scratch-temp-", async ({ sandbox }) => {
    const { detachedServeEnv } = await import(pathToFileURL(join(sandbox, "index.ts")).href);
    const scratch = "/tmp/session/gpAb12cd";
    const env = detachedServeEnv({
      TMPDIR: scratch,
      TMP: scratch,
      TEMP: scratch,
      PATH: "/usr/bin",
      ENGRAM_URL: "http://127.0.0.1:7437",
    });
    for (const key of ["TMPDIR", "TMP", "TEMP"]) assert.equal(env[key], undefined, key);
    assert.equal(env.PATH, "/usr/bin");
    assert.equal(env.ENGRAM_URL, "http://127.0.0.1:7437");
    assert.equal(env.ENGRAM_CLOUD_AUTOSYNC, undefined);

    assert.equal(detachedServeEnv({ TEMP: "C:\\Users\\u\\AppData\\Local\\Temp" }).TEMP, "C:\\Users\\u\\AppData\\Local\\Temp");
    assert.equal(detachedServeEnv({ TMPDIR: "/tmp/user-temp" }).TMPDIR, "/tmp/user-temp");
    assert.equal(detachedServeEnv({ TEMP: "/tmp/session/gaXY12ab" }).TEMP, undefined);
    assert.equal(detachedServeEnv({ TEMP: "/tmp/gpAb12cdX" }).TEMP, "/tmp/gpAb12cdX");
    assert.equal(detachedServeEnv({ TEMP: "/tmp/gpAb12cd/inner" }).TEMP, "/tmp/gpAb12cd/inner");
  });
});
