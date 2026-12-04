# SmartTriage IT
Prototipo académico de mesa de ayuda y triaje de incidentes. **No es TI SmartDesk AI institucional.**

## Requisitos
Node.js 22.12+ o 24 LTS, npm, Git. Para menor fricción use Node 24 LTS.

## Iniciar la demo en Windows

Instala Node.js 24 LTS una sola vez. Descarga el ZIP del repositorio, descomprímelo y haz doble clic en `INICIAR_DEMO.bat`. La primera vez instala las dependencias automáticamente y después inicia la aplicación con 40 tickets de demostración. Deja abierta la ventana que aparece.

Abre [SmartTriage IT](http://127.0.0.1:5173) e ingresa con una de estas cuentas:

| Usuario | Qué puedes revisar |
| --- | --- |
| `admin` | Panel de métricas, catálogos y diccionario |
| `agente` | Bandeja de tickets, registro y sugerencias de triaje |
| `tecnico1` a `tecnico4` | Tickets asignados a cada técnico |

La contraseña de todas las cuentas de demo es `Cambiar123!`. Para ver el Dashboard, inicia sesión con `admin` y abre **Dashboard** desde la pantalla de inicio.

El primer arranque genera una base local con 40 tickets ficticios, historial y decisiones de triaje. Los siguientes inicios conservan los cambios. Cada copia del ZIP tiene su propia base.

## Desplegar en Render (un solo Web Service)

El backend Express sirve la API y el frontend compilado de React bajo el mismo dominio. Crea un **Web Service** de Render conectado a este repositorio y usa esta configuración:

| Campo | Valor |
| --- | --- |
| Runtime | `Node` |
| Root Directory | vacío (la raíz del repositorio) |
| Build Command | `npm ci --include=dev --ignore-scripts && npm run build` |
| Start Command | `env -u DB_FILE npm run db:seed:demo -- --reusar && npm run db:init && npm start -w backend` |
| Health Check Path | `/api/health` |

Variables de entorno:

| Variable | Valor |
| --- | --- |
| `NODE_VERSION` | `24.x` |
| `NODE_ENV` | `production` |
| `SESSION_SECRET` | secreto aleatorio propio de al menos 32 caracteres |
| `DEMO_PASSWORD` | contraseña privada para las cuentas de la demo alojada |
| `FRONTEND_ORIGIN` | URL HTTPS real asignada por Render, sin barra final |
| `DB_FILE` | `/opt/render/project/src/data/demo/smarttriage-demo.db` |

Notas de despliegue:

- Render asigna automáticamente la variable `PORT`; no la definas en el panel. Express ya la utiliza al escuchar.
- El Build Command usa `--ignore-scripts` para aprovechar los binarios precompilados de `better-sqlite3` y `esbuild` sin exigir un compilador C++ en el host. El build de ambos workspaces se verificó con esa instalación limpia.
- `env -u DB_FILE` retira `DB_FILE` **solo** durante el seed de demostración, porque `db:seed:demo` usa su propia ruta dedicada (`data/demo/smarttriage-demo.db`) y rechaza ejecutarse con `DB_FILE`. Después, `db:init` y el servidor Express sí usan `DB_FILE`.
- En el primer arranque, el seed crea la base de demostración con 40 tickets usando `DEMO_PASSWORD`. En arranques posteriores, `--reusar` conserva los datos existentes y no vuelve a crear cuentas. Si `DEMO_PASSWORD` falta o coincide con la contraseña pública de la demo local, el seed falla antes de crear una base nueva.
- `FRONTEND_ORIGIN` debe ser la URL HTTPS final de Render, sin `/` al final; se usa en la validación de origen/CSRF. Si cambia el dominio, actualiza la variable.
- Un servicio gratuito de Render puede perder los datos entre reinicios o despliegues porque su disco no es persistente. Para conservar SQLite, monta un disco persistente con punto de montaje `/opt/render/project/src/data/demo` y mantén `DB_FILE` apuntando a `/opt/render/project/src/data/demo/smarttriage-demo.db`.
- La demo local en Windows (`INICIAR_DEMO.bat` o `npm run dev:demo`) no cambia: sigue usando su propia base y la contraseña pública documentada arriba.

## Publicar el frontend en Vercel con la API en Render

1. Despliega el Web Service con la configuración anterior y verifica que `https://TU-SERVICIO.onrender.com/api/health` responda con `"status":"ok"`.
2. Importa el repositorio en Vercel. Deja **Root Directory** en la raíz y selecciona **Node.js 24.x**. El archivo `vercel.ts` define el build y la carpeta de salida.
3. En las variables de entorno de Vercel, agrega `RENDER_BACKEND_URL=https://TU-SERVICIO.onrender.com` antes de desplegar. Actívala para Production y, si vas a probar desde un Preview, también para Preview.
4. En Render, agrega la URL HTTPS exacta desde la que vas a usar la app a `FRONTEND_ORIGIN` y guarda los cambios. Puedes conservar las dos URL separadas por coma, por ejemplo `https://TU-SERVICIO.onrender.com,https://TU-PROYECTO.vercel.app`. Si pruebas desde un Preview, incluye también su URL exacta.
5. Abre `/api/health` en el dominio de Vercel. Luego inicia sesión, crea un ticket de prueba y recarga la bandeja para comprobar que la sesión sigue activa y que el ticket aparece.

Vercel entrega el frontend de Vite y reenvía `/api` a Render desde el mismo dominio que usa el navegador. SQLite, las cuentas de demo y las sesiones se gestionan en Render. Conserva `SESSION_SECRET` y `DEMO_PASSWORD` como variables privadas de Render. La persistencia de los datos depende del disco del servicio de Render.

## Funciones de la aplicación

- La bandeja permite buscar y filtrar incidencias por estado, categoría, prioridad y técnico. El técnico ve sus tickets asignados; agentes y administradores gestionan la cola.
- Agentes y administradores pueden asignar o reasignar técnicos. El técnico registra la solución antes de marcar un ticket como resuelto; el agente o administrador puede cerrarlo. Los cambios quedan en el historial.
- El Dashboard permite filtrar tickets y decisiones por fecha de creación, muestra la carga por técnico y compara las sugerencias aceptadas con los aciertos obtenidos al probar el clasificador con tickets apartados.
- La página Triaje compara la sugerencia por reglas con otra basada en tickets anteriores; muestra si coinciden y qué términos favorecieron cada categoría.

El método aprende de las categorías finales confirmadas por agentes. Para medir sus aciertos, se prueba cada ticket sin usarlo para aprender esa sugerencia. Si faltan tickets revisados por categoría, el panel avisa que todavía no puede medirlo. Los ejemplos de la demo son ficticios y no representan el desempeño con incidencias reales. El nombre técnico del método es Naive Bayes.
