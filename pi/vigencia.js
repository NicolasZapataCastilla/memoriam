import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { bloqueDeInsistidas } from "./candado.js";
import { envolverMemoria } from "./entre-marcas.js";

export const ARCHIVO_DE_VIGENCIA = "memoriam-vigencia.json";
const TOPE_EN_LISTA = 10;

const dos = (n) => String(n).padStart(2, "0");
export const diaLocal = (d = new Date()) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;

export function tocaRevision(carpeta, proyecto, hoy = diaLocal()) {
  if (!carpeta) return true;
  try {
    const hechas = JSON.parse(readFileSync(join(carpeta, ARCHIVO_DE_VIGENCIA), "utf8"));
    return !(hechas && typeof hechas === "object" && hechas[proyecto] === hoy);
  } catch {
    return true;
  }
}

export function ultimaRevision(carpeta, proyecto) {
  if (!carpeta) return undefined;
  try {
    const hechas = JSON.parse(readFileSync(join(carpeta, ARCHIVO_DE_VIGENCIA), "utf8"));
    const dia = hechas && typeof hechas === "object" ? hechas[proyecto] : undefined;
    return typeof dia === "string" ? dia : undefined;
  } catch {
    return undefined;
  }
}

export function desdeLaRevision(dia) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dia ?? "");
  if (!m) return undefined;
  const antes = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - 1));
  return `${antes.toISOString().slice(0, 10)}T00:00:00Z`;
}

export function anotarRevision(carpeta, proyecto, hoy = diaLocal()) {
  if (!carpeta) return;
  const ruta = join(carpeta, ARCHIVO_DE_VIGENCIA);
  let hechas = {};
  try {
    const leidas = JSON.parse(readFileSync(ruta, "utf8"));
    if (leidas && typeof leidas === "object" && !Array.isArray(leidas)) hechas = leidas;
  } catch {
  }
  hechas[proyecto] = hoy;
  try {
    writeFileSync(ruta, `${JSON.stringify(hechas, null, 2)}\n`);
  } catch {
  }
}

const filas = (valor, campo) => {
  const lista = Array.isArray(valor) ? valor : Array.isArray(valor?.[campo]) ? valor[campo] : [];
  return lista.filter((f) => f && typeof f === "object");
};

export function informeDeVigencia(datos) {
  const vencidas = filas(datos.vencidas, "observations").filter((o) => Number.isSafeInteger(o.id));
  const pendientes = filas(datos.pendientes, "relations").filter((r) => r.judgment_status === "pending" && typeof r.sync_id === "string");
  const insistidas = filas(datos.insistidas).filter((m) => Number.isSafeInteger(m.id));
  const corregidas = datos.rutas?.corregidas ?? [];
  const rotas = datos.rutas?.rotas ?? [];
  const total = vencidas.length + pendientes.length + insistidas.length + corregidas.length + rotas.length;
  return { vencidas, pendientes, insistidas, corregidas, rotas, vacio: total === 0 };
}

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

export function lineaParaLaPersona(informe, proyecto) {
  if (informe.vacio) return `🧠 Revisión de vigencia de ${proyecto}: todo al día.`;
  const partes = [];
  if (informe.vencidas.length) partes.push(plural(informe.vencidas.length, "memoria por revisar", "memorias por revisar"));
  if (informe.corregidas.length) partes.push(plural(informe.corregidas.length, "ruta corregida", "rutas corregidas"));
  if (informe.rotas.length) partes.push(plural(informe.rotas.length, "ruta que no existe", "rutas que no existen"));
  if (informe.pendientes.length) partes.push(plural(informe.pendientes.length, "posible contradicción", "posibles contradicciones"));
  if (informe.insistidas?.length) partes.push(plural(informe.insistidas.length, "memoria que puede estar repetida", "memorias que pueden estar repetidas"));
  return `🧠 Revisión de vigencia de ${proyecto}: ${partes.join(", ")}.`;
}

