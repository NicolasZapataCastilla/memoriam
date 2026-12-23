[← Volver al README](../README.md)

# Arquitectura

* [Las piezas](#las-piezas)
* [Dónde guarda](#dónde-guarda)
* [La nota de estado](#la-nota-de-estado)
* [La wiki de la carpeta de memoria](#la-wiki-de-la-carpeta-de-memoria)
* [Cambios propios del motor](#cambios-propios-del-motor)
* [Carpetas del repositorio](#carpetas-del-repositorio)
* [Relación con nzc-shell](#relación-con-nzc-shell)
* [Siguientes pasos](#siguientes-pasos)

## Las piezas

Memoriam son dos programas que trabajan juntos:

* **El motor** (`motor/`, en Go, compilado como `dist/memoriam.exe`). Guarda y busca las memorias en una base SQLite, lleva las sesiones y sirve todo por HTTP. Es el motor de Engram 3.9.0, con tres cambios propios.
* **El conector con Pi** (`pi/`, en TypeScript). Es un paquete de Pi que arranca el motor, le da al agente sus herramientas de memoria y suma lo nuestro: la memoria por proyecto, la nota de estado y la wiki.

El conector carga cuatro extensiones, en este orden (`pi/package.json`):

| Extensión | Qué hace |
| :--- | :--- |
| `capa/capa.ts` | Decide dónde guarda la memoria según la carpeta de la sesión y arranca un servidor privado por pestaña. Va primera para fijar la carpeta antes de que arranque el motor |
| `index.ts` | El conector con el motor: herramientas `mem_*` del agente, sesiones, rescate al compactar |
| `estado/estado.ts` | La nota de estado de cada propósito |
| `wiki/herramienta.ts` | La wiki del proyecto: el mapa para el agente y la herramienta `wiki` |

## Dónde guarda

| Carpeta de la sesión | Base de memoria |
| :--- | :--- |
| Dentro de un proyecto con partes (cualquier parte o rama) o de un solo trabajo (la carpeta, sus subcarpetas o sus ramas) | `<proyecto>\0_Memoria\.memoria\engram.db` |
| Cualquier otra | La general: la carpeta de `MEMORIAM_DATA_DIR` (nzc-shell pone `%USERPROFILE%\.organizacion-agentica\memoria`) o, sin esa variable, `%USERPROFILE%\.engram`; adentro, `engram.db` |

Un proyecto se reconoce por su ficha, `proyecto.json`, con nombre, y por su lugar: el de partes, en el primer nivel de un espacio de proyectos o de su carpeta `Modular`; el de un solo trabajo, en la lista "trabajos" de `espacios.json`. Todas las partes y ramas de un proyecto llevan `.engram\config.json` con su nombre, así comparten la misma memoria. Cada pestaña arranca su propio `memoriam.exe serve --session-owned` como hijo de Pi, en un puerto libre y con una clave al azar, y lo apaga al cerrarse o al pasar a otra carpeta. Apagado el de la última sesión abierta, un pedido que llegue tarde (la pestaña MEMORIA de nzc-shell lee al terminar cada turno) no lo vuelve a arrancar: así Pi en modo `-p` termina solo.

## La nota de estado

Cada propósito tiene su nota en `<parte>\.memoriam\propositos\<id>\nota.md`, dentro del Git del producto (en la rama del propósito si la tiene), con su espejo `proposito.json` al lado. Formato:

```markdown
---
autor: <nombre de Git>
rama: <rama>
estado: en proceso
---
# <nombre del propósito>

## Intención
## Alcance
## Lista
## Evidencia
## Siguiente paso
## Registro
```

Se mantiene con dos mecanismos que no dependen del modelo que trabaja:

* **El registro:** en cada turno con cambios, el código anota en el Registro la hora y los archivos (también lo que el agente guardó con commit durante el turno), sin modelo, siempre.
* **El redactor:** si el agente no tocó la nota, un redactor aparte la escribe con una llamada liviana (el turno recortado a 6000 caracteres, la nota a 2500 y la respuesta a 2000 tokens; modelo en `MEMORIAM_REDACTOR`; con pi-claude-bridge corre aislado, sin herramientas y en un turno). El código valida el formato y solo entonces escribe; si no llega bien, lo intenta una vez con el modelo de respaldo que asigna el entorno, y si también falla, no toca el contenido, lo anota en el Registro y avisa. El costo queda en el Registro. Si el agente llenó la lista pero dejó Intención o Alcance de plantilla, el redactor completa solo esas dos. Cuando redacta la nota entera, amplía el Alcance con lo que la persona pidió o aprobó en el turno, para no dejar sin marcar una tarea pedida; el Alcance solo crece (una redacción más corta que la que había no se escribe, porque el redactor lee la nota recortada), y la Intención escrita no la cambia.

**Cómo nace y cómo se cierra:**

* Con rama, nace y se guarda en la rama al abrir el propósito; sin rama, nace en la parte donde trabaja la sesión al asociar el propósito o al pasarlo a "en proceso".
* Al unir cerrando la rama, pasa a "culminado" con la fecha y hora de la unión y se guarda en la principal. Al unir sin cerrar, sigue en proceso. Sin rama, se cierra al marcar el propósito como culminado ("trabajado directo en la carpeta, sin rama").
* Un siguiente paso que seguía pendiente queda como "Quedó abierto: …" debajo de la frase de cierre. Si ese paso era pedir o hacer la unión, ya no queda abierto, y las casillas de la lista que hablan de la unión se marcan con la fecha y hora.
* Una tarea se marca como hecha solo cuando se vio su prueba; lo que no se pudo probar se anota tal cual.
* Las tareas van numeradas (`- [ ] 3. …`) y una que necesita otra antes lo dice con `depende de: 1` o `depende de: 1 y 2`. Si la lista usa dependencias, el aviso al agente en cada turno dice qué tareas pendientes ya tienen hechas sus dependencias, que son las que se pueden repartir en paralelo si no tocan los mismos archivos (`tareasDisponibles` en `pi/estado/nota.ts`). Una lista sin dependencias no suma nada al aviso.

El código guarda en Git sus propias notas (al terminar cada turno, al nacer y al culminar la nota sin rama, y antes de revisar una unión), con guardados de solo esas rutas. La carpeta `.memoriam` nunca se publica.

## La wiki de la carpeta de memoria

Todo proyecto tiene su carpeta común `0_Memoria`, con su propio Git, que reúne lo que vale para todo el proyecto (en uno con partes, lo que usan dos o más), con una plantilla única: se escribe solo en los apartados que trae. Se crea al dar de alta el proyecto, o la primera vez que se abre uno que no la tiene (`carpetaComun` en `pi/capa/memoria.ts`). Crear su carpeta `wiki` es el candado: dos pestañas a la vez la crean una sola vez. En un proyecto de un solo trabajo (la carpeta misma es el proyecto, anotada en la lista "trabajos" de `espacios.json`), `0_Memoria` vive dentro del Git de la carpeta, que la ignora, y tiene su propio Git igual.

```
<proyecto>\0_Memoria\
    .memoria\               la base de la memoria (fuera de Git)
    wiki\index.md            el mapa: una fila por página
    wiki\log.md              el registro, lo más nuevo arriba, con fecha y hora
    wiki\gaps.md             las preguntas abiertas del proyecto (abiertas y resueltas)
    wiki\glosario.md         un nombre por cada cosa del proyecto (se crea cuando hace falta)
    wiki\<página>.md         una página por tema, con su ficha OKF
    bandeja\                 lo que llega sin procesar (notas informales, archivos)
    fuentes\                 los originales procesados, con su versión en texto al lado
```

La plantilla está en `plantilla-comun/`. El agente recibe el mapa y las preguntas abiertas en cada pedido; guardar una página, anotar o resolver una pregunta pide permiso con un clic. El mapa y el registro los rearma el código, sin modelo. Las fechas van en ISO con zona en las fichas y legibles en el registro.

El glosario es una página más, "Glosario" (`glosario.md`): un nombre por cada cosa del proyecto, qué es y los otros nombres con que la llaman, para que las personas y los agentes digan lo mismo. Las reglas de la wiki le piden al agente usar esos nombres y proponer agregar uno cuando una cosa recibe un segundo nombre o aparece un término clave; como toda página, se guarda con un clic de aprobación.

## Cambios propios del motor

Los dos primeros se fijan al compilar (`compilar.sh`), así sin esas opciones el código hace lo mismo que Engram y sus pruebas valen tal cual:

| Archivo | Cambio |
| :--- | :--- |
| `motor/cmd/engram/main.go` | `productName` y `basedOn`: la versión y la ayuda dicen "memoriam (basado en Engram 3.9.0)" |
| `motor/internal/version/check.go` | `buildDisabled`: en "1", nunca consulta a GitHub por versiones nuevas. Lo prueba `memoriam_test.go` |
| `motor/internal/store/store.go` | Un recuerdo borrado para siempre no deja su texto en el disco: la base sobrescribe con ceros lo que borra (`secure_delete`), el índice de búsqueda lo quita en el acto y se vacía el registro temporal (`wal_checkpoint(TRUNCATE)`). Lo prueba `olvido_definitivo_test.go`. Este cambio rige siempre, no solo al compilar |

Siguen con los nombres de Engram, a propósito: las variables `ENGRAM_*` que leen el conector y el motor (la persona fija las `MEMORIAM_*` y Memoriam las pasa a ese nombre), la carpeta general `~/.engram`, el archivo `engram.db` y los nombres de las herramientas del agente (`mem_save`, `mem_search`). Cambiarlos rompería las memorias que ya existen.

## Carpetas del repositorio

```
memoriam/
  README.md          la portada
  CHANGELOG.md       qué trae cada versión
  DOCS.md            la referencia técnica
  CONTRIBUIR.md      cómo se mantiene
  AGENTS.md          guía para agentes que trabajan en el repositorio
  SEGURIDAD.md       seguridad y privacidad
  LICENSE            la licencia MIT de Memoriam
  docs/              instalación, arquitectura, pruebas y diseños de piezas pendientes
  compilar.sh        compila dist/memoriam.exe con el Go portátil
  probar-motor.sh    corre las pruebas del motor con el Go portátil
  motor/             el motor de Engram 3.9.0 (cmd/, internal/, plugin/) con los cambios de Memoriam
  pi/                el conector con Pi y sus pruebas (pi/test)
  plantilla-comun/   la plantilla de la carpeta común (0_Memoria) de cada proyecto
  herramientas/      Go portátil y sus cachés (fuera de Git)
  dist/              el ejecutable compilado (fuera de Git)
```

## Relación con nzc-shell

Memoriam no depende de nzc-shell: ninguna de sus piezas importa algo de él. nzc-shell sí usa piezas de Memoriam (la nota de estado, la wiki, la bandeja, las preguntas pendientes, el nombre del proyecto de memoria y el detector de claves) por la ruta `memoriam/pi/...`, y sin la carpeta no abre, aunque el paquete de Memoriam no se cargue; por eso Memoriam vive en `<carpeta de nzc-shell>/memoriam`, como submódulo.

## Siguientes pasos

* La referencia completa de herramientas, variables y decisiones de diseño: [DOCS.md](../DOCS.md).
* Cómo se prueba cada pieza: [docs/PRUEBAS.md](PRUEBAS.md).
