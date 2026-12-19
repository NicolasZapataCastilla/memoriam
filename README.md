<a id="arriba"></a>

<div align="center">

<h1>Memoriam</h1>

<p><strong>La memoria de los entornos agénticos.</strong></p>

<p>
<a href="#empezar"><strong>Empezar</strong></a> &bull;
<a href="docs/INSTALACION.md"><strong>Instalación</strong></a> &bull;
<a href="DOCS.md"><strong>Documentación</strong></a> &bull;
<a href="CHANGELOG.md"><strong>Versiones</strong></a> &bull;
<a href="https://github.com/NicolasZapataCastilla/memoriam/releases"><strong>Descargas</strong></a>
</p>

<p>Versión 0.12.0 &bull; Windows &bull; licencia MIT</p>

</div>

El agente de IA olvida todo cuando termina la conversación. **Memoriam le da memoria**, separada por proyecto, y le deja a cada proyecto su propia wiki de lo que se sabe de él. Todo queda en la computadora, en archivos que viajan con el trabajo.

***

## Qué hace

* **Una memoria por proyecto.** Lo que se habla trabajando para un proyecto queda en la carpeta de ese proyecto, separado de los demás por un archivo propio y no por un filtro. Hay además una memoria general para todo lo demás.
* **La memoria se escribe a pedido.** El agente guarda, actualiza u olvida una memoria solo cuando la persona se lo pide; lo dicho al pasar no se guarda, un tema repetido no se duplica (el candado le hace preguntar) y para olvidar la persona confirma con un clic.
* **Cada cosa va donde sirve.** Lo que la persona pide guardar va donde funciona: las decisiones a la memoria, los datos con su fuente, una forma de trabajar de cada vez a las reglas de AGENTS.md o a una skill (el agente pregunta una vez dónde) y el trabajo de ahora a la nota del propósito.
* **Un servidor privado por pestaña.** Cada pestaña de nzc-shell (cada conversación abierta en Pi) arranca su propio motor de memoria y lo apaga al cerrarse. No queda nada corriendo ni bloqueando carpetas.
* **La nota de estado de cada propósito.** Un propósito es un trabajo con un objetivo concreto, como lo organiza nzc-shell. Cada uno tiene su nota (intención, alcance, lista, evidencia y siguiente paso) dentro del Git del producto. Se mantiene sola en cada turno y se cierra al unir el trabajo.
* **La wiki de cada proyecto.** En la carpeta común del proyecto (`0_Memoria`) vive lo que se sabe de él, junto a la base de la memoria: un mapa de páginas, un registro con fecha y hora, una bandeja para notas informales y las preguntas abiertas del proyecto. El agente la consulta y pide permiso con un clic antes de escribir en ella.
* **Sin conexiones a internet por su cuenta.** El motor no consulta versiones nuevas.
* **Las claves nunca se guardan.** Lo que va a la memoria, la wiki, la bandeja o la nota de estado pasa antes por un ocultamiento que cambia cada clave por `[CLAVE OCULTA]`.

## Empezar

1. Clonar este repositorio dentro de la carpeta de nzc-shell, como `memoriam/` (nzc-shell lo trae como submódulo).
2. Bajar el programa de la versión publicada a `dist/memoriam.exe` y comprobar su huella, o compilarlo: Go portátil en `herramientas/go` y `./compilar.sh` (Git Bash). Los dos caminos están en la [instalación](docs/INSTALACION.md).
3. En el `settings.json` de Pi, nombrar `<carpeta de nzc-shell>/memoriam/pi` en `packages` y abrir Pi.

El paso a paso completo, con la comprobación, está en [docs/INSTALACION.md](docs/INSTALACION.md).

## Pruébalo

Las pruebas corren en tu equipo, sin IA. Piden Go portátil en `herramientas/go`, el del camino de compilar de la [instalación](docs/INSTALACION.md); sin él, fallan las que comparan con el motor real.

