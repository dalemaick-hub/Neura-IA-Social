# NEURA-SOCIAL

Plataforma Full-Stack de generación automática de contenido multimedia con Inteligencia Artificial y publicación directa en Instagram Reels con aprobación manual (*Human-in-the-Loop*).

## Funcionalidades principales
- **Generación de Guion y Copy:** Creación estructurada de hooks, escenas, subtítulos y captions optimizados con hashtags.
- **Generación de Imágenes IA (9:16):** Producción automática de escenas verticales en alta resolución (1080x1920) con opción de regeneración individual.
- **Voz en off en español:** cada escena se locuta (Edge TTS gratis por defecto, sin clave) y la duración del plano se ajusta a la voz real; música bajita debajo si hay un archivo en `assets/music`. Si el TTS falla, el Reel sale igual con subtítulos y el aviso queda visible.
- **Renderizado Automático de Reels:** Ensamblaje de video `.mp4` mediante FFmpeg con efecto Ken Burns, subtítulos dinámicos y pista de audio.
- **Control de calidad:** tras el render se comprueba archivo, duración, 1080x1920, pista de audio, volumen no silencioso, subtítulos e imágenes de respaldo local; los avisos se ven en la revisión sin perder el Reel.
- **Autopiloto diario:** 1 Reel al día a hora fija (07:00 Europe/Madrid por defecto), listo para aprobar al despertar; modo por intervalo anterior también disponible.
- **Dashboard de Revisión:** Vista previa en formato móvil para revisar el video, editar el caption y aprobar con un clic.
- **Publicación en Instagram:** Integración con Meta Graph API para subir y publicar el Reel automáticamente tras la aprobación.

## Tecnologías
- **Frontend:** React 19 + Vite 8 (SPA, tema oscuro).
- **Backend:** Node.js + Express (motor de IA, renderizado y publicación).
- **Video:** FFmpeg (fluent-ffmpeg + @ffmpeg-installer/ffmpeg).
- **IA de texto:** en local, tu Ollama manda (autodetecta el mejor modelo de texto instalado vía `/api/tags`); la nube (Groq/OpenRouter) solo entra si Ollama no responde. En Render, Groq.
- **Voz:** Edge TTS (`node-edge-tts`, gratis y sin clave) por defecto; OpenAI/ElevenLabs solo si se piden con `TTS_PROVIDER` y hay clave. Ollama no genera voz: el TTS es aparte.
- **Imágenes:** Pollinations (con respaldo local generado por FFmpeg).
- **Almacenamiento:** Supabase Storage o Cloudinary.
- **Publicación:** Meta Graph API (Instagram Reels).

## Arquitectura
El motor de IA, el renderizado con FFmpeg y la publicación **no pueden vivir en el navegador** (usan binarios, sistema de archivos y secretos), por lo que el proyecto se divide en dos partes que se comunican por `/api`:

- **Frontend (React/Vite):** interfaz y dashboard de revisión.
- **Backend (Express):** pipeline de generación, render y publicación.

## Requisitos
- Node.js >= 20
- FFmpeg (se instala como dependencia vía `@ffmpeg-installer/ffmpeg`)

## Instalación
```bash
npm install
```

## Configuración
Copia `.env.example` a `.env` y completa las variables según tu entorno. Lo esencial:

```bash
PORT=3001
PUBLIC_BASE_URL=http://localhost:3001
# Secreto de la API: si está definido, /api exige Authorization: Bearer
# <API_SECRET> (salvo /api/health). Sin definir: modo local sin auth.
# En producción defínelo y pon el mismo valor en VITE_API_SECRET (Vercel).
API_SECRET=
# Orígenes CORS permitidos, separados por comas. Vacío = solo locales.
# En producción pon tu dominio de Vercel, ej. https://tu-app.vercel.app
CORS_ORIGIN=

# LLM (guion, copy y panel IA)
# EN LOCAL manda tu Ollama: autodetecta el mejor modelo de texto instalado
# (varios modelos valen; evita embeddings/visión). La nube solo entra si
# Ollama no responde. En Render manda Groq. LLM_PREFER_LOCAL_OLLAMA=false
# devuelve la prioridad a la nube también en local.
LLM_PROVIDER=groq
LLM_PREFER_LOCAL_OLLAMA=true
GROQ_API_KEY=          # o LLM_API_KEY con LLM_PROVIDER=groq
LLM_API_KEY=
LLM_MODEL=openai/gpt-oss-120b
LLM_BASE_URL=https://api.groq.com/openai/v1
OPENROUTER_API_KEY=    # opcional, respaldo del panel
OLLAMA_BASE_URL=http://127.0.0.1:11434   # solo desarrollo local
# Vacío = autodetectar. Fíjalo (ej. qwen2.5:7b-instruct) para usar siempre
# ese modelo si está instalado; si no está, autodetecta otro.
OLLAMA_MODEL=
# Voz en off: edge (gratis, sin clave) | openai | elevenlabs | off
TTS_PROVIDER=edge
TTS_VOICE=es-ES-AlvaroNeural
# ELEVENLABS_API_KEY= / ELEVENLABS_VOICE_ID= (solo con TTS_PROVIDER=elevenlabs)
MUSIC_VOLUME=0.1
# Autopiloto: daily (1/día) | interval
AUTOPILOT_MODE=daily
AUTOPILOT_DAILY_TIME=07:00
AUTOPILOT_TIMEZONE=Europe/Madrid

# Imágenes (panel 1:1, 4:5, 9:16 y escenas de Reel)
# Cadena en servidor: IMAGE_PROVIDER primero y luego claves disponibles.
# Pollinations gratis limita a 1 imagen/45s por red (402 FREE_LIMIT).
IMAGE_PROVIDER=pollinations
POLLINATIONS_TOKEN=    # opcional, quita el límite gratuito
OPENAI_API_KEY=        # opcional: gpt-image-1 si IMAGE_PROVIDER=openai
OPENAI_IMAGE_MODEL=gpt-image-1

# Almacenamiento externo (para que Instagram pueda descargar el MP4)
STORAGE_PROVIDER=dry-run   # supabase | cloudinary en producción
SUPABASE_URL=
SUPABASE_SERVICE_KEY=
SUPABASE_BUCKET=reels

# Instagram (sin token trabaja en modo Dry Run)
INSTAGRAM_ACCESS_TOKEN=
INSTAGRAM_ACCOUNT_ID=
IG_GRAPH_VERSION=v21.0

# Frontend en producción (Vercel). Vacío en local.
VITE_API_BASE_URL=
VITE_API_SECRET=   # mismo valor que API_SECRET del servidor
```

> **Seguridad:** no despliegues el backend público con el token de Instagram
> sin definir `API_SECRET` y cerrar `CORS_ORIGIN` a tu dominio de Vercel.
> `VITE_API_SECRET` queda visible en el bundle del navegador, así que rota
> el secreto si se filtra. Las generaciones se procesan de una en una
> (cola FIFO, estado `ENCOLADO`) y solo se puede publicar un Reel en
> estado `PENDIENTE_APROBACION`, para evitar duplicados.

`dry-run` permite probar todo el flujo sin claves reales: el sistema marca el Reel como `LISTO_PARA_PUBLICAR (Falta Token IG)`.

## Uso

**Desarrollo (API + web con recarga en vivo):**
```bash
npm run dev:all
```

**Servidor de producción (API + build servido en el mismo puerto):**
```bash
npm run build
npm start
```

Abre la vista **Reels** para crear un Reel: escribe una idea, elige el estilo (cinematográfico, anime, minimalista, realista), genera y revisa el resultado.

En el **panel IA** eliges estilo de imagen (**Dalemaick y Luna**: cómic al
atardecer con frase manuscrita y firma; **Calavera acuarela**: chibi de
acuarela sobre papel blanco; **Luna nocturna**: viñeta lo-fi), formato
(1:1, 4:5 o 9:16) y, si quieres, tu propia frase; si la dejas vacía la
genera la IA. La ilustración se genera en el servidor sin texto y la frase
se compone encima en canvas con fuente manuscrita, para que el español
salga perfecto. La generación puede tardar 30-90 segundos; si la IA de
imagen no responde, el panel lo avisa y marca el fondo local como respaldo.