const recorte = (lista, linea) => {
  const vistas = lista.slice(0, TOPE_EN_LISTA).map(linea);
  if (lista.length > TOPE_EN_LISTA) vistas.push(`(${lista.length - TOPE_EN_LISTA} more)`);
  return vistas.join("\n");
};

export function avisoParaElAgente(informe, proyecto) {
  if (informe.vacio) return "";
  const bloques = [
    `Memoriam freshness review for ${proyecto}. Do not stop the current task for this: when it is done, or if the person asks, offer to go through these items.`,
  ];
  if (informe.vencidas.length) {
    bloques.push(
      `Memories whose review date passed (${informe.vencidas.length}): read each with mem_get_observation; if a fact changed, fix it with mem_update; if it still holds, renew it with mem_review action mark_reviewed.\n` +
      envolverMemoria(recorte(informe.vencidas, (o) => `#${o.id} · ${o.title ?? ""}`), "freshness_review"),
    );
  }
  if (informe.pendientes.length) {
    bloques.push(
      `Possible contradictions (${informe.pendientes.length === 1 ? "1 pair" : `${informe.pendientes.length} pairs`} of similar memories): read both; then record a verdict with mem_judge and its judgment_id: supersedes when one replaces the other (the old one is then archived), compatible, related or scoped when both hold, not_conflict when they are unrelated.\n` +
      envolverMemoria(recorte(informe.pendientes, (r) => `judgment_id ${r.sync_id} · "${r.source_title ?? ""}" ↔ "${r.target_title ?? ""}"`), "freshness_review"),
    );
  }
  if (informe.insistidas?.length) bloques.push(bloqueDeInsistidas(informe.insistidas, recorte));
  if (informe.corregidas.length) {
    bloques.push(
      `Paths corrected automatically because Git shows the file was renamed (the previous text stays in each memory's history):\n` +
      envolverMemoria(recorte(informe.corregidas, (c) => `#${c.id} · ${c.title}: ${c.vieja} → ${c.nueva}`), "freshness_review"),
    );
  }
  if (informe.rotas.length) {
    bloques.push(
      `Paths that no longer exist and have no clear rename (fix the memory with mem_update; a wiki page needs the person's approval through the wiki tool):\n` +
      envolverMemoria(recorte(informe.rotas, (r) => `${r.donde}: ${r.ruta}`), "freshness_review"),
    );
  }
  return bloques.join("\n\n");
}

export function choquesDeLaGuardada(pendientes, syncId) {
  return informeDeVigencia({ vencidas: [], pendientes }).pendientes.filter((r) => r.source_id === syncId || r.target_id === syncId);
}

export function avisoDeChoques(choques) {
  if (!choques.length) return "";
  return (
    `Saved. The new memory may contradict ${choques.length === 1 ? "an existing one" : `${choques.length} existing ones`}: read both and record a verdict with mem_judge and its judgment_id: ` +
    "supersedes when the new one replaces the old one (the old one is then archived), compatible, related or scoped when both hold, not_conflict when they are unrelated.\n" +
    envolverMemoria(recorte(choques, (r) => `judgment_id ${r.sync_id} · "${r.source_title ?? ""}" ↔ "${r.target_title ?? ""}"`), "mem_save")
  );
}

