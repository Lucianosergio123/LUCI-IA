# Security Summary

Realizada auditoria completa e reforço de segurança de ponta a ponta na aplicação **Luci IA** (backend Express, autenticação/sessões, integração com Gemini, domótica, frontend React e regras do Firestore), mantendo intactas todas as funcionalidades e o design visual.

## Principais Melhorias Aplicadas

1. **Chaves e Segredos no Servidor**
   - A `GEMINI_API_KEY`, `RESEND_API_KEY`, `PLAN_SIGNING_SECRET` e `OTP_HMAC_SECRET` permanecem exclusivamente no servidor via `process.env`. Todas as chamadas ao modelo continuam a passar pelos endpoints `/api/chat`, `/api/enhance-prompt` e `/api/generate-image`.
   - Atualizado `.env.example` com todas as variáveis esperadas sem valores reais; confirmado `.env*` no `.gitignore`.

2. **Autenticação, Sessões e Controlo de Planos**
   - Tokens HMAC (`luci_otp_session` e `luci_plan_session`) reduzidos de 7 dias para **12 horas** e emitidos também em cookies `HttpOnly` com `SameSite=None; Secure; Partitioned` (HTTPS) ou `SameSite=Lax` (localhost HTTP).
   - Adicionado `POST /api/auth/logout` para limpar os cookies de sessão no logout.
   - Adicionado `POST /api/auth/login-guard` integrado no modal de autenticação (`AuthModal.tsx`) para bloquear temporariamente (15 min) contas após 5 tentativas falhadas de início de sessão, além do bloqueio após esgotamento de tentativas OTP.
   - Corrigida escalada de privilégios no plano **Vigilância Pro**: o servidor agora valida a assinatura criptográfica HMAC do `planReceipt` antes de aceitar o estado `pro` do Firestore, e `/firestore.rules` (já reimplantado) exige o formato válido do recibo ou conta de proprietário.

3. **Limitação de Abuso e Protecção do Servidor**
   - `helmet` ativo com `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` e desativação do cabeçalho `X-Powered-By`.
   - Redirecionamento HTTPS em produção (`x-forwarded-proto`).
   - CORS dinâmico estrito sem `*`, rejeitando origens não autorizadas com `403`.
   - Rate limiting global por IP (`/api/*`), por utilizador/visitante, limite reduzido para visitantes no chat (`35/dia`), limites de corpo diferenciados (`512kb` global, `12mb` em `/api/chat`), timeouts e manipulador global de erros sem exposição de stack traces.
   - Eliminada avaliação dinâmica (`Function(...)`) tanto no servidor (`server.ts`) como no fallback offline (`src/App.tsx`), substituída por parser aritmético determinístico (`safeEvaluateMath`).
   - Mitigado SSRF em webhooks de domótica (`assertPublicHttpUrl` + bloqueio de IPs privados/loopback/metadata + `redirect: 'error'`).

4. **Validação de Dados, Protecção Prompt Injection e XSS**
   - Esquemas `zod` com `.strict()` aplicados a todos os endpoints `POST`.
   - Prompt de sistema mantido exclusivamente no servidor, dados do utilizador/anexos isolados em marcadores XML dedicados e filtragem de resposta do modelo (`sanitizeModelReply`) durante streaming e conclusão.
   - Integrado `DOMPurify` (`src/utils/sanitize.ts`) na pré-visualização de artefactos HTML (agora com `sandbox=""`), exportação Word (`.doc`), validação rigorosa de URLs/imagens raster e proteção contra injeção de fórmulas em CSV.
   - Substituído fallback SVG na geração de imagem por gerador PNG binário no servidor.
   - Eliminação permanente de conversas atualiza de imediato Firestore e cache local (`IndexedDB`).

5. **Dependências**
   - Removidas dependências não utilizadas (`motion`, `autoprefixer`).
   - Instalados `helmet`, `zod`, `dompurify` e `@types/dompurify`.
   - Gerado `package-lock.json` e executado `npm audit fix` (eliminando vulnerabilidades críticas/altas de `ws`/`websocket-driver`). Restam apenas avisos de pacotes de build/CLI (`tar` em `@capacitor/cli`, `glob`/`minimatch` em `vite-plugin-pwa`) e `@grpc/grpc-js` transitivo no SDK `firebase@13.x`.

## PoC Verification

Verificação executada contra o servidor ativo em `http://localhost:3000`:
- **Cabeçalhos de segurança (`GET /api/health`):** `200 OK`, `X-Powered-By` ausente, `Content-Security-Policy`, `X-Content-Type-Options: nosniff` e `Referrer-Policy` presentes.
- **CORS restrito:** `Origin: https://evil.example` rejeitada com `403`; origem autorizada devolve `Access-Control-Allow-Credentials: true` sem `*`.
- **Controlo de acesso:** `POST` não autenticado a `/api/billing/checkout`, `/api/smart-home/execute`, `/api/smart-home/routine`, `/api/notes` e `/api/memories` rejeitado com `401`.
- **Validação `zod` estrita:** pedido `/api/chat` com campo inesperado (`"plan": "pro"`) rejeitado com `400`.
- **Bloqueio de força bruta (`/api/auth/login-guard`):** 5 falhas consecutivas acionam bloqueio `429`, mantendo outros utilizadores desbloqueados (`200`).
- **Limites de payload e erros genéricos:** JSON inválido retorna `400` genérico; corpo `>512kb` retorna `413` genérico sem stack trace.
- **Logout:** `POST /api/auth/logout` limpa `luci_otp_session` e `luci_plan_session` com `Max-Age=0; HttpOnly`.
- **Build, Lint e Firestore Rules:** `compile_applet`, `tsc --noEmit`, `npx eslint firestore.rules` e `deploy_firebase` concluídos com sucesso.
