# Fundación Juventud que Transforma — Sitio Web

Sitio web institucional de la **Fundación Juventud que Transforma** (Chigorodó, Antioquia — Urabá), desplegado como sitio estático en `https://fundajutrans.org`.

## Stack

- HTML estático en `public/index.html` más una carpeta `public/assets/` con fuentes, imágenes y scripts. **No hay build step ni Node.js en producción.**
- El diseño se exportó desde Claude Design. Todo el contenido (tarjetas, equipo, cifras) está escrito en el HTML, así que se lee aunque no se ejecute JavaScript. La página se hidrata en el navegador con el runtime de Claude Design (`assets/js/dc-runtime.*.js`) sobre React 18, que también va en `assets/js/`. No se carga nada de CDNs externos ni de Google Fonts: todo se sirve desde el propio dominio.
- Servido en producción con **Nginx** (imagen `nginx:1.27-alpine`, ver `Dockerfile` y `nginx.conf`).

## Estructura

```
public/
  index.html            # página completa: contenido + estilos + lógica (script text/x-dc)
  robots.txt
  sitemap.xml
  favicon.ico           # emblema del logo oficial (16, 32 y 48 px)
  apple-touch-icon.png  # logo completo sobre blanco, 180x180
  assets/
    js/                 # dc-runtime, react, react-dom (nombres con hash o versión)
    fonts/              # Inter y Poppins, solo subconjuntos latin / latin-ext y pesos usados
    img/                # fotos en WebP q75 y logos; el nombre lleva un hash del contenido
tools/
  unbundle_claude_design.py   # convierte un export "bundle" de Claude Design en public/ + assets/
  expandir_tarjetas.mjs       # escribe en el HTML las listas {{ }} de un export (solo hace falta Node en tu equipo)
Dockerfile              # imagen nginx:alpine lista para producción
nginx.conf              # cache, gzip, cabeceras de seguridad y reglas de rutas
_fuentes/               # (ignorada por git) fotos originales, portafolio PDF, capturas y el export original de Claude Design
```

El logo oficial sale del portafolio PDF (imagen de 473×431 de la página 1): `assets/img/logo-fundacion-juventud-que-transforma.*.jpg` es el logo completo que referencia el JSON-LD, `assets/img/logo-circulo.*.webp` es el recorte cuadrado que usan el encabezado y el pie, y de él salen también `favicon.ico` y `apple-touch-icon.png`.

Los nombres de los activos llevan un hash del contenido (`hero-5.d45da33b.webp`), así que nginx los sirve con caché de un año e inmutable. Si cambias una imagen, cambia también el nombre y la referencia en `index.html`.

## Desarrollo local

Cualquier servidor estático sirve:

```bash
npx serve public
# o
python -m http.server 8080 --directory public
```

Abrir `public/index.html` directamente con `file://` no funciona del todo: el runtime carga React con `<script src>` y los navegadores bloquean parte de esas cargas desde disco.

## Editar una tarjeta

Valores, líneas de acción, proyectos, logros, equipo, beneficios y formas de apoyo se editan directamente en `public/index.html`. No hay listas en JavaScript ni nada que regenerar.

- **Cambiar un texto:** búscalo en `index.html`, dentro de su sección (`<!-- Valores -->`, `<!-- Proyectos -->`…), y cámbialo ahí. En proyectos y equipo revisa también el `alt` de la foto.
- **Agregar o quitar una tarjeta:** copia o borra el bloque `<div>` completo de una tarjeta de la misma sección y cambia sus datos.
- **Cambiar el estilo:** los estilos van dentro de cada tarjeta, así que hay que repetir el cambio en todas las de su grupo.
- **Poner la foto de alguien que hoy muestra sus iniciales:** sustituye su `<span class="fjt-iniciales" …>` por un `<img …>` copiado de otra persona del equipo y cambia `src`, `srcset` (120 px y 240 px) y `alt`.
- **Cambiar una cifra de impacto:** cambia los dos números del mismo `<span>`: `data-counter="78"` (hasta dónde cuenta la animación) y el texto `78` (lo que se lee sin JavaScript).

No escribas `{{` ni `}}` en los textos: el runtime los interpreta. Los que quedan en el menú y en los formularios son internos y no se tocan.