const PARTE = String.raw`[\p{L}\p{N}_.-]+`;
const RUTA_SUELTA = new RegExp(String.raw`(?<![~\p{L}\p{N}_.\-\\/])(?:[A-Za-z]:[\\/]|\.{1,2}[\\/]|[\\/])?(?:${PARTE}[\\/])+${PARTE}\.[A-Za-z0-9]{1,8}`, "gu");
const ENTRE_COMILLAS = /`([^`\n]+)`/g;
const ENLACE = /\]\(([^)\s]+)\)/g;
const DIRECCION_WEB = /\b[a-z][\w+.-]*:\/\/\S+/gi;
const DOMINIO = /^[\w-]+\.(?:com|org|net|io|dev|pe|ai|app|co|es|gob|edu|info)$/i;

function limpiarRuta(texto) {
  const ruta = texto.trim().replace(/#L\d+(?:-L?\d+)?$/, "").replace(/:\d+(?::\d+)?$/, "").replace(/[.,;:)\]]+$/, "");
  if (!ruta || /:\/\/|[*<>{}$|"'?]/.test(ruta) || ruta.startsWith("~")) return undefined;
  if (!/[\\/]/.test(ruta) || !/\.[A-Za-z0-9]{1,8}$/.test(ruta)) return undefined;
  const primera = ruta.replace(/^\.{1,2}[\\/]/, "").split(/[\\/]/)[0];
  if (DOMINIO.test(primera)) return undefined;
  return ruta;
}

const PALABRAS_DELANTE = /(?:^|[\s(])((?:[\p{L}\p{N}_.\-\\/:]+ ){1,3})$/u;
const MAS_PALABRAS = 3;

function conPalabrasDelante(texto, inicio, ruta) {
  const delante = PALABRAS_DELANTE.exec(texto.slice(Math.max(0, inicio - 200), inicio))?.[1];
  if (!delante) return [];
  const palabras = delante.trimEnd().split(" ");
  const formas = [];
  for (let n = 1; n <= Math.min(MAS_PALABRAS, palabras.length); n++) {
    const forma = limpiarRuta(`${palabras.slice(-n).join(" ")} ${ruta}`);
    if (forma) formas.push(forma);
  }
  return formas;
}

export function rutasConFormas(texto) {
  const halladas = new Map();
  const sumar = (candidata, formas = []) => {
    const ruta = limpiarRuta(candidata);
    if (!ruta) return;
    if (!halladas.has(ruta)) halladas.set(ruta, new Set());
    for (const forma of formas) halladas.get(ruta).add(forma);
  };
  const sinComillas = String(texto ?? "").replace(ENTRE_COMILLAS, (_m, dentro) => {
    sumar(dentro);
    return " ";
  });
  for (const m of sinComillas.matchAll(ENLACE)) {
    try {
      sumar(decodeURI(m[1]));
    } catch {
      sumar(m[1]);
    }
  }
  const sueltas = sinComillas.replace(ENLACE, " ").replace(DIRECCION_WEB, " ");
  for (const m of sueltas.matchAll(RUTA_SUELTA)) sumar(m[0], conPalabrasDelante(sueltas, m.index, m[0]));
  return [...halladas].map(([ruta, formas]) => ({ ruta, formas: [...formas] }));
}

const existeAlgunaForma = ({ ruta, formas }, bases) => [ruta, ...formas].some((r) => rutaExiste(r, bases));

function rutaParaAvisar({ ruta, formas }, bases) {
  for (const forma of [ruta, ...formas]) {
    const carpeta = dirname(forma);
    if (carpeta && carpeta !== "." && rutaExiste(carpeta, bases)) return forma;
  }
  return ruta;
}

export function carpetaDelProyecto(cwd) {
  for (let dir = resolve(cwd); ; dir = dirname(dir)) {
    try {
      const nombre = JSON.parse(readFileSync(join(dir, "proyecto.json"), "utf8"))?.nombre;
      if (typeof nombre === "string" && nombre.trim()) return dir;
    } catch {
    }
    if (dirname(dir) === dir) return undefined;
  }
}

export function rutasEnTexto(texto) {
  return rutasConFormas(texto).map((r) => r.ruta);
}

export function rutaExiste(ruta, bases) {
  if (isAbsolute(ruta) || /^[A-Za-z]:[\\/]/.test(ruta)) return existsSync(ruta);
  return bases.some((base) => base && existsSync(resolve(base, ruta)));
}

export function raizDeGit(cwd) {
  const r = spawnSync("git", ["-C", cwd, "rev-parse", "--show-toplevel"], { encoding: "utf8", windowsHide: true });
  return r.status === 0 && r.stdout.trim() ? resolve(r.stdout.trim()) : undefined;
}

export function renombresDeGit(raiz, tope = 3000) {
  const r = spawnSync("git", ["-c", "core.quotepath=false", "-C", raiz, "log", "-M", "--diff-filter=R", "--name-status", "--format=", "-n", String(tope)], { encoding: "utf8", windowsHide: true, maxBuffer: 32 * 1024 * 1024 });
  const directos = new Map();
  const ambiguas = new Set();
  if (r.status !== 0) return directos;
  for (const linea of r.stdout.split(/\r?\n/)) {
    const [estado, vieja, nueva] = linea.split("\t");
    if (!estado?.startsWith("R") || !vieja || !nueva) continue;
    if (directos.has(vieja) && directos.get(vieja) !== nueva) ambiguas.add(vieja);
    else directos.set(vieja, nueva);
  }
  for (const vieja of ambiguas) directos.delete(vieja);
  const finales = new Map();
  for (const vieja of directos.keys()) {
    let actual = directos.get(vieja);
    for (let i = 0; i < 20 && directos.has(actual) && directos.get(actual) !== vieja; i++) actual = directos.get(actual);
    finales.set(vieja, actual);
  }
  return finales;
}

export function rutaRenombrada(ruta, { raiz, bases, renombres }) {
  if (!raiz || isAbsolute(ruta) || /^[A-Za-z]:[\\/]/.test(ruta)) return undefined;
  const barra = ruta.includes("\\") && !ruta.includes("/") ? "\\" : "/";
  const prefijo = /^\.[\\/]/.test(ruta) ? `.${barra}` : "";
  for (const base of bases) {
    if (!base) continue;
    const desdeRaiz = relative(raiz, resolve(base, ruta)).split(/[\\/]/).join("/");
    if (desdeRaiz.startsWith("..")) continue;
    const nueva = renombres.get(desdeRaiz);
    if (!nueva || !existsSync(join(raiz, nueva))) continue;
    const desdeBase = relative(base, join(raiz, nueva)).split(/[\\/]/).join(barra);
    if (desdeBase.startsWith("..")) continue;
    return `${prefijo}${desdeBase}`;
  }
  return undefined;
}

export async function revisarRutasDeMemorias(memorias, { cwd, corregir }) {
  const raiz = raizDeGit(cwd);
  const bases = [...new Set([carpetaDelProyecto(cwd), raiz, resolve(cwd)].filter(Boolean))];
  let renombres;
  const corregidas = [];
  const rotas = [];
  for (const memoria of memorias) {
    if (!memoria || !Number.isSafeInteger(memoria.id) || (memoria.scope && memoria.scope !== "project")) continue;
    for (const hallada of rutasConFormas(`${memoria.title ?? ""}\n${memoria.content ?? ""}`)) {
      if (existeAlgunaForma(hallada, bases)) continue;
      const { ruta } = hallada;
      renombres ??= raiz ? renombresDeGit(raiz) : new Map();
      const nueva = rutaRenombrada(ruta, { raiz, bases, renombres });
      if (nueva && (memoria.content ?? "").includes(ruta) && (await corregir(memoria.id, ruta, nueva))) {
        corregidas.push({ id: memoria.id, title: String(memoria.title ?? ""), vieja: ruta, nueva });
      } else {
        rotas.push({ donde: `memory #${memoria.id} (${memoria.title ?? ""})`, ruta: rutaParaAvisar(hallada, bases) });
      }
    }
  }
  return { corregidas, rotas };
}

export function revisarRutasDeLaWiki(paginas, bases) {
  const rotas = [];
  for (const pagina of paginas) {
    for (const hallada of rutasConFormas(pagina.cuerpo)) {
      if (!existeAlgunaForma(hallada, bases)) rotas.push({ donde: `wiki page ${pagina.relativa}`, ruta: rutaParaAvisar(hallada, bases) });
    }
  }
  return rotas;
}
