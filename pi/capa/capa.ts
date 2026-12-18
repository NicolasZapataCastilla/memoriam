import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { ambientePropio } from "./ambiente.ts";
import { prepararMemoria } from "./memoria.ts";

type Global = typeof globalThis & { __oaMemoriaBase?: { valor?: string } };
const g = globalThis as Global;

ambientePropio(process.env);

g.__oaMemoriaBase ??= { valor: process.env.ENGRAM_DATA_DIR };

const manual = ["ENGRAM_URL", "ENGRAM_PORT", "ENGRAM_SOCKET"].some((k) => process.env[k] !== undefined);
if (!manual && process.env.ENGRAM_SERVER_MODE === undefined) process.env.ENGRAM_SERVER_MODE = "session-owned";

export default function memoria(pi: ExtensionAPI): void {
	try {
		prepararMemoria(process.cwd(), g.__oaMemoriaBase?.valor);
	} catch {
	}
	pi.on("session_start", async (_evento, ctx) => {
		try {
			prepararMemoria(ctx.cwd, g.__oaMemoriaBase?.valor);
		} catch {
		}
	});
}
