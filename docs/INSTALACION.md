[← Volver al README](../README.md)

# Instalación

* [Requisitos](#requisitos)
* [Windows, desde el código](#windows-desde-el-código)
* [Conectarlo con Pi](#conectarlo-con-pi)
* [Comprobar](#comprobar)
* [Variables](#variables)
* [Quitarlo](#quitarlo)
* [El motor queda fijo](#el-motor-queda-fijo)

Memoriam se instala desde su código: no hace falta instalar Go en Windows. Se probó en Windows 10 con Git para Windows.

## Requisitos

* **Git para Windows**, que trae Git Bash: https://git-scm.com/downloads/win
* **Internet la primera vez** que se compila: el motor baja sus dependencias (unos 40 segundos). Después compila sin internet.
* **[nzc-shell](https://github.com/NicolasZapataCastilla/nzc-shell)** con Pi 1.5.0, si se va a usar con él (su instalador hace estos pasos solo). El motor también funciona solo, desde la terminal.

## Windows, desde el código

1. **Traer el código.** Si se clona nzc-shell, Memoriam llega solo como submódulo:
   ```
   git clone --recurse-submodules https://github.com/NicolasZapataCastilla/nzc-shell.git
   ```
   En un clon ya hecho: `git submodule update --init`. Para clonarlo suelto, dentro de la carpeta de nzc-shell:
   ```
   git clone https://github.com/NicolasZapataCastilla/memoriam.git memoriam
   ```
   **Sin compilar:** cada versión publicada trae el programa adjunto (`memoriam.exe`). Se baja desde la página de la versión en GitHub, sin cuenta, o con `curl.exe -L --create-dirs -o dist\memoriam.exe https://github.com/NicolasZapataCastilla/memoriam/releases/download/vX.Y.Z/memoriam.exe`, y su huella (`Get-FileHash dist\memoriam.exe -Algorithm SHA256`) debe ser la de `huella-del-motor.json`. Así lo hace el instalador de nzc-shell. Para compilarlo en el equipo, los pasos 2 y 3.
2. **Bajar Go portátil.** Descargar `go1.26.12.windows-amd64.zip` de https://go.dev/dl/ y comprobar que no fue alterado:
   ```
   Get-FileHash .\go1.26.12.windows-amd64.zip -Algorithm SHA256
   ```
   Debe dar `9c7ccefaccc9865cc5493fb02f6eddc053d45acbc6e86f30ab6c400613d7fcf4`. Descomprimirlo dentro de `memoriam/herramientas/`, de modo que quede `memoriam/herramientas/go/bin/go.exe`. Esa carpeta no entra a Git.
3. **Compilar.** En Git Bash, desde la carpeta `memoriam`:
   ```
   ./compilar.sh
   ```
   Deja `dist/memoriam.exe` y al final muestra `memoriam 3.9.0 (basado en Engram 3.9.0)` y si su huella coincide con `huella-del-motor.json`: el mismo código con el mismo Go da siempre el mismo archivo. Todo lo que usa Go (cachés y dependencias) queda dentro de `herramientas/`.

## Conectarlo con Pi

En el `settings.json` de Pi, dentro de `packages`, la ruta `<carpeta de nzc-shell>/memoriam/pi`, después de `npm:pi-claude-bridge@0.10.0` y antes del paquete de nzc-shell (su carpeta raíz). Abrir o recargar Pi. El conector no necesita instalar dependencias: Pi provee las suyas.

## Comprobar

* `dist/memoriam.exe version` dice `memoriam 3.9.0 (basado en Engram 3.9.0)`.
* La autoprueba del motor pasa, con una carpeta de datos aparte para no tocar la memoria real:
  ```
  ENGRAM_DATA_DIR="$(mktemp -d)" dist/memoriam.exe test --quick
  ```
* Con nzc-shell abierto, el Administrador de tareas muestra un `memoriam.exe` por cada pestaña, y ninguno después de cerrarlas todas.
* En el panel izquierdo de nzc-shell, INTEGRACIONES dice "🧠 Memoriam | <proyecto o carpeta> · listo".

## Variables

| Variable | Para qué |
| :--- | :--- |
| `MEMORIAM_BIN` | Usar otro ejecutable del motor en lugar de `dist/memoriam.exe` |
| `MEMORIAM_REDACTOR` | Modelo que redacta la nota de estado cuando el agente no la actualizó (por defecto `claude-bridge/claude-sonnet-5-5`) |
| `MEMORIAM_DATA_DIR` | Carpeta de la base general. nzc-shell pone `%USERPROFILE%\.organizacion-agentica\memoria`; sin la variable, es `%USERPROFILE%\.engram` |

Las variables `ENGRAM_*` de un Engram instalado aparte no cambian nada en Memoriam. La lista completa está en la [referencia técnica](../DOCS.md#variables).

## Quitarlo

Sacar la ruta `<carpeta de nzc-shell>/memoriam/pi` de `packages` y recargar Pi. Las memorias de los proyectos quedan en sus carpetas (`0_Memoria\.memoria`) y se pueden abrir con el motor poniendo `ENGRAM_DATA_DIR` en esa carpeta.

## El motor queda fijo

El motor es el de Engram 3.9.0 y no se cambia de versión, salvo por algo que lo valga: una falla de seguridad, una que haga perder memorias o una mejora medida con recuerdos de prueba. Si hace falta, se hace así:

1. Bajar la etiqueta oficial de Engram (`git clone --depth 1 --branch <etiqueta> https://github.com/Gentleman-Programming/engram.git`).
2. Reemplazar en `motor/` lo que arma el programa: `cmd/`, `internal/`, `plugin/claude_assets_windows.go`, `plugin/claude-code/`, `go.mod`, `go.sum` y `LICENSE`. Lo demás que trae no entra.
3. Volver a aplicar los tres cambios propios ([arquitectura](ARQUITECTURA.md#cambios-propios-del-motor)) y sus dos pruebas.
4. Bajar el Go que pida `go.mod`, compilar y correr todas las pruebas ([docs/PRUEBAS.md](PRUEBAS.md)).
5. Abrir con el motor nuevo una copia de cada base real y comprobar que tiene las mismas memorias, sesiones y pedidos que con el motor anterior, y que el original no cambió.
