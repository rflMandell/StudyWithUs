# StudyWithUs

> Plataforma universitária colaborativa de estudos, comunidades e gamificação com aplicações **Web** e **Mobile (iOS & Android)**, feeds em tempo real, ligas competitivas, analytics de estudo, rankings, timer Pomodoro nativo, widgets e acompanhamento de sequências (streaks).

---

## Stack Tecnológica

### Estrutura do Monorepo
O repositório utiliza **npm workspaces** (`packages/shared`, `frontend`, `mobile`) e backend Java:
- `backend/` — API REST e Realtime em Java 21 + Spring Boot 3.3.4
- `frontend/` — Aplicação Web em React 18 + Vite + TypeScript (inclui backoffice `/admin` exclusivo da Web)
- `mobile/` — Aplicativo nativo iOS & Android em React Native + Expo (SDK 52) + Expo Router
- `packages/shared/` — Pacote `@studywithus/shared` com tipos, contratos de API, cliente HTTP com refresh rotativo e validadores/formatadores compartilhados

### Backend
- **Linguagem & Framework**: Java 21 LTS, Spring Boot 3.3.4
- **Segurança**: Spring Security com JWT stateless, refresh tokens rotativos, BCrypt, RBAC global (`USER`, `SUPPORT`, `ADMIN`, `SUPER_ADMIN`), sessões administrativas endurecidas (TTL reduzido e verificação de conta ativa), 2FA/TOTP (RFC 6238) e Login Social OAuth (Google e Sign in with Apple)
- **Persistência**: PostgreSQL 16 com migrações versionadas via Flyway (`db/migration/V1__initial_schema.sql` até `V21__enhance_subscriptions_for_iap.sql`)
- **Cache, Feeds & Rate Limiting**: Redis 7 com timelines materializadas (fan-out assíncrono), leaderboards de ligas, compressão de cache e fallback resiliente para PostgreSQL / memória
- **Armazenamento de Mídia**: Object Storage compatível com S3 (MinIO via AWS SDK v2) ativo por padrão em desenvolvimento local e produção, com redimensionamento/compressão no cliente (incluindo suporte a HEIC/HEIF e fallback para Safari), conversão automática para **WebP**, validação de MIME real (magic bytes), rejeição de imagens corrompidas/poliglotas (`422 CORRUPT_IMAGE`), limpeza agendada de mídias órfãs (`ORPHANED`), URLs pré-assinadas e *Circuit Breaker* (fallback `local` apenas para suítes de testes automatizados)
- **Realtime & Push Notifications**: Server-Sent Events (SSE) via `SseEmitter` com heartbeat periódico e auto-reconnect + Push Notifications via FCM/APNs (`firebase-admin` / `PushNotificationGateway`) com gestão de múltiplos `device_tokens` e preferências granulares
- **Deep Links & Assinaturas**: Rotas `/.well-known/apple-app-site-association` e `/.well-known/assetlinks.json` para Universal/App Links + processamento de webhooks do **RevenueCat** sincronizando assinaturas entre Web, iOS e Android
- **Arquitetura**: Clean/Hexagonal Architecture (`Presentation` $\to$ `Application` $\to$ `Domain` $\leftarrow$ `Infrastructure`) validada com ArchUnit
- **Observabilidade & Auditoria**: Spring Boot Actuator com métricas Micrometer, health checks detalhados, `X-Trace-Id` distribuído, logs centralizados em JSON (`system_logs`) com ingestão assíncrona, mascaramento de dados sensíveis e política de retenção configurável e logs de auditoria administrativa imutáveis

### Frontend (Web)
- **Framework**: React 18, Vite, TypeScript
- **Estilização & UI**: Design System roxo/lilás com temas claro e escuro, tipografia Plus Jakarta Sans & Inter, layout responsivo de 3 colunas com sidebar vertical (`AppShell` + `Navbar`), modais de edição/configuração, lightbox de imagens e ícones Lucide React
- **Navegação**: React Router DOM v6 (incluindo rotas protegidas de usuário e backoffice `/admin`)
- **Realtime**: Conexão resiliente nativa com SSE, toasts automáticos contextuais e banner sticky de novos posts no feed

