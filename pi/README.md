# Memoriam para Pi

El paquete de Pi de Memoriam: conecta el agente con el motor `memoriam.exe` y decide en qué memoria guarda cada sesión.

## Qué trae

* **El conector:** las herramientas de memoria (`mem_*`) y el protocolo que el agente sigue para buscar antes de repetir y guardar lo que dura. Solo seis van en cada pedido; las demás se cargan con la búsqueda de herramientas de Pi.
* **La memoria por proyecto (`capa/`):** decide en qué base guarda cada sesión, una por proyecto y una general, y arranca un servidor privado por pestaña (cada conversación abierta) que se apaga al cerrarla.
* **La nota de estado (`estado/`):** la nota de cada propósito, que se mantiene sola en cada turno.
* **La wiki (`wiki/`):** la herramienta `wiki` de la carpeta común de cada proyecto (`0_Memoria`), con su mapa, registro, bandeja, fuentes y preguntas pendientes.
* **El ocultamiento de claves (`private-redaction.js`):** nada que parezca una clave llega a la memoria, a la wiki ni a la nota.

## Cómo se usa

En el `settings.json` de Pi, dentro de `packages`, la ruta `<carpeta de nzc-shell>/memoriam/pi`. El conector busca el motor en este orden: `MEMORIAM_BIN`, `../dist/memoriam.exe` y `memoriam` en el PATH.

La instalación completa está en [docs/INSTALACION.md](../docs/INSTALACION.md) y la referencia en [DOCS.md](../DOCS.md).

## Pruebas

```
node --test --test-concurrency=1 test/memoriam-*.test.mjs
```

## Licencia

El código de terceros del conector conserva su licencia MIT en [LICENSE-engram](LICENSE-engram).
