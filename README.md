# Finanzas App

Aplicación de finanzas personales (**Web + Móvil PWA**, arquitectura modular preparada para **App Móvil nativa**), con soporte multi-moneda (`USD`, `VES`, `USDT`, `EUR`), anclaje histórico a tasas del **BCV**, escaneo de recibos/facturas con **Gemini IA** y gestión de préstamos/deudas con agenda.

## Estructura del Proyecto

- `backend/` — API REST modular en **NestJS + TypeScript + Prisma + PostgreSQL**.
- `frontend/` — Aplicación Web & Móvil PWA en **React + Vite + TypeScript + Tailwind CSS**.
- `docker-compose.yml` — Entorno de desarrollo local con recarga en caliente.
- `docker-compose.prod.yml` — Entorno de producción aislado (Nginx SPA + NestJS + PostgreSQL).
- `deploy/vps/DEPLOY.md` — Guía completa de despliegue, actualización, backups y migración a VPS.

## Arranque Rápido Local (Desarrollo)

```bash
docker compose up -d --build
```

Servicios locales:
- **Frontend Web:** `http://localhost:5173`
- **Backend API:** `http://localhost:3000/api`
- **Swagger Docs:** `http://localhost:3000/api/docs`
- **PostgreSQL:** `localhost:5432` (`finanzas` / `finanzas_db`)

## Tests Unitarios

```bash
docker compose exec backend npm test
docker compose exec frontend npm test
```

## Producción y Despliegue en VPS

Consulta todos los pasos de Git (`dev` → `main`), actualización de la VPS, backups de PostgreSQL y despliegue desde cero en [deploy/vps/DEPLOY.md](deploy/vps/DEPLOY.md).
