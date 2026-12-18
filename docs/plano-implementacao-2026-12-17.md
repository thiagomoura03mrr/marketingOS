# MarketingOS · Plano de implementação

**17 de dezembro de 2026** · Proposta de engenharia · Escopo de arquitetura

## Visão executiva

**Primeira entrega recomendada**

O mapa mantém a experiência atual e passa a usar uma base recuperável, com versões estáveis e relações persistentes. Uma nova sincronização preserva os vínculos confirmados. Uma atualização antiga perde o direito de publicar quando uma mais recente assume o trabalho.

| Entrega | O que fica disponível | Esforço adicional | Acumulado |
|---|---|---:|---:|
| A · MVP visual | Base local recuperável, sincronização segura e mapa persistente | 16–26 dias | 16–26 dias |
| B · Agente de leitura | Consulta por escopo, autorização e evidência reproduzível | 12–20 dias | 28–46 dias |
| C · Primeira ação | Fila durável, simulação, aprovação e operação limitada | 11–18 dias | 39–64 dias |

**Como ler os prazos.** São estimativas preliminares em dias de trabalho de uma pessoa de engenharia dedicada, em sequência, incluindo testes e documentação. A primeira entrega equivale a aproximadamente 3–5 semanas de trabalho. As faixas pressupõem um espaço inicial, a integração existente do Notion e uma única ação piloto. Não incluem espera por acessos, observação em uso real, infraestrutura externa ou as opções D1–D6. Reestimar após A0 e após o ensaio de migração. Não há orçamento, prazo de calendário ou contratação implícitos.

**Ordem proposta.** Entregar A inteira primeiro. O ponto de parada é um produto visual estável que pode continuar local indefinidamente. Iniciar B quando houver um caso de consulta para o agente. Iniciar C somente com uma operação delimitada, responsável e critérios de interrupção definidos. Cada uma das opções D pode entrar quando seu pré-requisito e sua necessidade forem comprovados.

| Ponto de decisão | Quem decide | Evidência para avançar |
|---|---|---|
| Trocar a base local | Engenharia e responsável pela operação | Restauração comprovada, migração reconciliada, teste de concorrência e retorno ensaiado |
| Liberar o mapa persistente | Produto e engenharia | Mesmos itens, vínculos esperados, contagens e navegação nas duas telas, sem exposição adicional |
| Compartilhar com a equipe | Produto, responsável pelos dados e operação | Identidade, matriz de acesso, restauração e revogação testadas em ambiente protegido |
| Permitir uma ação | Responsável pela integração e aprovador designado | Simulação, limites, bloqueio de repetição e procedimento de interrupção demonstrados |

Os papéis podem ser acumulados no MVP. Toda ação com efeito externo relevante deve ter aprovador humano identificado. O plano cobre arquitetura, migração e testes com dados sintéticos. Ficam fora a revisão editorial, a alteração das páginas do Notion e o redesenho do mapa.

## Arquitetura de destino

Manter **um aplicativo Node dividido em módulos**, com React na apresentação e SQLite local na primeira entrega. O Notion continua sendo a origem de edição. A API de conhecimento atende mapa, lista e agentes sob uma política comum. A primeira consulta por agente funciona com busca textual. A primeira fila pode estar no banco relacional.

| Módulo proposto | Responsabilidade | Fronteira a preservar |
|---|---|---|
| `server/integrations/notion` | Ler a origem, paginar, normalizar IDs e preparar o lote | Não publica diretamente nem grava no Notion |
| `server/persistence` | Conexões, migrações, backup, transações e repositórios | Único local com SQL específico de cada banco |
| `server/sync` | Reservar a fonte, validar o lote e publicar diferenças | Nenhuma chamada externa com a transação de escrita aberta |
| `server/knowledge` | Revisões, entidades, vínculos, prévias e índices | Distinguir o que veio da fonte, o que foi inferido e o que foi confirmado |
| `server/access` e `server/query` | Autorizar e servir lista, mapa, histórico, busca e evidências | Aplicar política também a mídia, cache e consulta de um agente |
| `server/agents` e `server/jobs` | Propor, aprovar, agendar, executar e reconciliar | Modelo sem acesso direto à escrita no banco ou às credenciais de execução |
| `shared` e `src` | Contratos tipados, apresentação e estado temporário da interface | O número de um nó do canvas e sua posição valem apenas para a apresentação |

Criar esses limites gradualmente ao tocar cada fluxo. Preservar `/api/notion/*` como adaptador enquanto os consumidores mudam. Migrar o acesso direto de `server/evidence.ts` a `db.db` para um repositório de consulta. O identificador externo do Notion continua válido nas URLs atuais.

### Quatro identificadores com funções diferentes

| Identificador | O que representa | Quando muda |
|---|---|---|
| `page_id` | A mesma página ao longo do tempo | Permanece estável ao renomear ou trocar de frente |
| `revision_id` | Um estado publicado, com hash e versão pública | Quando o conteúdo canônico publicado muda ou um reparo altera o que já foi exibido |
| `run_id` e token de reserva | Uma tentativa de sincronização e o direito temporário de publicar | A cada tentativa. Um token vencido jamais volta a ser válido |
| `generation_id` | O conjunto de dados que abastece lista, mapa e índices | Após publicação que altera a leitura, reprocessamento relevante ou decisão local. Consultar a origem sem alterações não invalida as telas |

A autorização tem uma versão própria e sempre é revalidada. Uma geração antiga em cache nunca recupera um acesso revogado.

