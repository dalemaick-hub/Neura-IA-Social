# NEURA-SOCIAL

Plataforma Full-Stack de generación automática de contenido multimedia con Inteligencia Artificial y publicación directa en Instagram Reels con aprobación manual (*Human-in-the-Loop*).

## Funcionalidades principales
- **Generación de Guion y Copy:** Creación estructurada de hooks, escenas, subtítulos y captions optimizados con hashtags.
- **Generación de Imágenes IA (9:16):** Producción automática de escenas verticales en alta resolución (1080x1920) con opción de regeneración individual.
- **Renderizado Automático de Reels:** Ensamblaje de video `.mp4` mediante FFmpeg con efecto Ken Burns, subtítulos dinámicos y pista de audio.
- **Dashboard de Revisión:** Vista previa en formato móvil para revisar el video, editar el caption y aprobar con un clic.
- **Publicación en Instagram:** Integración con Meta Graph API para subir y publicar el Reel automáticamente tras la aprobación.

## Tecnologías
- **Frontend:** React 19 + Vite 8 (SPA, tema oscuro).
- **Backend:** Node.js + Express (motor de IA, renderizado y publicación).
- **Video:** FFmpeg (fluent-ffmpeg + @ffmpeg-installer/ffmpeg).
- **IA de texto:** Ollama (local) u OpenRouter (nube).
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
CORS_ORIGIN=*

# LLM (guion y copy)
LLM_PROVIDER=ollama
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=llama3.1
# Para la nube (OpenRouter):
# LLM_PROVIDER=openrouter
LLM_API_KEY=
LLM_MODEL=meta-llama/llama-3.3-70b-instruct:free
LLM_BASE_URL=https://openrouter.ai/api/v1

# Imágenes
IMAGE_PROVIDER=pollinations
POLLINATIONS_TOKEN=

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
```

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

## Flujo de trabajo
1. **Guion:** el LLM genera título, hook, escenas (subtítulos en español + prompts de imagen en inglés) y el caption con hashtags.
2. **Imágenes:** se genera una imagen 9:16 por escena (con respaldo local si el proveedor falla).
3. **Render:** FFmpeg une las escenas con efecto Ken Burns, subtítulos y audio en `reel_final.mp4`.
4. **Revisión (Human-in-the-Loop):** se puede regenerar cualquier escena y editar el caption.
5. **Publicación:** tras aprobar, se sube el MP4 a almacenamiento público y se publica en Instagram.
6. **Autopiloto IA:** opcionalmente, la IA propone temas y crea Reels automáticamente, aprendiendo del historial.

## API
- `GET /api/reels` · `GET /api/reels/:id` · `GET /api/reels/:id/stream` (progreso SSE)
- `POST /api/reels/generate` `{ topic, style }`
- `POST /api/reels/:id/regenerate-image` `{ sceneNumber, customPrompt }`
- `PATCH /api/reels/:id` `{ instagramCaption }`
- `POST /api/reels/:id/approve-and-publish`
- `DELETE /api/reels/:id`
- Autopiloto: `GET /api/autopilot`, `POST /api/autopilot/start|stop|run-now`
- Salud: `GET /api/health`

## Despliegue
Arquitectura recomendada: **frontend en Vercel** + **backend en Render**.

- **Vercel (frontend):** importa el repo con *Root Directory* = `NEURA-SOCIAL` y define `VITE_API_BASE_URL` con la URL del backend.
- **Render (backend):** crea el servicio desde [render.yaml](render.yaml). En el plan gratuito el disco es efímero, por eso el MP4 debe guardarse en Supabase/Cloudinary. En Render no hay Ollama, así que el proveedor LLM cambia automáticamente a OpenRouter.

## Estructura del proyecto
```text
server/            # Backend (motor de Reels)
  config.js        # Configuración central
  index.js         # Servidor Express + CORS + estáticos
  store.js         # Persistencia del historial
  progress.js      # Progreso en vivo (SSE)
  pipeline.js      # Orquestador (guion -> imágenes -> vídeo)
  routes/reels.js  # Endpoints REST + Autopiloto
  services/        # scriptGenerator, imageGenerator, videoRenderer,
                   # instagramPublisher, topicEngine, autopilot
src/               # Frontend React
  components/      # ReelStudio, ContentPage, Sidebar, ...
  services/        # reelsApi.js (cliente de la API)
public/output/     # Reels renderizados (MP4 + imágenes)
data/              # posts.json, autopilot.json
```
