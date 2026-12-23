import test from "node:test";
import assert from "node:assert/strict";
import { redactPrivateTags, redactUrlPath, redactValue } from "../private-redaction.js";

test("redactPrivateTags redacts multiline private blocks", () => {
  const input = "keep <private>secret\nline two</private> visible";
  assert.equal(redactPrivateTags(input), "keep [REDACTED] visible");
});

test("redactUrlPath redacts private query values", () => {
  const path = "/context?project=safe&note=%3Cprivate%3Esecret%3C%2Fprivate%3E";
  assert.equal(redactUrlPath(path), "/context?project=safe&note=%5BREDACTED%5D");
});

test("redactUrlPath preserves duplicate query keys", () => {
  const path = "/context?tag=safe&tag=%3Cprivate%3Esecret%3C%2Fprivate%3E#section";
  assert.equal(redactUrlPath(path), "/context?tag=safe&tag=%5BREDACTED%5D#section");
});

test("redactValue recursively redacts strings in objects and arrays", () => {
  const input = {
    title: "safe",
    content: "before <private>token</private> after",
    nested: {
      values: ["ok", "<private>array secret</private>", 42, false, null],
    },
  };

  assert.deepEqual(redactValue(input), {
    title: "safe",
    content: "before [REDACTED] after",
    nested: {
      values: ["ok", "[REDACTED]", 42, false, null],
    },
  });
});

const falsa = (prefijo, largo) => prefijo + "Ab1".repeat(Math.ceil(largo / 3)).slice(0, largo);

test("redactSecrets oculta claves por su forma", async () => {
  const { redactSecrets, CLAVE_OCULTA } = await import("../private-redaction.js");
  for (const clave of [
    falsa("sk-", 32),
    falsa("sk-ant-api03-", 40),
    falsa("sk-proj-", 48),
    falsa("ghp_", 36),
    falsa("github_pat_", 60),
    "AKIA" + "ABCDEFGHIJ123456",
    falsa("AIza", 35),
    falsa("xoxb-", 30),
    `eyJ${falsa("", 20)}.${falsa("", 20)}.${falsa("", 20)}`,
  ]) {
    const texto = `antes ${clave} después`;
    assert.equal(redactSecrets(texto), `antes ${CLAVE_OCULTA} después`, clave.slice(0, 8));
  }
});

test("redactSecrets oculta llaves privadas y tokens Bearer", async () => {
  const { redactSecrets, CLAVE_OCULTA } = await import("../private-redaction.js");
  const marca = (que) => `-----${que} RSA ` + "PRIVATE KEY-----";
  const llave = [marca("BEGIN"), "MIIEow" + falsa("", 40), marca("END")].join("\n");
  assert.equal(redactSecrets(`x\n${llave}\ny`), `x\n${CLAVE_OCULTA}\ny`);
  assert.equal(redactSecrets(`Authorization: Bearer ${falsa("", 30)}`), `Authorization: Bearer ${CLAVE_OCULTA}`);
});

test("redactSecrets oculta el valor de una asignación y conserva el nombre", async () => {
  const { redactSecrets, CLAVE_OCULTA } = await import("../private-redaction.js");
  assert.equal(redactSecrets("DEEPSEEK_API_KEY=Xy7" + "qwer9tyu"), `DEEPSEEK_API_KEY=${CLAVE_OCULTA}`);
  assert.equal(redactSecrets('"password": "' + "MiClave" + '2026!"'), `"password": "${CLAVE_OCULTA}"`);
  assert.equal(redactSecrets("contraseña: " + "Ejemplo" + "2026"), `contraseña: ${CLAVE_OCULTA}`);
  assert.equal(redactSecrets("token = " + falsa("", 24)), `token = ${CLAVE_OCULTA}`);
});

test("redactSecrets no toca referencias, frases ni números cortos", async () => {
  const { redactSecrets } = await import("../private-redaction.js");
  for (const texto of [
    "apiKey = process.env.DEEPSEEK_API_KEY",
    "TOKEN=$DEEPSEEK_API_KEY",
    "La clave: verificación antes de cerrar.",
    "El secreto: escuchar a la persona con calma",
    "TOPE_RESPUESTA_TOKENS = 300",
    "DEEPSEEK_API_KEY=",
    "sk-corto",
    "Se usa la API de DeepSeek y la suscripción Claude Pro.",
    "const clave = 'negocio.pedidos.v1'",
    "clave: `antes/$".concat("{nombre.toLowerCase().replace(/[^a-z0-9]+/g, 1)}`"),
    'const clave = Object.keys(env).find((k) => k.toUpperCase() === "PATH") ?? "PATH";',
    "const password = leerPasswordDelArchivo(rutaDelEnv);",
    "token: crearTokenNuevo(usuarioActual, 3600)",
  ]) assert.equal(redactSecrets(texto), texto, texto);
});

test("redactValue también oculta claves dentro de objetos", async () => {
  const { redactValue, CLAVE_OCULTA } = await import("../private-redaction.js");
  const clave = falsa("sk-", 32);
  assert.deepEqual(redactValue({ content: `usa ${clave}`, lista: [clave, 1] }), { content: `usa ${CLAVE_OCULTA}`, lista: [CLAVE_OCULTA, 1] });
});

test("contraseñas dichas en palabras: se oculta el valor y queda la frase", async () => {
  const { redactSecrets } = await import("../private-redaction.js");
  const frase = (inicio, valor, fin = "") => [`${inicio}${valor}${fin}`, `${inicio}[CLAVE OCULTA]${fin}`];
  const ocultas = [
    frase("La contraseña del correo es ", "perro" + "123", "."),
    frase("mi PIN es ", "48" + "21"),
    frase("the wifi password is ", "Hunter" + "2", "!"),
    frase("La clave de la caja sería «", "Tienda#" + "2026", "»"),
    frase("código de acceso: ", "998" + "87"),
    frase("Password was ", "CorrectHorse" + "Battery"),
  ];
  for (const [texto, esperado] of ocultas) assert.equal(redactSecrets(texto), esperado, texto);
  const quedan = [
    "La contraseña es segura y la clave es importante.",
    "the password is wrong",
    "El PIN es obligatorio para entrar.",
    "la contraseña está en process.env.CLAVE_CORREO",
    "La clave del éxito es la constancia.",
  ];
  for (const texto of quedan) assert.equal(redactSecrets(texto), texto, texto);
});

test("redactPrivateTags redacts nested blocks through the outer closing tag", () => {
  const long = "b".repeat(2100);
  for (const [input, expected] of [
    [`a <private>x <private>y</private>${long} PIN=42</private> z`, "a [REDACTED] z"],
    ["a <PRIVATE>x</private> b <private>y</Private> c", "a [REDACTED] b [REDACTED] c"],
    ["a <private>x <private>y</private> b", "a [REDACTED] b"],
    ["a <private> tag <private>x</private> keep <private>y</private> b", "a [REDACTED] keep [REDACTED] b"],
    ["a </private> b <private>c", "a </private> b <private>c"],
  ]) {
    assert.equal(redactPrivateTags(input), expected);
  }
});
