import test from "node:test";
import { borrar } from "./support/borrar.mjs";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crearNota, leerNota, notasEnProceso, cerrarNota, rutaNota, partirNota, reemplazarSeccion, tareasDisponibles, usaDependencias, EN_PROCESO, CULMINADO } from "../estado/nota.ts";

const carpeta = () => mkdtempSync(join(tmpdir(), "memoriam-nota-"));

test("crea la nota con cabecera, título y las cinco secciones", () => {
  const c = carpeta();
  try {
    const { ruta, nueva } = crearNota(c, { id: "descuento-por-volumen", nombre: "Descuento por volumen", autor: "Persona 1", rama: "proposito-descuento-por-volumen" });
    assert.equal(nueva, true);
    assert.equal(ruta, rutaNota(c, "descuento-por-volumen"));
    const n = leerNota(ruta);
    assert.equal(n.cabecera.autor, "Persona 1");
    assert.equal(n.cabecera.rama, "proposito-descuento-por-volumen");
    assert.equal(n.cabecera.estado, EN_PROCESO);
    assert.equal(n.titulo, "Descuento por volumen");
    for (const s of ["Intención", "Alcance", "Lista", "Evidencia", "Siguiente paso"]) assert.match(n.cuerpo, new RegExp(`^## ${s}$`, "m"));
  } finally { borrar(c, { carpeta: true }); }
});

test("nunca pisa una nota que ya existe", () => {
  const c = carpeta();
  try {
    const { ruta } = crearNota(c, { id: "a", nombre: "A" });
    writeFileSync(ruta, readFileSync(ruta, "utf8").replace("Uno solo, para que una interrupción no cueste nada.", "Probar el tope con 200."), "utf8");
    const segunda = crearNota(c, { id: "a", nombre: "Otro nombre" });
    assert.equal(segunda.nueva, false);
    assert.match(readFileSync(ruta, "utf8"), /Probar el tope con 200\./);
  } finally { borrar(c, { carpeta: true }); }
});

test("lista solo las notas en proceso", () => {
  const c = carpeta();
  try {
    crearNota(c, { id: "uno", nombre: "Uno" });
    const { ruta } = crearNota(c, { id: "dos", nombre: "Dos" });
    cerrarNota(ruta, "main");
    const enProceso = notasEnProceso(c);
    assert.equal(enProceso.length, 1);
    assert.equal(enProceso[0].titulo, "Uno");
    assert.deepEqual(notasEnProceso(join(c, "no-existe")), []);
  } finally { borrar(c, { carpeta: true }); }
});

test("al cerrar pasa a culminado, anota la fecha y reemplaza solo el siguiente paso", () => {
  const c = carpeta();
  try {
    const { ruta } = crearNota(c, { id: "x", nombre: "X" });
    writeFileSync(ruta, readFileSync(ruta, "utf8").replace("Lo que se vio al probar cada tarea.", "La prueba del tope pasó."), "utf8");
    const cuando = new Date("2026-11-19T15:30:00Z");
    assert.equal(cerrarNota(ruta, "main", cuando), true);
    const n = leerNota(ruta);
    assert.equal(n.cabecera.estado, CULMINADO);
    assert.equal(n.cabecera.culminado, cuando.toISOString());
    assert.match(n.cuerpo, /## Siguiente paso\nCulminado: unido a main el /);
    assert.match(n.cuerpo, /La prueba del tope pasó\./);
    assert.equal(cerrarNota(ruta, "main"), false, "cerrar dos veces no cambia nada");
  } finally { borrar(c, { carpeta: true }); }
});

test("lee notas con saltos de línea de Windows", () => {
  const { cabecera, resto } = partirNota("---\r\nautor: A\r\nestado: en proceso\r\n---\r\n# T\r\n");
  assert.equal(cabecera.autor, "A");
  assert.equal(cabecera.estado, "en proceso");
  assert.equal(resto.trim(), "# T");
});

test("reemplazar una sección que no existe la agrega al final", () => {
  const r = reemplazarSeccion("# T\n\n## Lista\nalgo\n", "Siguiente paso", "nuevo");
  assert.match(r, /## Lista\nalgo\n\n## Siguiente paso\nnuevo\n$/);
});

test("cerrar sin unión: culminado con la frase del trabajo directo, sin pisar lo demás", async () => {
  const { cerrarNotaSinUnion } = await import("../estado/nota.ts");
  const c = carpeta();
  try {
    const { ruta } = crearNota(c, { id: "s", nombre: "S" });
    writeFileSync(ruta, readFileSync(ruta, "utf8").replace("Lo que se vio al probar cada tarea.", "Prueba vista."), "utf8");
    assert.equal(cerrarNotaSinUnion(ruta, new Date("2026-11-19T15:30:00Z")), true);
    const n = leerNota(ruta);
    assert.equal(n.cabecera.estado, CULMINADO);
    assert.match(n.cuerpo, /## Siguiente paso\nCulminado el .+ \(trabajado directo en la carpeta, sin rama\)\./);
    assert.match(n.cuerpo, /Prueba vista\./);
    assert.equal(cerrarNotaSinUnion(ruta), false);
  } finally { borrar(c, { carpeta: true }); }
});

test("al cerrar, un siguiente paso real queda como 'Quedó abierto'; el de plantilla no", async () => {
  const { cerrarNotaSinUnion, seccionesSinLlenar } = await import("../estado/nota.ts");
  const c = carpeta();
  try {
    const { ruta } = crearNota(c, { id: "p", nombre: "P" });
    assert.deepEqual(seccionesSinLlenar(leerNota(ruta)), ["Intención", "Alcance", "Lista", "Evidencia", "Siguiente paso"]);
    writeFileSync(ruta, readFileSync(ruta, "utf8").replace("Uno solo, para que una interrupción no cueste nada.", "Preguntar a Ana cómo se cuenta el mes.").replace("Qué cambia y por qué vale la pena.", "Reglas del descuento."), "utf8");
    assert.deepEqual(seccionesSinLlenar(leerNota(ruta)), ["Alcance", "Lista", "Evidencia"]);
    cerrarNotaSinUnion(ruta);
    assert.match(leerNota(ruta).cuerpo, /## Siguiente paso\nCulminado el .+\nQuedó abierto: Preguntar a Ana cómo se cuenta el mes\./);
    const otra = crearNota(c, { id: "q", nombre: "Q" }).ruta;
    cerrarNota(otra, "main");
    assert.doesNotMatch(leerNota(otra).cuerpo, /Quedó abierto/);
  } finally { borrar(c, { carpeta: true }); }
});

test("dependencias: las tareas pendientes con lo previo hecho, y nada si falta o no existe", () => {
  const lista = [
    "- [x] 1. Modelo · prueba: compila",
    "- [ ] 2. Pantalla · depende de: 1",
    "- [ ] 3. Reporte · depende de: 1, 2",
    "- [ ] 4. Cierre · depende de: 9",
    "- [ ] 5. Guía",
    "Una línea suelta",
  ].join("\n");
  assert.equal(usaDependencias(lista), true);
  assert.deepEqual(tareasDisponibles(lista), [2, 5]);
  assert.deepEqual(tareasDisponibles(lista.replace("- [ ] 2.", "- [x] 2.")), [3, 5]);
  assert.equal(usaDependencias("- [ ] 1. Una\n- [ ] 2. Otra"), false);
});