1. **El conector:** `npm test` dentro de `pi/`.
2. **El motor:** `ENGRAM_DATA_DIR="$(mktemp -d)" dist/memoriam.exe test --quick` (Git Bash), con una carpeta de datos temporal para no tocar tu memoria.
3. **El código del motor:** `./probar-motor.sh` (Git Bash).

Lo que cuida cada nivel y lo que pide cada uno está en [docs/PRUEBAS.md](docs/PRUEBAS.md).

## Para agentes

Si eres un agente que trabaja en este repositorio, lee primero [AGENTS.md](AGENTS.md) y [CONTRIBUIR.md](CONTRIBUIR.md). Si eres un agente que usa Memoriam:

1. **Busca antes de repetir.** Antes de volver sobre una decisión o un dato del proyecto, busca en la memoria y en la wiki.
2. **No supongas lo que solo el proyecto sabe.** Propón una pregunta pendiente (con permiso).
3. **Guarda lo que dura.** Decisiones, hallazgos y datos confirmados; la wiki solo con lo que usan dos o más partes, y siempre con permiso.
4. **Mantén la nota de estado al día** cuando trabajes en un propósito.

## Estado

| Pieza | Estado |
| :--- | :--- |
| Motor propio y conector con Pi | Hecho |
| Memoria por proyecto y general; servidor por pestaña | Hecho |
| Nota de estado por propósito | Hecho |
| Wiki de la carpeta común del proyecto: mapa, registro, bandeja y preguntas pendientes | Hecho |
| Conexiones con otras herramientas (registro sin claves en la carpeta común; el mecanismo vive en nzc-shell) | Hecho |
| Sincronización de la wiki entre personas | Pendiente |
| Vigencia y confianza (duplicados, lo vencido, secretos, memoria entre marcas, revisión de vigencia) | Hecho; la aprobación humana de lo que pasa a ser conocimiento espera al servidor |
| Ciclo automático: al abrir un proyecto, lo que cambió desde la última vez | Hecho |
| Memoria del proyecto y del oficio | Pendiente |
| Servidor con PostgreSQL para el equipo | Pendiente: el motor ya lo trae |
| Programa compilado listo para el instalador | Hecho: cada versión lo trae adjunto, con su huella en `huella-del-motor.json` |

## Documentación

| Dónde | Qué hay |
| :--- | :--- |
| **[Instalación](docs/INSTALACION.md)** | Instalar desde cero, compilar, conectarlo con Pi y comprobarlo |
| **[Arquitectura](docs/ARQUITECTURA.md)** | Cómo está armado: motor, conector, memoria por proyecto, nota de estado, wiki y carpetas |
| **[Pruebas](docs/PRUEBAS.md)** | Cómo se prueba |
| **[Referencia técnica](DOCS.md)** | Dónde se guarda cada cosa, herramientas, variables, motor y decisiones de diseño |
| **[Versiones](CHANGELOG.md)** · **[Descargas](https://github.com/NicolasZapataCastilla/memoriam/releases)** | Qué trae cada versión y su programa listo para bajar |
| **[Cómo se mantiene](CONTRIBUIR.md)** · **[Agentes](AGENTS.md)** · **[Seguridad](SEGURIDAD.md)** | El flujo de un cambio, cómo se publica una versión y cómo se cuida la privacidad |
| **[Diseño: vigencia y confianza](docs/DISENO-VIGENCIA-Y-CONFIANZA.md)** | Cómo Memoriam evita los repetidos, lo vencido y los secretos, y revisa la vigencia |

## Licencia y créditos

Memoriam se publica con licencia [MIT](LICENSE).

Su motor parte de [Engram](https://github.com/Gentleman-Programming/engram) 3.6.2, con licencia MIT. Esa licencia sigue junto a su código: [motor/LICENSE](motor/LICENSE) para el motor y [pi/LICENSE-engram](pi/LICENSE-engram) para el conector con Pi.

<div align="right"><a href="#arriba">Volver arriba</a></div>
