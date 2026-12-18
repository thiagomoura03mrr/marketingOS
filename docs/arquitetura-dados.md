# MarketingOS · Arquitetura e armazenamento de dados

**Parecer de 16 de dezembro de 2026** · Aplicativo local no macOS · MVP de organização visual do conhecimento

**Decisão recomendada**

Manter o servidor Node e o SQLite enquanto um único serviço local controla a escrita. O próximo investimento é garantir que cada sincronização produza uma revisão recuperável e que o mapa tenha relações identificáveis fora da interface. Isso prepara a leitura por agentes sem exigir uma troca de infraestrutura agora.

O banco passou nos testes estruturais. O risco mais importante que reproduzi foi a sobrescrita de uma revisão mais recente quando dois processos publicam lotes sobrepostos. Hoje o uso normal parte de uma única instância local. Antes de adicionar um segundo processo de escrita, é preciso corrigir a publicação.

## O que fazer primeiro

| Ordem | Decisão | Como comprovar que ficou pronto |
|---|---|---|
| 1 · MVP | Separar desenvolvimento da base de uso, adotar backup consistente e versionar o esquema | Restaurar em ambiente isolado, conferir integridade, relações e contagens e abrir a aplicação nessa cópia. Rodar o desenvolvimento sem alterar a base principal. |
| 2 · MVP | Ter um único publicador, registrar cada sincronização e validar o conjunto recebido | Um lote atrasado não substitui um recente. Uma redução inesperada fica registrada para conferência. Uma sincronização sem mudanças não reescreve o acervo. |
| 3 · Mapa | Dar identidade permanente às entidades e aos vínculos. Separar revisões publicadas dos dados reconstruíveis | Uma mudança de nome ou posição preserva relações. A mesma revisão recria o mapa e a busca. Uma correção posterior preserva uma citação antiga. |
| 4 · Antes de compartilhar | Identificar o usuário e verificar o escopo no servidor | O mesmo controle vale para lista, mapa, busca, versões, anexos e contexto fornecido ao modelo. |
| 5 · Antes de executar ações | Registrar proposta, evidências, autorização, tentativa e resultado | É possível explicar cada ação e repetir uma solicitação sem duplicar seu efeito externo. |

O escopo é a arquitetura. A validação abrange código, estrutura física, fluxos de leitura e escrita, integração, consistência e testes isolados. As recomendações são propostas. O sistema em uso, o banco e a configuração permaneceram inalterados pela auditoria.

## 1. Onde cada dado vive

```mermaid
flowchart LR
  N[Notion] -->|leitura| S[Sincronizador Node]
  S -->|lote| B[(SQLite local)]
  B --> F[Índice FTS5]
  B --> M[Montagem do mapa]
  B --> E[Seleção de evidências]
  F --> A[API local]
  M --> A
  E --> A
  B -->|versões e mídia| A
  E -->|IA opcional| O[OpenRouter]
  O -->|resposta validada| A
  A --> R[React]
  R --> P[Preferências no navegador]
```

| Componente | O que guarda ou transporta | Consequência |
|---|---|---|
| Notion | Originais e propriedades. Uma fonte de dados acessível na base configurada. O importador escolhe área, camadas e campos e converte os valores. | É a origem de edição. Uma nova importação recompõe o recorte acessível naquele momento. O histórico observado localmente pode conter estados que já saíram da origem. |
| SQLite | Cópia local, revisões capturadas, índice textual, arquivos binários e último relatório de sucesso. | É a base consultada pelo aplicativo. A pasta do projeto e o banco têm ciclos de vida separados. |
| Processo Node | Agendamento, bloqueio entre chamadas da mesma instância, progresso, último erro e limite de consultas simultâneas à IA. | Reiniciar o processo apaga esse estado. Outra instância mantém seu próprio controle. A sincronização periódica só funciona com o servidor ligado. |
| Navegador | Duas preferências em `murano.map.preferences.v1`. A chave legada `murano.preview.v1` ainda é lida como alternativa. Estado de navegação, câmera, filtros, rolagem e conversa ficam em memória. | A URL identifica a página. Recarregar não reproduz a revisão e o trecho selecionados nem a conversa. O comando de cópia coloca o Markdown na área de transferência do sistema. |
| IA externa | Com a configuração válida e a opção ligada, o servidor pode enviar a pergunta atual, títulos, seções, avisos e até seis trechos de três documentos ao OpenRouter. | Novas conversas começam com IA habilitada quando configurada. O servidor solicita restrição de coleta ao provedor. Não se comprovou retenção zero. O aplicativo não persiste um diário de chamadas ou custo realizado. |
| Configuração | Credenciais em variáveis de ambiente ou `.env` lidas pelo servidor. O servidor local serve a versão compilada em `dist/`. | `.env.example` ainda sugere `STUDIO_DB`, perfis e porta que esse servidor ignora. Isso pode induzir manutenção no caminho errado ou pressupor controles inexistentes. |

