[← Volver al README](../README.md)

# Pruebas

* [Cómo se prueba](#cómo-se-prueba)
* [Las pruebas heredadas de Engram](#las-pruebas-heredadas-de-engram)

Todo cambio se prueba en cuatro niveles antes de darse por hecho: pruebas automáticas, funciones reales sobre copias, Pi real y la prueba en pantalla de la persona responsable.

## Cómo se prueba

| Nivel | Cómo | Qué cuida |
| :--- | :--- | :--- |
| Motor | `ENGRAM_DATA_DIR="$(mktemp -d)" dist/memoriam.exe test --quick` y, para el código, `./probar-motor.sh` (Git Bash): `go test ./...` dentro de `motor/` con el Go portátil | Guardar y buscar, escrituras a la vez, rendimiento; que nuestros cambios no rompan las pruebas de Engram |
| Pruebas propias | `node --test --test-concurrency=1 test/memoriam-*.test.mjs` dentro de `pi/` | La memoria por proyecto, la nota de estado, el guardado de notas, la wiki, la bandeja y las preguntas pendientes |
| Funciones reales | Sobre **copias** de un proyecto de prueba, con guardia de que el original no cambie. Las copias se hacen con `git clone`, nunca con `fs.cpSync` (en Node 24 se cae sin aviso si la ruta tiene tildes, como "Común") | Que funcione con carpetas y Git de verdad |
| Pi real | `pi --mode rpc` con la carpeta de Pi de nzc-shell, respondiendo las ventanas de permiso | Que nzc-shell cargue Memoriam sin errores y que el agente use las herramientas como se espera |
| En pantalla | La persona responsable lo prueba en nzc-shell | Lo que ninguna prueba automática ve |

En un clon nuevo, las pruebas del conector y del motor piden antes el Go portátil de `herramientas/go` (paso 2 de la [instalación](INSTALACION.md)); sin él, fallan las que comparan con el motor real, con `spawnSync go ENOENT`. El programa bajado ya compilado no lo trae.

## Las pruebas heredadas de Engram

* En `pi/`, `npm test` corre también las pruebas heredadas del conector de Engram. Leen y compilan el motor en `motor/` y, si no hay Go en el PATH, usan el Go portátil de `herramientas/go` (`test/plugin-sandbox.mjs`). Las que miran la forma del paquete esperan la de Memoriam: sus cuatro extensiones, los dos campos que suma al contrato de herramientas del motor (`distinct_from` en `mem_save` e `include_superseded` en `mem_search`), la herramienta que suma al perfil del agente (`mem_delete`, con el clic de la persona) y el escaneo de contradicciones que corre después de cada guardado. Las que piden a propósito un dato del equipo se saltan si falta: `ENGRAM_PI_TEST_SERVER_BINARY` (el servidor de prueba ya compilado) y `ENGRAM_PI_LIFECYCLE_CLI` (el Pi instalado).
* En `motor/`, `./probar-motor.sh` corre las pruebas de Engram sobre el código que Memoriam conserva (`cmd/`, `internal/` y la parte de `plugin/` que el programa lleva adentro). Las que revisaban piezas que Memoriam no trae (los complementos para otros agentes, la documentación y las herramientas de publicación de Engram) no están. Algunas crean enlaces simbólicos, y Windows solo lo permite con el modo de desarrollador (Configuración → Sistema → Para programadores) o como administrador; sin eso, fallan diciendo que falta el permiso. `TestGenerationStatAliasesAndLongPath` pide que la carpeta temporal esté en el mismo disco que el repositorio: si el repositorio está en otro disco, se corre con `TMP` y `TEMP` apuntando a una carpeta de ese disco. `TestCoreMCPStdioRestart` pide lo contrario: una carpeta temporal que no esté dentro de un repositorio de Git. En un equipo cargado, `cmd/engram` e `internal/store` pueden pasar de los 10 minutos que Go da a cada parte: `./probar-motor.sh -timeout 40m`; una que falla por la carga pasa al correrla sola con `-run`.
