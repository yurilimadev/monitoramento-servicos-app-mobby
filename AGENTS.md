# AGENTS.md — MobView

## Stack

Vue 3 (JS) + Vite + Vue Router (hash history) + Pinia.
Bootstrap 5.3, Flatpickr (+ locale pt), PapaParse e Chart.js — todos via CDN no `index.html`.

## Commands

```bash
npm run dev      # dev server (Vite)
npm run build    # produz dist/
npm run preview  # serve dist/ localmente
```

Não há testes, linter nem typecheck configurados. Build é a única verificação automatizada.
Variáveis `VITE_*` vêm de `.env.production` (criado pelo CI no deploy) ou `.env.local` em dev — localmente o app grava/leve falha se estiverem ausentes.

## Estrutura

```
src/
  config.js             # lê import.meta.env.VITE_* (injetado no build)
  services/
    csvParser.js        # PapaParse + normalizar() helper
    sheetApi.js         # GET Google Sheets API v4 (leitura)
    sheetWriter.js      # POST Google Apps Script (escrita/upsert)
  stores/
    monitorStore.js     # Pinia: estado global (secretaria, agrupamento, dados)
  components/
    AppHeader.vue       # navegação (router-link)
    FilterPanel.vue     # selects + data + botão Filtrar
    ServiceCard.vue     # formulário individual (aberto/andamento/encerrado/obs)
    UpdateForm.vue      # container de ServiceCards + "Puxar dados" + "Atualizar"
    DataTable.vue       # tabela com paginação (20 itens/página)
    LineChart.vue       # gráfico de linha (Chart.js) — usado só em OverviewPage
    BarChart.vue        # gráfico de barras (Chart.js) — usado só em OverviewPage
  views/
    UpdatePage.vue      # rota / (FilterPanel + UpdateForm)
    OverviewPage.vue    # rota /visao-geral (FilterPanel + DataTable + BarChart + LineChart)
AppScriptMonitoramento.gs  # código do Web App (fonte da verdade do Google Apps Script)
```

**Nota (12/2026):** o pipeline ETL Mobby e o health check diário foram **removidos** do repositório (a responsabilidade dos órgãos mudou de dono). Removidos: `.github/workflows/etl-mobby.yml`, `.github/workflows/healthcheck-planilha.yml` e `scripts/etl_mobby/`. O Apps Script perdeu a ação `registrar_etl`/aba `etl_protocolos` no código do repo — **sem redeploy** até o momento (comportamento do `doPost` inalterado para o upsert usado pela app).

## Fluxo de dados

- **Planilha atual**: `18zcBi2PG2-8R8F6fOLHbXnAJGQwLgJC181_md4nOPjo` (cópia recuperada em 10/2026). O dono ainda é conta individual (`ywky.galvao@natal.rn.gov.br`); `dimitri.limaf@gmail.com` tem `canEdit`/`canShare`. **Migrar para Unidade compartilhada quando houver acesso ao domínio** e manter ao menos 2 proprietários
- **Leitura referência**: Google Sheets API v4 na aba `VITE_REFERENCE_RANGE` (default `referencia_servicos`) → FilterPanel (popula selects). O CSV local é legado/referência manual
- **Leitura planilha**: Google Sheets API v4 (`GET .../values/{range}?key={API_KEY}`); aba definida por `VITE_SHEETS_RANGE` (default `transacoes`). A planilha precisa estar pública como “Qualquer pessoa com o link → Leitor”
- **Erros de leitura**: o store expõe `error`; `App.vue` mostra banner com “Tentar novamente”. `src/config.js` valida `VITE_*` e mensagens de 403 incluem dica de compartilhamento
- **Escrita**: POST para Google Apps Script Web App (upsert por `codigo_unico`; código versionado em `AppScriptMonitoramento.gs`). O script casa chaves do payload com headers via `removerAcentos` (remove acentos, **preserva espaços**) e, desde 09/2026, também aceita chaves com espaço substituído por `_`. Header real da aba `transacoes` é **`em andamento`** — payload deve enviar `em_andamento`, nunca `andamento` (regressões: 08/2026 e 09/2026). Cuidado: `|| ''` no script engolia `0` (falsy) — corrigido para `??`.
- **Hash único**: SHA-256 gerado via `crypto.subtle.digest` (quando não existe `codigo_unico` salvo)

## Deploy

GitHub Actions (`.github/workflows/deploy.yml`):
- Cria `.env.production` com secrets do GitHub → `npm ci` → `npm run build` → deploy da `dist/` para branch `gh-pages`
- Push em `main` ou `workflow_dispatch` manual aciona o deploy (necessário reexecutar após trocar secrets)
- Base URL: `/monitoramento-servicos-app-mobby/` (em `vite.config.js`) — URLs internas devem respeitar hash routing por isso

## Env vars

| Vite env | Finalidade |
|---|---|
| `VITE_SHEETS_API_KEY` | Chave da Google Sheets API v4 (secret GitHub: `SHEETS_API_KEY`) |
| `VITE_SPREADSHEET_ID` | ID da planilha (secret: `SPREADSHEET_ID`) |
| `VITE_SHEETS_RANGE` | Aba de leitura (secret-free; CI fixa `transacoes`) |
| `VITE_REFERENCE_RANGE` | Aba de referência (secret-free; default `referencia_servicos`) |
| `VITE_APPS_SCRIPT_URL` | URL do Web App do Google Apps Script (secret: `APPS_SCRIPT_URL`) |

## Branch & PR

- **Nunca commitar diretamente em `main`**: push em `main` dispara deploy automático para GitHub Pages. Todo trabalho vai em branch `feat/*` ou `fix/*`, com PR → `main` (deploy só acontece no merge).
- **Commit por artefato**: um commit por arquivo/escopo (ex.: componente alterado, docs). Prefixos usados no repo: `feat:`, `fix:`, `docs:`.
- Branch legado `refactor/vue` já mergeado.
