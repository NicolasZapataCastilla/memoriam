export const MARCA = "MEMORIAM_AMBIENTE";

const PROPIAS = ["DATA_DIR", "PORT", "URL", "SOCKET", "HTTP_TOKEN", "SERVER_MODE", "STARTUP_POLICY", "STARTUP_NOTICE"];

export function ambientePropio(env: NodeJS.ProcessEnv): void {
	if (env[MARCA] === "1") return;
	for (const clave of Object.keys(env)) if (/^ENGRAM_/i.test(clave)) delete env[clave];
	for (const nombre of PROPIAS) {
		const valor = env[`MEMORIAM_${nombre}`];
		if (valor) env[`ENGRAM_${nombre}`] = valor;
	}
	env[MARCA] = "1";
}
