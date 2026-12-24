# StudyWithUs

> Plataforma universitária colaborativa de estudos, comunidades e gamificação com feeds em tempo real, ligas competitivas, analytics de estudo, rankings e acompanhamento de sequências (streaks).

---

## Stack Tecnológica

### Backend
- **Linguagem & Framework**: Java 21 LTS, Spring Boot 3.3.4
- **Segurança**: Spring Security com JWT stateless, refresh tokens rotativos, BCrypt, RBAC global (`USER`, `SUPPORT`, `ADMIN`, `SUPER_ADMIN`), sessões administrativas endurecidas (TTL reduzido e verificação de conta ativa) e 2FA/TOTP (RFC 6238)
- **Persistência**: PostgreSQL 16 com migrações versionadas via Flyway (`db/migration/V1__initial_schema.sql` até `V18__add_media_asset_orphaned_at.sql`)
- **Cache, Feeds & Rate Limiting**: Redis 7 com timelines materializadas (fan-out assíncrono), leaderboards de ligas, compressão de cache e fallback resiliente para PostgreSQL / memória
- **Armazenamento de Mídia**: Object Storage compatível com S3 (MinIO via AWS SDK v2) ativo por padrão em desenvolvimento local e produção, com redimensionamento/compressão no cliente (incluindo suporte a HEIC/HEIF e fallback para Safari), conversão automática para **WebP**, validação de MIME real (magic bytes), rejeição de imagens corrompidas/poliglotas (`422 CORRUPT_IMAGE`), limpeza agendada de mídias órfãs (`ORPHANED`), URLs pré-assinadas e *Circuit Breaker* (fallback `local` apenas para suítes de testes automatizados)
- **Realtime**: Server-Sent Events (SSE) via `SseEmitter` com heartbeat periódico e auto-reconnect
- **Arquitetura**: Clean/Hexagonal Architecture (`Presentation` $\to$ `Application` $\to$ `Domain` $\leftarrow$ `Infrastructure`) validada com ArchUnit
- **Observabilidade & Auditoria**: Spring Boot Actuator com métricas Micrometer, health checks detalhados, `X-Trace-Id` distribuído, logs centralizados em JSON (`system_logs`) com ingestão assíncrona, mascaramento de dados sensíveis e política de retenção configurável e logs de auditoria administrativa imutáveis

### Frontend
- **Framework**: React 18, Vite, TypeScript
- **Estilização & UI**: Design System roxo/lilás com temas claro e escuro, tipografia Plus Jakarta Sans & Inter, layout responsivo de 3 colunas com sidebar vertical (`AppShell` + `Navbar`), modais de edição/configuração, lightbox de imagens e ícones Lucide React
- **Navegação**: React Router DOM v6 (incluindo rotas protegidas de usuário e backoffice `/admin`)
- **Realtime**: Conexão resiliente nativa com SSE, toasts automáticos contextuais e banner sticky de novos posts no feed

### Infraestrutura & Deploy
- **Containers**: Docker multi-stage builds para backend e frontend
- **Orquestração**: Docker Compose com health checks encadeados via `127.0.0.1` (PostgreSQL, Redis, MinIO, Backend, Frontend)
- **Reverse Proxy**: Nginx 1.25 com compressão gzip e proxy de API, SSE e mídia S3 (`/studywithus-media/`)
- **CI Pipeline (GitHub Actions)**: Workflow em `.github/workflows/ci.yml` com build e testes do Backend (Java 21), Typecheck/Vitest/Build do Frontend (Node 20) e validação E2E completa com Docker Compose + Smoke Test

---

## Principais Módulos & Funcionalidades