## Flujo de trabajo
1. **Guion:** el LLM (en local, tu Ollama autodetectado; el proyecto guarda qué proveedor/modelo se usó) genera título, hook, escenas (subtítulos en español + prompts de imagen en inglés) y el caption con hashtags.
2. **Imágenes:** se genera una imagen 9:16 por escena con el proveedor de imágenes (Pollinations/OpenAI; los modelos de Ollama no generan imágenes 9:16), con respaldo local si el proveedor falla.
3. **Voz:** cada subtítulo se locuta en español y la duración de cada plano se ajusta a la voz real (+0,35 s de respiro). Si el TTS falla, el Reel sigue con subtítulos/música y el aviso queda en el proyecto.
4. **Render:** FFmpeg une las escenas con efecto Ken Burns, subtítulos, voz sincronizada por plano y música bajita (primer archivo de `assets/music`, volumen `MUSIC_VOLUME`, con fade-out) en `reel_final.mp4`.
5. **Control de calidad:** archivo, duración, 1080x1920, audio presente y audible, subtítulos e imágenes locales; los avisos se muestran en la revisión y el Reel queda pendiente de aprobación.
6. **Revisión (Human-in-the-Loop):** se puede regenerar cualquier escena y editar el caption.
7. **Publicación:** tras aprobar, se sube el MP4 a almacenamiento público y se publica en Instagram.
8. **Autopiloto IA:** en modo diario crea 1 Reel al día a la hora fijada (defecto 07:00 Europe/Madrid), con catch-up si el servidor estuvo apagado y sin duplicar al reiniciar; el modo por intervalo anterior sigue disponible. Necesita el backend encendido a esa hora: en Render Free el servicio duerme y el disco es efímero, así que el catch-up salta al despertar el servicio, no mientras duerme.

## API
- `GET /api/reels` · `GET /api/reels/:id` · `GET /api/reels/:id/stream` (progreso SSE)
- `POST /api/reels/generate` `{ topic, style }`
- `POST /api/reels/:id/regenerate-image` `{ sceneNumber, customPrompt }`
- `PATCH /api/reels/:id` `{ instagramCaption }`
- `POST /api/reels/:id/approve-and-publish`
- `DELETE /api/reels/:id`
- Autopiloto: `GET /api/autopilot`, `POST /api/autopilot/start|stop|configure|run-now` (`{ mode, dailyTime, timeZone, intervalMinutes, maxPending }`)
- Salud: `GET /api/health` (incluye autopiloto y, en local, modelos de Ollama detectados y cuál se usaría)
- Panel IA: `GET /api/images/presets` ·
  `POST /api/images/generate` `{ preset, topic, category, format, seed }`
  (imagen en servidor, cadena de proveedores, `source: remote|local`) ·
  `POST /api/text/generate` `{ prompt, model? }` (Groq primero,
  `source: llm|fallback`)
- `POST /api/openrouter` `{ model, messages }` (proxy con la clave en el servidor)
- Salud: `GET /api/health` (única ruta sin autenticación)

Todas las rutas `/api` salvo `/api/health` exigen
`Authorization: Bearer <API_SECRET>` cuando `API_SECRET` está definida.

## Tests
```bash
npm test   # funciones puras: duración por voz, parseo QC, autopiloto diario, elección de modelo Ollama
npm run lint
npm run build
```

## Despliegue
Arquitectura recomendada: **frontend en Vercel** + **backend en Render**.

- **Vercel (frontend):** importa el repo y define `VITE_API_BASE_URL` con la URL del backend y `VITE_API_SECRET` con el mismo valor que `API_SECRET` de Render. Vuelve a desplegar tras cambiar variables `VITE_*` (se incrustan en el build).
- **Render (backend):** crea el servicio desde [render.yaml](render.yaml) y define `API_SECRET` (valor largo y aleatorio), `CORS_ORIGIN=https://tu-app.vercel.app`, `PUBLIC_BASE_URL` con la URL pública de Render, además de las claves de LLM/almacenamiento/Instagram. En el plan gratuito el disco es efímero, por eso el MP4 debe guardarse en Supabase/Cloudinary. En Render no hay Ollama, así que usa un LLM en la nube (Groq u OpenRouter).

## Estructura del proyecto
```text
server/            # Backend (motor de Reels)
  config.js        # Configuración central
  index.js         # Servidor Express + CORS + estáticos
  store.js         # Persistencia del historial
  progress.js      # Progreso en vivo (SSE)
  pipeline.js      # Orquestador (guion -> imágenes -> vídeo)
  routes/reels.js  # Endpoints REST + Autopiloto
  services/        # scriptGenerator (Ollama autodetectado), imageGenerator,
                   # voiceover (TTS), videoRenderer, qualityCheck,
                   # instagramPublisher, topicEngine, autopilot
src/               # Frontend React
  components/      # ReelStudio, ContentPage, Sidebar, ...
  services/        # reelsApi.js (cliente de la API)
public/output/     # Reels renderizados (MP4 + imágenes)
data/              # posts.json, autopilot.json
```
