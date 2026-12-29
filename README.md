# Finanzas App

Aplicación de finanzas personales (**Web primero**, arquitectura modular preparada para **App Móvil**), con soporte multi-moneda (`USD`, `VES`, `USDT`, `EUR`), anclaje histórico a tasas del **BCV** y escaneo de recibos/facturas con **Gemini IA**.

## Estructura del Proyecto

- `backend/` — API REST modular en **NestJS + TypeScript + Prisma + PostgreSQL**.
- `frontend/` — Aplicación Web en **React + Vite + TypeScript + Tailwind CSS**.
- `docker-compose.yml` — Levanta todo el stack en contenedores (`postgres`, `backend`, `frontend`) con recarga en caliente.

## Arranque Rápido con Docker (Recomendado)

```bash
docker compose up -d --build
```

Servicios disponibles:
- **Frontend Web:** `http://localhost:5173`
- **Backend API:** `http://localhost:3000/api`
- **Swagger Docs:** `http://localhost:3000/api/docs`
- **PostgreSQL:** `localhost:5432` (`finanzas` / `finanzas_db`)

Comandos útiles:
```bash
# Ver estado de contenedores
docker compose ps

# Ver logs en vivo
docker compose logs -f

# Detener contenedores
docker compose down
```
