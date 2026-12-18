[← Volver al README](../README.md)

# Instalación

* [Requisitos](#requisitos)
* [Windows, desde el código](#windows-desde-el-código)
* [Conectarlo con Pi](#conectarlo-con-pi)
* [Comprobar](#comprobar)
* [Variables](#variables)
* [Quitarlo](#quitarlo)
* [Traer arreglos de Engram](#traer-arreglos-de-engram)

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
2. **Bajar Go portátil.** Descargar `go1.26.11.windows-amd64.zip` de https://go.dev/dl/ y comprobar que no fue alterado:
   ```
   Get-FileHash .\go1.26.11.windows-amd64.zip -Algorithm SHA256
   ```
   Debe dar `71ae086f0137e665f855a811cc119152b6a783e0bbc1b906e709f46d80141eb0`. Descomprimirlo dentro de `memoriam/herramientas/`, de modo que quede `memoriam/herramientas/go/bin/go.exe`. Esa carpeta no entra a Git.
3. **Compilar.** En Git Bash, desde la carpeta `memoriam`:
   ```
   ./compilar.sh
   ```
   Deja `dist/memoriam.exe` y al final muestra `memoriam 3.6.2 (basado en Engram 3.6.2)` y si su huella coincide con `huella-del-motor.json`: el mismo código con el mismo Go da siempre el mismo archivo. Todo lo que usa Go (cachés y dependencias) queda dentro de `herramientas/`.

## Conectarlo con Pi

En el `settings.json` de Pi, dentro de `packages`, la ruta `<carpeta de nzc-shell>/memoriam/pi`, después de `npm:pi-claude-bridge@0.10.0` y antes del paquete de nzc-shell (su carpeta raíz). Abrir o recargar Pi. El conector no necesita instalar dependencias: Pi provee las suyas.

## Comprobar

* `dist/memoriam.exe version` dice `memoriam 3.6.2 (basado en Engram 3.6.2)`.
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
| `MEMORIAM_DATA_DIR` | Otra carpeta para la base general (por defecto `%USERPROFILE%\.engram`) |

Las variables `ENGRAM_*` de un Engram instalado aparte no cambian nada en Memoriam. La lista completa está en la [referencia técnica](../DOCS.md#variables).

## Quitarlo

Sacar la ruta `<carpeta de nzc-shell>/memoriam/pi` de `packages` y recargar Pi. Las memorias de los proyectos quedan en sus carpetas (`0_Memoria\.memoria`) y se pueden abrir con el motor poniendo `ENGRAM_DATA_DIR` en esa carpeta.

## Traer arreglos de Engram

Cuando se decida, se trae una versión nueva de Engram sobre la carpeta `motor/`, se vuelve a compilar y se corren las pruebas ([docs/PRUEBAS.md](PRUEBAS.md)):
```
git subtree pull --prefix=motor https://github.com/Gentleman-Programming/engram.git <etiqueta> --squash
```
Los cambios de Memoriam al motor tocan solo tres archivos de código ([arquitectura](ARQUITECTURA.md#cambios-propios-del-motor)), para que choquen lo menos posible. Del original se conservan solo `cmd/`, `internal/`, `go.mod`, `go.sum` y `LICENSE`: lo demás que traiga se quita antes de guardar.
