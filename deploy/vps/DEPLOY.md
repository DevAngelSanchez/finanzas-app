# Guía de Despliegue y Operación — Finanzas App

Esta guía documenta el flujo completo para desarrollar localmente, actualizar cambios con Git (`dev` → `main`), operar el servidor actual en `finanzas.telecomunicacioneslv.com` y migrar la aplicación a una nueva VPS en el futuro.

---

## 1. Arquitectura en Producción (VPS)

```text
Internet (HTTPS 443)
   └─► Host Nginx (/etc/nginx/sites-available/finanzas.conf + Certbot SSL)
         └─► 127.0.0.1:8084 -> Contenedor Frontend (Nginx SPA + proxy /api/)
                                 └─► Contenedor Backend (NestJS :3000, red interna)
                                       └─► Contenedor PostgreSQL 16 (:5432, red interna)
```

* **Ruta en la VPS:** `/opt/finanzas-app`
* **Puerto local reservado:** `127.0.0.1:8084` (no interfiere con `8080`, `8081`, `8082`, `8083`).
* **Volúmenes persistentes de Docker:**
  * `finanzas_postgres_data` — Base de datos PostgreSQL.
  * `finanzas_uploads` — Fotos de recibos y facturas subidas.

---

## 2. Flujo de Trabajo con Git (`dev` → `main`)

Todo cambio nuevo se desarrolla y prueba en la rama **`dev`**. La VPS siempre despliega desde **`main`**.

### En tu PC local (desarrollo)
```bash
# 1. Asegúrate de estar en dev
git checkout dev

# 2. Levantar entorno local (Docker)
docker compose up -d

# 3. Correr tests unitarios antes de subir
docker compose exec backend npm test
docker compose exec frontend npm test

# 4. Guardar cambios en dev
git add .
git commit -m "feat: descripcion del cambio"
git push origin dev
```

### Pasar cambios probados a producción (`main`)
```bash
git checkout main
git merge dev
git push origin main

# Volver a dev para seguir trabajando
git checkout dev
```

---

## 3. Actualizar Producción en la VPS

Conéctate por SSH a la VPS y ejecuta:

```bash
cd /opt/finanzas-app
git pull origin main
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build
```

Verificación rápida:
```bash
docker compose --env-file .env.prod -f docker-compose.prod.yml ps
curl -s https://finanzas.telecomunicacioneslv.com/api/health
```

---

## 4. Comandos Útiles de Operación en la VPS

```bash
# Ver logs en vivo del backend
cd /opt/finanzas-app
docker compose --env-file .env.prod -f docker-compose.prod.yml logs -f backend

# Ver logs del frontend
docker compose --env-file .env.prod -f docker-compose.prod.yml logs -f frontend

# Reiniciar solo el backend (ej. tras editar .env.prod)
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --force-recreate backend

# Detener el proyecto sin borrar datos
docker compose --env-file .env.prod -f docker-compose.prod.yml down
```

### Editar variables de entorno (Google OAuth, Gemini API Key, etc.)
El archivo de secretos en producción vive únicamente en la VPS (no está en Git):
```bash
nano /opt/finanzas-app/.env.prod
```
Después de guardar, recrea el backend para aplicar cambios:
```bash
cd /opt/finanzas-app
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --force-recreate backend
```

---

## 5. Respaldo y Restauración de Base de Datos (PostgreSQL)

### Crear backup manual
```bash
cd /opt/finanzas-app
mkdir -p backups
docker compose --env-file .env.prod -f docker-compose.prod.yml exec -T postgres \
  pg_dump -U finanzas finanzas_db > backups/finanzas_$(date +%F_%H%M).sql
```

### Restaurar un backup
```bash
cd /opt/finanzas-app
cat backups/ARCHIVO_BACKUP.sql | docker compose --env-file .env.prod -f docker-compose.prod.yml exec -T postgres \
  psql -U finanzas -d finanzas_db
```

---

## 6. Despliegue desde Cero en una Nueva VPS

Si en el futuro mudas la app a su propia VPS:

1. **Requisitos en la nueva VPS (Ubuntu/Debian):**
   * Docker + Docker Compose v2
   * Nginx (`apt install nginx`)
   * Certbot (`apt install certbot python3-certbot-nginx`)
2. **DNS:** Apuntar el registro `A` del subdominio (`finanzas.telecomunicacioneslv.com`) a la IP de la nueva VPS.
3. **Clonar el proyecto:**
   ```bash
   git clone --branch main https://github.com/DevAngelSanchez/finanzas-app.git /opt/finanzas-app
   cd /opt/finanzas-app
   ```
4. **Crear `.env.prod`** a partir de `.env.prod.example`:
   ```bash
   cp .env.prod.example .env.prod
   chmod 600 .env.prod
   nano .env.prod
   ```
   *(Genera valores aleatorios seguros para `POSTGRES_PASSWORD`, `JWT_SECRET` y `JWT_REFRESH_SECRET` con `openssl rand -hex 32` y pega tu `GEMINI_API_KEY`).*
5. **Levantar contenedores:**
   ```bash
   docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build
   ```
6. **Configurar Nginx + Certificado SSL (Let's Encrypt):**
   ```bash
   mkdir -p /var/www/certbot

   # Configuración temporal HTTP para validación ACME
   cat > /etc/nginx/sites-available/finanzas.conf <<'EOF'
   server {
       listen 80;
       server_name finanzas.telecomunicacioneslv.com;
       location /.well-known/acme-challenge/ { root /var/www/certbot; }
       location / { proxy_pass http://127.0.0.1:8084; }
   }
   EOF

   ln -sf /etc/nginx/sites-available/finanzas.conf /etc/nginx/sites-enabled/finanzas.conf
   nginx -t && systemctl reload nginx

   # Emitir certificado SSL
   certbot certonly --webroot -w /var/www/certbot -d finanzas.telecomunicacioneslv.com \
     --non-interactive --agree-tos --email admin@telecomunicacioneslv.com

   # Activar configuración final HTTPS
   cp /opt/finanzas-app/deploy/vps/finanzas.nginx.conf /etc/nginx/sites-available/finanzas.conf
   nginx -t && systemctl reload nginx
   ```
7. **Verificar:**
   ```bash
   curl -s https://finanzas.telecomunicacioneslv.com/api/health
   ```
