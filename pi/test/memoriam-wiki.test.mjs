import test from "node:test";
import { borrar } from "./support/borrar.mjs";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { anotarRespuesta, escribirPagina, leerPagina, listarPaginas, nombreDePagina, paginasRelacionadas, PAGINA_RESPUESTAS, partirFicha } from "../wiki/wiki.ts";

const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", ...a], { cwd, encoding: "utf8" }).trim();
const PLANTILLA = join(import.meta.dirname, "..", "..", "plantilla-comun", "wiki");
function parteComun({ indexViejo = false } = {}) {
  const c = mkdtempSync(join(tmpdir(), "memoriam-wiki-"));
  mkdirSync(join(c, "wiki"));
  const poner = (n, t) => writeFileSync(join(c, "wiki", n), t.replace(/\{\{proyecto\}\}/g, "26_11_N09 Prueba").replace(/\{\{marca\}\}/g, "2026-11-19T13:00:00-05:00").replace(/\{\{cuando\}\}/g, "19/11/2026 a las 13:00 hrs"));
  for (const n of ["log.md", "gaps.md"]) poner(n, readFileSync(join(PLANTILLA, n), "utf8"));
  poner("index.md", indexViejo ? "---\ntype: index\ntitle: Mapa de la wiki de {{proyecto}}\ntimestamp: {{marca}}\n---\n\n# Mapa de la wiki de {{proyecto}}\n\n| Página | Qué contiene |\n| --- | --- |\n" : readFileSync(join(PLANTILLA, "index.md"), "utf8"));
  git(c, "init", "-q", "-b", "main"); git(c, "add", "-A"); git(c, "commit", "-q", "-m", "Inicio del proyecto");
  return c;
}
const hora = (h, m) => new Date(2026, 10, 19, h, m, 5);

test("nombre de página: sin tildes, en minúsculas y con guiones", () => {
  assert.equal(nombreDePagina("Reglas del Descuento: tope y morosidad"), "reglas-del-descuento-tope-y-morosidad");
  assert.equal(nombreDePagina("Ñandú ¡Año 2026!"), "nandu-ano-2026");
});

