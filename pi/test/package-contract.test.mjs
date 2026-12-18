import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const mcpTemplate = JSON.parse(readFileSync(new URL("../mcp-template.json", import.meta.url), "utf8"));
const indexSource = readFileSync(new URL("../index.ts", import.meta.url), "utf8");

test("package distributes both runtime contract assets beside its explicit extension", () => {
	assert.deepEqual(pkg.pi.extensions, ["./capa/capa.ts", "./index.ts", "./estado/estado.ts", "./wiki/herramienta.ts"]);
	for (const asset of ["runtime-contract.js", "runtime-contract.json"]) {
		assert.ok(pkg.files.includes(asset), `${asset} must be included in the package files`);
		assert.ok(existsSync(new URL(`../${asset}`, import.meta.url)), `${asset} must exist beside index.ts`);
	}
});

test("package advertises startup policy and session-owned wire contracts v1", () => {
	assert.deepEqual(pkg.engram, { startupPolicy: 1, sessionOwned: 1 });
});

test("package test runner serializes files without dropping any public tests", () => {
	assert.equal(pkg.scripts.test, "node --test --test-concurrency=1 test/*.test.mjs");
});

const PI_TUI = "@earendil-works/pi-tui";
function peerRangeAllows(range, version) {
	if (range === "*") return true;
	const match = /^>=(\d+)\.(\d+)\.(\d+)$/.exec(range);
	if (!match) {
		throw new Error(
			`peer range ${JSON.stringify(range)} uses a form this contract test cannot evaluate. ` +
				"The reviewed contract (#853) is an open-ended >= floor, so new pi-tui releases " +
				"keep being accepted without any fix here. If the range change is deliberate " +
				"(e.g. adding an upper bound for a breaking pi-tui major), update peerRangeAllows() " +
				"and the acceptance list in this test consciously.",
		);
	}
	const [major, minor, patch] = version.split(".").map(Number);
	const [floorMajor, floorMinor, floorPatch] = match.slice(1).map(Number);
	if (major !== floorMajor) return major > floorMajor;
	if (minor !== floorMinor) return minor > floorMinor;
	return patch >= floorPatch;
}

test("typebox is not a hard or optional dependency", () => {
	assert.equal(pkg.dependencies?.typebox, undefined, "the Pi host must provide typebox, not a hard dependency");
	assert.equal(pkg.optionalDependencies?.typebox, undefined, "optional dependencies would still install a separate typebox copy");
});

test("typebox is declared as a wildcard peer dependency", () => {
	assert.equal(pkg.peerDependencies?.typebox, "*", "typebox must accept the Pi host's version without a package-owned constraint");
});

test("typebox peer dependency is optional", () => {
	assert.equal(pkg.peerDependenciesMeta?.typebox?.optional, true, "npm must not auto-install a separate typebox peer");
});

test("pi-tui is not a hard dependency", () => {
	assert.equal(
		pkg.dependencies?.[PI_TUI],
		undefined,
		"pi-tui must not be declared in dependencies: a hard dep gives npm a reason to hoist a 0.74.x over the host's ^0.84.x and crash pi startup",
	);
	assert.equal(
		pkg.optionalDependencies?.[PI_TUI],
		undefined,
		"pi-tui must not be declared in optionalDependencies either: npm installs optional dependencies by default, so this door would reintroduce the same downgrade",
	);
});

test("pi-tui is declared as an optional peer dependency", () => {
	const range = pkg.peerDependencies?.[PI_TUI];
	assert.ok(range, "pi-tui must be declared in peerDependencies so the host pi installation's copy is used");
	assert.equal(
		pkg.peerDependenciesMeta?.[PI_TUI]?.optional,
		true,
		"the peer must be optional so npm never auto-installs a second pi-tui into pi-managed trees",
	);
});

test("pi-tui peer range accepts every pi-tui line the plugin renders against", () => {
	const range = pkg.peerDependencies?.[PI_TUI];
	assert.ok(range, "peerDependencies must declare a pi-tui range");
	for (const version of ["0.74.0", "0.74.2", "0.84.3"]) {
		assert.ok(
			peerRangeAllows(range, version),
			`peer range ${JSON.stringify(range)} must accept pi-tui ${version} (host ships 0.84.x, plugin is verified against 0.74.x)`,
		);
	}
	assert.equal(
		peerRangeAllows(range, "0.73.9"),
		false,
		`peer range ${JSON.stringify(range)} must reject pi-tui 0.73.9: the >=0.74.0 floor is the reviewed contract`,
	);
});

test("the peer declaration stays justified by actual pi-tui usage", () => {
	assert.match(
		indexSource,
		/from "@earendil-works\/pi-tui"/,
		"index.ts imports pi-tui; if that import is ever removed, drop the peer dependency too",
	);
});

test("published legacy Pi MCP template retains its opt-in launcher and ENGRAM_BIN fallback", () => {
	const server = mcpTemplate.mcpServers.engram;
	assert.deepEqual(
		{ command: server.command, lifecycle: server.lifecycle, directTools: server.directTools },
		{ command: "node", lifecycle: "lazy", directTools: false },
	);
	assert.equal(server.args.length, 2);
	assert.equal(server.args[0], "-e");
	assert.match(server.args[1], /spawn\(bin, \['mcp', '--tools=agent'\], \{ stdio: 'inherit' \}\)/);

	const launcherPrefix = server.args[1].slice(0, server.args[1].indexOf("const child = spawn"));
	assert.notEqual(launcherPrefix, server.args[1], "launcher must select a binary before spawning it");
	const selectBin = (engramBin) => Function("require", "process", `${launcherPrefix}; return bin;`)(
		(moduleName) => {
			assert.equal(moduleName, "node:child_process");
			return { spawn() {} };
		},
		{ env: engramBin === undefined ? {} : { ENGRAM_BIN: engramBin } },
	);

	assert.equal(selectBin(undefined), "engram", "an absent ENGRAM_BIN falls back to engram");
	assert.equal(selectBin(""), "engram", "an empty ENGRAM_BIN falls back to engram");
	assert.equal(selectBin(" \t "), "engram", "a whitespace-only ENGRAM_BIN falls back to engram");
	assert.equal(selectBin("  /custom/engram  "), "  /custom/engram  ", "a nonblank ENGRAM_BIN is preserved exactly");
});

