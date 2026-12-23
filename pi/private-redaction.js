const PRIVATE_TAG_PATTERN = /<(\/?)private>/gi;

export const CLAVE_OCULTA = "[CLAVE OCULTA]";

const PATRONES_DE_CLAVES = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /\bgithub_pat_[A-Za-z0-9_]{40,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{30,}/g,
  /\bsk-ant-[A-Za-z0-9_-]{20,}/g,
  /\bsk-[A-Za-z0-9_-]{20,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bAIza[0-9A-Za-z_-]{35}/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
];

const PORTADOR = /\b(Bearer\s+)[A-Za-z0-9._~+/=-]{20,}/g;

const ASIGNACION = /\b([A-Za-z0-9_]*(?:api[_-]?key|access[_-]?key|secret|token|password|passwd|clave|contrase(?:ñ|n)a)[A-Za-z0-9_]*)(["']?\s*[:=]\s*["']?)([^\s"',;]{8,})/gi;

const REFERENCIA = /^(?:process\.env|import\.meta|os\.environ|env\.|\$|%|<|\[CLAVE OCULTA\])/i;

const ES_LLAMADA = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*\(/;

const NOMBRE_CON_VERSION = /^[a-z]{2,}(?:[.:_/-][a-z]{2,})+[.:_/-]v\d{1,3}$/;

const TEXTO_ARMADO = /^`[A-Za-z/_.:-]*\$\{/;

const PARECE_CLAVE = (valor) =>
  /\d/.test(valor) || (valor.length >= 20 && /[a-z]/.test(valor) && /[A-Z]/.test(valor));

export function redactSecrets(value) {
  let texto = value;
  for (const patron of PATRONES_DE_CLAVES) texto = texto.replace(patron, CLAVE_OCULTA);
  texto = texto.replace(PORTADOR, (_, palabra) => `${palabra}${CLAVE_OCULTA}`);
  texto = texto.replace(ASIGNACION, (todo, nombre, separador, valor) =>
    REFERENCIA.test(valor) || ES_LLAMADA.test(valor) || NOMBRE_CON_VERSION.test(valor) || TEXTO_ARMADO.test(valor) || !PARECE_CLAVE(valor) ? todo : `${nombre}${separador}${CLAVE_OCULTA}`);
  texto = texto.replace(EN_PALABRAS, (todo, frase, comilla, valor) => {
    const limpio = valor.replace(/[.!?]+$/, "");
    if (valor.startsWith("[CLAVE") || REFERENCIA.test(limpio) || ES_LLAMADA.test(limpio) || !PARECE_CONTRASENA(limpio)) return todo;
    return `${frase}${comilla}${CLAVE_OCULTA}${valor.slice(limpio.length)}`;
  });
  return texto;
}

const EN_PALABRAS = /\b((?:contrase(?:ñ|n)a|clave|password|passcode|passwd|pin|c[oó]digo\s+de\s+acceso)(?:\s+(?:del?|de\s+la|para|of|for)\s+[^\s,.;:]{1,30}){0,2}(?:\s+(?:es|era|ser[aá]|sería|is|was)\s*:?\s*|\s*:\s*))(["“'«]?)([^\s"”'»,;]{4,})/giu;

const PARECE_CONTRASENA = (valor) =>
  !/^[A-Z][A-Z0-9_]*$/.test(valor) &&
  !/[()[\]{}<>`=;]/.test(valor) &&
  (/\d/.test(valor) || /[!@#$%^&*+?~]/.test(valor) || (valor.length >= 8 && /\p{Ll}/u.test(valor) && /\p{Lu}/u.test(valor)));

function redactPrivateBlocks(value) {
  const open = [], blocks = [];
  let first = -1;
  for (const tag of value.matchAll(PRIVATE_TAG_PATTERN)) {
    if (!tag[1]) {
      open.push(tag.index);
      if (first < 0) first = tag.index;
      continue;
    }
    if (open.length === 0) continue;
    let start = open.pop();
    if (first >= 0) start = first;
    first = -1;
    while (blocks.length > 0 && blocks[blocks.length - 1][1] > start) start = Math.min(start, blocks.pop()[0]);
    blocks.push([start, tag.index + tag[0].length]);
  }
  let result = "", copied = 0;
  for (const [start, end] of blocks) {
    result += value.slice(copied, start) + "[REDACTED]";
    copied = end;
  }
  return result + value.slice(copied);
}

export function redactPrivateTags(value) {
  return redactSecrets(redactPrivateBlocks(value));
}

export function redactUrlPath(path) {
  const redactedPath = redactPrivateTags(path);
  try {
    const url = new URL(redactedPath, "http://engram.local");
    const redactedParams = new URLSearchParams();
    for (const [key, value] of url.searchParams.entries()) {
      redactedParams.append(key, redactPrivateTags(value));
    }
    const query = redactedParams.toString();
    return `${url.pathname}${query ? `?${query}` : ""}${url.hash}`;
  } catch {
    return redactedPath;
  }
}

export function redactValue(value) {
  if (typeof value === "string") return redactPrivateTags(value);
  if (Array.isArray(value)) return value.map((entry) => redactValue(entry));
  if (value && typeof value === "object") {
    const redacted = {};
    for (const [key, entry] of Object.entries(value)) {
      redacted[key] = redactValue(entry);
    }
    return redacted;
  }
  return value;
}