test("crear: página con ficha OKF, mapa y registro con fecha y hora, y un commit solo con esos tres archivos", () => {
  const c = parteComun();
  try {
    writeFileSync(join(c, "otro.txt"), "cambio de la persona, sin guardar");
    const r = escribirPagina(c, { titulo: "Reglas del descuento", descripcion: "Tope de 200 por pedido y cuándo se deja de aplicar.", cuerpo: "- Tope: 200.\n- Se deja de fiar al llegar al tope.", etiquetas: ["descuento"] }, hora(14, 30));
    assert.equal(r.accion, "creada");
    assert.equal(r.relativa, "reglas-del-descuento.md");
    assert.equal(r.guardado, "guardado");
    const texto = readFileSync(r.ruta, "utf8");
    assert.match(texto, /^---\ntype: article\ntitle: Reglas del descuento\ndescription: Tope de 200 por pedido y cuándo se deja de aplicar\.\ntags: \["descuento"\]\ntimestamp: 2026-11-19T14:30:05[+-]\d\d:\d\d\n---\n\n# Reglas del descuento\n\n- Tope: 200\./);
    const mapa = readFileSync(join(c, "wiki", "index.md"), "utf8");
    assert.ok(mapa.startsWith("# Mapa de la wiki de 26_11_N09 Prueba"), "conserva el encabezado");
    assert.match(mapa, /\| \[Reglas del descuento\]\(reglas-del-descuento\.md\) \| Tope de 200 por pedido y cuándo se deja de aplicar\. \| 19\/11\/2026 a las 14:30 hrs \|/);
    const log = readFileSync(join(c, "wiki", "log.md"), "utf8");
    const lineas = log.split("\n").filter((l) => l.startsWith("* "));
    assert.equal(lineas[0], "* 19/11/2026 a las 14:30 hrs: creada [Reglas del descuento](reglas-del-descuento.md)", "lo más nuevo arriba");
    assert.match(lineas[1], /wiki creada con la plantilla estándar/);
    assert.match(log, /timestamp: 2026-11-19T14:30:05/);
    assert.equal(git(c, "log", "-1", "--format=%s"), "Wiki: Reglas del descuento (creada)");
    assert.deepEqual(git(c, "show", "--name-only", "--format=", "HEAD").split("\n").sort(), ["wiki/index.md", "wiki/log.md", "wiki/reglas-del-descuento.md"]);
    assert.match(git(c, "status", "--porcelain"), /\?\? otro\.txt/, "el cambio de la persona no se guardó");
  } finally { borrar(c, { carpeta: true }); }
});

test("corregir: una sola fila en el mapa, el registro suma 'corregida' arriba y la marca cambia", () => {
  const c = parteComun();
  try {
    escribirPagina(c, { titulo: "Reglas del descuento", descripcion: "Tope.", cuerpo: "- Tope: 200." }, hora(14, 30));
    const r = escribirPagina(c, { titulo: "Reglas del descuento", descripcion: "Tope y morosidad.", cuerpo: "- Tope: 200.\n- Moroso: más de un mes." }, hora(15, 10));
    assert.equal(r.accion, "corregida");
    const p = leerPagina(c, "reglas-del-descuento.md");
    assert.equal(p.descripcion, "Tope y morosidad.");
    assert.match(p.timestamp, /^2026-11-19T15:10:05/);
    const mapa = readFileSync(join(c, "wiki", "index.md"), "utf8");
    assert.equal((mapa.match(/reglas-del-descuento\.md/g) ?? []).length, 1);
    assert.match(mapa, /15:10 hrs/);
    const lineas = readFileSync(join(c, "wiki", "log.md"), "utf8").split("\n").filter((l) => l.startsWith("* "));
    assert.match(lineas[0], /^\* 19\/11\/2026 a las 15:10 hrs: corregida \[Reglas del descuento\]/);
    assert.match(lineas[1], /14:30 hrs: creada/);
    assert.equal(git(c, "status", "--porcelain"), "");
  } finally { borrar(c, { carpeta: true }); }
});

test("igual: sin cambios no escribe, no anota ni guarda", () => {
  const c = parteComun();
  try {
    const datos = { titulo: "Reglas del descuento", descripcion: "Tope.", cuerpo: "- Tope: 200." };
    escribirPagina(c, datos, hora(14, 30));
    const commits = git(c, "rev-list", "--count", "HEAD");
    const log = readFileSync(join(c, "wiki", "log.md"), "utf8");
    const r = escribirPagina(c, datos, hora(16, 0));
    assert.equal(r.accion, "igual");
    assert.equal(git(c, "rev-list", "--count", "HEAD"), commits);
    assert.equal(readFileSync(join(c, "wiki", "log.md"), "utf8"), log);
  } finally { borrar(c, { carpeta: true }); }
});

test("tema: la página va en su carpeta y el mapa la enlaza con su ruta", () => {
  const c = parteComun();
  try {
    const r = escribirPagina(c, { titulo: "Proveedores", descripcion: "Alicorp y Gloria.", cuerpo: "| Proveedor |\n|---|\n| Alicorp |", tema: "Compras" }, hora(14, 40));
    assert.equal(r.relativa, "compras/proveedores.md");
    assert.ok(existsSync(join(c, "wiki", "compras", "proveedores.md")));
    assert.match(readFileSync(join(c, "wiki", "index.md"), "utf8"), /\[Proveedores\]\(compras\/proveedores\.md\)/);
    assert.deepEqual(listarPaginas(c).map((p) => p.relativa), ["compras/proveedores.md"]);
  } finally { borrar(c, { carpeta: true }); }
});

test("datos que no sirven: título vacío, nombre reservado o sin descripción lanzan y no tocan nada", () => {
  const c = parteComun();
  try {
    const antes = git(c, "rev-list", "--count", "HEAD");
    assert.throws(() => escribirPagina(c, { titulo: "  ", descripcion: "x", cuerpo: "" }), /título/);
    assert.throws(() => escribirPagina(c, { titulo: "Index", descripcion: "x", cuerpo: "" }), /reservado/);
    assert.throws(() => escribirPagina(c, { titulo: "Log", descripcion: "x", cuerpo: "" }), /reservado/);
    assert.throws(() => escribirPagina(c, { titulo: "Algo", descripcion: " ", cuerpo: "" }), /descripción/);
    assert.equal(git(c, "rev-list", "--count", "HEAD"), antes);
    assert.equal(git(c, "status", "--porcelain"), "");
  } finally { borrar(c, { carpeta: true }); }
});

test("textos difíciles en la ficha (dos puntos, comillas) se leen igual; el cuerpo con su propio título no se duplica", () => {
  const c = parteComun();
  try {
    escribirPagina(c, { titulo: 'Horario: "de 7 a 22"', descripcion: "Lunes a sábado: 7:00 a 22:00.", cuerpo: '# Horario: "de 7 a 22"\n\nDomingo cerrado.' }, hora(14, 50));
    const p = listarPaginas(c)[0];
    assert.equal(p.titulo, 'Horario: "de 7 a 22"');
    assert.equal(p.descripcion, "Lunes a sábado: 7:00 a 22:00.");
    assert.equal(p.cuerpo, "Domingo cerrado.");
    assert.equal((readFileSync(p.ruta, "utf8").match(/^# /gm) ?? []).length, 1);
  } finally { borrar(c, { carpeta: true }); }
});

test("un mapa viejo con ficha queda sin ficha al rearmarse, conservando su título", () => {
  const c = parteComun({ indexViejo: true });
  try {
    escribirPagina(c, { titulo: "Reglas del descuento", descripcion: "Tope.", cuerpo: "x" }, hora(14, 30));
    const mapa = readFileSync(join(c, "wiki", "index.md"), "utf8");
    assert.ok(!mapa.startsWith("---"), "sin ficha");
    assert.deepEqual(partirFicha(mapa).campos, {});
    assert.ok(mapa.startsWith("# Mapa de la wiki de 26_11_N09 Prueba"));
    assert.match(mapa, /\| Página \| Qué contiene \| Actualizada \|/);
  } finally { borrar(c, { carpeta: true }); }
});

test("relaciones: desde una página sigue sus enlaces y las que la enlazan, nivel por nivel y sin repetir", () => {
  const c = parteComun();
  try {
    const poner = (titulo, cuerpo, tema) => escribirPagina(c, { titulo, descripcion: `Sobre ${titulo}.`, cuerpo, tema }, hora(15, 0));
    poner("Ventas", "Ver [Precios](precios.md) y [la web](https://ejemplo.com) y [un ancla](#arriba).");
    poner("Precios", "Dependen de [Costos](compras/costos.md) y de [Ventas](ventas.md#detalle).");
    poner("Costos", "Vuelve a [Precios](../precios.md) y a [Proveedores](proveedores.md).", "compras");
    poner("Proveedores", "Sin enlaces.", "compras");
    poner("Caja", "Cuadra con [Ventas](ventas.md).");
    poner("Suelta", "Nada que ver.");
    const uno = paginasRelacionadas(c, "ventas.md", 1);
    assert.deepEqual(uno.map((r) => [r.pagina.relativa, r.nivel, r.como]), [["precios.md", 1, "enlaza"], ["caja.md", 1, "la enlaza"]]);
    const dos = paginasRelacionadas(c, "ventas.md", 2);
    assert.deepEqual(dos.map((r) => [r.pagina.relativa, r.nivel]), [["precios.md", 1], ["caja.md", 1], ["compras/costos.md", 2]], "Costos llega por Precios; Ventas no vuelve; un enlace con .. sube de carpeta");
    assert.equal(dos.find((r) => r.pagina.relativa === "compras/costos.md").desde, "precios.md");
    const tres = paginasRelacionadas(c, "ventas.md", 3);
    assert.deepEqual(tres.map((r) => r.pagina.relativa), ["precios.md", "caja.md", "compras/costos.md", "compras/proveedores.md"], "un enlace dentro de un tema se lee desde su carpeta");
    assert.equal(paginasRelacionadas(c, "ventas.md", 9).length, 4, "más de 3 niveles cuenta como 3");
    assert.deepEqual(paginasRelacionadas(c, "suelta.md", 3), []);
    assert.deepEqual(paginasRelacionadas(c, "no-existe.md", 2), []);
  } finally { borrar(c, { carpeta: true }); }
});

test("preguntas respondidas: una página con lo más nuevo arriba; la misma pregunta cambia su respuesta sin repetirse", () => {
  const c = parteComun();
  try {
    const r1 = anotarRespuesta(c, { pregunta: "¿Abre los feriados?", respuesta: "No.", fuente: "pregunta H1" }, hora(9, 0));
    assert.equal(r1.relativa, PAGINA_RESPUESTAS);
    assert.equal(r1.accion, "creada");
    anotarRespuesta(c, { pregunta: "¿Cuál es el tope de crédito?", respuesta: "200 por cliente." }, hora(10, 0));
    let p = leerPagina(c, PAGINA_RESPUESTAS);
    assert.equal(p.titulo, "Preguntas respondidas");
    assert.match(p.cuerpo, /^## ¿Cuál es el tope de crédito\?\n\n200 por cliente\.\n\n_Respondida el 19\/11\/2026 a las 10:00 hrs\._\n\n## ¿Abre los feriados\?\n\nNo\.\n\n_Respondida el 19\/11\/2026 a las 09:00 hrs · pregunta H1\._$/);
    const r3 = anotarRespuesta(c, { pregunta: "¿abre  los feriados?", respuesta: "Solo el 28 de julio." }, hora(11, 0));
    assert.equal(r3.accion, "corregida");
    p = leerPagina(c, PAGINA_RESPUESTAS);
    assert.equal(p.cuerpo.match(/feriados/g).length, 1, "no se repite la pregunta");
    assert.match(p.cuerpo, /^## ¿abre {2}los feriados\?\n\nSolo el 28 de julio\./, "la corregida sube arriba");
    assert.throws(() => anotarRespuesta(c, { pregunta: " ", respuesta: "x" }), /pregunta/);
  } finally { borrar(c, { carpeta: true }); }
});
