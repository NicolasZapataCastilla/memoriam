import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { envolverMemoria } from "./entre-marcas.js";

const VACIAS = new Set([
  "a", "al", "ante", "con", "de", "del", "el", "en", "entre", "es", "la", "las", "lo", "los", "para", "por", "que", "se", "sin", "su", "sus", "un", "una", "uno", "unos", "unas", "y", "o", "u", "e", "como", "cada", "mas", "muy", "ya",
  "an", "and", "as", "at", "be", "by", "for", "from", "in", "into", "is", "it", "its", "of", "on", "or", "the", "to", "with", "when", "how", "what", "why",
]);

export function palabrasDelTitulo(titulo) {
  const plano = String(titulo ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return new Set(plano.split(/[^\p{L}\p{N}]+/u).filter((p) => p && !VACIAS.has(p)));
}

export function mismoTema(tituloA, tituloB) {
  const a = palabrasDelTitulo(tituloA);
  const b = palabrasDelTitulo(tituloB);
  if (a.size === 0 || b.size === 0) return false;
  const [chico, grande] = a.size <= b.size ? [a, b] : [b, a];
  return [...chico].every((p) => grande.has(p));
}

export function claveDelGuardado(proyecto, alcance, titulo) {
  return `${proyecto ?? ""}|${alcance ?? ""}|${[...palabrasDelTitulo(titulo)].sort().join(" ")}`;
}

export const ARCHIVO_DEL_CANDADO = "memoriam-candado.json";

function leerMarcas(carpeta) {
  try {
    const leidas = JSON.parse(readFileSync(join(carpeta, ARCHIVO_DEL_CANDADO), "utf8"));
    return leidas && typeof leidas === "object" && !Array.isArray(leidas) ? leidas : {};
  } catch {
    return {};
  }
}

function escribirMarcas(carpeta, marcas) {
  try {
    writeFileSync(join(carpeta, ARCHIVO_DEL_CANDADO), `${JSON.stringify(marcas, null, 2)}\n`);
  } catch {
  }
}

export function anotarInsistida(carpeta, proyecto, marca) {
  if (!carpeta || !proyecto) return;
  const marcas = leerMarcas(carpeta);
  const previas = Array.isArray(marcas[proyecto]) ? marcas[proyecto] : [];
  marcas[proyecto] = [...previas, { id: marca.id, title: String(marca.title ?? ""), parecidas: (marca.parecidas ?? []).map((p) => ({ id: p.id, title: String(p.title ?? "") })) }];
  escribirMarcas(carpeta, marcas);
}

export function tomarInsistidas(carpeta, proyecto) {
  if (!carpeta || !proyecto) return [];
  const marcas = leerMarcas(carpeta);
  const lista = Array.isArray(marcas[proyecto]) ? marcas[proyecto] : [];
  if (!lista.length) return [];
  delete marcas[proyecto];
  escribirMarcas(carpeta, marcas);
  return lista;
}

export const lineaDeInsistida = (m) => `#${m.id} · ${m.title} ↔ ${(m.parecidas ?? []).map((p) => `#${p.id} · ${p.title}`).join(", ")}`;

const claveNormal = (clave) => (typeof clave === "string" ? clave.trim().toLowerCase() : "");

export function revisarCandado(guardado, encontradas) {
  const filas = Array.isArray(encontradas) ? encontradas.filter((f) => f && Number.isSafeInteger(f.id)) : [];
  const delAlcance = filas.filter((f) => !f.scope || f.scope === guardado.scope);
  const clave = claveNormal(guardado.topic_key);
  if (clave && delAlcance.some((f) => claveNormal(f.topic_key) === clave)) return { bloqueado: false };
  const parecidas = delAlcance.filter((f) => mismoTema(guardado.title, f.title));
  const distintas = new Set(Array.isArray(guardado.distinct_from) ? guardado.distinct_from.map(Number) : []);
  const faltan = parecidas.filter((f) => !distintas.has(f.id));
  if (faltan.length === 0) return { bloqueado: false };
  return { bloqueado: true, parecidas: parecidas.map((f) => ({ id: f.id, title: String(f.title ?? ""), topic_key: f.topic_key ?? undefined })) };
}

export function avisoDeCandado(parecidas) {
  const lista = parecidas.map((f) => `#${f.id} · ${f.title}${f.topic_key ? ` · topic_key: ${f.topic_key}` : ""}`).join("\n");
  const ids = parecidas.map((f) => f.id).join(", ");
  return (
    "Not saved: memory already has this topic, and the lock against duplicates stopped the save. " +
    "Read the memories below with mem_get_observation, then tell the person which one already covers it and ask what to do, in plain words without tool names; do not decide alone. " +
    "If they want that memory updated, use mem_update (keep its topic_key). " +
    `If they want it kept apart because the topic is truly different, call mem_save again with distinct_from: [${ids}] naming every memory listed here.\n\n` +
    envolverMemoria(lista, "mem_save")
  );
}

const QUE_HACER_CON_INSISTIDA =
  "If it repeats one of them, tell the person and, only if they agree, merge what is new into the right one with mem_update and delete the copy with mem_delete; if it is a different topic, nothing else is needed.";

export function avisoDeInsistida(parecidas) {
  return (
    "Saved although the lock against duplicates found memories with a similar title, because the same save was repeated. " +
    `It is marked for the next freshness review. ${QUE_HACER_CON_INSISTIDA}\n` +
    envolverMemoria(parecidas.map((f) => `#${f.id} · ${f.title}`).join("\n"), "mem_save")
  );
}

export function bloqueDeInsistidas(lista, recortar) {
  return (
    `Saved although the lock against duplicates found memories with a similar title (${lista.length}): read each one with its similar ones. ${QUE_HACER_CON_INSISTIDA}\n` +
    envolverMemoria(recortar(lista, lineaDeInsistida), "freshness_review")
  );
}
