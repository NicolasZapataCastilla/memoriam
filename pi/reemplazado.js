export function archivadas(relaciones) {
  const validas = (Array.isArray(relaciones) ? relaciones : []).filter((r) =>
    r && r.relation === "supersedes" && r.judgment_status === "judged"
    && typeof r.source_id === "string" && r.source_id && typeof r.target_id === "string" && r.target_id
    && r.source_id !== r.target_id && typeof r.source_title === "string" && r.source_title.trim());
  const reemplaza = new Map();
  for (const r of validas) {
    if (!reemplaza.has(r.source_id)) reemplaza.set(r.source_id, new Set());
    reemplaza.get(r.source_id).add(r.target_id);
  }
  const llega = (desde, hasta) => {
    const vistas = new Set([desde]);
    const pendientes = [desde];
    while (pendientes.length) {
      for (const siguiente of reemplaza.get(pendientes.pop()) ?? []) {
        if (siguiente === hasta) return true;
        if (!vistas.has(siguiente)) {
          vistas.add(siguiente);
          pendientes.push(siguiente);
        }
      }
    }
    return false;
  };
  const mapa = new Map();
  for (const r of validas) {
    if (llega(r.target_id, r.source_id)) continue;
    if (!mapa.has(r.target_id)) mapa.set(r.target_id, { por: r.source_title, porId: r.source_id });
  }
  return mapa;
}

const filasDe = (datos) => (Array.isArray(datos) ? datos : Array.isArray(datos?.results) ? datos.results : undefined);

export function archivarBusqueda(datos, mapa, incluir = false) {
  const filas = filasDe(datos);
  if (!filas || mapa.size === 0) return { datos, ocultas: 0, alFinal: 0 };
  const esVieja = (f) => f && typeof f.sync_id === "string" && mapa.has(f.sync_id);
  const vigentes = filas.filter((f) => !esVieja(f));
  const viejas = filas.filter(esVieja);
  if (viejas.length === 0) return { datos, ocultas: 0, alFinal: 0 };
  const nuevas = incluir ? [...vigentes, ...viejas.map((f) => ({ ...f, superseded_by: mapa.get(f.sync_id).por }))] : vigentes;
  const resultado = Array.isArray(datos) ? nuevas : { ...datos, results: nuevas };
  return { datos: resultado, ocultas: incluir ? 0 : viejas.length, alFinal: incluir ? viejas.length : 0 };
}

export function avisoDeBusqueda({ ocultas, alFinal }) {
  if (ocultas > 0) {
    return `${ocultas} superseded ${ocultas === 1 ? "memory was" : "memories were"} archived and left out: a newer memory replaced ${ocultas === 1 ? "it" : "them"}. Search again with include_superseded: true only if you need the history.`;
  }
  if (alFinal > 0) {
    return `The last ${alFinal === 1 ? "result is" : `${alFinal} results are`} superseded (see superseded_by): history only, not current.`;
  }
  return "";
}

export function avisoDeObservacion(observacion, mapa) {
  const sync = observacion && typeof observacion === "object" ? observacion.sync_id : undefined;
  const entrada = typeof sync === "string" ? mapa.get(sync) : undefined;
  if (!entrada) return "";
  return `This memory is superseded: the memory titled "${entrada.por}" replaced it. Treat it as history, not as current; find the current one with mem_search.`;
}

export function avisoDeContexto(contexto, relaciones, mapa) {
  if (typeof contexto !== "string" || !contexto || mapa.size === 0) return "";
  const titulos = new Map();
  for (const r of Array.isArray(relaciones) ? relaciones : []) {
    if (r && mapa.has(r.target_id) && typeof r.target_title === "string" && r.target_title.trim()) titulos.set(r.target_id, r.target_title);
  }
  const lineas = [];
  for (const [sync, titulo] of titulos) {
    if (contexto.includes(`**${titulo}**`)) lineas.push(`- "${titulo}", replaced by "${mapa.get(sync).por}"`);
  }
  if (lineas.length === 0) return "";
  return `Superseded memories in the context above: they are history, not current. Do not act on them:\n${lineas.join("\n")}`;
}

export const AVISO_SIN_COMPROBAR = "Memoriam could not check which memories are superseded; an older memory may appear as if it were current.";
