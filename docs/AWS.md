# Despliegue temporal en AWS

Guía para probar Finsy en AWS a mano y borrarlo todo al terminar. El destino final es Vercel, Render y Neon, así que aquí **solo deben usarse datos inventados**.

## Qué se crea

| Pieza | Servicio | Equivalente final |
|---|---|---|
| Frontend | Archivos estáticos servidos por Caddy, en EC2 `t3.micro` | Vercel |
| API | La imagen de Docker, en el mismo EC2, detrás de Caddy | Render |
| Base de datos | RDS PostgreSQL 15 `db.t4g.micro`, sin acceso público | Neon |

```
Navegador ──HTTPS──> Caddy ──> frontend (archivos)
                       └─────> API (Uvicorn) ──TLS──> RDS
```

- **Dominio:** dos subdominios nuevos del que ya tienes. Tu portfolio y sus registros DNS no se modifican.
- **Región:** `us-east-1`, porque suele ser de las más baratas. Se cambia en un solo sitio (paso 1).
- **Costo aproximado:** menos de 1 USD al día, unos 25-30 USD si se deja un mes. Es una estimación; confírmala en la [calculadora de AWS](https://calculator.aws/). Una cuenta nueva puede tener [créditos](https://aws.amazon.com/free/).

Ejecuta los bloques en orden, en la misma terminal y desde la raíz del repositorio. Si un comando falla, detente ahí: los siguientes dependen de su resultado.

## 0. Preparar la cuenta (una sola vez, en la consola web)

1. Activa MFA en el usuario raíz y no lo uses para nada más.
2. En IAM, crea un usuario con acceso a la consola, permiso `AdministratorAccess` y MFA. Úsalo a partir de aquí.
3. Instala la [AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html), versión 2.32 o posterior.
4. Entra con `aws login`. Abre el navegador y crea [credenciales temporales](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sign-in.html), así que no hay que generar claves de acceso.

## 1. Variables y alerta de gasto

Los valores se guardan en `~/.finsy-aws.env`, fuera del repositorio. Si cierras la terminal, repite este primer bloque para recuperarlos.

```bash
setopt interactivecomments 2>/dev/null   # permite pegar comentarios en zsh
export AWS_REGION=us-east-1 AWS_PAGER=""
touch ~/.finsy-aws.env && chmod 600 ~/.finsy-aws.env && . ~/.finsy-aws.env
guardar() { for v in "$@"; do eval "echo \"export $v='\$$v'\"" >> ~/.finsy-aws.env; done; }
```

```bash
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
CORREO="tu-correo@example.com"        # cámbialo
WEB_HOST="finsy.tudominio.com"        # cámbialo
API_HOST="api-finsy.tudominio.com"    # cámbialo
guardar ACCOUNT WEB_HOST API_HOST
echo "Cuenta: $ACCOUNT"

aws budgets create-budget --account-id "$ACCOUNT" \
  --budget '{"BudgetName":"finsy-prueba","BudgetLimit":{"Amount":"10","Unit":"USD"},"TimeUnit":"MONTHLY","BudgetType":"COST"}' \
  --notifications-with-subscribers "[{\"Notification\":{\"NotificationType\":\"ACTUAL\",\"ComparisonOperator\":\"GREATER_THAN\",\"Threshold\":50},\"Subscribers\":[{\"SubscriptionType\":\"EMAIL\",\"Address\":\"$CORREO\"}]}]"
```

La alerta avisa al gastar 5 USD, pero **no detiene nada** y puede llegar con horas de retraso.

## 2. Red

Se usa la VPC predeterminada con tres grupos de seguridad: el web abre los puertos 80 y 443, el de SSH acepta solo tu IP y el de la base solo al servidor.

```bash
VPC=$(aws ec2 describe-vpcs --filters Name=is-default,Values=true --query 'Vpcs[0].VpcId' --output text)
MI_IP=$(curl -s https://checkip.amazonaws.com)

SG_WEB=$(aws ec2 create-security-group --group-name finsy-web --description "HTTP y HTTPS" --vpc-id "$VPC" --query GroupId --output text)
SG_SSH=$(aws ec2 create-security-group --group-name finsy-ssh --description "SSH desde mi IP" --vpc-id "$VPC" --query GroupId --output text)
SG_DB=$(aws ec2 create-security-group --group-name finsy-db --description "Servidor a PostgreSQL" --vpc-id "$VPC" --query GroupId --output text)
guardar VPC SG_WEB SG_SSH SG_DB
echo "$VPC $MI_IP $SG_WEB $SG_SSH $SG_DB"

aws ec2 authorize-security-group-ingress --group-id "$SG_WEB" --protocol tcp --port 80 --cidr 0.0.0.0/0
aws ec2 authorize-security-group-ingress --group-id "$SG_WEB" --protocol tcp --port 443 --cidr 0.0.0.0/0
aws ec2 authorize-security-group-ingress --group-id "$SG_SSH" --protocol tcp --port 22 --cidr "$MI_IP/32"
aws ec2 authorize-security-group-ingress --group-id "$SG_DB" --protocol tcp --port 5432 --source-group "$SG_WEB"
```

El `echo` debe mostrar cinco valores, ninguno vacío ni `None`.

## 3. Base de datos

```bash
DB_PASS=$(openssl rand -hex 24)
guardar DB_PASS

aws rds create-db-instance --db-instance-identifier finsy-db \
  --engine postgres --engine-version 15 --db-instance-class db.t4g.micro \
  --allocated-storage 20 --storage-type gp3 --storage-encrypted \
  --db-name finanzas --master-username finsy --master-user-password "$DB_PASS" \
  --vpc-security-group-ids "$SG_DB" --no-publicly-accessible --no-multi-az \
  --backup-retention-period 1 --query DBInstance.DBInstanceStatus --output text

aws rds wait db-instance-available --db-instance-identifier finsy-db
DB_HOST=$(aws rds describe-db-instances --db-instance-identifier finsy-db --query 'DBInstances[0].Endpoint.Address' --output text)
guardar DB_HOST
echo "$DB_HOST"
```

La espera dura varios minutos.

## 4. Servidor

```bash
aws ec2 create-key-pair --key-name finsy --key-type ed25519 --query KeyMaterial --output text > ~/.ssh/finsy.pem
chmod 600 ~/.ssh/finsy.pem

EC2=$(aws ec2 run-instances --instance-type t3.micro \
  --image-id resolve:ssm:/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64 \
  --key-name finsy --security-group-ids "$SG_WEB" "$SG_SSH" \
  --metadata-options HttpTokens=required \
  --user-data $'#cloud-config\npackages: [docker]\nruncmd:\n  - systemctl enable --now docker\n  - usermod -aG docker ec2-user\n' \
  --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=finsy}]' \
  --query 'Instances[0].InstanceId' --output text)
aws ec2 wait instance-status-ok --instance-ids "$EC2"

# IP fija: sin ella, la dirección cambia si se apaga el servidor
EIP=$(aws ec2 allocate-address --query AllocationId --output text)
aws ec2 associate-address --instance-id "$EC2" --allocation-id "$EIP"
IP=$(aws ec2 describe-addresses --allocation-ids "$EIP" --query 'Addresses[0].PublicIp' --output text)
guardar EC2 EIP IP
echo "$EC2 $EIP $IP"
```

Comprueba que Docker está listo:

```bash
ssh -i ~/.ssh/finsy.pem ec2-user@"$IP" docker version
```

## 5. DNS

En el panel donde administras tu dominio, **añade** dos registros sin tocar los existentes:

| Tipo | Nombre | Valor |
|---|---|---|
| A | `finsy` | la IP que mostró el paso 4 |
| A | `api-finsy` | la misma IP |

- Si el DNS está en Cloudflare, deja ambos en **DNS only** (nube gris).
- Si usas registros `CAA`, deben permitir `letsencrypt.org`.

No sigas hasta que ambos nombres devuelvan tu IP. Si Caddy arranca antes, fallará al pedir los certificados, y Let's Encrypt limita los intentos fallidos:

```bash
echo "esperado: $IP"; getent ahostsv4 "$WEB_HOST" | head -1; getent ahostsv4 "$API_HOST" | head -1
```

## 6. Desplegar la API

El archivo de variables se crea fuera del repositorio. `FORWARDED_ALLOW_IPS` es la red interna que la API comparte con Caddy: así registra la IP real del visitante sin que se pueda falsificar.

```bash
JWT=$(openssl rand -hex 32)

(umask 077; cat > ~/.finsy-api.env <<ENV
ENVIRONMENT=production
DATABASE_URL=postgresql://finsy:$DB_PASS@$DB_HOST:5432/finanzas?sslmode=require
JWT_SECRET_KEY=$JWT
CORS_ALLOWED_ORIGINS=https://$WEB_HOST
ALLOWED_HOSTS=$API_HOST
FORWARDED_ALLOW_IPS=172.30.0.0/24
EMAIL_VERIFICATION_FRONTEND_ORIGIN=https://$WEB_HOST
CAPTCHA_ENABLED=false
ENV
)
scp -i ~/.ssh/finsy.pem ~/.finsy-api.env ec2-user@"$IP":api.env
ssh -i ~/.ssh/finsy.pem ec2-user@"$IP" docker network create --subnet 172.30.0.0/24 finsy
```

Construye la imagen y arráncala. **Repite este bloque para publicar una versión nueva:**

```bash
docker build --platform linux/amd64 -f docker/backend/Dockerfile -t finsy-api .
docker save finsy-api | gzip | ssh -i ~/.ssh/finsy.pem ec2-user@"$IP" 'gunzip | docker load'
ssh -i ~/.ssh/finsy.pem ec2-user@"$IP" 'docker rm -f finsy-api 2>/dev/null; docker run -d --name finsy-api --restart unless-stopped --network finsy --env-file api.env finsy-api && sleep 10 && docker logs --tail 15 finsy-api'
```

Los registros deben mostrar `Application startup complete`. El puerto de la API no se publica: solo Caddy llega a ella.

## 7. Desplegar el frontend y Caddy

Compila el frontend y súbelo. **Repite este bloque para publicar cambios:**

```bash
(cd frontend && npm ci && VITE_API_URL="https://$API_HOST" npm run build)
tar -C frontend/dist -czf - . | ssh -i ~/.ssh/finsy.pem ec2-user@"$IP" 'mkdir -p web && rm -rf web/* && tar -xzf - -C web'
```

Arranca Caddy (una sola vez). El volumen `caddy_data` conserva los certificados:

```bash
scp -i ~/.ssh/finsy.pem docker/caddy/Caddyfile ec2-user@"$IP":Caddyfile
ssh -i ~/.ssh/finsy.pem ec2-user@"$IP" "docker run -d --name finsy-caddy --restart unless-stopped --network finsy -p 80:80 -p 443:443 -e WEB_HOST=$WEB_HOST -e API_HOST=$API_HOST -v /home/ec2-user/Caddyfile:/etc/caddy/Caddyfile:ro -v /home/ec2-user/web:/srv:ro -v caddy_data:/data caddy:2-alpine"
sleep 20
curl -i "https://$API_HOST/"
curl -I "https://$WEB_HOST/login"
```

Ambas deben responder `200`. Si falla el certificado, mira `docker logs finsy-caddy` en el servidor antes de reintentar.

## 8. Datos iniciales y tarea programada

Crea las categorías globales y un administrador (te pedirá los datos):

```bash
ssh -i ~/.ssh/finsy.pem ec2-user@"$IP" docker exec finsy-api python -m app.scripts.seed_categories
ssh -t -i ~/.ssh/finsy.pem ec2-user@"$IP" docker exec -it finsy-api python -m app.scripts.seed_admin admin@example.com
```

Programa las recurrentes cada hora:

```bash
ssh -i ~/.ssh/finsy.pem ec2-user@"$IP" 'sudo tee /etc/systemd/system/finsy-cron.service >/dev/null <<U
[Service]
Type=oneshot
ExecStart=/usr/bin/docker exec finsy-api python -m app.scripts.run_scheduled_finances
U
sudo tee /etc/systemd/system/finsy-cron.timer >/dev/null <<U
[Timer]
OnCalendar=hourly
[Install]
WantedBy=timers.target
U
sudo systemctl daemon-reload && sudo systemctl enable --now finsy-cron.timer && sudo systemctl start finsy-cron && systemctl status finsy-cron --no-pager'
```

`status` devuelve 3 cuando la tarea ya terminó; lo importante es que muestre `status=0/SUCCESS`.

## 9. Correo y CAPTCHA (opcionales)

- **Correo:** sin él, el registro y la recuperación responden 503. Añade a `~/.finsy-api.env` las variables `EMAIL_PROVIDER=resend`, `RESEND_API_KEY` y `EMAIL_FROM`. Con `onboarding@resend.dev` solo puedes escribir al correo de tu cuenta de Resend; para otros destinatarios, verifica en Resend un subdominio propio, por ejemplo `correo.tudominio.com`.
- **CAPTCHA:** crea un widget de Turnstile para `$WEB_HOST`. Define `CAPTCHA_ENABLED=true` y `TURNSTILE_SECRET_KEY` en el mismo archivo, y repite el primer bloque del paso 7 con `VITE_TURNSTILE_SITE_KEY` junto a `VITE_API_URL`.

Después repite el `scp` del paso 6 y su último comando `ssh`; reiniciar el contenedor no basta para leer variables nuevas.

## 10. Qué probar

- [ ] Abrir `/login` directamente y recargar en una página interna.
- [ ] Login, crear un ingreso y un egreso, y exportar a Excel.
- [ ] Crear una recurrente automática y ver que la tarea programada la ejecuta.
- [ ] Registro y recuperación con Resend, si se configuró.
- [ ] Cinco contraseñas incorrectas seguidas: el siguiente intento responde 429.
- [ ] En Administración, los eventos de seguridad muestran **tu** IP pública, no una `172.30.x.x`.
- [ ] Tras `sudo reboot` en el servidor, todo vuelve solo.
- [ ] `curl -m 5 http://$IP:8000/` desde tu equipo **no** responde.
- [ ] Tu portfolio sigue funcionando igual.

Anota en `docs/TODO.md` lo que falle y lo aprendido.

Si algo no responde: un 502 indica que la API no está en marcha (`docker logs finsy-api`); `Invalid host header`, que `ALLOWED_HOSTS` no coincide; un error de CORS en el navegador, que `CORS_ALLOWED_ORIGINS` no es exactamente `https://$WEB_HOST`. Si SSH deja de conectar, probablemente cambió tu IP: vuelve a definir `MI_IP` y repite la regla de SSH del paso 2.

## 11. Borrarlo todo

**Esto elimina la base sin copia final.** Apagar los recursos no basta: el disco, la IP y RDS siguen costando.

**Primero borra los dos registros DNS** (`finsy` y `api-finsy`). Al liberar la IP, AWS puede asignarla a otra persona, y tus subdominios apuntarían a su servidor.

```bash
aws rds delete-db-instance --db-instance-identifier finsy-db --skip-final-snapshot --delete-automated-backups --query DBInstance.DBInstanceStatus --output text
aws ec2 terminate-instances --instance-ids "$EC2"
aws ec2 wait instance-terminated --instance-ids "$EC2"
aws ec2 release-address --allocation-id "$EIP"
aws rds wait db-instance-deleted --db-instance-identifier finsy-db
aws ec2 delete-security-group --group-id "$SG_DB"
aws ec2 delete-security-group --group-id "$SG_WEB"
aws ec2 delete-security-group --group-id "$SG_SSH"
aws ec2 delete-key-pair --key-name finsy
```

Comprueba que no queda nada; todas las listas deben salir vacías:

```bash
aws ec2 describe-instances --filters Name=instance-state-name,Values=pending,running,stopping,stopped --query 'Reservations[].Instances[].InstanceId'
aws ec2 describe-addresses --query 'Addresses[].PublicIp'
aws ec2 describe-volumes --query 'Volumes[].VolumeId'
aws rds describe-db-instances --query 'DBInstances[].DBInstanceIdentifier'
aws rds describe-db-snapshots --snapshot-type manual --query 'DBSnapshots[].DBSnapshotIdentifier'
```

Solo cuando esté todo vacío, borra los archivos locales: `rm ~/.finsy-aws.env ~/.finsy-api.env ~/.ssh/finsy.pem`. Contienen los identificadores necesarios para borrar los recursos. Conserva la alerta de presupuesto y revisa la facturación uno o dos días después.
