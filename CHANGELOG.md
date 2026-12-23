# Versiones

Qué trae cada versión de Memoriam, de la más nueva a la más antigua. Cada versión publicada tiene su página en **[Releases de GitHub](https://github.com/NicolasZapataCastilla/memoriam/releases)**, con su programa listo para bajar.

## Cómo se numeran

* Tres números, `X.Y.Z` ([versionado semántico](https://semver.org/lang/es/)): el del medio sube cuando se cierra una pieza nueva, el último cuando solo se arregla algo, y el primero cuando un cambio obliga a hacer algo para seguir usándolo.
* La versión del motor de Engram en que se basa se anota aparte: hoy es la 3.9.0.
* Cada versión publicada lleva su etiqueta en Git (`v1.0.0`) y su número en `pi/package.json`.
* Un cambio que obliga a hacer algo para seguir usando Memoriam se marca como **⚠ obliga** y dice qué hacer.

## 1.0.0

Primera versión publicada. Trae:

* **Memoria por proyecto:** una base de memoria por proyecto, en su carpeta común (`0_Memoria\.memoria`), y una general para lo demás. Un archivo por proyecto, no un filtro. Un proyecto con partes dentro de `<espacio>\Modular` tiene su propia base, igual que uno en el primer nivel del espacio.
* **Un servidor privado por pestaña:** cada conversación abierta en Pi arranca su propio motor, con una clave al azar, y lo apaga al cerrarse.
* **Encuentra lo que preguntas:** una pregunta escrita completa («¿cuánto se cobra de adelanto?») encuentra su recuerdo sin acertar todas las palabras, y los mensajes se guardan enteros.
* **Escribir solo a pedido:** el agente guarda, actualiza u olvida una memoria solo cuando la persona se lo pide; olvidar se confirma con un clic. El protocolo no deja ofrecer guardar por escrito en la conversación; una herramienta del entorno puede ofrecerlo con un clic.
* **Cada cosa donde sirve:** las decisiones a la memoria, los datos con su fuente, una forma de trabajar a las reglas de `AGENTS.md` o a una skill, y el trabajo de ahora a la nota del propósito.
* **La nota de estado de cada propósito:** se mantiene sola en cada turno y se cierra al unir el trabajo.
* **Las páginas de cada proyecto (su wiki):** mapa, registro, bandeja, fuentes, preguntas abiertas, preguntas respondidas y glosario. Escribir en ellas pide un clic: «📘 Guardar en las páginas de…».
* **Ciclo automático:** al abrir un proyecto, el agente recibe una sola vez lo que cambió desde la última vez que la persona lo trabajó.
* **Vigencia y confianza:** candado contra duplicados, revisión de vigencia diaria, lo reemplazado no gana, la memoria llega entre marcas y las claves se ocultan antes de guardar.
* **Privacidad:** el motor no se conecta a internet por su cuenta, no sincroniza con una nube, no toma la configuración de un Engram instalado aparte y un recuerdo borrado para siempre no deja su texto en el disco.
* **Motor fijo en Engram 3.9.0,** con tres cambios propios: solo se cambia por algo sumamente importante, con los pasos de la [instalación](docs/INSTALACION.md#el-motor-queda-fijo). Compilar pide Go 1.26.12, y el mismo código da siempre el mismo programa en cualquier equipo.
* **Programa listo para bajar:** `memoriam.exe` adjunto a la versión, con su huella en `huella-del-motor.json`.