**Local real**

`~/Library/Application Support/MarketingOS/notion.sqlite`. Pasta com modo `0700`, banco e arquivos auxiliares com `0600` na inspeção. O servidor compilado escuta em `127.0.0.1:5274` por padrão. O histórico visível é uma organização da interface. Um usuário com acesso à sessão do Mac pode consultá-lo. A API verifica origem e cabeçalhos locais, sem identidade individual.

**Ambientes**

O atalho e o Vite usam o mesmo caminho e sincronizador. O modo `--isolated` usa um banco em memória e dispensa credenciais reais. O Playwright permite reutilizar um servidor existente. Recomendo manter o perfil de uso local, dar ao desenvolvimento um diretório próprio e exigir instância isolada nos testes.

**Código** · [Inicialização](../start.mts#L42) · [API](../server/api.ts#L11) · [Configuração de desenvolvimento](../vite.config.ts#L12) · [Exemplo de ambiente](../.env.example#L1) · [Playwright](../playwright.config.ts#L16) · [Navegação](../src/store.tsx#L30) · [Chat](../src/Panels.tsx#L192) · [Envio externo](../server/ask.ts#L198)

## 2. O que o banco garante hoje

A leitura de referência foi feita às 17h54 de São Paulo, após o lote de 17h50 de 16/12/2026. A consulta independente à integração encontrou os mesmos 14 identificadores ativos no escopo configurado. A conferência cobre a fonte e as permissões acessíveis naquele instante.

| Estrutura | Medição | Função e limite |
|---|---:|---|
| `pages` | 25 linhas, 14 ativas | ID externo, número de versão atual, atividade e indicador de reprocessamento. O ponteiro para a versão depende da aplicação. |
| `versions` | 28 linhas | Chave composta por ID e número. Corpo em Markdown, metadados e mapa de imagens em JSON textual, além de hash. O código permite atualizar uma linha existente. |
| `text_index` | 25 entradas | Índice FTS5 da última versão por página, inclusive das 11 inativas. A consulta aplica filtros de visibilidade. O índice é reconstruível e contém uma segunda representação textual. |
| `assets` | 0 arquivos | Binários identificados por hash SHA-256. O vínculo com a revisão está no JSON de imagens. O comportamento com mídia foi testado com dados fictícios. |
| `sync` | 1 linha | O último sucesso substitui o anterior. Não é possível reconstruir a série histórica de tentativas, lotes e falhas com essa tabela. |
| `latest`, `visible_latest`, `visible_versions` | Consultas derivadas | A primeira é permanente. As duas últimas são temporárias por conexão e aplicam a política de camadas. O acesso direto a `latest` não herda esses filtros. |

O **tamanho lógico é de 224 KiB**, distribuídos em 56 páginas SQLite de 4.096 bytes. O valor exclui o diário WAL e o arquivo de memória compartilhada SHM. Não há pressão de armazenamento demonstrada. O tamanho dos arquivos auxiliares pode mudar entre leituras.

**Validações concluídas**

- O SQLite retornou `ok` no teste de integridade. Os 13 contadores estruturais do diagnóstico ficaram zerados. Todos os ponteiros atuais resolveram, as sequências de versões estavam contínuas e cada página tinha uma entrada no índice.
- Uma cópia consistente produzida em memória com a API de backup manteve as linhas das cinco estruturas. A verificação interna do FTS5 também passou na cópia. O ensaio não criou backup permanente nem comprovou recuperação após perda do Mac.
- Os 94 testes existentes passaram em 13 arquivos. Os experimentos de concorrência, falhas e escala usaram bases isoladas. Nenhuma chamada a um modelo de IA foi necessária.
- O esquema atual usa `CREATE ... IF NOT EXISTS`, com `user_version = 0`, sem migrações numeradas nem chaves estrangeiras declaradas entre essas tabelas. A conexão pode aplicar chaves estrangeiras somente quando o esquema as define.

**Código** · [Estrutura, visibilidade e leituras](../server/storage.ts#L33) · [Filtro e paginação da fonte](../server/notion.ts#L282) · [Política de camadas](../src/notion/types.ts#L1) · [Imagens](../server/images.ts#L92)

## 3. Falhas reproduzidas e pontos de controle

### Publicação e concorrência

**Preservar** o reaproveitamento do corpo quando a origem não mudou, o tratamento de paginação incompleta, a proteção contra retorno totalmente vazio e a transação que publica versões, ponteiros, índice e relatório. Hoje há uma sincronização na abertura e outra a cada 15 minutos com credencial disponível.

| Experimento isolado | Resultado observado | Ajuste recomendado |
|---|---|---|
| Duas conexões ao mesmo SQLite. A primeira aguardou uma imagem enquanto a segunda publicou uma mudança. | A versão 2 marcada às 12h foi substituída por outra das 11h, ainda com número 2. A revisão mais recente sumiu do histórico do teste. | Reservar uma geração por fonte antes da consulta. Usar um publicador e conferir a geração na transação. Rejeitar o lote obsoleto e impedir alterações em revisões publicadas. |
| Consulta simulada com paginação válida caiu de 6 IDs para 1. | O lote terminou sem erro e desativou 5 páginas. O histórico sobreviveu. | Comparar conjuntos por fonte, registrar ausências e confirmar quedas anormais. Se houver dúvida sobre acesso revogado, suspender o uso pelas automações até revalidar. |
| Falha do lote depois do primeiro download de mídia. | A publicação foi cancelada e sobrou um binário sem vínculo. | Preparar mídia fora da transação, publicar os vínculos atomicamente e recolher órfãos somente após checar versões retidas e lotes em curso. |
| Falha isolada de download em origem permitida. | O mesmo indicador `retry` bloqueou a recuperação de evidência textual, embora a busca da lista continuasse disponível. | Distinguir integridade do texto, disponibilidade de mídia e resolução das relações. Cada consumidor declara o que exige. |

O bloqueio atual reside na instância da API. A transação começa **depois** da leitura do estado anterior e da preparação do lote. A serialização dos commits pelo SQLite não invalida sozinha uma decisão tomada sobre dados antigos. O teste de duas conexões reproduziu um risco futuro, sem demonstrar que ele aconteceu no banco de uso.

**Código** · [Controle por processo](../server/api.ts#L40) · [Paginação](../server/notion.ts#L137) · [Preparação e gravação](../server/storage.ts#L133) · [Seleção de evidências](../server/evidence.ts#L112)

### Histórico, identidade e consistência entre telas

- **Revisão mutável.** O caminho de reparo pode completar dados mantendo o mesmo número de versão. O `UPSERT` também atualiza metadados e imagens da versão corrente. O leitor aberto observa o número e a URL. Uma correção no mesmo número pode ficar invisível até reabrir. Separar o rascunho técnico da revisão publicada, usar identificador imutável e um contador de atualização da representação.
- **Leituras em momentos distintos.** A lista e o mapa vêm de requisições diferentes. Uma sincronização entre elas pode combinar dois estados. Entregar uma geração comum e refazer a consulta em caso de divergência. Um lote sem mudanças pode atualizar o horário de saúde sem invalidar todas as telas.
- **Relações transitórias.** A página conserva o ID do Notion. Área, frente e outras propriedades viram rótulos. A hierarquia é reconstruída a cada consulta a partir de referências e códigos. O desenho funciona para navegação. Para um agente, é preciso distinguir vínculo de origem, inferência automática e confirmação humana. Guardar as relações confirmadas separadamente das sugestões recalculáveis.
- **Dois caminhos de busca.** A lista usa FTS5. A função Perguntar percorre os corpos elegíveis, extrai trechos e atribui identificadores temporários por consulta. As prévias do mapa têm outra finalidade. Para citar uma fonte de forma reproduzível, guardar a revisão, o localizador do trecho, o hash e a versão do extrator. A seleção deve receber explicitamente o escopo da consulta e passar pela autorização do servidor.

**Código** · [Reparo e publicação](../server/storage.ts#L181) · [Leitor](../src/notion/DocumentDrawer.tsx#L16) · [Atualização da lista](../src/notion/Sync.tsx#L53) · [Mapa](../src/notion/Notion.tsx#L57) · [Conversão de propriedades](../server/notion.ts#L180) · [Relações](../src/methods/hierarchy.ts#L111) · [Prévias](../server/snippets.ts#L48) · [Evidências](../server/evidence.ts#L112)

## 4. O que muda com mais volume

Teste sintético local em Node 24.15.0 com SQLite em memória. Páginas fictícias de 1.201 bytes de texto cada, três seções, sete frentes e um termo presente em uma de cada sete páginas. Mediana de 21 execuções após três aquecimentos. Os tempos medem funções do servidor, sem rede, modelo externo, gravação em disco ou renderização no navegador.

| Páginas de teste | Lista completa | Busca FTS5 | Montar mapa | Buscar evidências | JSON do mapa |
|---:|---:|---:|---:|---:|---:|
| 14 | 0,03 ms | 0,04 ms | 0,66 ms | 1,00 ms | 14 KiB |
| 140 | 0,23 ms | 0,08 ms | 6,59 ms | 8,74 ms | 144 KiB |
| 1.400 | 2,31 ms | 0,58 ms | 59,59 ms | 93,64 ms | 1.443 KiB |

As operações síncronas que reconstroem a hierarquia e selecionam evidências custaram mais que a consulta indexada nesse cenário. As funções executam trabalhos diferentes. O ensaio indica onde medir e otimizar, sem estabelecer um limite de capacidade ou uma previsão de latência em produção.

Em uma repetição sem alterações, 1.400 páginas resultaram em **4.201 alterações lógicas** segundo `total_changes()`. O ciclo desativa as páginas, reaplica as versões, substitui os ponteiros e atualiza o relatório. Essa contagem não mede gravações físicas no disco. O processo ainda consulta o histórico por página.

**Ordem de otimização**

1. Aplicar apenas diferenças e separar o horário da última tentativa do identificador do último conjunto publicado.
2. Reaproveitar o mapa por geração. Invalidar também as relações afetadas quando uma entidade mudar. Carregar detalhes por demanda e retornar apenas IDs quando a busca só precisar deles.
3. Extrair trechos uma vez por revisão e versão do extrator. Usar FTS5 para selecionar candidatos antes de ranquear e medir a qualidade da recuperação. Preservar o filtro de permissões em todas as etapas.
4. Acompanhar tempo de publicação, espera de escrita, atrasos de sincronização, latência p95 de mapa e busca, tamanho dos retornos, crescimento em disco e tempo de restauração.

**Código** · [Consultas e histórico](../server/storage.ts#L71) · [Regravação do lote](../server/storage.ts#L204) · [Busca no cliente](../src/notion/Notion.tsx#L73)

## 5. Arquitetura proposta

**Um serviço Node com módulos separados** para integração, publicação, consulta e, futuramente, execução de ações. O mapa, a lista e os agentes podem consumir a mesma API de conhecimento, cada um com sua projeção e seu escopo. Centralizar o acesso ao banco no servidor. Hoje a recuperação de evidências acessa `db.db` diretamente e parte da lógica compartilhada fica em `src/`. Extrair contratos e regras independentes de React para um módulo comum quando os consumidores crescerem.

### Dados de origem, decisões locais e projeções

| Tipo | O que persistir | Regra de evolução |
|---|---|---|
| Origem | Fonte, ID externo, página, revisão importada, datas da origem e da captura, hash, versão do importador | Manter a relação única entre fonte e ID externo. Cada revisão publicada é estável. Reter os campos consultados com frequência em colunas e os demais em JSON validado. |
| Organização visual | IDs de áreas e frentes, associações muitos para muitos, vínculos confirmados e eventuais posições ou agrupamentos manuais | Identidade, relação e disposição visual são independentes. Renomear uma frente ou recalcular o layout preserva as decisões manuais. Preferências de câmera podem continuar locais. |
| Projeções reconstruíveis | Prévia, trechos indexáveis, relações inferidas, índices e cache do mapa | Associar à revisão e à versão do algoritmo. A reconstrução pode substituir sugestões, preservando o que uma pessoa confirmou ou rejeitou. |
| Operação | Lotes, geração publicada, origem, início e fim, estado, contagens, motivos de falha e referências mínimas de diagnóstico | Registrar também tentativas que falharam. Limitar retenção dos logs. Evitar copiar textos, perguntas completas, URLs assinadas ou credenciais para os logs. |
| Execução futura | Identidade, escopo, execução, referências de evidência, proposta, aprovação, tentativas, resultado e custo observado quando disponível | Manter a trilha de execução separada do chat. Arquivar somente o necessário para explicar uma decisão, aplicar prazo de retenção e respeitar permissões posteriores. |

O ponto decisivo para o MVP é **o que acontece após uma sincronização**. Se futuramente alguém ligar dois itens no mapa, a próxima importação deve manter esse vínculo mesmo que o algoritmo de inferência mude. A interface e o agente devem conseguir consultar o mesmo vínculo e saber quem o criou, em qual revisão e se continua válido.

### Modelo incremental sugerido

Os nomes abaixo representam responsabilidades lógicas. Podem ser introduzidos com migrações pequenas, mantendo os endpoints atuais.

| Quando | Estruturas | Restrições principais |
|---|---|---|
| Próxima mudança do banco | `schema_migrations`, `sync_runs`, `sources` e evolução de `pages` e `versions` | Unicidade em fonte e ID externo. Versão positiva e única por página. Campos obrigatórios e estados válidos. A versão atual deve pertencer à própria página. |
| Relações e mídia | `entities`, `page_entities`, `links`, `version_assets` | Priorizar os IDs de seleção e de relação fornecidos pela origem. Relações com tipo, direção, origem, evidência e validação. Índices nos dois sentidos e por hash de mídia. |
| Consulta recorrente por agentes | `passages`, índice FTS por trecho, referências às revisões | Chave por revisão, versão do extrator e localizador. Hash para verificar integridade. Reindexar sem perder referências citadas. |
| Primeiro agente com ações | `runs`, `run_evidence`, `actions`, `approvals`, `action_attempts` | Chave de idempotência única no escopo da ação, aprovação vinculada ao conteúdo exato da proposta, usuário e política. Preservar o identificador da operação externa. |

**Como migrar sem perder histórico**

1. Criar cópia consistente e testar abertura fora do diretório de uso. Registrar versão do esquema e contagens antes da mudança.
2. Usar migrações transacionais e conferir a aplicação de chaves estrangeiras em cada conexão. Substituir `INSERT OR REPLACE` nas entidades referenciadas por atualização explícita antes de introduzir chaves e ações em cascata. O SQLite pode remover a linha anterior ao resolver um conflito por substituição. [Chaves estrangeiras](https://www.sqlite.org/foreignkeys.html) e [resolução de conflitos](https://www.sqlite.org/lang_conflict.html).
3. Copiar as revisões preservando ID e número, atribuir a fonte existente e vincular a versão atual à mesma página. Usar validação diferida ou preencher o ponteiro depois da criação da revisão na mesma transação. Marcar como desconhecida a origem histórica que não puder ser comprovada.
4. Recriar os índices e comparar resultados entre as duas leituras sob os mesmos filtros. Validar integridade, vínculos, totais e recuperação. Trocar a leitura apenas depois da conferência, mantendo uma cópia de retorno protegida.

### Recuperação e retenção

Não encontrei backup automático implementado no projeto. A pasta de dados continha o banco e os arquivos auxiliares. Cópias externas do macOS ficaram fora da verificação. Como o WAL pode conter transações confirmadas, a rotina de backup deve gerar uma cópia consistente pela [API de backup do SQLite](https://www.sqlite.org/backup.html). A [documentação do WAL](https://www.sqlite.org/wal.html) detalha o risco de separar o diário do arquivo principal.

Como ponto de partida para o uso local, sugiro uma cópia diária protegida fora do Mac e uma antes de cada migração, com teste mensal de restauração em ambiente isolado. Ajustar frequência e retenção ao período de perda aceitável quando surgirem alterações manuais e registros de ações. A política deve cobrir revisões antigas, mídias, índice, registros de execução e cópias. Desativar uma página preserva dados em disco.

### Antes de abrir para a equipe ou permitir ações

- **Acesso compartilhado.** Autenticar a pessoa e autorizar por espaço, recurso e operação em cada requisição. Incluir versões históricas, anexos, índices, exportações e consultas do agente. Se a conexão do Notion tiver acesso mais amplo que o leitor, aplicar a política do leitor no servidor. [Guia de autorização da OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).
- **Agente de leitura.** Começar com uma API limitada a consultas autorizadas. Separar a permissão de leitura da permissão de enviar dados ao provedor externo. Registrar quais revisões sustentaram cada resultado com o mínimo de dados necessário.
- **Agente de execução.** O modelo propõe, o servidor valida parâmetros e permissões, uma pessoa aprova efeitos relevantes e um executor realiza a operação. Ao mudar a proposta, invalidar a aprovação. Se houver resposta incerta, consultar o estado externo antes de repetir. Aplicar limites e permitir interrupção. [OWASP sobre autonomia excessiva](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/).

### Quando trocar de tecnologia

| Tecnologia | Gatilho para reavaliar |
|---|---|
| PostgreSQL | Escritores independentes que precisam operar em paralelo, várias instâncias do servidor ou necessidade de recuperação e operação centralizadas. A [orientação do SQLite](https://www.sqlite.org/whentouse.html) prioriza topologia e concorrência de escrita. |
| Armazenamento de objetos | Mídia passar a dominar tamanho, tempo de backup ou distribuição. Preservar no banco o hash, vínculo e autorização. |
| Busca vetorial | Perguntas representativas mostrarem ganho mensurável de cobertura com busca semântica, mantendo precisão, escopo e custo aceitáveis. |
| Banco de grafos | Consultas recorrentes de vários saltos se tornarem difíceis de manter ou lentas após indexar as relações no banco relacional. |
| Fila externa ou serviços separados | Atraso, volume de trabalhos, isolamento de falhas ou necessidade de escalar processos independentes justificarem o custo operacional. |

## 6. Como repetir a verificação estrutural

O [diagnóstico local](../scripts/auditar-base.mjs) usa apenas Node 24 e SQLite. Executado na raiz do projeto, abre o banco em modo de leitura e calcula os indicadores em uma única transação. Também aceita o caminho de uma cópia como argumento.

```sh
node scripts/auditar-base.mjs
```

O resultado contém contagens, tamanho lógico, modo de diário, versão do esquema, horário do último lote e falhas estruturais. A ferramenta não seleciona o corpo dos documentos, não carrega o ambiente do aplicativo e não usa rede. Uma inconsistência gera código de saída 1. Se houver JSON inválido, as verificações que dependem dele são omitidas. A ferramenta assume o esquema atual e uma entrada FTS por página, inclusive inativas. Atualizar esses critérios se a política do índice ou da retenção mudar.

O diagnóstico não substitui a comparação com a origem, os testes de concorrência, o teste interno do FTS5 em uma cópia, uma restauração completa ou a medição de carga. Esses procedimentos são independentes.
