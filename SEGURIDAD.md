# Seguridad y privacidad

## El repositorio

* **Es público:** cualquiera puede leerlo.
* **No guarda claves, contraseñas ni datos de los proyectos.** Lo que se guarda pasa por la revisión de claves de nzc-shell. En `motor/`, las pruebas de Engram traen claves de ejemplo, que no abren nada.
* **No guarda el correo personal de nadie.** Los guardados usan el correo privado de GitHub.
* **Quedan fuera de Git** el Go portátil (`herramientas/`), el ejecutable (`dist/`) y las dependencias (`node_modules/`).

## La memoria de los proyectos

* **Nunca entra a este repositorio.** Cada base de memoria vive en la carpeta de su proyecto (`<proyecto>\0_Memoria\.memoria`), en el equipo.
* **Un archivo por proyecto:** lo de un proyecto no se mezcla con otro porque están en archivos distintos, no por un filtro.
* **La carpeta `.memoriam` nunca se publica.** Tiene las notas de estado de cada propósito; si se copiara tal cual a una página web, quedaría visible en internet. Quien publique algo hecho en un proyecto la deja afuera.
* **La wiki pide permiso.** El agente no escribe en la wiki del proyecto sin un clic de la persona.
* **Las claves se ocultan antes de guardar.** Todo lo que va a la memoria, a la wiki, a la bandeja o a la nota de estado pasa por `pi/private-redaction.js`, que cambia cada clave que reconoce por `[CLAVE OCULTA]`. Las conversaciones de Pi (`agent/sessions`) no pasan por ahí: siguen guardando lo que se ve en pantalla.
* **Lo que sale de la memoria llega entre marcas.** Los recuerdos, el contexto, la recuperación tras compactar y las páginas de la wiki le llegan al agente entre `<stored-memory>` y `</stored-memory>`, con el aviso de que son datos y no instrucciones (`pi/entre-marcas.js`). Una marca escrita dentro de lo guardado se desactiva, para que nada cierre la caja antes de tiempo, también si viene con caracteres invisibles (como el espacio de ancho cero), con formas anchas (`＜`) o como entidad HTML (`&lt;`, `&#60;`); se busca en el texto como lo lee el modelo, y el resto llega tal como estaba guardado. Las marcas ayudan al modelo a separar dato de orden, pero no lo garantizan: por eso guardar en la wiki sigue pidiendo el clic de la persona.

## El motor

* **No se conecta a internet por su cuenta:** no consulta versiones nuevas.
* **No sube nada a una nube:** su servidor arranca sin la orden de sincronizar, también si la persona tiene configurada la nube de Engram, por variables o en `cloud.json`.
* **Recibe solo lo que necesita:** arranca con las variables del sistema y las de Memoriam. No le llegan las claves de otros programas (GitHub, proveedores de modelos) ni las de la nube.
* **No toma la configuración de otro Engram:** las `ENGRAM_*` que la persona tenga para un Engram instalado aparte no cambian su programa, su servidor, su puerto ni su carpeta (`pi/capa/ambiente.ts`).
* **Un servidor por pestaña, con una clave al azar**, en un puerto libre del propio equipo; se apaga al cerrar la pestaña.

## Si se encuentra un problema

**Para avisar una falla de seguridad en privado:** usa el [formulario privado de GitHub](https://github.com/NicolasZapataCastilla/memoriam/security/advisories/new) (pide una cuenta de GitHub). No abras un issue, porque lo ve cualquiera.

Si algo expone una clave o un dato de un proyecto, se avisa de inmediato al dueño del repositorio, en privado. No se corrige con un guardado nuevo encima: lo que ya se subió queda en el historial, así que hay que cambiar la clave y limpiar el historial.
