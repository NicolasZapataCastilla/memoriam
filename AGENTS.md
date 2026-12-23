# Memoriam: guía para agentes

Antes de cambiar algo en este repositorio, lee [CONTRIBUIR.md](CONTRIBUIR.md): el flujo de un cambio, qué documento se actualiza y cómo se publica una versión.

## Cómo usar esta guía

1. Busca en la tabla el tipo de tarea que vas a hacer.
2. Lee lo que indica antes de escribir código.
3. Sigue todas sus reglas; varias pueden aplicar a la vez.

## Guías

| Tarea | Cuándo | Dónde |
| :--- | :--- | :--- |
| Entender cómo está armado | Antes de cualquier cambio en `pi/` o en `motor/` | [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) y [DOCS.md](DOCS.md) |
| Cambiar el motor | Cualquier cambio en `motor/` | [DOCS.md, decisiones de diseño](DOCS.md#decisiones-de-diseño): tocar lo mínimo y fijar los cambios al compilar |
| Probar | Antes de dar algo por hecho | [docs/PRUEBAS.md](docs/PRUEBAS.md) |
| Documentar | Cualquier cambio que se vea o cambie cómo se instala o se usa | [CONTRIBUIR.md, qué documento se actualiza](CONTRIBUIR.md#qué-documento-se-actualiza) |
| Guardar y publicar | Cada guardado y cada versión | [CONTRIBUIR.md](CONTRIBUIR.md#cómo-se-escriben-los-guardados) |
| Cuidar la privacidad | Siempre | [SEGURIDAD.md](SEGURIDAD.md) |

## Reglas que no se rompen

* La documentación: portada en el README, referencia en `DOCS.md`, versiones en `CHANGELOG.md` y temas en `docs/` con mayúsculas.
* Nada de claves, contraseñas ni datos de los proyectos en el repositorio.
* Guardados con su tipo al inicio (`feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`) y la descripción en español, con el nombre y el correo privado del dueño, sin coautores.
* El código no lleva comentarios: lo que hace falta explicar va a su documento.
* Viñetas con asterisco; sin guiones como separadores.

## Si usas Memoriam en un proyecto

1. **Busca antes de repetir:** antes de volver sobre una decisión o un dato del proyecto, busca en la memoria y en la wiki.
2. **No supongas lo que solo el proyecto sabe:** propón una pregunta pendiente, con permiso.
3. **Guarda lo que dura:** decisiones, hallazgos y datos confirmados. En la wiki, solo lo que usan dos o más partes, y siempre con permiso.
4. **Mantén la nota de estado al día** cuando trabajes en un propósito.