### Mobile (iOS & Android)
- **Framework**: React Native 0.76, Expo SDK 52, Expo Router v4, TypeScript
- **Segurança & Auth**: Armazenamento de tokens em `expo-secure-store`, bloqueio opcional por Biometria (`expo-local-authentication` — Face ID / Touch ID / impressão digital), Login Social nativo (Google Sign-In + Sign in with Apple), 2FA/TOTP e Deep Linking / Universal Links
- **Core Social & Offline-First**: Feed unificado com SSE em *foreground*, câmera nativa (`expo-camera`), galeria (`expo-image-picker`), compressão no cliente (`expo-image-manipulator`), *lightbox* com gestos (`react-native-gesture-handler` + `react-native-reanimated`), cache persistido em SQLite (`expo-sqlite`) + TanStack Query e fila offline resiliente com `NetInfo` e `Idempotency-Key`
- **Recursos Nativos Exclusivos**: Timer Pomodoro resiliente em segundo plano com **iOS Live Activities (Dynamic Island)** e **Android Foreground Service**, lembretes locais inteligentes (`expo-notifications`) e **Widgets na tela inicial** (WidgetKit em Swift + AppWidget em Kotlin via Config Plugin `mobile/plugins/withStudyWithUsNative.js`)
- **Monetização (IAP)**: RevenueCat SDK (`react-native-purchases`), Paywall com planos mensal/anual, *Restaurar compras* e sincronização cross-platform
- **Publicação & Conformidade**: `mobile/eas.json` (`development`, `preview`, `production` + EAS Submit), Apple Privacy Manifests (`PrivacyInfo.xcprivacy`), assets em `mobile/assets/` e metadados/matrizes de privacidade em `mobile/store/`

### Infraestrutura & Deploy
- **Containers**: Docker multi-stage builds para backend e frontend
- **Orquestração**: Docker Compose com health checks encadeados via `127.0.0.1` (PostgreSQL, Redis, MinIO, Backend, Frontend)
- **Reverse Proxy**: Nginx 1.25 com compressão gzip e proxy de API, SSE e mídia S3 (`/studywithus-media/`)
- **CI/CD (GitHub Actions + EAS)**:
  - `.github/workflows/ci.yml`: build/testes do Backend (Java 21), Typecheck/Lint/Vitest/Build do Shared e Frontend, checks do Mobile e validação E2E completa com Docker Compose + Smoke Test
  - `.github/workflows/mobile-ci.yml`: pipeline dedicado para alterações em `mobile/` e `packages/shared/` com cobertura Jest, validação `expo config` / `eas.json` / scripts e disparo opcional de **EAS Build & Submit**

---

## Principais Módulos & Funcionalidades