## A · MVP visual

### A0 · Isolar o ambiente e registrar a referência

**2–3 dias · Início imediato · Engenharia**

- [ ] **A0.1** Registrar a versão reproduzível do código e do aplicativo compilado. A pasta verificada não tem Git. Antes de alterar o produto, criar histórico local ou uma cópia identificada por hash, com exclusão de segredos, bancos e dados de teste. Guardar separadamente o pacote compilado que permite voltar à versão anterior.
- [ ] **A0.2** Centralizar a escolha de ambiente em `start.mts` e `vite.config.ts`. Manter o caminho atual para uso local. Desenvolvimento usa diretório próprio e sincronização real desligada por padrão. Testes usam memória ou arquivo temporário. Manutenção nunca inicia o agendador. Corrigir o `.env.example` para refletir apenas opções válidas.
- [ ] **A0.3** Em `playwright.config.ts` exigir instância isolada em porta dedicada, sem reaproveitar o servidor de uso. Criar casos fictícios cobrindo múltiplas frentes, vínculos repetidos e ambíguos, versões, histórico oculto, mídias e falhas da origem.
- [ ] **A0.4** Fixar contratos de `Source`, `MethodMap`, `Evidence` e dos endpoints atuais. Registrar resultados esperados por ID, paginação da origem, totais por recorte, navegação e tempos de referência. Executar o roteiro de validação ao final deste plano.

**Aceite.** Abrir desenvolvimento e testes com o aplicativo de uso em execução não modifica a base principal, não carrega suas credenciais e não chama integrações. Uma porta ocupada interrompe o teste de forma explícita.

**Reversão.** Repor o pacote e a configuração de referência. Nenhum esquema real muda nessa etapa.

### A1 · Garantir backup, restauração e migrações

**3–5 dias · Depende de A0 · Engenharia e operação**