## Reglas de nginx

- `/assets/…`: `Cache-Control: public, max-age=31536000, immutable`.
- `/index.html`: `Cache-Control: no-cache, must-revalidate`.
- Cualquier ruta con extensión que no exista responde **404** (nunca devuelve `index.html`).
- Las rutas limpias sin extensión (`/`, `/proyectos`) caen a `index.html`; cualquier otra cosa, 404.
- Las cabeceras `X-Content-Type-Options` y `X-Frame-Options` salen en todas las respuestas. Como `add_header` no se hereda dentro de un bloque que declare el suyo, se repiten en cada `location`.

## Si llega un nuevo export de Claude Design

El export de Claude Design es un único HTML con todo embebido en base64. Para pasarlo a esta estructura:

```bash
python tools/unbundle_claude_design.py export.html salida/
```

Eso produce `salida/index.html` y `salida/assets/`, equivalentes al export original. Después hay que volver a aplicar a mano los ajustes que este repositorio ya tiene sobre ese punto de partida:

1. Formularios «Quiero donar» y «Quiero ser voluntario» abren WhatsApp con el mensaje prellenado (método `abrirWhatsApp` en el script `text/x-dc`), no `mailto:`.
2. `<img>` normales con `alt` en lugar de `<image-slot>` (así no hace falta `dc-components.js`), e iniciales en Junta directiva para quien aún no tiene foto.
3. Metadatos: `lang="es"`, título, descripción, Open Graph, canonical, favicon.
4. Fuentes solo `latin`/`latin-ext` y pesos usados; fotos en WebP q75 con nombres descriptivos.
5. `1.º y 2.º` en el nombre del torneo, clase `fjt-tap` en los enlaces del pie.
6. Google Analytics 4 (`G-DD9XHS401W`): script de carga diferida en el `<head>`, antes de `dc-runtime`.
7. Crédito «Sitio desarrollado por SynaptekAI» en la última fila del pie (clase `fjt-credito` y 60 px libres a la derecha).
8. Contadores de impacto: en `initCounters`, el contador se pone en 0 al asomar en pantalla, porque el HTML trae la cifra real, y el avance de la cuenta no baja de 0.
9. **Al final de todo**, escribir las tarjetas en el HTML. El export vuelve a traerlas como listas de JavaScript con marcadores `{{ }}`:

   ```bash
   node tools/expandir_tarjetas.mjs salida/index.html
   ```

   Si encuentra algo que no sabe resolver, avisa y no escribe nada. Para comprobar el resultado, abre la página con JavaScript desactivado: deben leerse todas las secciones.

Lo más práctico suele ser tratar `public/` como fuente de verdad y trasladar al HTML solo lo que cambió en el nuevo export.

## Build de producción (Docker)

```bash
docker build -t fundacion-juventud-transforma-web .
docker run -p 8080:80 fundacion-juventud-transforma-web
```

Luego visita `http://localhost:8080`.

## Despliegue en Easypanel

Este repositorio incluye un `Dockerfile` en la raíz, por lo que Easypanel puede construir la imagen directamente desde GitHub sin configuración adicional (no requiere variables de entorno ni comandos de build manuales).

1. Crear un nuevo servicio tipo **App** en Easypanel.
2. Conectar este repositorio de GitHub y seleccionar la rama `main`.
3. Método de build: **Dockerfile** (detectado automáticamente en la raíz del repo).
4. Puerto interno del contenedor: `80`.
5. Activar **Auto Deploy** en push a `main` (o desplegar a mano).
6. Dominio: `fundajutrans.org` (el `canonical`, el `sitemap.xml` y las etiquetas Open Graph ya apuntan ahí).

## Contacto de la fundación

- Correo: fundajutrans@gmail.com
- WhatsApp: +57 312 578 5054
- Instagram: [@fundajutrans](https://www.instagram.com/fundajutrans)
- Facebook: [Juventud que Transforma](https://www.facebook.com/JuventudQueTransforma)
- TikTok: [@fundajutrans](https://www.tiktok.com/@fundajutrans)
- NIT 901218232-8 · Representante legal: Sandra Cecilia Abadía Cortes
