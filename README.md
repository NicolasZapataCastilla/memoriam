<a id="arriba"></a>

<div align="center">

<h1>Memoriam</h1>

<p><strong>La memoria de tu IA, separada por proyecto y en tu computadora.</strong></p>

<p>
<a href="#empezar"><strong>Empezar</strong></a> &bull;
<a href="docs/INSTALACION.md"><strong>Instalación</strong></a> &bull;
<a href="DOCS.md"><strong>Referencia</strong></a> &bull;
<a href="SEGURIDAD.md"><strong>Seguridad</strong></a> &bull;
<a href="CHANGELOG.md"><strong>Versiones</strong></a>
</p>

<p>Versión 1.0.0 &bull; Windows &bull; en español &bull; licencia MIT</p>

</div>

Un agente de IA olvida todo cuando termina la conversación. **Memoriam le da memoria**: guarda lo que decidiste en cada proyecto y se lo devuelve cuando hace falta. Es la memoria de [nzc-shell](https://github.com/NicolasZapataCastilla/nzc-shell), un espacio para trabajar con IA en tus proyectos.

```mermaid
flowchart LR
    A["Le pides que<br/>recuerde algo"] --> B[("Memoria de<br/>ese proyecto")]
    B --> C["Otro día, en otra<br/>conversación"] --> D["La IA lo busca<br/>y responde con eso"]
```

## Qué hace

* **Una memoria por proyecto:** lo de cada proyecto queda en un archivo propio, dentro de su carpeta. No se mezcla con los demás. Hay además una memoria general para el resto.
* **Guarda cuando se lo pides:** lo dicho al pasar no se guarda, un tema repetido no se duplica, y para olvidar algo hace falta tu clic.
* **Encuentra lo que preguntas:** puedes preguntar con una frase completa, sin acertar las palabras exactas.
* **Una nota por cada trabajo grande:** objetivo, tareas, pruebas y siguiente paso, para retomarlo si se corta.
* **Una wiki del proyecto:** lo que se sabe de él, en páginas que la IA consulta. Solo escribe ahí con tu permiso.
* **Todo en tu computadora:** el programa de la memoria no se conecta a internet por su cuenta. Lo que la IA busca en ella sí le llega a tu modelo, para que pueda responderte.
* **Sin claves:** una clave que reconoce se cambia por `[CLAVE OCULTA]` antes de guardarse.

## Empezar

**Lo más simple:** instala [nzc-shell](https://github.com/NicolasZapataCastilla/nzc-shell#-empezar). Trae Memoriam listo, sin ningún paso más. Después, en el chat:

> Guarda que la feria es un sábado y que cada editorial paga su mesa.

En otra conversación, pregunta «¿qué día es la feria?».

**Por separado,** si usas el agente [Pi](https://pi.dev) o quieres compilarlo: la [instalación](docs/INSTALACION.md) trae los dos caminos, con la huella para comprobar el programa.

## Hasta dónde llega hoy

Funciona en Windows, para una persona. Compartir la memoria y la wiki entre varias personas, con un servidor, está pendiente.

## Documentación

| Dónde | Qué hay |
| :--- | :--- |
| [Instalación](docs/INSTALACION.md) | Instalar, compilar, conectarlo con Pi y comprobarlo |
| [Arquitectura](docs/ARQUITECTURA.md) | Cómo está armado por dentro |
| [Referencia técnica](DOCS.md) | Dónde se guarda cada cosa, herramientas y variables |
| [Vigencia y confianza](docs/DISENO-VIGENCIA-Y-CONFIANZA.md) | Cómo evita lo repetido, lo vencido y los secretos |
| [Pruebas](docs/PRUEBAS.md) | Cómo probarlo en tu equipo, sin gastar IA |
| [Cómo se mantiene](CONTRIBUIR.md) · [Agentes](AGENTS.md) | Proponer un cambio, y lo que lee una IA antes de tocar el código |

## Licencia y créditos

Memoriam se publica con licencia [MIT](LICENSE). Su motor parte de [Engram](https://github.com/Gentleman-Programming/engram) 3.9.0, también MIT: su licencia sigue junto a su código, en [motor/LICENSE](motor/LICENSE) y [pi/LICENSE-engram](pi/LICENSE-engram).

<div align="right"><a href="#arriba">Volver arriba</a></div>
