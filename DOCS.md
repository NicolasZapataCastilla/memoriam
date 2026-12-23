[← Volver al README](README.md)

# Memoriam: referencia técnica

**La memoria de los entornos agénticos**

Esta es la referencia técnica completa de Memoriam. Para empezar, ver el [README](README.md); para instalarlo, [docs/INSTALACION.md](docs/INSTALACION.md).

---

## Navegación rápida

| Sección | Qué hay |
| :--- | :--- |
| [Qué documento manda](#qué-documento-manda) | Dónde vive cada tema y qué se actualiza junto |
| [Dónde se guarda cada cosa](#dónde-se-guarda-cada-cosa) | Las bases de memoria y los archivos que escribe Memoriam |
| [Herramientas del agente](#herramientas-del-agente) | Las herramientas de memoria y la herramienta `wiki` |
| [Variables](#variables) | Las variables que cambian cómo funciona |
| [Motor](#motor) | El ejecutable, sus comandos útiles y sus cambios propios |
| [Licencias de terceros](#licencias-de-terceros) | Dónde está la licencia del código de terceros que incluye |
| [Decisiones de diseño](#decisiones-de-diseño) | Por qué Memoriam está hecho así |
| [Dependencias](#dependencias) | Lo que usa para compilar y para funcionar |
| [Siguientes pasos](#siguientes-pasos) | Las piezas pendientes |

---

## Qué documento manda

| Tema | Documento | Se actualiza junto con |
| :--- | :--- | :--- |
| Qué es, qué hace y su estado | [README.md](README.md) | El CHANGELOG, al publicar una versión |
| Instalar, compilar y comprobar | [docs/INSTALACION.md](docs/INSTALACION.md) | `compilar.sh` y la versión de Go |
| Cómo está armado | [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) | `pi/package.json` (extensiones) y las carpetas |
| Cómo se prueba | [docs/PRUEBAS.md](docs/PRUEBAS.md) | Las pruebas de `pi/test/` |
| Referencia técnica | Este documento | Las herramientas y las variables |
| Qué trae cada versión | [CHANGELOG.md](CHANGELOG.md) | `pi/package.json` y la etiqueta de la versión |
| Cómo se mantiene | [CONTRIBUIR.md](CONTRIBUIR.md) | |
| Guía para agentes que trabajan en el repositorio | [AGENTS.md](AGENTS.md) | CONTRIBUIR.md |
| Seguridad y privacidad | [SEGURIDAD.md](SEGURIDAD.md) | |
| Diseños de piezas pendientes | `docs/DISENO-*.md` | El README, cuando la pieza se hace |

---

## Dónde se guarda cada cosa

### Bases de memoria

| Carpeta de la sesión | Base |
| :--- | :--- |
| Dentro de un proyecto con partes (cualquier parte o rama) o de un solo trabajo (la carpeta, sus subcarpetas o sus ramas) | `<proyecto>\0_Memoria\.memoria\engram.db` |
| Cualquier otra | La general: la carpeta de `MEMORIAM_DATA_DIR` (nzc-shell pone `%USERPROFILE%\.organizacion-agentica\memoria`) o, sin esa variable, `%USERPROFILE%\.engram`; adentro, `engram.db` |

El nombre del proyecto de memoria sale de `.engram\config.json` (`{"project_name": "<código> <nombre>"}`), que llevan todas las partes y ramas del proyecto; el motor lo guarda en minúsculas. Los mensajes de 10 caracteres o menos no se guardan (regla del conector de Engram).

### Archivos que escribe

| Archivo | Qué es | En Git |
| :--- | :--- | :--- |
| `<parte>\.memoriam\propositos\<id>\nota.md` | La nota de estado del propósito | Sí, en la rama del propósito si la tiene; la carpeta `.memoriam` nunca se publica |
| `<parte>\.memoriam\propositos\<id>\proposito.json` | Los datos que duran del propósito, con rutas relativas al proyecto | Sí, con un guardado de solo ese archivo |
| `<proyecto>\0_Memoria\wiki\index.md` | El mapa de la wiki (sin ficha: nombre reservado en OKF) | Sí |
| `<proyecto>\0_Memoria\wiki\log.md` | El registro de la wiki, lo más nuevo arriba | Sí |
| `<proyecto>\0_Memoria\wiki\gaps.md` | Las preguntas abiertas del proyecto, abiertas y resueltas, numeradas `[Hn]` sin reutilizar números | Sí |
| `<proyecto>\0_Memoria\wiki\<página>.md` | Una página por tema, con ficha OKF (`type`, `title`, `description`, `tags`, `timestamp`) | Sí |
| `<proyecto>\0_Memoria\bandeja\` | Lo que llega sin procesar (`AAAA-MM-DD HH-MM nota.txt`) | Sí |
| `<proyecto>\0_Memoria\fuentes\` | Los originales procesados con la fecha delante y su versión en texto al lado | Sí, salvo los de más de 10 MB |
| `<datos de la memoria>\ultima-visita.json` | La última vez que la persona trabajó cada proyecto, para el aviso de lo que cambió desde entonces | No |

Todo lo que se guarda lleva fecha y hora: en las fichas, ISO 8601 con zona (`2026-11-19T13:42:53-05:00`); en los registros, legible (`19/11/2026 a las 13:42 hrs`), con la hora local del equipo.

---

## Herramientas del agente

### Memoria

`mem_search`, `mem_save`, `mem_update`, `mem_consolidate`, `mem_delete`, `mem_suggest_topic_key`, `mem_save_prompt`, `mem_session_summary`, `mem_session_finalize`, `mem_context`, `mem_stats`, `mem_timeline`, `mem_get_observation`, `mem_session_start`, `mem_session_end`, `mem_current_project`, `mem_doctor`, `mem_capture_passive`, `mem_judge`, `mem_judge_many`, `mem_compare`, `mem_review`, `mem_list_projects`, `mem_pin` y `mem_unpin`. Cada una se describe sola al agente, con sus parámetros, cuando la carga.

| Cómo llegan al modelo | Herramientas | Por qué |
| :--- | :--- | :--- |
| En cada pedido | `mem_search`, `mem_get_observation`, `mem_save`, `mem_update`, `mem_context` y `mem_session_summary` | Son las que pide el protocolo de memoria |
| Con la búsqueda de herramientas de Pi (`tool_search`) | Las demás | Su definición queda fuera de cada pedido; cada una lleva una descripción de una línea, con palabras en español, para que la búsqueda la encuentre. El protocolo suma una línea que lo dice |

* Sin `tool_search` activa, el conector declara todas al abrir la sesión.
* Una herramienta recién cargada se usa por `codemode` en el mismo turno: con pi-claude-bridge, la lista de herramientas de Claude Code se renueva en el turno siguiente.

### `wiki` (propia)

Solo dentro de la carpeta de un proyecto. Es diferida: se declara sola al abrir una sesión en un proyecto con wiki, y en otro lugar la encuentra la búsqueda de herramientas. Antes de cada pedido el agente recibe el mapa de la wiki (hasta 40 páginas), los nombres de lo que espera en la bandeja y las preguntas abiertas (hasta 15).

| Acción | Qué hace | Permiso |
| :--- | :--- | :--- |
| `leer` | Abre una página del mapa y lista sus páginas relacionadas: las que enlaza y las que la enlazan, nivel por nivel (`niveles`, de 0 a 3; uno por omisión), con título y descripción, para seguir los enlaces en vez de adivinar (`paginasRelacionadas`, `pi/wiki/wiki.ts`) | No |
| `guardar` | Crea o corrige una página | Siempre, con un clic ("No guardar" marcado) |
| `archivar` | Pasa algo de la bandeja a fuentes con su versión en texto | No (solo cambia de cajón) |
| `hueco_anotar` | Anota una pregunta pendiente para el proyecto | Siempre, con un clic ("No anotar" marcado) |
| `hueco_resolver` | Resuelve una pregunta con la respuesta del proyecto; la pregunta y su respuesta quedan también en la página Preguntas respondidas | Siempre, con un clic ("No resolver" marcado) |
| `respuesta_guardar` | Deja una pregunta ya respondida y su respuesta, con quién la dio, en la página Preguntas respondidas (`preguntas-respondidas.md`), lo más nuevo arriba y sin repetir la misma pregunta (`anotarRespuesta`, `pi/wiki/wiki.ts`). Antes de preguntarle algo del proyecto a la persona, el agente mira esa página | Siempre, con un clic ("No guardar" marcado) |

Sin pantalla (por ejemplo `pi -p`), lo que pide permiso no se hace.

### Ciclo automático

Lo hace el código, no la buena voluntad del agente (`pi/wiki/ciclo.ts`):

* **Al abrir:** en el primer pedido de la sesión, el agente recibe una nota oculta con lo que cambió en el proyecto desde la última vez que la persona lo trabajó: los guardados de Git de la parte donde trabaja y de la carpeta común del proyecto (hasta 10 por cada una, con fecha, autor y asunto) y las páginas de la wiki nuevas o corregidas. Va una sola vez, como dato y no como orden. La primera visita solo se anota. Al terminar cada pedido se anota la visita, así lo que hizo la persona no le vuelve como novedad. No va a los agentes hijos ni a las sesiones sin pantalla.
* **Durante el trabajo:** la nota de estado del propósito llega en cada pedido y se pone al día sola al terminar cada turno (`pi/estado/`).
* **Al terminar un propósito:** nzc-shell, al culminarlo, le recuerda al agente ofrecer dejar en la wiki lo aprendido y las preguntas respondidas.

---

## Variables

| Variable | Para qué | Por defecto |
| :--- | :--- | :--- |
| `MEMORIAM_BIN` | Otro ejecutable del motor | `dist/memoriam.exe` junto al paquete |
| `MEMORIAM_REDACTOR` | Modelo que redacta la nota de estado | `claude-bridge/claude-sonnet-5-5` |
| `MEMORIAM_DATA_DIR` | Carpeta de la base general (la de cada proyecto la fija Memoriam según la carpeta de la sesión) | `%USERPROFILE%\.engram` |
| `MEMORIAM_URL`, `MEMORIAM_PORT`, `MEMORIAM_SOCKET` | Usar un servidor compartido ya abierto en lugar de uno privado por pestaña | Sin fijar |
| `MEMORIAM_HTTP_TOKEN`, `MEMORIAM_SERVER_MODE`, `MEMORIAM_STARTUP_POLICY`, `MEMORIAM_STARTUP_NOTICE` | Las mismas opciones de Engram, con el nombre de Memoriam | Sin fijar |
| `MEMORIAM_AMBIENTE` | Marca que deja Memoriam al tomar su configuración; la heredan los subagentes | La pone Memoriam |
| `ENGRAM_BIN` | Ejecutable que usan las pruebas heredadas de Engram, que cargan el conector solo | Sin fijar |

**Solo su configuración.** Memoriam no toma la configuración de un Engram instalado aparte. Al abrir Pi, Memoriam quita del ambiente todas las `ENGRAM_*` y pone en su lugar las `MEMORIAM_*` de la tabla, con su nombre de Engram, que es el que leen el conector y el motor (`pi/capa/ambiente.ts`). Lo hace una sola vez: con la marca `MEMORIAM_AMBIENTE`, los subagentes y las recargas siguen con la memoria de su proyecto. El motor arranca con una lista corta de variables, las del sistema y las `ENGRAM_*` de Memoriam, sin las de la nube (`ENGRAM_CLOUD_*`) ni las claves de otros programas, y su servidor nunca sincroniza con una nube (`motorEnv` en `pi/index.ts`).

El conector busca el motor en este orden: `MEMORIAM_BIN`, `ENGRAM_BIN` (solo en esas pruebas), `../dist/memoriam.exe` y `memoriam` en el PATH. Nunca usa un `engram` instalado aparte.

---

## Motor

* `memoriam version`: dice `memoriam 3.9.0 (basado en Engram 3.9.0)`.
* `memoriam test --quick`: autoprueba de guardado, búsqueda, escrituras a la vez y rendimiento (con `ENGRAM_DATA_DIR` en una carpeta aparte para no tocar la memoria real).
* `memoriam serve --session-owned`: el servidor que arranca cada pestaña (cada conversación abierta).
* `memoriam projects list` y `memoriam delete project <nombre> --hard`: ver y borrar proyectos de memoria.
* `memoriam export [archivo]` y `memoriam import <archivo>`: sacar y cargar recuerdos en un archivo JSON. Importar se hace en una sola transacción, así que si se corta la base queda como estaba, y su tiempo crece más rápido que la cantidad: medido en un equipo con Windows 10, 1.000 recuerdos tardan 25 s, 10.000 tardan 9 min y 50.000 no terminaron en 54 min.

El resto de los comandos los muestra `memoriam help`. Los cambios propios del motor están en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md#cambios-propios-del-motor).

---

## Licencias de terceros

El código de terceros conserva su licencia MIT junto a él: [motor/LICENSE](motor/LICENSE) para el motor y [pi/LICENSE-engram](pi/LICENSE-engram) para el conector con Pi.

---

## Decisiones de diseño

1. **El motor, con lo mínimo tocado.** La base, la búsqueda, las sesiones y la sincronización son las del motor; lo nuevo va en piezas aparte, encima.
2. **Los cambios del motor se fijan al compilar.** Sin esas opciones, el código hace lo mismo que Engram: sus pruebas valen tal cual y sus arreglos entran sin choques.
3. **Una base por proyecto, no un filtro.** Memoriam separa los proyectos con un archivo por proyecto, que es un candado físico, y no con una columna en una base común.
4. **Un servidor por pestaña.** Cada pestaña tiene el suyo y lo apaga al cerrarse, así ninguno queda corriendo ni bloqueando carpetas.
5. **Los nombres de Engram se quedan donde tocan datos.** `ENGRAM_*` (por dentro: la persona usa las `MEMORIAM_*`), `~/.engram`, `engram.db` y las herramientas `mem_*`: cambiarlos rompería las memorias que ya existen.
6. **La nota de estado no depende del modelo que trabaja.** El código anota cada turno y un redactor aparte, liviano, solo si el agente no la tocó.
7. **Escribir en lo común pide permiso.** La wiki es de todo el equipo: guardar, anotar o resolver una pregunta se confirma con un clic.
8. **El mapa y el registro los arma el código.** Así no dependen de que el agente se acuerde.
9. **Fecha y hora en todo lo que se guarda**, para saber de cuándo es cada dato.
10. **Lo pesado fuera de Git.** Los originales de más de 10 MB quedan en el equipo (anotados en el `.gitignore` de la parte) y su versión en texto dice en qué equipo quedaron; lo demás viaja en Git.
11. **Una carpeta común con plantilla única.** Todo proyecto tiene `0_Memoria`, con su propio Git, que reúne lo que vale para todo el proyecto (en uno con partes, solo lo que usan dos o más) y la base de la memoria, fuera de Git; se escribe solo en los apartados de su plantilla. Un proyecto de un solo trabajo, donde la carpeta misma es el proyecto, la tiene igual, con su propio Git dentro del de la carpeta. La wiki vive ahí y las conexiones, al lado (`0_Memoria\conexiones\`, una carpeta por herramienta, sin claves; el mecanismo que las activa y las prueba vive en nzc-shell).
12. **Los nombres de la wiki:** `index.md`, `log.md` y `gaps.md`; la wiki también se lee como bóveda de Obsidian. El mapa no lleva ficha porque en OKF `index.md` es un nombre reservado.
13. **Las preguntas abiertas.** Lo que aparece trabajando, que nadie vio antes y cuya respuesta falta, queda como pregunta abierta. El agente no supone: si su tarea depende de una, la propone con permiso.
14. **La bandeja se procesa solo cuando se pide.** El agente ve los nombres de lo que espera, pero lo lee y lo archiva solo si la persona se lo pide; archivar no pide permiso porque solo cambia de cajón.
15. **Un cliente para la pantalla, sin tocar el motor.** El conector publica en el símbolo global `memoriam.motor` un cliente (`pedir(ruta, { method, body })`) que habla con el servidor de su pestaña con la clave privada. Lo usa la pestaña MEMORIA de nzc-shell para leer, buscar, corregir y olvidar recuerdos con la API que el motor ya trae; olvidar pide el borrado definitivo (`hard=true`), después de la confirmación de la persona.
16. **Cada tipo de conocimiento va donde sirve.** El protocolo de memoria dice adónde va lo que la persona pide guardar: las decisiones con su porqué, las restricciones, las preferencias y las causas que no se ven a simple vista, a la memoria; los datos que se pueden volver a buscar, a la búsqueda, y si la persona pide guardarlos, con su fuente; una forma de trabajar de cada vez, a una línea de las reglas del AGENTS.md que corresponde o a una skill, porque una memoria se lee solo cuando se busca, y el agente pregunta una vez dónde la quiere; el trabajo de ahora, a la nota del propósito o a la conversación.

---

## Dependencias

### Para compilar

* Go 1.26.12 portátil, dentro de `herramientas/go` (el módulo del motor pide Go 1.26.12 o más nuevo).
* Las dependencias del motor (`motor/go.mod`), que Go baja la primera vez; entre ellas `modernc.org/sqlite` (SQLite en Go puro, sin CGO).

### Para funcionar

* Pi 1.5.0 (para el conector), como lo instala nzc-shell. Pi provee `typebox` y sus propios paquetes; el conector no necesita instalar dependencias.
* Git, para la nota de estado y la wiki.

---

## Siguientes pasos

* **Sincronización de la wiki entre personas**, por una rama de intercambio.
* **Aprobación humana** de lo que pasa a ser conocimiento, con su auditoría (con el servidor); el resto de vigencia y confianza está hecho: [docs/DISENO-VIGENCIA-Y-CONFIANZA.md](docs/DISENO-VIGENCIA-Y-CONFIANZA.md).
* **Memoria del proyecto y del oficio.**
* **Servidor para el equipo:** `memoriam cloud serve` con PostgreSQL, un proyecto por proyecto.

<div align="right"><a href="#memoriam-referencia-técnica">Volver arriba</a></div>
