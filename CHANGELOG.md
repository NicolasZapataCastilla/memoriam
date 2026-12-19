# Versiones

Qué trae cada versión de Memoriam, de la más nueva a la más antigua. Cada versión publicada tiene su página en **[Releases de GitHub](https://github.com/NicolasZapataCastilla/memoriam/releases)**, con su programa listo para bajar.

## Cómo se numeran

* Tres números, `X.Y.Z` ([versionado semántico](https://semver.org/lang/es/)): el del medio sube cuando se cierra una pieza nueva, el último cuando solo se arregla algo, y el primero cuando un cambio obliga a hacer algo para seguir usándolo. Mientras se construye, el primer número es 0.
* La versión del motor de Engram en que se basa se anota aparte: hoy es la 3.8.0.
* Cada versión publicada lleva su etiqueta en Git (`v0.13.0`) y su número en `pi/package.json`.
* Un cambio que obliga a hacer algo para seguir usando Memoriam se marca como **⚠ obliga** y dice qué hacer.

## 0.13.0

* **Motor en Engram 3.8.0:** guarda y busca igual, arranca más liviano, libera la base cuando se abandona una búsqueda y trae arreglos para Windows. Conserva los tres cambios propios: el nombre, nunca consultar versiones nuevas y el borrado sin rastro. Las memorias que ya existen se abren sin cambios.
* **El motor queda fijo en esa versión:** solo se cambia por algo sumamente importante, con los pasos de la [instalación](docs/INSTALACION.md#el-motor-queda-fijo).
* **Compilar pide Go 1.26.12.**
* **Programa nuevo:** `memoriam.exe` con su huella nueva en `huella-del-motor.json`.

## 0.12.0

Primera versión publicada. Trae:

* **Memoria por proyecto:** una base de memoria por proyecto, en su carpeta común (`0_Memoria\.memoria`), y una general para lo demás. Un archivo por proyecto, no un filtro.
* **Un servidor privado por pestaña:** cada conversación abierta en Pi arranca su propio motor, con una clave al azar, y lo apaga al cerrarse.
* **Escribir solo a pedido:** el agente guarda, actualiza u olvida una memoria solo cuando la persona se lo pide; olvidar se confirma con un clic.
* **Cada cosa donde sirve:** las decisiones a la memoria, los datos con su fuente, una forma de trabajar a las reglas de `AGENTS.md` o a una skill, y el trabajo de ahora a la nota del propósito.
* **La nota de estado de cada propósito:** se mantiene sola en cada turno y se cierra al unir el trabajo.
* **La wiki de cada proyecto:** mapa, registro, bandeja, fuentes, preguntas abiertas, preguntas respondidas y glosario. Escribir en ella pide un clic.
* **Ciclo automático:** al abrir un proyecto, el agente recibe una sola vez lo que cambió desde la última vez que la persona lo trabajó.
* **Vigencia y confianza:** candado contra duplicados, revisión de vigencia diaria, lo reemplazado no gana, la memoria llega entre marcas y las claves se ocultan antes de guardar.
* **Privacidad:** el motor no se conecta a internet por su cuenta, no sincroniza con una nube, no toma la configuración de un Engram instalado aparte y un recuerdo borrado para siempre no deja su texto en el disco.
* **Programa listo para bajar:** `memoriam.exe` adjunto a la versión, con su huella en `huella-del-motor.json`.