- **Identidade, Privacidade & Perfis**: Autenticação JWT, perfis com avatar e banner customizados (com visualização em tela cheia via *lightbox* e modal de edição), busca de usuários, sistema de seguidores com solicitações e regras de privacidade, além da página de Configurações (`/settings`) para privacidade, ciclo de vida/desativação de conta, tema (claro/escuro) e políticas legais.
- **Comunidades & Exploração**: Criação de comunidades com banner e modal de configurações, controle de acesso contextual (`OWNER`, `ADMIN`, `MODERATOR`, `MEMBER`), página de Exploração (`/explore`) e Minhas Comunidades (`/communities`) com filtros e busca integrada na sidebar.
- **Check-ins, Posts & Social**: Registro de sessões de estudo em comunidades (com idempotência) e **posts independentes (standalone)** fora de comunidades, compositor inline no feed, subfeeds (`For you`, comunidades, `+`), banner sticky de novos posts, upload direto de imagens convertidas para WebP em S3, curtidas em posts e comentários, respostas em comentários (*replies*), página dedicada de post (`/posts/:postId`) e feed unificado materializado em Redis.
- **Gamificação Avançada**: Pontuação, streaks, catálogo de badges por eventos, sistema de XP/níveis com cosméticos, desafios comunitários e ligas semanais competitivas em pools de até 30 usuários.
- **Analytics de Estudo**: Resumos de atividade, heatmap diário e distribuição por matéria/assunto.
- **Notificações, Moderação & Assinaturas**: Notificações in-app com página dedicada (`/notifications`), preferências e alertas em tempo real, fila de moderação com trilha de auditoria e modelo freemium/premium com processamento de webhooks.
- **Painel Administrativo (`/admin`)**: Backoffice protegido por RBAC global e 2FA/TOTP com visão geral da plataforma (`/admin`), gestão 360° de contas e ações auditadas (`/admin/users`), diagnósticos de infraestrutura e sistema (`/admin/system`), visualizador de logs centralizados com timeline por `traceId` (`/admin/logs`) e auditoria administrativa imutável com exportação e visualizador de diff (`/admin/audit`).

---

## Como Executar

### 1. Com Docker Compose (Recomendado para Produção/Staging)

Em um ambiente limpo com Docker instalado:

```bash
# Iniciar todos os serviços (PostgreSQL, Redis, MinIO, Backend, Frontend com Nginx)
docker compose up -d --build

# Acompanhar logs
docker compose logs -f backend
```

- **Frontend / Aplicação**: http://localhost (ou http://localhost:3000)
- **API Backend**: http://localhost:8080/api/v1
- **MinIO Console (Object Storage S3)**: http://localhost:9001 (API S3 em http://localhost:9000 — credenciais padrão: `studywithus_minio` / `studywithus_minio_pass`)
- **Health Check**: http://localhost:8080/actuator/health
- **Métricas**: http://localhost:8080/actuator/metrics

---

### 2. Desenvolvimento Local

#### Pré-requisitos
- Java 21 LTS
- Node.js 20+
- Docker (para PostgreSQL, Redis e MinIO/S3)

#### Subir serviços de infraestrutura:
```bash
# Banco, cache e Object Storage S3 (MinIO)
docker compose up -d postgres redis minio
```

#### Executar o Backend:
```bash
cd backend
./mvnw spring-boot:run
```

> **Nota de configuração**: O perfil `local` (`SPRING_PROFILES_ACTIVE=local`) é ativado por padrão e já define valores locais em `backend/src/main/resources/application-local.yml` (`DB_PASSWORD`, `JWT_SECRET`, `MEDIA_PRESIGN_SECRET`, `SUBSCRIPTION_WEBHOOK_SECRET`, credenciais S3/MinIO). O armazenamento de mídia usa **`MEDIA_STORAGE_TYPE=s3`** por padrão em qualquer ambiente (local ou produção); o backend cria o bucket `studywithus-media` e configura a política de leitura pública automaticamente no startup.

#### Variáveis de ambiente principais (produção / VPS):
- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`
- `REDIS_HOST`, `REDIS_PORT`, `FEED_REDIS_ENABLED`, `LEAGUE_REDIS_ENABLED`
- `JWT_SECRET`, `SUBSCRIPTION_WEBHOOK_SECRET`
- `MEDIA_STORAGE_TYPE` (`s3` por padrão), `MEDIA_PRESIGN_SECRET`, `MEDIA_S3_ENDPOINT` (ex: `http://minio:9000`), `MEDIA_S3_PUBLIC_ENDPOINT` (URL pública acessível pelo navegador), `MEDIA_S3_REGION`, `MEDIA_S3_BUCKET`, `MEDIA_S3_ACCESS_KEY`, `MEDIA_S3_SECRET_KEY`, `MEDIA_S3_PUBLIC_READ_POLICY` (`true` por padrão), `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD`