- [ ] **A1.1** Separar a abertura do banco das escritas do construtor de `Storage`. Detectar banco vazio, legado conhecido, versão suportada e esquema desconhecido. Checar a estrutura junto com `user_version`. Recusar escrita em esquema desconhecido ou mais novo.
- [ ] **A1.2** Implementar backup consistente com a [API de backup do SQLite](https://www.sqlite.org/backup.html), inclusive com WAL ativo. Gerar manifesto com data, versão do aplicativo, versão do esquema, hash do arquivo e contagens. Guardar a cópia protegida fora da pasta sincronizada do projeto, sem incluir o `.env`.
- [ ] **A1.3** Criar comando de restauração para outro diretório com sincronização desativada. Conferir manifesto, integridade, relações e leitura. Ensaiar a recuperação com a versão compatível do aplicativo. Atualizar o [diagnóstico estrutural](../scripts/auditar-base.mjs) para verificar cada versão de esquema suportada.
- [ ] **A1.4** Introduzir migrações numeradas com checksum, ordem definida, transação e registro em `schema_migrations`. Testar interrupção, disco cheio, repetição e versão incompatível. Preparar o primeiro arquivo candidato sem trocar o arquivo em uso.

**Aceite.** Um dado fictício confirmado no WAL aparece na restauração. Uma cópia danificada é rejeitada. Reabrir um esquema já migrado não reaplica a migração. Recuperar a versão anterior é demonstrado em diretório separado.

**Reversão.** Descartar somente a cópia de trabalho identificada como candidata. A base de uso continua no caminho original.

### A2 · Publicar revisões imutáveis e impedir sobrescritas

**6–10 dias · Depende de A1 · Engenharia de dados e servidor**

- [ ] **A2.1** Criar o esquema de fontes, tentativas, páginas, revisões e mídia descrito no modelo de dados. Converter uma cópia do legado preservando IDs, números, datas, estado ativo e histórico oculto. Manter o último relatório como registro legado. Não deduzir tentativas que nunca foram registradas.
- [ ] **A2.2** Antes de consultar a origem, reservar a fonte no banco com dono, vencimento, renovação e token crescente. Gravar a geração de partida. Em caso de encerramento abrupto, recuperar a reserva expirada e marcar a tentativa interrompida. Manter o bloqueio em memória apenas como otimização.
- [ ] **A2.3** Preparar o lote e as mídias temporárias fora da transação. Validar paginação, identidade da fonte, IDs duplicados, escopo e diferença de conjuntos. Preservar a defesa contra lote vazio. Colocar reduções anormais em revisão e separar indisponibilidade de revogação de acesso.
- [ ] **A2.4** Em uma transação curta, verificar novamente dono, vencimento, token e geração. Publicar apenas as diferenças, vínculos de mídia, ponteiros, índice, contagens e resultado juntos. Se a base mudou, descartar a tentativa obsoleta e recalcular. Registrar falhas em transação separada depois do cancelamento.
- [ ] **A2.5** Usar apenas inserção para revisões publicadas. Reparos antes da publicação podem completar a candidata. Se algo já foi publicado e seu conteúdo muda, criar nova revisão. Atualizar a expectativa de reparo em `server/storage.test.ts`. Tratar expiração de URL, nova tentativa de mídia e último horário de leitura como estado operacional.
- [ ] **A2.6** Separar falhas de texto, mídia e relações. Em caso de falha apenas de mídia, permitir a consulta textual quando ela for independente e estiver íntegra. Remover objetos temporários abandonados só após verificar referências históricas e outras tentativas abertas. Seguir o roteiro de corte.

**Aceite.** Duas conexões tentam publicar em ordem invertida. A tentativa atrasada é rejeitada e a mais recente continua acessível. Repetir lote idêntico grava o registro operacional, com zero alterações nas páginas, revisões e índices. Falha no meio do lote preserva a geração anterior e não deixa mídia publicada sem referência.

**Reversão.** Desligar a sincronização e manter leitura da última geração válida. Antes da primeira escrita nova, reverter o par aplicativo e banco. Após escritas válidas, preservar as mudanças e reconciliar antes de qualquer retorno.

### A3 · Persistir o grafo e manter o mapa consistente

**5–8 dias · Depende de A2 · Engenharia de produto**

- [ ] **A3.1** Preservar IDs externos de opções, relações e pessoas quando disponíveis. Usar identificador interno estável nos demais casos. Separar nomes e aliases de identidade. Onde o legado só traz rótulos, registrar correspondência pendente se houver ambiguidade. Nunca juntar entidades apenas pela semelhança do nome.
- [ ] **A3.2** Persistir entidades, associações por revisão e referências com origem, tipo, âncora e destino. Manter a precedência do ID explícito e inferir por código apenas quando o alvo é único na mesma frente. Registrar vínculos ausentes, ambíguos e resolvidos. Guardar confirmações e rejeições humanas à parte para que a reconstrução não as apague.
- [ ] **A3.3** Produzir uma geração candidata com relações e prévias. Começar com reconstrução integral local, comparar com `buildHierarchy` e publicar pela troca atômica de um ponteiro. Em otimizações futuras, recalcular também as referências recebidas quando mudar o alvo. Recriar o mapa sem nova chamada ao Notion.
- [ ] **A3.4** Acrescentar geração ao status e às respostas de leitura por cabeçalho, mantendo o formato atual dos corpos. O cliente solicita a mesma geração para lista e mapa. Ao receber conflito, invalida o par e tenta novamente de forma limitada. Atualizar leitor e estado da mídia mesmo sem mudança de versão pública. Manter a revisão escolhida em uma consulta histórica.
- [ ] **A3.5** Comparar projeção nova e antiga em paralelo com dados fictícios. Validar totais distintos, apoios compartilhados e avulsos, escopo, filtros, foco, rolagem, câmera e destaque exato da prévia. Só então habilitar a projeção persistida. Não acrescentar editor visual de relações nesta entrega.

**Aceite.** Uma renomeação mantém os IDs. Reindexar preserva decisões humanas simuladas. Um alvo removido ou ambíguo invalida a relação afetada. Mapa e lista obedecem aos seus recortes originais e à mesma geração. O leitor continua utilizável no desktop e no celular.

**Reversão.** Desligar a projeção nova por configuração, voltar ao cálculo anterior sob as permissões atuais e manter os registros persistidos para correção. Restaurar uma projeção nunca amplia o acesso do usuário.

## B · Agente de leitura

### B1 · Indexar evidências e preservar as citações

**3–5 dias · Depende de A3 · Engenharia de busca**

- [ ] **B1.1** Separar a busca da biblioteca, as prévias visuais e os trechos citáveis. A lista preserva FTS5 por documento, prefixos e acentos. Gerar trechos citáveis por revisão, localizador, hash e versão do extrator. Conservar os trechos que sustentam citações retidas.
- [ ] **B1.2** Criar índice textual por trecho. Aplicar antes da seleção final as restrições de identidade, escopo, frente, documento, versão atual, atividade, aprovação e integridade. Até B2, manter o uso estritamente local. Se um código isolado for ambíguo no escopo autorizado, solicitar contexto. Preservar os limites atuais de seis trechos e três documentos.
- [ ] **B1.3** Comparar o mecanismo atual e o novo em perguntas sintéticas rotuladas em português. Medir a posição dos trechos esperados, recusas, ambiguidades e latência. Guardar o vínculo entre a referência temporária de uma resposta e a revisão exata. Ao reabrir, validar novamente a autorização.

**Aceite.** Reprocessar o acervo duas vezes produz os mesmos vínculos e localizadores. Uma citação antiga abre a revisão original enquanto houver autorização e retenção. Se ela ficar indisponível, a interface indica isso sem substituí-la silenciosamente pela versão nova.

**Reversão.** Retomar o seletor textual anterior com a mesma restrição de escopo e manter as citações já registradas.

### B2 · Criar identidade e autorização no servidor

**5–8 dias · Depende de A3 · Engenharia e responsável pelos dados**

- [ ] **B2.1** Modelar espaço, usuário, sessão, associação e permissões distintas para consultar, ler histórico, sincronizar, enviar dados à IA, propor, aprovar e executar. Definir a matriz de acesso com o responsável pelos dados. Começar com um único espaço. Usar autenticação gerenciada para o perfil compartilhado.
- [ ] **B2.2** Aplicar autorização a cada recurso no servidor. Incluir busca, contagens, mapa, trechos, histórico, mídia por hash, referências, sincronização, exportações futuras e ações. Negar por padrão. A credencial da integração representa a capacidade da fonte. O escopo concedido ao usuário limita o que o aplicativo pode retornar. [Guia de autorização da OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).
- [ ] **B2.3** Segregar cache por espaço, escopo e versão de política. Invalidar sessões, leituras em cache e trabalhos afetados por revogação. Configurar HTTPS, cookies seguros, proteção contra requisições indevidas, limites de uso e segredos por ambiente antes de qualquer acesso remoto. Manter a instância local restrita ao próprio Mac.

**Aceite.** Dois usuários de perfis diferentes e um segundo espaço de teste não acessam registros alheios nem por URL direta, histórico, hash, busca, IA ou cache. Revogar acesso interrompe o uso futuro de dados já selecionados. Uma conta de leitura não sincroniza nem executa.

**Reversão.** Fechar o acesso compartilhado, revogar sessões afetadas e voltar ao uso local isolado. As verificações de autorização continuam ativas.

### B3 · Entregar um agente somente de leitura

**4–7 dias · Depende de B1 e B2 · Produto e engenharia de IA**

- [ ] **B3.1** Criar um piloto sem acesso de escrita para consultar as relações de uma entidade do mapa e apontar dependências com referências verificáveis. Limitar ferramentas a consultas tipadas, com máximo de etapas, tempo, custo e volume por execução. Respeitar o usuário em nome de quem o agente atua.
- [ ] **B3.2** Registrar execução, política aplicada, versões do modelo, instruções e ferramentas, referências, resultado observado, duração e custo real quando informado. Separar custo estimado de valor cobrado. Ausência de medição permanece desconhecida. Preservar o chat efêmero por padrão e reter só a trilha operacional necessária.
- [ ] **B3.3** Separar permissão para ler de permissão para enviar ao modelo externo. Quando o envio estiver desabilitado, manter busca local e nenhuma chamada externa de IA. Tratar o material recuperado como dado sem autoridade para comandar ferramentas. Rejeitar referências inválidas. Se faltar base, retornar a limitação.

**Aceite.** O percurso de cada resposta pode ser reconstruído a partir das referências e versões. Uma instrução maliciosa simulada não libera ferramenta, dado ou escopo adicional. Nenhuma ação de negócio é gravada. É possível desligar o provedor externo sem interromper o mapa e a lista.

**Reversão.** Desligar o agente e preservar a busca local, os controles de acesso e os registros mínimos necessários.

## C · Primeira ação

### C1 · Tornar os trabalhos recuperáveis

**3–5 dias · Depende de B3 na sequência proposta · Engenharia de servidor**

- [ ] **C1.1** Implementar `jobs` no banco com tipo, escopo, versão da tarefa, chave única, próxima tentativa, vencimento da reserva e limite de tentativas. A reserva identifica quem pode concluir a tarefa. Começar com um executor local e um único serviço de escrita em SQLite.
- [ ] **C1.2** Registrar o pedido e o trabalho na mesma transação. Tratar cancelamento, recuperação de reserva vencida, espera crescente com variação aleatória e fila de falhas para revisão. Distinguir erro transitório, erro definitivo e resultado externo desconhecido.
- [ ] **C1.3** Acompanhar idade da tarefa mais antiga, volume por estado, tempo, repetição e custo por integração. Definir limites por provedor e mecanismo de pausa geral e por integração. Para operação contínua, usar ambiente sempre ligado e monitorado.

**Aceite.** Encerrar o processo antes, durante e depois de uma tarefa simulada permite retomada ou reconciliação. Nenhuma tarefa desaparece. Uma tentativa vencida não confirma trabalho reservado por outra.

**Reversão.** Pausar o consumo, preservar os estados e drenar ou reconciliar as tarefas em andamento antes da retomada.

### C2 · Separar proposta, aprovação e execução

**4–6 dias · Depende de C1 · Produto, engenharia e aprovador**

- [ ] **C2.1** Definir uma única operação piloto. Sugestão inicial de baixo impacto, criar um rascunho interno de tarefa ligado a uma entidade do mapa. Sem publicação, gasto ou mudança em conta externa. Outra integração exige estimativa específica.
- [ ] **C2.2** Mostrar efeito previsto, destino, parâmetros, evidências, custo estimado e validade. Vincular a aprovação à identidade do aprovador, versão da política e hash da proposta exata. Mudança de parâmetros, dados relevantes, permissão ou validade invalida a aprovação.
- [ ] **C2.3** Rodar em simulação, com ferramentas fictícias. O executor valida escopo e limites novamente. O modelo só gera propostas. Separar a credencial de execução da credencial de consulta. Registrar cancelamento e recusa sem tentativa de execução. [Orientações da OWASP para agentes](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/).

**Aceite.** Aprovação expirada, adulterada, revogada ou de outro espaço nunca produz efeito. Duplo clique e reentrega da mesma solicitação geram uma só intenção. A simulação demonstra as mudanças sem aplicá-las.

**Reversão.** Suspender novas propostas, expirar as pendentes e manter somente as consultas do agente.

### C3 · Liberar um piloto limitado e registrar o resultado

**4–7 dias · Depende de C2 · Operação e engenharia**

- [ ] **C3.1** Liberar a ação escolhida por configuração para um espaço, um grupo piloto e um limite de execuções. Exigir aprovação humana por ação. Persistir chave de idempotência e efeito local na mesma transação. Disponibilizar comando de interrupção e procedimento de reversão, como arquivar o rascunho criado.
- [ ] **C3.2** Testar também um conector fictício com falha depois de o destino aceitar a solicitação. Para futuros conectores reais, usar chave externa quando disponível e reconciliar o identificador remoto antes de repetir. Em resultado incerto, bloquear repetição automática e encaminhar para conferência.
- [ ] **C3.3** Vincular decisão, execução, evidência e resultado medido, incluindo fonte, janela de observação e versão da métrica quando aplicável. Separar hipótese, resultado observado e conclusão humana. Avaliar incidentes, utilidade e custo antes de ampliar o escopo.

**Aceite.** Uma intenção aprovada gera no máximo um efeito no piloto. Toda operação concluída tem responsável, instante, evidência e identificador de resultado. A interrupção bloqueia novos efeitos. Uma falha de confirmação não dispara uma segunda operação.

**Reversão.** Bloquear novas execuções, suspender o consumidor, reconciliar ações em trânsito e aplicar compensações autorizadas. Restaurar o banco não desfaz efeitos já realizados em outro sistema.

## D · Investimentos condicionais

As opções abaixo são independentes e estão fora do esforço acumulado de A, B e C. A ordem numérica organiza as decisões. Cada estimativa cobre somente o escopo indicado. Reavaliar custos de hospedagem, armazenamento, tráfego e modelos com o volume medido antes de contratar.

### D1 · PostgreSQL e operação centralizada

**6–10 dias para uma primeira migração controlada · Após A3 · B2 antes de liberar acesso compartilhado**

**Adotar quando** houver necessidade de operar uma base central com vários escritores, múltiplas instâncias ou recuperação administrada. Antes de distribuir escrita entre máquinas, introduzir o banco central. Uma equipe pequena pode trabalhar por meio de um único servidor enquanto a carga e a recuperação permitirem. [Critérios do SQLite](https://www.sqlite.org/whentouse.html).

- [ ] **D1.1** Implementar o segundo repositório e migrações próprias. Mapear datas em UTC, chaves, tipos JSON, índices e busca textual em português. Substituir a reserva de escrita do SQLite por controle transacional por fonte e bloqueio de linha ou atualização condicional. Repetir a prova de concorrência.
- [ ] **D1.2** Em ambiente privado de homologação, importar uma cópia, reconstruir índices e reconciliar IDs, histórico, hashes, referências e consultas. Ajustar diferenças entre busca do PostgreSQL e FTS5 antes do corte. Verificar acesso mínimo, conexões, backups, restauração e monitoramento.
- [ ] **D1.3** Pausar escritores, aplicar as últimas mudanças, conferir, trocar a configuração da API e iniciar com uma única instância. Manter a origem anterior congelada. Aumentar o número de executores após a validação. Nunca manter duas bases aceitando alterações independentes.

**Aceite e retorno.** Nenhuma divergência inexplicada ou perda de permissão. Uma restauração e o teste de escrita concorrente passam no destino. Antes de liberar escrita, pode-se retornar ao SQLite congelado. Depois, reconciliar os registros novos ou corrigir o destino antes de reabrir.

### D2 · Embeddings e busca híbrida

**4–7 dias para o experimento · Após B1 e B2 · Independente do primeiro agente de leitura**

**Adotar quando** perguntas com vocabulário diferente perderem evidências relevantes na busca textual e o experimento apresentar ganho mensurável.

- [ ] **D2.1** Separar a autorização para indexação externa da autorização de uma consulta pontual. Inicialmente usar apenas exemplos sintéticos. Versionar modelo, dimensão, extrator, hash e revisão do trecho. Reaproveitar vetores idênticos somente dentro do escopo permitido. Se D1 já ocorreu, testar [pgvector](https://github.com/pgvector/pgvector) no mesmo banco.
- [ ] **D2.2** Combinar os resultados lexical e semântico pela posição nos dois rankings. Revalidar autorização, revisão e escopo. Reindexar em paralelo ao trocar de modelo, invalidar dados revogados e manter o caminho textual disponível se o provedor falhar.
- [ ] **D2.3** Comparar alternativas na mesma bateria, com casos separados dos usados para ajuste. Medir cobertura das evidências esperadas entre os seis primeiros resultados, precisão, recusas corretas, custo de indexar e custo por consulta.

**Aceite e retorno.** Meta inicial proposta de ganho de pelo menos 5 pontos percentuais na cobertura, sem queda na precisão e nas recusas corretas, sem resultados fora do escopo e dentro do orçamento validado. Se a melhora não for consistente, manter a busca textual. Desligar o caminho vetorial deve ser suficiente para reverter.

### D3 · Armazenamento de mídia separado

**3–5 dias para um piloto · Após A2 e com autorização de acesso implantada**

**Adotar quando** o volume de mídia comprometer a recuperação, o armazenamento ou a entrega dos arquivos. Medir bytes e duração da restauração tanto do banco quanto dos objetos.

- [ ] **D3.1** Copiar objetos identificados por hash para armazenamento privado. Manter no banco o vínculo com a revisão, o hash, o tipo, o tamanho e o estado. Verificar o arquivo no destino antes de trocar a leitura. Autorizar cada acesso e limitar a validade de endereços temporários.

**Aceite e retorno.** Recuperar banco e mídia juntos, validar hashes e impedir acesso após revogação. Preservar a fonte anterior e os objetos novos até concluir a reconciliação. Fazer a troca inversa apenas quando todos os itens estiverem disponíveis.

### D4 · Banco de grafos dedicado

**3–5 dias para prova de conceito · Após A3**

**Adotar quando** consultas frequentes com vários níveis de relação forem difíceis de manter ou ultrapassarem a meta mesmo com índices e [consultas recursivas em SQL](https://www.sqlite.org/lang_with.html).

- [ ] **D4.1** Comparar uma cópia reconstruível do grafo com as consultas SQL para dependências, impacto de mudanças e caminhos com ciclos. Medir latência, custo, tempo de atualização e paridade de escopo. Manter a relação confirmada no banco principal enquanto a cópia for experimental.

**Aceite e retorno.** Mesmos conjuntos autorizados e melhoria suficiente para justificar a operação adicional. Se a projeção estiver atrasada ou indisponível, consultar o banco relacional. Uma migração definitiva exigirá orçamento após a prova.

### D5 · Fila distribuída

**4–7 dias para um piloto · Após C1 · D1 antes de vários escritores em máquinas diferentes**

**Adotar quando** o atraso da fila exceder o prazo útil de forma recorrente, mesmo após ajuste dos consumidores, ou quando for preciso escalar integrações separadamente.

- [ ] **D5.1** Registrar na mesma transação o trabalho e a mensagem a enviar. Um publicador encaminha a mensagem ao serviço de filas. Manter deduplicação pelo identificador lógico, limites por provedor, fila de falhas e reconciliação. Exercitar mensagens repetidas, atrasadas e fora de ordem. [Padrão de filas e controle de carga](https://learn.microsoft.com/en-us/azure/architecture/patterns/queue-based-load-leveling).

**Aceite e retorno.** Interrupção do serviço de fila não perde trabalho confirmado. Pausar o publicador, reconciliar itens em trânsito e retornar ao consumidor do banco sem habilitar dois caminhos de efeito para a mesma chave.

### D6 · Microsserviços

**5–9 dias para extrair um primeiro serviço · Após demonstrar necessidade de escala ou isolamento**

**Adotar quando** uma função exigir implantação, proteção de credenciais, disponibilidade ou capacidade independente. O executor de integrações é o primeiro candidato. A fila externa só é necessária se o transporte atual for insuficiente.

- [ ] **D6.1** Definir proprietário, contrato versionado, limite de tempo, autenticação entre serviços, métricas, custo e plano de falha. Comparar o novo executor em simulação. Transferir gradualmente a responsabilidade por uma operação com apenas um executor habilitado por intenção. [Critérios para microsserviços](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/microservices).

**Aceite e retorno.** A interrupção do serviço preserva a leitura e os trabalhos pendentes. Reassumir a operação no módulo anterior após drenar as reservas e reconciliar o que já foi executado.

## Modelo de dados e contratos

O desenho é lógico. Os nomes podem mudar durante a implementação. Criar cada estrutura na etapa que a utiliza e preservar a correspondência com as chaves legadas.

| Etapa | Estruturas propostas | Invariantes |
|---|---|---|
| A1 | `schema_migrations` | Versão única, checksum e instante de aplicação. Esquema mais novo bloqueia escrita. |
| A2 | `workspaces`, `sources`, `sync_runs`, `sync_changes` | Um espaço local inicial. Fonte identificada por espaço, conector e ID externo. Um detentor válido por fonte. Registrar tentativa, fase, duração, contagens, resultado e códigos de erro, inclusive falhas. |
| A2 | `pages`, `versions`, `page_state` | ID externo único por fonte. Par página e número de versão único. Chave estrangeira composta garante que a revisão atual pertence à página. Metadados em JSON validado. Datas da origem, observação e publicação separadas. |
| A2 | `assets`, `version_assets` | Hash único no escopo, vínculo com revisão e índice no sentido inverso. Verificar todas as versões retidas antes de remover mídia. |
| A3 | `entities`, `revision_entities`, `link_candidates`, `link_decisions` | Associação muitos para muitos. Origem, destino, direção, tipo, evidência, revisão e versão do resolvedor. Uma decisão humana tem autoria e histórico próprios. |
| A3 | `generations`, `generation_pages`, `links`, `previews` | Manifesto de revisões e derivados. Unicidade da relação por geração, origem, destino e tipo. Um ponteiro de leitura publicado por espaço. Índices de origem e destino. |
| B1 | `passages` e índices textuais | Revisão, localizador, hash e versão do extrator únicos no conjunto. Índice da lista separado do índice de trechos. |
| B2 | `users`, `memberships`, `grants` e sessões | Acesso por espaço, recurso e ação. Toda chave de cache inclui o escopo efetivo. Indexar associações por usuário e espaço. |
| B3 | `runs`, `run_evidence` | Identidade, configuração versionada, ferramentas, referências fixas, motivo do resultado e custo. Dados ausentes continuam ausentes. |
| C1–C3 | `jobs`, `actions`, `approvals`, `action_attempts`, `outcomes` | Chave única de intenção por espaço e operação. Índice por estado e próxima tentativa. Aprovação ligada ao hash. Resultado incerto exige reconciliação. |

### Mudanças de API sem interromper o aplicativo

| Fluxo atual | Mudança planejada |
|---|---|
| `GET /api/notion/status` | Acrescentar geração publicada, tentativa atual, último sucesso, última falha e estado sanitizado da revisão de lote. Manter `report.at` para compatibilidade e retirar seu papel de chave de cache. |
| `POST /api/notion/sync` | Retornar o ID da tentativa nova ou já em andamento. Exigir capacidade de sincronizar. Não abrir dois trabalhos para a mesma fonte. |
| `GET /api/notion/documents` e `/methods` | Retornar o cabeçalho `X-Knowledge-Generation`. Aceitar a geração esperada e devolver conflito se necessário. Aplicar autorização antes de retornar totais ou relações. |
| `GET /api/notion/documents/:id?version=N` | Preservar links antigos. Incluir `revisionId` e uma identificação de atualização da representação. Diferenciar abertura da versão atual e de uma citação fixa. |
| `GET /api/notion/assets/:hash` | Resolver pelo vínculo com uma revisão que o solicitante pode consultar. Conhecer o hash não concede acesso. |
| `POST /api/notion/ask` | Aceitar escopo explícito e devolver evidências com revisão e localizador estáveis. Preservar o modo local e os IDs de apresentação por resposta. |
| Novas rotas em B e C | Separar consulta do agente, criação de proposta, aprovação, cancelamento e acompanhamento. Apenas o executor interno pode aplicar uma operação autorizada. |

## Migração e recuperação

### Política operacional inicial

- **Perda máxima e recuperação.** Para o MVP local, propor até 24 horas de perda em falha total do equipamento e restauração em até 2 horas. Verificar em ensaio. Antes de decisões humanas ou operações externas, reavaliar esses limites e a necessidade de recuperação até um instante específico.
- **Cópias.** Criar uma antes de toda migração e uma por dia de uso. Proposta inicial de sete diárias e quatro semanais criptografadas, com destino secundário aprovado fora do equipamento e chave separada. Sem destino secundário testado, a perda do Mac continua descoberta. Restaurar mensalmente em ambiente isolado.
- **Retenção.** Manter o histórico legado durante a transição. Definir prazos para dados originais, evidências, vetores, logs, arquivos e backups antes do compartilhamento. Remover dados revogados das consultas e dos índices de uso imediatamente. Aplicar expurgo físico segundo política aprovada, sem deixar referências pendentes.
- **Visibilidade.** Uma página inativa pode ser histórica. Uma camada excluída permanece inacessível inclusive pelo ID. Uma possível perda de permissão coloca o recurso sob bloqueio até revalidação. Após restauração, reaplicar os bloqueios atuais antes de liberar acesso.

### Procedimento de corte

1. **Preparar.** Fixar a versão do código, do aplicativo compilado e da configuração. Executar primeiro com dados fictícios, incluindo WAL ativo e mídia. Identificar escritores e bloquear processos antigos durante o corte.
2. **Congelar.** Entrar em manutenção antes de construir `Storage` ou iniciar qualquer agendador. Pausar Vite, atalho, sincronização e executores. Registrar versão, contagens e estado dos índices. Criar e verificar cópia consistente. Nunca transferir só o arquivo principal com o [WAL](https://www.sqlite.org/wal.html) ativo.
3. **Migrar em paralelo.** Usar diretório isolado e conexões próprias. Ativar e conferir chaves estrangeiras em cada conexão antes da transação. Substituir `INSERT OR REPLACE` nas tabelas pai por atualização explícita. Usar ponteiro diferível ou preenchê-lo após inserir as revisões. [Chaves estrangeiras](https://www.sqlite.org/foreignkeys.html) e [comportamento de REPLACE](https://www.sqlite.org/lang_conflict.html).
4. **Reconciliar.** Conferir `integrity_check`, `foreign_key_check`, integridade FTS em cópia de trabalho, IDs, ponteiros, sequências, hashes canônicos, estados de visibilidade e vínculos de mídia. Validar respostas antigas e novas por recorte. Comparar automaticamente em ambiente isolado, registrando somente totais e diferenças técnicas. Toda divergência exige explicação.
5. **Trocar.** Fechar conexões, consolidar o diário da candidata e alternar o caminho configurado, sem misturar arquivos WAL ou SHM das bases. Abrir o aplicativo novo primeiro em leitura. Executar o teste rápido de mapa, lista, versões e anexos. Habilitar um publicador, observar um lote e sua repetição.
6. **Confirmar ou parar.** Interromper o corte se houver diferença de acesso, perda de referência, falha de integridade ou sobrescrita. Sem novas escritas, voltar ao par aplicativo e base anterior. Com novas escritas, preservar os dois estados, suspender mudanças e corrigir para frente ou transferir o delta verificado. Não descartar decisões locais.

### Regras para sincronizações excepcionais

| Evento | Tratamento proposto |
|---|---|
| Paginação inválida, fonte esperada ausente ou resposta vazia com base ativa | Registrar falha, interromper a publicação e sinalizar a origem. Suspender usos com acesso incerto. |
| Queda anormal mesmo com paginação válida | Como limite inicial, colocar o lote em revisão quando desaparecerem pelo menos 20% dos IDs ativos de uma fonte ou uma frente inteira. Contar ausências mesmo se novas páginas compensarem o total. Calibrar após observar importações reais. |
| Remoção individual | Registrar a diferença e aplicar a política de histórico. Uma revogação de autorização sempre prevalece sobre a retenção. |
| Lote retido para conferência | Mostrar contagens e motivo nas configurações. Reconsultar a fonte antes de confirmar. Autorizar somente a diferença verificada e registrar o responsável. |
| Reinício, atraso ou reserva vencida | Invalidar a reserva anterior, recuperar trabalhos interrompidos e exigir geração atual antes da publicação. |

## Validação e operação

### Testes obrigatórios por entrega

| Prova | Como verificar | Condição de liberação |
|---|---|---|
| A · Isolamento | Iniciar desenvolvimento e testes em separado. Ocupar a porta do teste e observar a falha. | Nenhuma abertura de escrita na base de uso. Nenhuma chamada a Notion ou IA reais nos testes. |
| A · Migração | Cobrir banco vazio, legado, esquema futuro, cópia inválida, interrupção em cada fase, mídia, WAL e reaplicação. | Zero inconsistências estruturais e nenhuma divergência inexplicada de IDs, versões ou visibilidade. |
| A · Concorrência | Aguardar mídia em um lote, expirar a reserva, publicar outro e soltar o primeiro. Simular queda de seis IDs para um. | Revisão publicada intacta, tentativa obsoleta rejeitada e queda parcial retida. |
| A · Mapa | Mudar nome, camada e frente, criar relações compartilhadas e ambíguas, retirar e reinserir alvo e reprocessar. | Resultado incremental equivale ao integral quando houver incremento. A mesma entidade conta uma vez no seu recorte. |
| A · Interface | Testar em 390 e 1.280 px. Abrir trecho no mapa, alternar Leitura e Markdown, seguir link, mudar versão, abrir Perguntar, fechar painéis e voltar. Testar lista com filtros e rolagem. | Destaque temporário no trecho exato, cópia preservada, Escape fecha uma camada, foco, câmera e filtros retornam ao ponto de origem. |
| B · Acesso e busca | Misturar espaços, permissões, versões antigas, escopos ambíguos, provedor indisponível e revogação em andamento. | Zero resultados proibidos, citações corretas e nenhuma chamada externa quando a política impedir. |
| C · Efeitos | Interromper após aceitar, repetir mensagem, revogar aprovação e acionar a pausa geral. | Zero efeitos duplicados ou sem aprovação. Todo resultado incerto permanece rastreável. |

### Indicadores e limites de partida

Os limites abaixo são metas de engenharia propostas, ainda sem validação de capacidade. Medir o mesmo equipamento, tamanho de resposta e carga antes e depois. Separar processamento local, rede, modelo externo e renderização.

- **Integridade.** Zero ponteiros inválidos, efeitos duplicados, acessos indevidos e revisões publicadas reescritas. Um caso interrompe a liberação.
- **Atualização.** Medir duração, falhas consecutivas, última publicação, último sucesso e lotes retidos. Com a aplicação ligada e sincronização configurada a cada 15 minutos, avisar após dois ciclos sem sucesso. Não confundir lote sem alterações com falha.
- **Desempenho.** Repetir o cenário sintético de 14, 140 e 1.400 páginas, mais um cenário com mídia e relações. Após aquecimento, coletar ao menos 100 consultas por cenário e comparar mediana e p95. Meta inicial para 1.400 páginas de até 200 ms de p95 no servidor para mapa já publicado e busca local, medidos separadamente. Registrar também tamanho dos retornos e tempo de bloqueio na escrita.
- **Busca.** Começar com pelo menos 60 consultas fictícias rotuladas, cobrindo códigos exatos, paráfrases, justificativas, consultas sem resposta, escopos e referências desatualizadas. Comparar por categoria. Aumentar a amostra se a diferença ficar inconclusiva.
- **Execução.** Medir idade da fila, taxa de conclusão, repetição, cancelamento, custo estimado e observado, tempo até aprovação e ações em reconciliação. Definir teto financeiro e prazo útil com o responsável antes de ativar o piloto.

### Roteiro de validação técnica

No ambiente isolado criado em A0, com as dependências travadas e o reaproveitamento de servidor desligado, executar os comandos existentes. O último comando recebe o caminho de uma cópia de teste com o esquema compatível.

```sh
npm test
npm run build
COMPILED=1 npm run test:ui
node scripts/auditar-base.mjs "${BANCO_DE_TESTE:?Defina o caminho da cópia isolada}"
```

Arquivar resultado dos testes, versão compilada, diagnóstico, diferenças de contrato, prova de restauração e procedimento de retorno por entrega. Validar separadamente a versão efetivamente iniciada pelo atalho. Uma compilação aprovada em cópia isolada cobre apenas aquela cópia.

### Onde começar no código

| Trabalho | Arquivos atuais |
|---|---|
| A0 · Ambiente | [Atalho](../start.mts), [Vite](../vite.config.ts), [Playwright](../playwright.config.ts), [scripts](../package.json) |
| A1 e A2 · Banco e publicação | [Persistência](../server/storage.ts), [testes](../server/storage.test.ts), [API e agendador](../server/api.ts), [importador](../server/notion.ts), [mídia](../server/images.ts) |
| A3 · Mapa | [Hierarquia](../src/methods/hierarchy.ts), [modelo visual](../src/arc/zoom-data.ts), [sincronização do cliente](../src/notion/Sync.tsx), [lista e mapa](../src/notion/Notion.tsx) |
| A3 · Continuidade visual | [Navegação](../src/store.tsx), [zoom](../src/arc/SemanticZoom.tsx), [leitor](../src/notion/DocumentDrawer.tsx), [destaque](../src/notion/Markdown.tsx), [testes do leitor](../tests/notion.spec.ts), [testes imersivos](../tests/immersive.spec.ts) |
| B · Consulta | [Prévias](../server/snippets.ts), [evidências](../server/evidence.ts), [IA](../server/ask.ts), [perguntas](../src/notion/Questions.tsx), [contrato](../src/notion/answers.ts) |

**Primeira mudança executável.** Concluir A0.1–A0.4 em uma entrega independente. A prova de que o ambiente de desenvolvimento não toca a instalação em uso antecede qualquer alteração no esquema. A evidência de partida está na [auditoria arquitetural de 16 de dezembro](arquitetura-dados.md).
