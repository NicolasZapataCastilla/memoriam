# Cómo colaborar con Memoriam

Esta guía es para quien quiera proponer un cambio o entender cómo se mantiene el repositorio: qué se pide antes de cambiar algo, qué documento se actualiza y cómo se publica una versión.

---

## Proponer un cambio

1. **Primero se conversa.** Abre un issue que diga qué quieres cambiar y por qué, antes de escribir código.
2. **Un cambio pequeño por guardado,** para poder revisarlo y volver atrás si hace falta.
3. **Con su prueba.** Todo cambio pasa las pruebas de [docs/PRUEBAS.md](docs/PRUEBAS.md) antes de darse por hecho.

## Qué documento se actualiza

| Si el cambio… | Se actualiza |
| :--- | :--- |
| Cambia lo que Memoriam hace o su estado | [README.md](README.md) |
| Cambia cómo se instala o se compila | [docs/INSTALACION.md](docs/INSTALACION.md) |
| Cambia cómo está armado (piezas, carpetas, archivos que escribe) | [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) y [DOCS.md](DOCS.md) |
| Suma o cambia una herramienta, una variable o una decisión de diseño | [DOCS.md](DOCS.md) |
| Cambia cómo se prueba | [docs/PRUEBAS.md](docs/PRUEBAS.md) |
| Diseña una pieza que todavía no se hace | Un `docs/DISENO-<pieza>.md` nuevo |

Los documentos muestran solo lo vigente: qué es, qué usa, cómo se usa y con qué versiones.

## Cómo se escriben los guardados

* El título empieza con su tipo, como en Conventional Commits: `feat` (algo nuevo), `fix` (un arreglo), `perf` (más rápido o liviano), `docs` (solo documentación), `refactor` (código reordenado sin cambiar lo que hace), `test` (solo pruebas) o `chore` (mantenimiento). Puede llevar la zona entre paréntesis y un `!` antes de los dos puntos si el cambio obliga a hacer algo. Ejemplo: `fix(wiki): el mapa no repite una página`.
* Después del tipo, en español, un título corto que diga qué cambió y, si hace falta, unas líneas de por qué.
* Con tu nombre y el correo privado de GitHub (`<id>+<usuario>@users.noreply.github.com`), sin líneas de coautor.

## Reglas que no cambian

* **Nada de claves ni datos de proyectos en el repositorio** (ver [SEGURIDAD.md](SEGURIDAD.md)).
* **El código no lleva comentarios.** Lo que hace falta explicar va a su documento.
* **El motor queda fijo en Engram 3.9.0** y se toca lo mínimo: tres cambios propios, dos de ellos fijados al compilar ([arquitectura](docs/ARQUITECTURA.md#cambios-propios-del-motor)). Solo se cambia de versión por una falla seria o una mejora medida, con los pasos de la [instalación](docs/INSTALACION.md#el-motor-queda-fijo).
* **Los nombres de Engram se quedan donde tocan datos** (`ENGRAM_*`, `~/.engram`, `engram.db`, `mem_*`): cambiarlos rompería las memorias que ya existen.
* **Versiones fijas:** nada se actualiza solo (Go, el motor, Pi). Actualizar es una decisión que se prueba antes.
* **Código revisado:** el conector pasa por los tipos (`tsconfig.json`) y el lint (`biome.json`); el motor, por `gofmt` y `go vet`. Si una regla del lint no aplica a un archivo, va en `overrides` de `biome.json`, no en un comentario.
* **Pruebas con repositorios temporales aisladas:** una prueba que guarda en un repositorio de Git propio usa `GIT_CONFIG_NOSYSTEM=1` y `GIT_CONFIG_GLOBAL` apuntando al archivo nulo, para que la configuración de Git del equipo no la cambie.

## Publicar una versión

Lo hace quien mantiene el repositorio, al cerrar una pieza:

1. En el CHANGELOG, la sección `## X.Y.Z` dice qué trae la versión.
2. Se sube el número en `pi/package.json`, en la portada del README y en `huella-del-motor.json`.
3. Se compila con `./compilar.sh`, que dice si la huella del programa coincide con `huella-del-motor.json`. El mismo código con el mismo Go da siempre el mismo archivo, porque `.gitattributes` deja los archivos de `motor/` tal como están guardados, sin cambiar sus fines de línea: algunos van dentro del programa. Si el motor o esa regla cambian, la huella nueva va en ese archivo.
4. Se guarda, se marca la etiqueta y se sube con ella:
   ```
   git tag -a vX.Y.Z -m "Memoriam X.Y.Z: <de qué trata>"
   git push origin main --follow-tags
   ```
5. Se crea la versión en GitHub con las notas de esa sección del CHANGELOG y el programa adjunto, que el instalador de nzc-shell baja y comprueba con la huella:
   ```
   gh release create vX.Y.Z dist/memoriam.exe --title "Memoriam X.Y.Z: <de qué trata>" --notes-file <notas.md>
   ```
6. En nzc-shell se guarda la nueva versión del submódulo `memoriam/`.