- **Identidade, Privacidade & Perfis**: Autenticação JWT, Login Social (Google e Apple), biometria no mobile, perfis com avatar e banner customizados (com visualização em tela cheia via *lightbox* e modal de edição), busca de usuários, sistema de seguidores com solicitações e regras de privacidade, além da tela de Configurações (`/settings`) para privacidade, ciclo de vida/desativação/exclusão de conta, tema (claro/escuro/sistema) e políticas legais.
- **Comunidades & Exploração**: Criação de comunidades com banner e modal de configurações, controle de acesso contextual (`OWNER`, `ADMIN`, `MODERATOR`, `MEMBER`), página de Exploração (`/explore`) e Minhas Comunidades (`/communities`) com filtros e busca integrada.
- **Check-ins, Posts & Social**: Registro de sessões de estudo em comunidades (com idempotência) e **posts independentes (standalone)** fora de comunidades, compositor inline no feed, câmera nativa e fila offline no mobile, subfeeds (`For you`, comunidades, `+`), banner sticky de novos posts, upload direto de imagens convertidas para WebP em S3, curtidas em posts e comentários, respostas em comentários (*replies*), página dedicada de post (`/posts/:postId`) e feed unificado materializado em Redis.
- **Gamificação Avançada**: Pontuação, streaks, catálogo de badges por eventos, sistema de XP/níveis com cosméticos, desafios comunitários e ligas semanais competitivas em pools de até 30 usuários.
- **Pomodoro Nativo, Lembretes & Widgets (Mobile)**: Timer Pomodoro configurável com persistência em segundo plano, Live Activities (iOS), Foreground Service (Android), conversão em 1 toque para check-in, lembretes locais inteligentes e widgets na tela inicial.
- **Analytics de Estudo**: Resumos de atividade, heatmap diário e distribuição por matéria/assunto.
- **Notificações, Moderação & Assinaturas**: Notificações in-app + Push Notifications (FCM/APNs), preferências granulares e alertas em tempo real, fila de moderação com trilha de auditoria e modelo freemium/premium (Web + In-App Purchase via RevenueCat no mobile) com processamento de webhooks.
- **Painel Administrativo (`/admin` exclusivo Web)**: Backoffice protegido por RBAC global e 2FA/TOTP com visão geral da plataforma (`/admin`), gestão 360° de contas e ações auditadas (`/admin/users`), diagnósticos de infraestrutura e sistema (`/admin/system`), visualizador de logs centralizados com timeline por `traceId` (`/admin/logs`) e auditoria administrativa imutável com exportação e visualizador de diff (`/admin/audit`).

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

#### Executar o Frontend e o Mobile (Monorepo):
```bash
# Na raiz do repositório (instala todos os workspaces e compila @studywithus/shared)
npm install
npm run build:shared

# Frontend Web
npm run dev:frontend

# Mobile (Expo)
npm run dev:mobile
```
> Para variáveis de ambiente específicas do app mobile (API URL, Google OAuth e chaves públicas do RevenueCat), consulte `mobile/.env.example`.

---

## Testes Automatizados

### Backend
Inclui testes unitários, testes de arquitetura com ArchUnit, testes de integração (H2/Testcontainers), fluxo ponta a ponta (E2E) e testes de resiliência/carga:
```bash
cd backend
./mvnw test
```

### Shared (`@studywithus/shared` — 87 testes em 8 arquivos)
Testes unitários em Vitest para `httpClient` (refresh rotativo e `X-Trace-Id`), builders de endpoints, validadores, formatadores, cosméticos, assinaturas e UUID:
```bash
npm run build:shared
npm run test:shared
```

### Frontend (120 testes em 26 arquivos)
Inclui testes de componentes, autenticação, privacidade e seguidores, comentários/respostas, posts standalone, subfeeds, paginação por cursor, modais/lightbox, notificações em tempo real e fluxos E2E do painel `/admin` com Vitest:
```bash
npm run test:frontend
npm run build:frontend
```

### Mobile (389 testes em 39 suítes + E2E Maestro)
Inclui testes unitários e de integração com Jest + React Native Testing Library (auth, biometria, deep links, fila offline, Pomodoro, lembretes, widgets, paywall/RevenueCat, plugins nativos e conformidade para publicação nas lojas):
```bash
npm run test:mobile
npm run typecheck
npm run lint
```

Para executar a suíte E2E **Maestro** (`mobile/.maestro/flows/`) em simulador iOS ou emulador Android:
```bash
MAESTRO_USERNAME="qa@studywithus.app" MAESTRO_PASSWORD="SuaSenhaSegura123!" ./scripts/run-maestro-e2e.sh ios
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

### Smoke Test Mobile (contratos mobile contra o backend)
Valida `.well-known/apple-app-site-association`, `.well-known/assetlinks.json`, registro/remoção de device tokens, idempotência de check-ins com `Idempotency-Key`, feed/ranking/streaks/assinaturas e exclusão permanente de conta (`DELETE /api/v1/users/me`):
```bash
./scripts/mobile-smoke-test.sh http://localhost:8080
```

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
