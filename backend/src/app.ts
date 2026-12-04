import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { db } from './db/connection';
import { authRouterCompleto } from './modules/auth/auth.routes';
import { usuariosRouter } from './modules/auth/usuarios.routes';
import { csrfProtection, csrfTokenProtection } from './modules/auth/csrf';
import { loginRequired, roleRequired } from './modules/auth/auth.middleware';
import { sessionMiddleware } from './modules/auth/session';
import { crearRutasTriaje } from './modules/triaje/rutas';
import { sugerir } from './modules/triaje/sugerir';
import { crearRutasTickets } from './modules/tickets/tickets.routes';
import { catalogosRouter } from './modules/admin/catalogos.routes';
import { crearCatalogosCrudRouter } from './modules/admin/catalogos.crud.routes';
import { crearDiccionarioRouter } from './modules/admin/diccionario.routes';
import { crearMetricasRouter } from './modules/admin/metricas.routes';

export const app = express();

// En producción, detrás de un proxy inverso, respetar X-Forwarded-* para que
// `secure: 'auto'` de la cookie de sesión funcione sobre HTTPS.
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);

app.disable('x-powered-by');
app.use(cors({ origin: 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '20kb' }));
app.use(sessionMiddleware);
app.get('/api/health', (_req, res) => {
  try {
    db.prepare('SELECT COUNT(*) AS total FROM categorias').get();
    res.json({ status: 'ok', application: 'SmartTriage IT', version: '0.1.0', database: 'SQLite conectada' });
  } catch {
    res.status(503).json({ status: 'error', message: 'Inicializa la base de datos con npm run db:init y npm run db:seed' });
  }
});

// AUTH-02/AUTH-03: login, logout, sesión y consulta de usuarios (solo administrador).
app.use('/api/auth', csrfProtection, authRouterCompleto);
// AUTH-04: administración de usuarios (solo administrador).
app.use('/api/usuarios', csrfProtection, usuariosRouter);

// ADM-01: catálogos de lectura para cualquier usuario autenticado (Tickets/Triaje).
app.use('/api/catalogos', loginRequired, catalogosRouter);
// ADM-02: altas, ediciones y desactivaciones solo para administradores.
app.use('/api/catalogos', csrfProtection, crearCatalogosCrudRouter({
  requiereAutenticacion: loginRequired,
  requiereAdministrador: roleRequired('administrador'),
}));
// ADM-03/04: administración del diccionario y métricas, solo para administradores.
app.use('/api/admin', csrfProtection, crearDiccionarioRouter({
  requiereAutenticacion: loginRequired,
  requiereAdministrador: roleRequired('administrador'),
}));
app.use('/api/admin', csrfProtection, crearMetricasRouter({
  requiereAutenticacion: loginRequired,
  requiereAdministrador: roleRequired('administrador'),
}));

// TICK: comparte sesión y sugeridor con Triaje; las escrituras usan el token AUTH-05.
app.use('/api/tickets', csrfProtection, crearRutasTickets({
  requiereAutenticacion: loginRequired,
  protegerEscrituras: csrfTokenProtection,
  sugerir: (datos, conexion) => sugerir(datos, conexion),
}));

// TRI: proteger origen antes de rutas; autorización y token CSRF en cada escritura.
app.use('/api', csrfProtection, crearRutasTriaje({
  requiereRol: roleRequired,
  protegerEscrituras: csrfTokenProtection,
}));

// Cualquier ruta /api no registrada responde JSON (nunca el index.html del SPA).
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Ruta de API no encontrada' });
});

// En producción Express también sirve el frontend compilado de React. La ruta se
// resuelve desde __dirname para que funcione tanto en backend/src como en
// backend/dist al ejecutar `node dist/server.js`. En desarrollo Vite conserva el
// hot reload y su proxy a /api, por lo que no se monta nada de esto.
if (process.env.NODE_ENV === 'production') {
  const frontendDist = path.resolve(__dirname, '../../frontend/dist');
  const indexHtml = path.join(frontendDist, 'index.html');

  if (!fs.existsSync(indexHtml)) {
    console.warn(`[web] No se encontró el frontend compilado en ${frontendDist}. Ejecuta npm run build.`);
  }

  app.use(express.static(frontendDist));

  // Express 5 usa path-to-regexp v8: el comodín con nombre `{*splat}` es válido
  // y permite que React Router resuelva rutas internas al recargar la página.
  app.get('/{*splat}', (req, res, next) => {
    if (!req.accepts('html') || !fs.existsSync(indexHtml)) {
      next();
      return;
    }
    res.sendFile(indexHtml);
  });
}
