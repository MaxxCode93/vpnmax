# VPN Max Web

Contraparte web de la app. Vite + React 19 + TypeScript + Tailwind 4.
Estado, decisiones y siguiente paso: `../docs/WEB_MAESTRO.md`.

```bash
cd web
cp .env.example .env.local   # opcional: VITE_API_URL
npm install                  # la primera vez; commitea package-lock.json
npm run dev                  # http://localhost:5173
npm run typecheck && npm run lint && npm test && npm run build
```

Con `npm run dev` se puede abrir `/diseno` (sistema de diseño, solo en desarrollo).
Para que el navegador pueda llamar a la API, el backend necesita los parches de `parches/`
(`W0-backend-cors.patch` y luego `W1-backend-web-auth.patch`) y `WEB_ORIGINS` en su `.env`.

Para iniciar sesión desde localhost, la cookie de sesión no viaja entre sitios distintos. Usa el proxy
de Vite: en `.env.local` pon `VITE_API_URL=/api` y añade `http://localhost:5173` a `WEB_ORIGINS`
(mejor en un backend local que en producción).
