#!/usr/bin/env node
/*
 * Escribe en el HTML el contenido que un export de Claude Design deja en listas de
 * JavaScript, para que se lea sin ejecutar JavaScript (buscadores, vistas previas, IA).
 *
 * Uso:
 *     node tools/expandir_tarjetas.mjs [ruta/index.html]     (por defecto public/index.html)
 *
 * Qué hace:
 *   1. Cada <sc-for list="{{ lista }}" as="x"> se sustituye por una tarjeta por elemento,
 *      con sus {{ x.campo }} ya resueltos y sus <sc-if value="{{ x.campo }}"> decididos.
 *   2. Borra del script text/x-dc las listas que ya quedaron escritas.
 *   3. Pone en cada <span data-counter="N"> la cifra N en lugar de 0.
 *
 * No toca los {{ }} internos del menú y los formularios: los necesita el runtime.
 * Si algo no se puede resolver, termina con error y NO escribe el archivo.
 * Ejecutarlo otra vez sobre un archivo ya expandido no cambia nada.
 */
import fs from 'node:fs';
import path from 'node:path';

const archivo = process.argv[2] ?? path.join(import.meta.dirname, '..', 'public', 'index.html');
const original = fs.readFileSync(archivo, 'utf8');
const crlf = original.includes('\r\n');
let html = original.replace(/\r\n/g, '\n');

const fallar = (msg) => { console.error('ERROR: ' + msg + '\nNo se escribió nada.'); process.exit(1); };
const escapar = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const script = /<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/.exec(html);
if (!script) fallar('no se encontró el script text/x-dc.');
const datos = new Function('DCLogic', script[1] + '\nreturn new Component();')(class {});

// 1. Tarjetas
const listas = [];
html = html.replace(/[ \t]*<sc-for list="\{\{ (\w+) \}\}" as="(\w+)"[^>]*>\n([\s\S]*?)[ \t]*<\/sc-for>\n/g, (_, lista, alias, molde) => {
  if (!Array.isArray(datos[lista])) fallar(`«${lista}» no es una lista del script.`);
  if (molde.includes('<sc-for')) fallar(`«${lista}» tiene un sc-for anidado: este script no lo contempla.`);
  listas.push(lista);
  return datos[lista].map((item) => {
    const valor = (expr) => {
      if (expr === alias) return item;
      if (expr.startsWith(alias + '.')) return item[expr.slice(alias.length + 1)];
      return fallar(`no se puede resolver {{ ${expr} }} en «${lista}».`);
    };
    return molde
      .replace(/[ \t]*<sc-if value="\{\{ ([\w.]+) \}\}"[^>]*>\n([\s\S]*?)[ \t]*<\/sc-if>\n/g, (_m, expr, dentro) => (valor(expr) ? dentro : ''))
      .replace(/\{\{ ([\w.]+) \}\}/g, (_m, expr) => {
        const v = valor(expr);
        if (v === undefined) fallar(`falta «${expr}» en un elemento de «${lista}».`);
        return escapar(v);
      });
  }).join('');
});

// 2. Listas ya escritas: fuera del script y de renderVals()
for (const lista of new Set(listas)) {
  const antes = html;
  html = html.replace(new RegExp(`^  ${lista} = \\[\\n[\\s\\S]*?^  \\];\\n`, 'm'), '');
  if (html === antes) fallar(`no se pudo borrar la lista «${lista}» del script.`);
  html = html.replace(new RegExp(`\\b${lista}: this\\.${lista},[ \\t]*`), '');
  if (html.includes('this.' + lista + ',') || new RegExp(`this\\.${lista}\\b`).test(html)) fallar(`«${lista}» se sigue usando en el script.`);
}
if (listas.length) html = html.replace(/(renderVals\(\) \{\n    return \{\n)(?:[ \t]*\n)+/, '$1');

// 3. Contadores
let contadores = 0;
html = html.replace(/(<span data-counter="(\d+)"[^>]*>)0(<\/span>)/g, (_, abre, n, cierra) => { contadores++; return abre + n + cierra; });

// Comprobación: ningún marcador en texto visible ni bucles sin expandir
const cuerpo = html.slice(html.indexOf('<x-dc>'), html.indexOf('</x-dc>')).replace(/<!--[\s\S]*?-->|<style[\s\S]*?<\/style>/g, '');
if (cuerpo.includes('<sc-for')) fallar('quedó un <sc-for> con un formato que este script no reconoce.');
if (cuerpo.replace(/<[^>]+>/g, '').includes('{{')) fallar('quedaron marcadores {{ }} en texto visible.');

if (crlf) html = html.replace(/\n/g, '\r\n');
if (html === original) { console.log('Sin cambios: el contenido ya estaba escrito en el HTML.'); process.exit(0); }
fs.writeFileSync(archivo, html);
for (const lista of listas) console.log(`${lista}: ${datos[lista].length} elementos escritos`);
console.log(`contadores: ${contadores} con su cifra`);
if (contadores) console.log('Recuerda: initCounters() debe poner el contador en 0 al entrar en pantalla (ver README).');