> **Deploy em VPS própria**: ao subir com `docker compose up -d --build` em uma VPS atrás de um domínio ou IP (porta 80/443), defina `MEDIA_S3_PUBLIC_ENDPOINT=https://seu-dominio.com` (ou `http://IP-DA-VPS`). O Nginx em `frontend/nginx.conf` já faz proxy de `/studywithus-media/` diretamente para o container `minio:9000` preservando o cabeçalho `Host`, permitindo uploads pré-assinados e carregamento de imagens no mesmo domínio sem precisar expor a porta `9000`. Caso utilize S3 externo (AWS S3, Cloudflare R2, DigitalOcean Spaces), ajuste `MEDIA_S3_ENDPOINT`, `MEDIA_S3_PUBLIC_ENDPOINT`, `MEDIA_S3_ACCESS_KEY` e `MEDIA_S3_SECRET_KEY`.

#### Executar o Frontend:
```bash
cd frontend
npm install
npm run dev
```

---

## Testes Automatizados

### Backend
Inclui testes unitários, testes de arquitetura com ArchUnit, testes de integração (H2/Testcontainers), fluxo ponta a ponta (E2E) e testes de resiliência/carga:
```bash
cd backend
./mvnw test
```

### Frontend (120 testes em 26 arquivos)
Inclui testes de componentes, autenticação, privacidade e seguidores, comentários/respostas, posts standalone, subfeeds, paginação por cursor, modais/lightbox, notificações em tempo real e fluxos E2E do painel `/admin` com Vitest:
```bash
cd frontend
npm test -- --run
npm run build
```

---

## Smoke Test & Validação Ponta a Ponta

Para validar um ambiente recém-implantado de ponta a ponta:

```bash
./scripts/smoke-test.sh http://localhost:8080
```

O script executa automaticamente:
1. `GET /actuator/health` (Verificação de integridade)
2. `POST /api/v1/auth/register` (Cadastro de usuário com hash seguro)
3. `GET /api/v1/users/me` (Consulta de perfil com JWT)
4. `POST /api/v1/communities` (Criação de comunidade)
5. `POST /api/v1/checkins` (Publicação de check-in de estudo com idempotência e +10 pontos)
6. `GET /api/v1/communities/{id}/ranking` (Consulta de ranking recalculado)
7. `GET /api/v1/communities/{id}/streaks/me` (Consulta de sequência e recorde)

---

## Observabilidade & Métricas

- **Actuator**: Endpoints `/actuator/health`, `/actuator/info` e `/actuator/metrics` disponíveis no backend (e via proxy em `/actuator/` no Nginx) para monitoramento de integridade e coleta de métricas Micrometer.

---

## Rotinas de Backup & Restauração

### Criar backup do banco de dados:
```bash
./scripts/backup-db.sh
# Salva em ./backups/studywithus_backup_YYYYMMDD_HHMMSS.sql.gz
```

### Restaurar banco de dados a partir de backup:
```bash
./scripts/restore-db.sh ./backups/studywithus_backup_20261104_120000.sql.gz
```

---

## Segurança & Rate Limiting

- **Proteção contra Brute Force & Admin**: Rate limiting de 20 requisições/minuto no endpoint de login, 15 requisições/minuto no registro e 60 requisições/minuto nas rotas administrativas (`/api/v1/admin/**`) por endereço IP, retornando HTTP `429 Too Many Requests` com header `Retry-After: 60`.
- **RBAC Global & 2FA**: Permissões contextuais por comunidade (`OWNER`, `ADMIN`, `MODERATOR`, `MEMBER`) combinadas com RBAC global (`USER`, `SUPPORT`, `ADMIN`, `SUPER_ADMIN`), política *deny-by-default* nas rotas `/api/v1/admin/**`, sessões admin de TTL reduzido e autenticação 2FA/TOTP (RFC 6238).
- **Resiliência, Mídia & Privacidade nos Logs**: Validação de arquivos de mídia com conversão para WebP, URLs pré-assinadas com expiração configurável, *Circuit Breaker* na camada de armazenamento e mascaramento automático de tokens, JWTs e senhas nos logs centralizados.
- **Rastreabilidade**: Todas as requisições geram ou propagam um `X-Trace-Id` que acompanha os logs estruturados no MDC (`traceId`) e os logs centralizados no banco.
