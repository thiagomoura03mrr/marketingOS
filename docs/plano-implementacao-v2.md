# MarketingOS · Plano de implementação

**18 de dezembro de 2026** · Revisão 2 · Estratégia de produto e engenharia

## Visão executiva

**Construir a primeira decisão real com a Shopify.** A equipe de e-commerce deve conseguir conferir a resposta pedido por pedido. O agente deve mostrar o que mudou, apresentar a evidência, dizer o que falta para explicar a mudança e guardar a decisão para revisão.

> Quais variantes ganharam ou perderam mais unidades nos pedidos pagos dos últimos sete dias fechados em relação aos sete anteriores?

**Para onde isso leva.** Se um colar perdeu vendas, o agente poderá investigar em que momento isso aconteceu, quais peças o anunciavam, se a oferta mudou e se havia estoque. A equipe poderá abrir a fala em que decidiu mudar a oferta e conferir se ela chegou à loja. Cada fonte nova amplia as perguntas possíveis sobre o mesmo caso.

**Decisões de direção.** O Composio será a plataforma principal das integrações. A Shopify abre o trabalho. O MarketingOS será responsável por autorizar cada consulta, preservar o histórico, calcular indicadores reproduzíveis e relacionar resultados, ações e conhecimento. Notion continua como fonte de autoria das metodologias. Na Murano, o Dashboard Gestão continua como referência das métricas gerenciais.

**Minha recomendação.** Começar por uma loja, em leitura, no ambiente local da Murano. Usar um segundo workspace fictício desde o primeiro teste. Entregar a consulta verificável antes de automatizar a análise. O primeiro cruzamento será com uma evidência do Notion ou de uma reunião autorizada. A escolha da pergunta, a janela, os filtros e os prazos são propostas para o piloto.

| Marco | O que a equipe poderá fazer | Esforço adicional | Acumulado |
|---|---|---:|---:|
| S0 · Prova técnica | Autorizar uma loja de desenvolvimento e comprovar leitura e renovação | 3–5 dias | 3–5 dias |
| S1 · Base protegida | Isolar empresas, recuperar a base e conectar a loja certa | 5–8 dias | 8–13 dias |
| S2 · Dados confiáveis | Importar pedidos e itens, retomar falhas e conferir a cobertura | 5–9 dias | 13–22 dias |
| S3 · Primeira resposta | Abrir a variação por variante até o pedido, sem depender de IA | 4–7 dias | 17–29 dias |
| S4 · Agente de leitura | Perguntar em português, explorar a resposta e salvar uma decisão | 5–9 dias | 22–38 dias |
| S5 · Primeira correlação | Confrontar a variação com uma regra ou decisão vigente e citável | 6–10 dias | 28–48 dias |
| S6 · Ação interna | Aprovar uma tarefa uma vez e rever o resultado na data combinada | 6–10 dias | 34–58 dias |

Estimativas de ordem de grandeza em dias úteis de uma pessoa de engenharia dedicada, em sequência, com testes e documentação. Pressupõem o reaproveitamento da interface e do agente atuais. Não incluem espera de acessos, revisão da Shopify, custos externos, migração completa das integrações legadas, operação pública ou o tempo de observar um resultado. Reestimar após S0 e após medir o volume em S2. O total anterior de 39–64 dias cobria outro produto e não serve para comparar produtividade.

**Primeiro investimento a validar.** Em S0, comprovar a cadeia MarketingOS → Composio → Shopify em ambiente de desenvolvimento. O maior risco imediato é conseguir renovar o acesso e ler todas as linhas necessárias de forma repetível. Se isso falhar, resolver a limitação antes de construir a importação em escala.

## O que mudou desde o plano anterior

O [plano de 17 de dezembro](plano-implementacao-2026-12-17.md) priorizava uma base visual recuperável, depois o agente e por fim uma ação. O código atual e o [estudo de produto](decade-marketingos.md) já permitem aproveitar partes dessas três etapas. Esta revisão muda a ordem e preserva os critérios de integridade. A comparação foi feita por leitura do código e da documentação, sem consultar uma loja ou validar uma conta Composio.

| Área | O que existe hoje | Consequência para o plano |
|---|---|---|
| Biblioteca e mapa | [Escopo do servidor](../server/scope.ts), [relações](../src/methods/links.ts) e [projeções](../src/methods/projection.ts) dão suporte a Metodologias, Notion, Personalizada e Relações. | Manter as quatro visões, área → frente, status e leitor. A persistência completa do mapa sai do caminho crítico da Shopify. |
| Consulta com IA | [Perguntas](../server/ask.ts), [agente visual](../server/visual-agent.ts) e [protocolo do chat](ag-ui-no-chat.md) já selecionam e citam evidências com opção de busca local. | Estender o agente com consultas comerciais tipadas. Preservar o fluxo de documentos. A tabela de uma metodologia e o resultado de uma consulta à loja têm origens distintas. |
| Reuniões | [Transcrição e armazenamento](../server/meetings.ts) e [resumo](../server/meeting-summary.ts) usam serviços externos, uma segunda base e áudio temporário. | Incluir recuperação, exclusão, consentimento de envio, custos e acesso a falas no desenho. Uma fala é contexto até ser validada pelo responsável. |
| Interface oficial | A [barra lateral](../src/WorkspaceFrame.tsx) já reúne mapa, documentos e reuniões. O [resumo de mídia](../src/design-system/Frame.tsx) fica sem valores na ausência de atribuição. | Acrescentar Fontes e Hoje à navegação oficial conforme cada fluxo estiver pronto. Não preencher retorno de mídia com vendas totais da Shopify. |
| Fluxo de decisões | O [MVP de Natal](mvp.md) ensaia Hoje, Fontes, Assistente, decisão, aprovação e resultado. A [demonstração](../src/demo/Demo.tsx) usa a sessão da aba. | Reutilizar o percurso visual em uma área real separada. O assistente e os números da demonstração são ilustrativos. Não migrar o cenário para dados operacionais. |
| Conexões e identidade | A [API](../server/api.ts) usa uma credencial de Notion e uma [base fixa](../src/notion/types.ts). O [estado de navegação](../src/store.tsx) não identifica uma empresa autenticada. | Antecipar autorização, vínculo da loja e separação de dados. Ainda não há integração Shopify ou Composio no código examinado. |
| Publicação de dados | O [armazenamento atual](../server/storage.ts) escreve ao abrir, pode reparar a mesma versão e desativa páginas antes de republicar o lote. | Criar um importador próprio para comércio. Uma consulta incremental de pedidos jamais pode desativar o restante da loja. |

**Correção de prioridade.** O estudo sugeria começar pela concentração de verba por conceito. A Shopify vem primeiro. Campanhas, criativos e atribuição voltam quando houver investimento com cobertura conhecida e vínculos de produto verificáveis. A demo de [conversão por dispositivo](../src/demo/catalog.ts) vira um teste de limite do agente, pois pedidos sozinhos não fornecem o denominador de sessões.

## Primeira decisão com a Shopify

No fluxo proposto, a equipe abre **Fontes**, escolhe a loja, confere os períodos disponíveis e entra em **Hoje**. Clica na variação, abre uma variante e vê os pedidos que compõem a conta. Pode perguntar se há evidência para mudar uma oferta, registrar que precisa investigar ou decidir manter a oferta e agendar a revisão.

### Uma leitura completa e uma leitura interrompida

Exemplo fictício para testar a lógica. No dia 18/12/2026, usar de 4 a 10 e de 11 a 17 de dezembro no fuso da loja. Esses valores não representam vendas da Murano.

| Variante | 4–10 dez | 11–17 dez | Diferença |
|---|---:|---:|---:|
| Colar Elos · 45 cm | 45 | 28 | −17 |
| Anel Lua · 16 | 20 | 16 | −4 |
| Brinco Ponto · prata | 30 | 39 | +9 |
| Sem variante identificada | 5 | 5 | 0 |
| **Total de unidades** | **100** | **88** | **−12** |

**Resposta esperada.** A loja caiu 12 unidades, ou 12%. O Colar Elos perdeu 17 e o Anel Lua perdeu 4. O ganho de 9 no Brinco Ponto compensou parte da queda. Há cinco unidades sem variante identificada em cada semana. A composição explica a diferença aritmética. Ainda faltam dados para afirmar que a página converteu menos ou que houve ruptura.

**Se faltar uma página de pedidos**, ocultar o total da janela afetada, a comparação, o ranking e qualquer recomendação que dependa deles. Manter o período íntegro disponível e indicar como retomar a coleta. Se existia uma publicação completa para a mesma janela, identificá-la como histórica e suspender os alertas até nova validação. **Se duas unidades do colar forem reembolsadas depois**, a nova leitura passa de 88 para 86, desde que o pedido continue elegível como `PARTIALLY_REFUNDED`, a quantidade atual diminua em duas e nada mais mude. A decisão original mostra 88 com seu instante de observação enquanto a evidência puder ser retida.

### Contrato da métrica piloto

| Escolha proposta | Regra verificável |
|---|---|
| Nome e escopo | `unidades_em_pedidos_pagos_v1`. Uma loja por consulta, todos os canais cobertos. É uma medida operacional de itens remanescentes nos pedidos elegíveis. |
| Tempo | Agrupar por `createdAt` do pedido, com dois intervalos consecutivos de sete dias civis, início incluso e fim exclusivo. Excluir o dia corrente. Usar fuso IANA da loja e converter os limites para UTC. Mostrar a data de observação do estado. |
| Pedidos elegíveis | `test = false`, `cancelledAt = null` e `displayFinancialStatus` em `PAID` ou `PARTIALLY_REFUNDED` no corte. Contabilizar exclusões por motivo sem repetição. Pendentes, parcialmente pagos e totalmente reembolsados ficam fora. Estado desconhecido exige apuração. |
| Unidades | Somar `LineItem.currentQuantity` uma vez por linha elegível. A [definição da Shopify](https://shopify.dev/docs/api/admin-graphql/2026-04/objects/LineItem) já exclui quantidades removidas ou reembolsadas. Evitar um segundo desconto. Reembolso só em dinheiro e devolução física têm significados próprios. |
| Agrupamento | Chave por loja e ID estável da variante. Manter título e SKU observados como rótulos. Se a origem devolver uma variante nula sem erro de acesso, incluir no grupo desconhecido e apresentar sua participação. Uma variante ausente em só uma das semanas recebe zero apenas com cobertura confirmada. |
| Conferência | Diferença por grupo = atual − anterior. A soma de todas as diferenças, inclusive desconhecidos, deve coincidir com o total. Variação percentual usa a semana anterior como base. Se a base é zero, mostrar `—` e a diferença absoluta. Pedidos distintos usam o ID do pedido, sem somar subtotais por variante. |

A métrica usa o estado da **última publicação válida** para os dois grupos de pedidos. Exibir o intervalo em que a coleta ocorreu e o instante da publicação. A semana mais antiga teve mais tempo para sofrer ajustes. Se a pergunta exigir o que se sabia no fechamento de cada dia, usar instantâneos daquele momento ou declarar a lacuna. Uma primeira carga hoje não reconstrói estados anteriores. Para medir receita, margem, caixa ou conversão, criar contratos próprios e reconciliar as definições com quem as mantém.

## Arquitetura e responsabilidades

Manter React e um servidor Node dividido em módulos. Construir uma única forma de consultar as métricas tanto na interface quanto no chat e nos trabalhos agendados. A credencial fica com a camada de integração. Um cálculo publicado pode ser repetido sem recorrer ao modelo e sem consultar a Shopify a cada pergunta.

| Camada | Entrada e responsabilidade | Saída para a próxima camada |
|---|---|---|
| 1 · Acesso | O MarketingOS autentica o usuário, resolve o workspace, verifica o papel e escolhe a fonte permitida. | Contexto autorizado com versão da política, finalidade e limites. |
| 2 · Integrações | Composio conduz autenticação e chamadas permitidas. Um adaptador por serviço conhece filtros, paginação, expiração e limites. | Registros mínimos, identidade externa, versão do contrato e erros da origem. |
| 3 · Sincronização | Trabalhos recuperáveis leem, validam e publicam por fonte e janela. | Revisões, cobertura, contagens e horário do último sucesso. |
| 4 · Dados e relações | O MarketingOS preserva fatos no nível original e registra quais entidades se relacionam, quando e com qual evidência. | Pedidos, linhas, variantes, trechos e vínculos consultáveis com histórico. |
| 5 · Métricas e evidências | Consultas versionadas aplicam filtros e agregações permitidas. | Números, unidades, universo, lacunas e referências para abrir o detalhe. |
| 6 · Agente e produto | Um assistente usa as consultas, compara hipóteses e monta uma resposta verificável em Hoje, no chat ou no mapa. | Decisão vinculada aos dados conhecidos, hipótese, responsável e data de revisão. |
| 7 · Execução | Um serviço separado da geração de texto revalida proposta, aprovação e limites antes de executar. | Efeito observado, revisão posterior e eventual sugestão para curadoria. |

### Composio como padrão de integração

Toda integração nova começa pelo Composio. Para cada serviço, registrar capacidades comprovadas de autenticação, leitura, histórico, eventos, escrita e revogação. Escolher a ferramenta mais restrita que atenda ao uso. Se faltar um campo, avaliar uma operação fixa por [Proxy Execute](https://docs.composio.dev/docs/extending-sessions/proxy-execute) dentro do Composio, com destino e parâmetros controlados pelo servidor. O proxy tem restrições próprias e pode ser recusado quando a sessão filtra ações. Nunca conceder proxy genérico ao agente.

**Legado.** Manter Notion, ElevenLabs e OpenRouter operantes durante a transição. Para cada um, comparar a via Composio em ambiente isolado com a atual. No Notion, conferir Markdown, catálogo, permissões, relações, mídia e paginação. Para áudio e IA, conferir envio, tamanho, transmissão de eventos, cancelamento, retenção e cobrança. Migrar por serviço quando houver paridade. Registrar lacunas e decidir expressamente qualquer exceção. Impedir chamadas pagas duplicadas no teste de equivalência.

**Sem dependência de uma conta específica.** Definir uma interface interna para iniciar conexão, verificar identidade, listar capacidades, ler uma janela, renovar o vínculo e desconectar. O adaptador lê contas e ferramentas do Composio. Os demais módulos trabalham com IDs do MarketingOS. A reconexão da mesma loja mantém o histórico e substitui a autorização anterior.

### Empresas, pessoas e lojas

Seguir o [modelo B2B recomendado pelo Composio](https://docs.composio.dev/docs/b2b-agents). Começar com um projeto por ambiente. Cada workspace pode ter várias fontes de um mesmo provedor. Uma loja corporativa usa uma identidade de integração estável, por exemplo `ws_42:integration:src_7`. Uma caixa pessoal futura usa `ws_42:user_9`. O backend mantém a autoria humana separada da identidade de execução.

| Objeto | Regra |
|---|---|
| Workspace e membro | A sessão dá acesso apenas aos espaços de que a pessoa participa. Trocar de espaço invalida o contexto anterior. Um administrador da loja não recebe automaticamente acesso a reuniões ou ao histórico editorial. |
| Fonte | Uma loja é identificada por `workspace_id + provider + external_shop_gid`. O domínio é conferido no vínculo. Uma loja diferente exige outra fonte. Impedir associação da mesma loja a outro workspace sem um processo autorizado. |
| Conexão | Guardar `project_id`, `auth_config_id`, `composio_user_id`, `connected_account_id`, fonte, escopos concedidos, estado, versão e responsável. Uma autorização ativa por fonte no piloto. Fixar a conta em toda operação, mesmo que só exista uma. |
| Permissões | Separar conectar, revogar, sincronizar, consultar agregados, abrir pedidos, ler histórico, enviar à IA, propor, aprovar e executar. Negar por padrão. Quem só vê agregados não recebe IDs individuais, nem pelos detalhes da resposta. |
| Revogação | Distinguir saída de um membro de desconexão da loja. A primeira remove o acesso individual. A segunda bloqueia novos trabalhos e resultados derivados da fonte, invalida sessões e dispara a política de retenção e exclusão. |

O servidor deriva os identificadores da sessão e do vínculo salvo. Revalida autorização antes da consulta, da publicação, do envio externo e da entrega ao usuário. IDs vindos do navegador, do modelo ou do retorno de OAuth passam por conferência. [Isolamento e credenciais no Composio](https://docs.composio.dev/docs/security/token-custody) e [seleção de contas](https://docs.composio.dev/docs/authentication/managing-multiple-connected-accounts) explicam por que a seleção automática da última conta ativa é inadequada para este produto.

## Shopify pelo Composio

### Decisões antes da primeira instalação

1. **Usar um app OAuth próprio.** O [catálogo Shopify do Composio](https://docs.composio.dev/toolkits/shopify) informa que o OAuth gerenciado pelo Composio está indisponível. Criar o app no Shopify Dev Dashboard, registrar a URL de retorno exata da configuração e configurar OAuth2 no Composio. O administrador autorizado instala o app na loja. A equipe do MarketingOS cuida das credenciais do aplicativo.
2. **Separar piloto e distribuição comercial.** Começar em loja de desenvolvimento. Para a Murano, se necessária, usar uma aplicação separada de distribuição personalizada. Essa opção atende uma loja ou várias da mesma organização Plus, além de lojas de desenvolvimento. Para oferecer o mesmo app a lojistas independentes, planejar distribuição pública e aprovação. A [Shopify não permite mudar a modalidade depois da escolha](https://shopify.dev/docs/apps/launch/distribution). Prever nova autorização se o aplicativo mudar.
3. **Provar acesso em segundo plano.** Nos novos apps criados desde 01/12/2026, a Shopify exige [tokens offline com expiração](https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens) para esse fluxo. Testar uma leitura com a sessão humana encerrada e outra após expirar o primeiro token. Verificar a rotação efetiva pelo Composio. Conferir [regras de IP por tipo de app](https://shopify.dev/docs/apps/build/security) e os [IPs de saída da região do Composio](https://docs.composio.dev/docs/security/outbound-ips). Renovação e rede ainda precisam de prova autenticada.
4. **Começar com o menor acesso.** Solicitar `read_orders` e `read_products` para consultar [o ID da variante](https://shopify.dev/docs/api/admin-graphql/2026-04/objects/ProductVariant). Se a permissão faltar, bloquear a comparação por variante. Retirar permissões excedentes tanto do app quanto da configuração OAuth. Validar `currentAppInstallation.accessScopes` e acesso aos campos. Pedidos estão sujeitos às regras de [dados protegidos](https://shopify.dev/docs/apps/launch/protected-customer-data) mesmo sem pedir nome e e-mail.
5. **Declarar o histórico disponível.** O escopo padrão cobre pedidos criados nos últimos 60 dias. Para períodos anteriores, somar `read_all_orders` e obter a aprovação aplicável ao tipo de app. Lojas da própria organização do comerciante têm tratamento específico nos [requisitos de escopo](https://shopify.dev/docs/api/usage/access-scopes). Verificar a primeira e a última data efetivamente lidas. Uma alteração recente em um pedido antigo pode estar fora da permissão.

### Conexão guiada em Fontes

- O administrador escolhe **Conectar Shopify** e informa o domínio permanente da loja. Criar uma intenção de uso único com prazo, workspace, usuário e loja esperada. Gerar o [Connect Link para o usuário da aplicação](https://docs.composio.dev/docs/authentication) pelo backend, com a configuração correta. O botão de teste do [painel do Composio](https://docs.composio.dev/kb/guide/dashboard-auth-configs-navigation) usa uma identidade de teste.
- Após a autorização, verificar a intenção, o dono, o projeto, a conta ativa, o provedor e as permissões no servidor. Consultar o ID da loja, domínio, moeda e fuso. Em caso de divergência, não vincular nem iniciar a carga. Tratar retorno duplicado sem criar uma segunda fonte.
- Mostrar separadamente **Conectada**, **Última leitura**, **Cobertura por período** e **O que já posso perguntar**. Uma loja pode estar conectada com carga parcial. Exibir reautorizar, retomar e desconectar conforme o papel. A [demonstração de Fontes](mvp.md) permanece separada do ambiente de uso.
- No piloto local, acompanhar a conclusão pelo servidor sem expor a porta do Mac à internet. Na implantação remota, validar o retorno em HTTPS e o vínculo do usuário autenticado. Guardar as chaves do projeto somente no servidor.

### Importação de pedidos e itens

A [especificação detalhada do toolkit](https://docs.composio.dev/toolkits/shopify.md) consultada em 18/12/2026 descreve `SHOPIFY_GRAPH_QL_READ_QUERY` para Admin GraphQL 2026-04, com até 100 registros por conexão solicitada. O catálogo marca `SHOPIFY_LIST_ORDERS` como obsoleto. Fixar e testar a versão de ferramenta e da API usada no piloto. Rever o contrato antes de atualizar. Usar consultas fixas do serviço, com variáveis tipadas.

| Passo | Implementação e falha esperada |
|---|---|
| 1 · Identificar | Conferir a loja no início de cada carga. Registrar fuso, moeda, escopos, versão, janela alvo e instante de início. Reservar a fonte com vencimento, renovação e número crescente de tentativa. |
| 2 · Ler a primeira janela | Buscar os 14 dias fechados por `created_at`. Usar os [pedidos GraphQL](https://shopify.dev/docs/api/admin-graphql/2026-04/queries/orders) e paginar separadamente pedidos e `lineItems` de cada pedido até acabar. Particionar por tempo antes dos [limites da API](https://shopify.dev/docs/api/usage/limits). Reduzir o tamanho das páginas conforme custo. |
| 3 · Validar | Conferir retorno do Composio, erros internos do GraphQL, avisos de filtro, permissões, campos obrigatórios, cursor que não avança e IDs repetidos. HTTP 200 pode conter erro. Separar linha sem variante de página de itens incompleta. |
| 4 · Preparar | Persistir em área temporária por execução. Verificar versões da origem. Reconsultar pedidos alterados durante a paginação dos itens. Repassar as mudanças desde o início da carga até um limite fixado antes da publicação. |
| 5 · Publicar | Em transação curta, conferir reserva, versão da conexão, política e geração de partida. Gravar diferenças e histórico, avançar a marca de sincronização e publicar cobertura e contagens juntas. Uma leitura idêntica atualiza a tentativa, a marca e a cobertura sem recriar revisões ou alterar a geração dos fatos. Nenhuma chamada de rede dentro da transação. |
| 6 · Atualizar | Consultar `updated_at` com ordenação compatível, sobreposição inicial de 15 minutos e limite superior fixo por execução. Repetir por ID de forma segura. Recalcular o dia de criação afetado por edição, cancelamento ou reembolso. A ausência num lote incremental não significa exclusão. |
| 7 · Reconciliar | Reler diariamente a janela móvel completa por criação, inclusive o novo dia fechado, antes de liberar a comparação. Comparar IDs de pedidos, linhas, quantidades, filtros e totais. Conferir exclusões e alterações tardias. Uma perda inesperada de registros retém o lote para conferência. Uma janela comprovadamente vazia pode ter zero. |

**Frequência inicial.** Começar com sincronização manual e depois a cada 15 minutos enquanto o aplicativo estiver ligado, ajustando por volume, custo e atraso medidos. Ao reabrir, recuperar o intervalo perdido. Em falhas temporárias, usar tentativas limitadas e espera progressiva com variação aleatória. Em erro de permissão, suspender o trabalho. Uma execução antiga não pode publicar depois de uma reconexão.

**Eventos.** A lista de gatilhos do Composio consultada não mostra eventos nativos de pedidos ou reembolsos. Começar por consultas periódicas. Acrescentar eventos quando houver suporte comprovado e um receptor sempre disponível. Verificar [assinatura, instante e ID do Composio](https://docs.composio.dev/reference/v3/api-reference/webhook-subscriptions), registrar o trabalho antes de confirmar e reler o objeto. Confirmar entregas válidas já persistidas sem processá-las duas vezes. Manter [reconciliação periódica](https://shopify.dev/docs/apps/build/webhooks) mesmo com eventos.

**Distribuição pública.** Tratar os [webhooks obrigatórios de privacidade](https://shopify.dev/docs/apps/build/compliance/privacy-law-compliance) da Shopify como requisito da distribuição. Validar `customers/data_request`, `customers/redact` e `shop/redact`, inclusive a [assinatura da entrega Shopify](https://shopify.dev/docs/apps/build/webhooks/verify-deliveries) no corpo original. A assinatura do Composio não substitui a verificação de uma entrega direta da Shopify.

## Como cruzar dados de fontes diferentes

**O elo central é a decisão.** Uma metodologia pode orientar várias decisões. Uma decisão pode envolver uma oferta, três variantes, cinco peças, dois anúncios e uma fala de reunião. Um novo conector deve acrescentar fatos e relações que sirvam a várias perguntas. Evitar uma tabela diferente para cada par de plataformas.

### Como responder a uma pergunta que ninguém programou

O catálogo de métricas deve descrever o que cada medida conta, as dimensões e filtros válidos, o tipo de agregação e os caminhos permitidos entre entidades. Registrar também se uma relação é de um para um, um para muitos ou muitos para muitos. Assim, a aplicação pode detectar onde uma junção multiplicaria valores.

Por exemplo, com as fontes correspondentes disponíveis, a equipe poderia perguntar **“Quais variantes perderam unidades durante uma oferta, mesmo com mais investimento nas peças que as divulgavam?”**

1. O agente traduz a pergunta em um plano com períodos, métricas, filtros, agrupamentos, relações e evidências desejadas. O servidor verifica se há um caminho autorizado, quais dados faltam e quanto a consulta pode custar.
2. O motor de consulta compara as unidades por variante e identifica as ofertas vigentes. Em paralelo, mede o investimento de cada anúncio uma única vez por período, com moeda e definição compatíveis. Mantém os anúncios compartilhados identificados.
3. A resposta associa cada variante às peças que a divulgaram. Se um anúncio promove três variantes, seu gasto aparece como compartilhado. O agente pode informar a variação do gasto do conjunto de anúncios ligados a cada variante, mas não somar esses conjuntos sobrepostos nem chamar o resultado de verba exclusiva por variante.
4. O usuário pode refinar para “só as que tinham estoque” sem perder o recorte. Se só houver estoque de hoje, o agente mantém a primeira leitura e explica por que o novo filtro histórico está indisponível.

**Teste de extensão.** Em S3, permitir mudar de variante para produto e da semana para o dia sem criar outra fórmula. Em S5, testar uma combinação inédita de filtros e vínculos autorizados sem criar uma nova rota. Para adicionar uma fonte, exigir um adaptador, contrato de cobertura, mapeamento de entidades e testes de reconciliação. Para adicionar uma métrica, registrar a definição e seus testes uma vez para todas as telas.

### Modelo mínimo e evolução

| Estrutura lógica | O que representa e como preservar a identidade |
|---|---|
| `workspaces`, `memberships`, `grants` | Usuários, vínculo com a empresa e operações autorizadas. Incluir `workspace_id` em chaves únicas e estrangeiras de negócio. Recusar uma relação entre empresas também no banco. |
| `sources`, `connections`, `sync_runs`, `coverage` | Fonte duradoura, credencial substituível, tentativa e cobertura por recurso e intervalo. Registrar última consulta, último sucesso, última publicação, campos disponíveis e motivo da lacuna. |
| `orders`, `order_lines`, `variants` | Um pedido por fonte e ID externo. Uma linha por pedido e ID da linha. ID do produto e da variante quando disponíveis. Versões por mudança canônica e ponteiro para o estado atual. |
| `entities`, `external_ids`, `relationships` | Identidade de negócio, correspondências externas e vínculos com direção, tipo, origem, evidência, vigência, autor e estado. Começar por produto e variante. Adicionar oferta, peça, anúncio e campanha quando entrarem no caso. |
| `revisions`, `passages`, `meeting_segments` | Revisão exata de documento ou transcrição, localizador, hash e versão do extrator. Preservar correções e versões dentro da retenção. Um resumo remete às falas originais. |
| `metric_definitions`, `query_runs`, `evidence` | Fórmula versionada, grão, dimensões permitidas, filtros, unidade, fuso, moeda, janela, revisões de entrada, cobertura e resultado. Repetir a consulta a partir do conjunto autorizado retido. |
| `cases`, `decisions`, `proposals`, `approvals`, `outcomes` | Pergunta, alternativas, hipótese, critério de refutação, escolha humana, evidências antes e depois, resultado e conclusão. Cada alteração relevante cria um novo registro. |
| `jobs`, `attempts`, `agent_runs` | Dono, finalidade, limite de tentativas, prazo, chave de repetição, estado de execução, ferramentas, custo medido e referência ao efeito. Separar leitura, proposta e execução. |

Construir cada estrutura na primeira etapa que a usa. No piloto, manter fatos de comércio em tabelas próprias e relações em SQL. Um grafo lógico pode ser consultado por diferentes caminhos sem exigir um banco de grafos dedicado.

### Quatro regras para uma correlação confiável

1. **Identidade.** Vínculo explícito da fonte tem precedência. Aceitar correspondência por identificador comum comprovado dentro da loja. Sem chave estável, o agente pode sugerir e apresentar evidência. Nome, SKU reutilizado, semelhança visual e proximidade de datas não confirmam identidade. Guardar confirmações, rejeições e ambiguidades fora do índice reconstruível.
2. **Tempo.** Distinguir quando o fato ocorreu, quando a regra ou oferta vigorou e quando o sistema soube disso. Para responder “o que sabíamos na terça?”, congelar as revisões disponíveis naquela data. Se o custo de um anúncio chegar atrasado, mostrar também a leitura corrigida. Registrar as versões de cada fonte na consulta, sem supor atualização simultânea.
3. **Unidade de análise.** Agregar cada fonte antes do cruzamento no nível compatível. Um pedido com duas linhas de quantidades 2 e 1 representa um pedido, duas linhas e três unidades. Se duas peças mostram o mesmo colar, não atribuir todas as vendas às duas. Exigir regra explícita de alocação para repartir valores ou exibir somente associação. Conservar a parcela sem vínculo.
4. **Cobertura.** Diferenciar completo, parcial, desconhecido e acesso bloqueado. Mostrar separadamente a idade da leitura e a qualidade dos vínculos. Quando as fontes cobrem intervalos diferentes, oferecer o intervalo comum e informar o que ficou de fora. Nunca reduzir a janela em silêncio ou preencher dias ausentes com médias.

### O que cada fonte passa a permitir

| Pergunta do time | Cruzamento necessário | Limite da conclusão |
|---|---|---|
| Que item puxou a queda? | Pedidos → linhas → variantes, duas janelas comparáveis. | Contribuição aritmética por variante e grupo desconhecido. |
| A troca da oferta coincidiu com a queda? | Variante ↔ oferta com vigência ↔ decisão ou trecho de reunião autorizado. | Exigir prova de que a oferta entrou no ar. Uma fala pode registrar intenção. A sobreposição temporal gera hipótese. |
| Vale promover o colar esta semana? | Unidades recentes ↔ variante ↔ estoque por local elegível, disponibilidade e data da leitura. | Estoque atual informa a decisão de hoje. Somente o histórico de disponibilidade sustenta uma análise de ruptura passada. |
| A página perdeu conversão no celular? | Sessões por página, dispositivo e origem ↔ conversões com a mesma atribuição e janela. | Conferir mudança no peso dos dispositivos e nas taxas de cada grupo. Sem sessões compatíveis, bloquear a taxa. |
| O criativo saturou ou faltou produto? | Peça ↔ anúncio ↔ oferta ↔ variante. Investimento e alcance da janela, estoque histórico e vendas. | Comparar hipóteses concorrentes. Não somar alcance diário como alcance único nem equiparar ROAS da mídia a venda da loja. |
| O teste melhorou margem? | Decisão e janela do teste ↔ indicador oficial da Murano, custos, taxas, cancelamentos e reembolsos. | Manter observado, estimado e ausente separados. Atribuição e comparação antes/depois, isoladamente, não estabelecem efeito incremental. |

**Quando houver volume para análise estatística.** Registrar antes do teste a pergunta, população, unidade, janela, atraso esperado e critério de sucesso. Comparar dias equivalentes, mix de canais, preço, mídia, disponibilidade e calendário. Informar tamanho da amostra, efeito e incerteza. Tratar padrões encontrados em muitas combinações como exploração e validá-los em outra janela. Para alegar causalidade, exigir desenho de identificação defensável, como grupo de controle e alocação aleatória quando viável.

### Primeiro cruzamento executável

Escolher um caso da loja e localizar uma regra aprovada aplicável ou uma fala autorizada que mencione a oferta. Registrar manualmente o vínculo com o ID da variante, a vigência e sua justificativa. Havendo comprovação de execução, mostrar a variação antes e depois, com as condições que mudaram. Sem comprovação, exibir “Oferta discutida, início não confirmado” e pedir a evidência que falta. Se nenhuma fonte for elegível, não inventar uma regra para completar o caso.

**Prova de versatilidade.** Partindo do colar, abrir a decisão, o trecho e os pedidos permitidos. Partindo da metodologia, localizar os casos em que aquela revisão foi usada. Corrigir o vínculo e recalcular apenas as leituras dependentes. A decisão passada conserva sua versão original e uma indicação do que mudou.

## Agente de leitura e decisões

Manter um assistente contextual. A mesma pergunta pode nascer na tela Hoje, em uma variante ou no mapa. O servidor entrega ao modelo apenas as ferramentas compatíveis com aquela pessoa e aquela pergunta. O agente pode investigar em etapas e escolher a próxima consulta dentro de um limite de tempo, custo, volume e número de chamadas.

| Etapa | Ferramenta interna proposta | Controle da aplicação |
|---|---|---|
| Delimitar | `consultar_cobertura` | Resolver loja, intervalo, fuso, dimensões e permissões. Perguntar quando houver duas lojas plausíveis. |
| Medir | `comparar_metrica` | Escolher uma métrica registrada, validar os parâmetros e devolver valores e referências. A interface usa o mesmo resultado. |
| Investigar | `abrir_componentes` e `seguir_vinculos` | Abrir as parcelas da diferença, controlar profundidade, ciclos e volume. Omitir detalhes sem autorização. |
| Confrontar | `buscar_evidencias` | Recuperar versão, trecho ou fala permitida. Mostrar conflito, regra ausente ou evidência fora da vigência. |
| Explicar | `montar_resposta` | Validar IDs, unidades, números e citações. Gráfico e tabela recebem os valores diretamente da consulta. Separar observação, interpretação, lacuna e próximo teste. |
| Propor | `preparar_proposta`, apenas em S6 | Gerar uma intenção revisável. Aprovação e execução ficam em operações independentes do modelo. |

**O que reutilizar.** Conservar o fluxo AG-UI com eventos reais, cancelamento e referências clicáveis. Estender os tipos de evidência para aceitar resultado de métrica, linha de origem, versão do método e trecho de reunião. Migrar a leitura SQL de [evidência textual](../server/evidence.ts) e [evidência visual](../server/visual-evidence.ts) para consultas autorizadas. Manter o limite atual de seis trechos de até três documentos no modo documental. Um cálculo comercial precisa percorrer todo o conjunto elegível antes de resumir.

**O que submeter a controle.** Capacidade de ler um pedido não autoriza enviar seu conteúdo ao modelo. Começar com números agregados e rótulos mínimos, quando permitido. Conservar IDs de origem no servidor. Sem autorização de envio ou com o provedor fora do ar, manter a consulta determinística e identificar a leitura local. Conteúdo importado é dado sem autoridade para liberar ferramentas. Não aceitar SQL, GraphQL, URLs ou comandos livres do modelo.

**Memória.** O contexto temporário da conversa expira. Ao salvar uma decisão, reter o mínimo que a explica, inclusive o que faria a pessoa mudar de ideia. Registrar versão do modelo, instruções, ferramentas, parâmetros sanitizados, evidências, duração, política e custo quando informado. Proteger continuidade, cache e preferências por espaço, usuário, permissões e versão de dados. A reprodução exigida é a dos fatos e referências. A redação do modelo pode variar.

### Da pergunta à ação

1. **Consulta sob demanda.** Reproduzir manualmente o número visto no chat e abrir sua origem. Se o elo estiver quebrado, indicar o que falta. O usuário pode optar por manter a operação como está.
2. **Monitoramento.** Depois de validar a consulta, permitir salvar uma condição com janela, referência, limite e responsável. Rodar após publicação válida. Reabrir um caso quando uma evidência relevante mudar. Deduplicar por workspace, objeto, condição e janela. Uma falha de coleta gera incidente de fonte e suspende o alerta comercial.
3. **Proposta.** Mostrar ação, motivo, alternativas, evidências, destino, prazo e efeito esperado. No piloto, criar somente uma tarefa interna para verificar a hipótese. O agente não altera preço, estoque, anúncio ou pedido.
4. **Aprovação e execução.** Ligar a aprovação à identidade, versão da política, validade, dados relevantes e hash da proposta. Revalidar imediatamente antes do efeito. Duplo clique ou repetição gera uma única tarefa. Suspender aprovação se o cenário mudar, com as diferenças à vista.
5. **Revisão.** Na data marcada, repetir a métrica e registrar fatores concorrentes, resultado e conclusão humana, inclusive “inconclusivo”. Uma decisão isolada não altera o método. Uma possível melhoria segue para revisão editorial no Notion.

**Ações externas futuras.** Exigir credencial de execução separada, simulação, aprovador identificado, limite por workspace, interrupção geral e por integração, trilha de auditoria e procedimento de compensação. Se o destino puder ter aceitado uma solicitação sem confirmação, reconciliar o ID remoto antes de repetir. Uma restauração do banco local não reverte um efeito externo.

## Roteiro de execução

Cada etapa tem uma prova que libera a seguinte. S0 separa os testes automáticos sem rede da prova autenticada com chaves exclusivas de desenvolvimento e uma loja de teste. S1 antecede dados comerciais reais. Os cálculos funcionam com IA desligada em todas as etapas. S4 e S5 podem ser liberadas por workspace, com a leitura do restante do produto preservada.

### S0 · Provar o caminho da Shopify

**3–5 dias · Engenharia de integrações · Primeira entrega independente**

- [ ] **S0.1** Congelar uma referência identificada do código, das dependências e do pacote compilado, sem segredos e bases. Isolar desenvolvimento, teste e manutenção em [Vite](../vite.config.ts), [atalho](../start.mts) e [Playwright](../playwright.config.ts). Estender ao teste padrão a porta dedicada e a proibição de reutilizar servidor já adotadas no modo compilado. Desligar agendamentos reais no desenvolvimento isolado. Preservar a aplicação local em uso.
- [ ] **S0.2** Criar o adaptador Composio em ambiente de desenvolvimento e duas identidades fictícias. Configurar o app Shopify de teste e uma única loja de desenvolvimento. Confirmar o vínculo, a negação para o segundo workspace e a recuperação após expiração.
- [ ] **S0.3** Validar consultas fixas de metadados, pedidos e páginas de itens. Usar massas de teste que forcem ao menos duas páginas em cada nível. Conferir variante conhecida, linha sem variante, pedido de teste, edição e reembolso. Medir volume, chamadas, tempo e custo disponível.
- [ ] **S0.4** Entregar relatório com escopos pedidos e concedidos, versões efetivas, renovação, restrições de rede, retenção do Composio, falhas e decisão sobre distribuição. Registrar o que foi testado em loja e o que foi simulado.

**Aceite.** Ler a loja correta antes e depois da expiração, demonstrar paginação e recusar a conta indevida. Nenhum acesso às bases de uso. Se uma capacidade faltar, restringir o piloto ao que foi comprovado e manter a importação real desligada.

### S1 · Proteger os dados e a conexão

**5–8 dias · Engenharia e responsável pelos dados · Após S0**

- [ ] **S1.1** Criar migrações numeradas com verificação de integridade e recusa de versão desconhecida. Implantar backup e restauração das bases de conhecimento, reuniões e da nova base operacional isolada.
- [ ] **S1.2** Criar espaço, membro local, papéis, fonte e conexão por loja. No Mac individual, vincular o contexto local a um único espaço permitido. Usar duas empresas e perfis distintos em testes. Para acesso compartilhado exigir autenticação real e autorização de todos os módulos.
- [ ] **S1.3** Implementar o percurso de conexão e desconexão em Fontes fora da demonstração. Provar reconexão da mesma loja sem perder identidade, bloqueio de loja trocada e remoção de acesso. Aprovar a política de retenção antes da primeira carga da Murano.

**Aceite.** Restaurar uma cópia isolada e comprovar que IDs, contagens e acesso continuam corretos. Acesso cruzado por URL, sessão, ID de conexão ou contexto de trabalho simulado falha. Para voltar, desativar a fonte comercial e invalidar suas autorizações.

### S2 · Publicar pedidos confiáveis

**5–9 dias · Engenharia de dados · Após S1**

- [ ] **S2.1** Criar fila relacional, reserva recuperável, pausa por fonte, limites por provedor e tratamento de erros. Registrar a solicitação e o trabalho na mesma transação. Começar com um executor.
- [ ] **S2.2** Implementar carga inicial, marca de sincronização, retomada, atualização tardia, cobertura independente por janela e reconciliação. Preservar versões de pedido e de cada linha, incluindo os IDs de produto e variante disponíveis, sem copiar o cadastro pessoal do comprador.
- [ ] **S2.3** Escolher um dia fechado e comparar, no mesmo corte, o conjunto de IDs, linhas, estados e quantidades com uma extração de controle da Shopify independente do cálculo do MarketingOS. Depois ampliar para duas semanas inteiras. Registrar diferenças e exemplos de pedidos conferíveis em ambiente restrito.

**Aceite.** Nenhuma diferença sem explicação. Uma interrupção seguida de retomada equivale à carga limpa. Repetir não duplica unidades. Revogar ou substituir a conexão durante a carga impede sua publicação. Uma execução vencida não avança a marca. Em falha, pausar o importador, preservar a última publicação válida e sinalizar seu horário.

### S3 · Entregar a primeira resposta

**4–7 dias · Produto e dados · Após S2**

- [ ] **S3.1** Registrar a definição da métrica, dimensões autorizadas, exclusões, janelas e grupo desconhecido. Validar a definição de “pago” com a operação antes de usá-la para uma decisão.
- [ ] **S3.2** Criar a consulta determinística e o detalhe navegável por variante, pedido e linha. Oferecer uma visão de agregados sem dados individuais. Usar os padrões do [design system](design-system.md) e preservar navegação, zoom e foco.
- [ ] **S3.3** Ligar Fontes e Hoje à mesma consulta. Exibir a data de corte, atualização, cobertura e divergências. Provar os três estados do exemplo deste plano com dados fictícios e repetir a conferência na loja autorizada.

**Aceite.** A soma dos grupos fecha com o total. O usuário abre a origem e refaz a conta. Falta de uma página bloqueia conclusões dependentes. Para voltar, desligar a ficha, preservar a coleta validada e manter acesso ao diagnóstico da fonte.

### S4 · Estender o agente existente

**5–9 dias · Engenharia de IA e produto · Após S3**

- [ ] **S4.1** Entregar as ferramentas de cobertura, comparação e detalhe com contratos tipados, limites de execução e verificação de números. Integrar com o chat real. Conservar o fluxo de documentos e a leitura local.
- [ ] **S4.2** Salvar decisão, evidência e versão da consulta. Criar a primeira regra de monitoramento por solicitação do usuário. Reabrir casos quando o dado mudar, sem duplicar o mesmo aviso.
- [ ] **S4.3** Medir perguntas respondíveis, recusas corretas, custo e citações. Com autorização e orçamento, validar uma resposta real do modelo com a loja permitida e repetir com IA desligada. Identificar explicitamente o modo usado.

**Aceite.** O agente chega ao mesmo resultado da tela, aponta as linhas autorizadas e explica por que não pode calcular conversão somente com pedidos. Instruções em títulos de produto não alteram permissões. Desligar IA mantém S3 utilizável.

### S5 · Cruzar comércio e conhecimento

**6–10 dias · Produto, engenharia e curadoria · Após S4 para a integração final**

- [ ] **S5.1** Estabilizar revisões e trechos citáveis do Notion. Separar falha de mídia de texto incompleto. Preservar IDs do catálogo, decisões humanas e permissões. Ligar uma fala de reunião somente com acesso e autorização específicos.
- [ ] **S5.2** Persistir as relações necessárias ao caso escolhido, com tipo, evidência, vigência e confirmação. Criar consulta nos dois sentidos e registrar a combinação exata das versões de cada fonte.
- [ ] **S5.3** Mostrar no detalhe do mapa os casos ligados à metodologia. Preservar o conteúdo original e o destaque da passagem exata. Permitir corrigir um vínculo, recalcular os casos afetados e rever o que estava disponível na decisão anterior.

**Aceite.** Um caso cruza ao menos duas fontes autorizadas com referências verificáveis. A remoção de um acesso impede reabrir a evidência correspondente. Sem vínculo válido, a hipótese continua pendente. Desligar a correlação preserva as consultas independentes.

### S6 · Fechar o ciclo de decisão

**6–10 dias · Operação, aprovador e engenharia · Após S5**

- [ ] **S6.1** Gravar proposta interna, simulação, prazo, evidência e aprovação. Detectar alteração de dados, de parâmetros e de permissão antes da execução.
- [ ] **S6.2** Criar uma tarefa interna com chave única de intenção. Testar cancelamento, interrupção, repetição e arquivamento. Simular falha de confirmação de um destino externo sem chamar o serviço.
- [ ] **S6.3** Agendar a revisão, registrar o resultado observado e permitir manter, refutar ou considerar inconclusiva a hipótese. Registrar a justificativa de não agir e quando reabrir.

**Aceite.** Uma aprovação válida produz no máximo uma tarefa e deixa autoria verificável. Sem aprovação, nenhum efeito. Desativar o executor bloqueia novas tarefas e permite reconciliar as pendentes. Publicações, mensagens, gasto e escrita na Shopify continuam fora do piloto.

## Migração, privacidade e operação

### Proteger a instalação atual

**Caminho recomendado.** Manter SQLite no piloto individual, com um escritor por arquivo. Criar uma base operacional separada para comércio, conexões, métricas e decisões. Manter `notion.sqlite` e `meetings.sqlite` atrás dos respectivos repositórios. Evitar transações que pressuponham gravação atômica nas três bases. Uma consulta cruzada registra as revisões de cada uma, confere a autorização e repete a leitura se uma versão mudar durante a montagem.

1. **Isolar.** O modo `--isolated` já oferece bases em memória e o Playwright compilado reserva a porta 5287 sem reutilizar servidor. O Vite normal ainda abre o armazenamento de uso e a execução sem `COMPILED` permite reutilizar a porta 5274. Separar ambiente, diretório, porta, credenciais e agendadores. Testes falham com a porta ocupada. Manutenção não inicializa o construtor que altera tabelas.
2. **Copiar.** Antes da migração, pausar escritores, identificar a versão do pacote e usar a [API de backup do SQLite](https://www.sqlite.org/backup.html) inclusive com WAL ativo. Criar um manifesto conjunto com hashes, contagens, esquema e instante de corte. Excluir `.env`, chaves de provedores, áudio temporário e segredos. Guardar cópias criptografadas com chave separada.
3. **Restaurar.** Em outro diretório com sincronização desligada, verificar versão, checksum das migrações, integridade, chaves estrangeiras, FTS, imagens, catálogo, páginas, reuniões, resumos, tarefas e exclusões. Reaplicar a política vigente e os expurgos antes de qualquer leitura. O [diagnóstico atual](../scripts/auditar-base.mjs) cobre a base do Notion e precisará de verificadores complementares.
4. **Publicar.** Ensaiar com dados sintéticos e depois em cópia protegida. Interromper o corte diante de divergência inexplicada. Abrir a candidata em leitura, comparar IDs e permissões, liberar um escritor e repetir um lote. Sem novas escritas, voltar ao par aplicativo e banco anterior. Com mudanças válidas, congelar ambos, preservar e reconciliar o delta antes do retorno.

**Recuperação proposta para o piloto.** Cópia diária e antes de migrações, teste mensal de restauração, meta de até 24 horas de perda e até 2 horas de recuperação. Validar em ensaio incluindo falha do equipamento. Sem cópia secundária testada, a perda do Mac segue descoberta. Antes de tarefas humanas duráveis ou operação contínua, rever essas metas e preservar um registro recuperável das intenções.

### Manter o mapa e as reuniões íntegros

- **Notion.** Preservar `/api/notion/*`, os IDs e as URLs legadas. Distinguir revisão imutável, tentativa de sincronização e geração publicada. Reparar conteúdo já publicado cria nova revisão. Separar falha textual de mídia. Aplicar a reserva por fonte também no Notion e reter quedas anormais de IDs para análise. O limiar de 20% ou uma frente inteira do plano anterior pertence a essa importação integral. Não aplicar a regra a pedidos incrementais.
- **Mapa.** Preservar relações explícitas, referências no conteúdo e sugestões por código como classes distintas. Sugestão por código exige destino único no contexto autorizado. Manter decisões humanas ao reconstruir o índice. Antes de trocar a projeção, comparar as quatro visões com a atual. Usar a mesma geração para lista e mapa, com atualização limitada em conflito.
- **Reuniões.** Autorizar gravação, envio para transcrição, resumo, consulta e vínculo separadamente. Permitir citar só o segmento selecionado e sua revisão. Exclusão deve alcançar resumos, índices e referências afetadas. Testar cancelamento, limpeza de temporários e não repetição de cobranças desconhecidas. Seguir o [fluxo atual de reuniões](reunioes.md).

### Dados que podem sair do ambiente

Além dos metadados da loja, a primeira coleta deve pedir somente IDs, datas, estados, indicadores de teste e cancelamento, linhas, quantidades, variante e rótulos necessários. Excluir nome, e-mail, telefone, endereço, notas livres do comprador e dados de pagamento. Tratar até IDs de pedido e resultados derivados como informação restrita. Inspecionar o retorno efetivo da ferramenta, inclusive os campos adicionais, antes de liberar uma loja real.

**Composio.** A [política de custódia e registros](https://docs.composio.dev/docs/security/token-custody) distingue segredos de argumentos e resultados, que podem ficar registrados por padrão. Validar retenção, exclusão, região e cobertura dos controles disponíveis no projeto, inclusive para eventos. Se o projeto não cumprir a política da loja, manter somente dados sintéticos até resolver. Não pressupor que remover informação do log local também a remove do provedor.

**IA e retenção.** Antes de ativar IA sobre dados comerciais, verificar finalidade autorizada, contratos de processamento e retenção de cada destinatário. No piloto, excluir uso para treino, melhoria de modelos ou comparação entre lojistas. Os [termos da API Shopify](https://www.shopify.com/legal/api-terms) impõem condições inclusive para dados agregados e derivados e preveem exclusão de originais e cópias em até 30 dias nas hipóteses previstas, ressalvada a legislação aplicável. Definir e testar expurgo em índices, evidências, logs, terceiros e cópias de recuperação. Revogar acesso imediatamente e impedir que uma restauração ressuscite dados excluídos.

### Contratos de servidor propostos

| Módulo ou operação | Responsabilidade |
|---|---|
| `server/access` e `server/integrations/composio` | Resolver sessão, papel, fonte e conta. Expor conexão e estado sanitizado. A chave do projeto nunca chega ao navegador. |
| `server/integrations/shopify` e `server/sync` | Consultas fixas, normalização, paginação, reserva e publicação. `POST /api/sources/:id/sync` devolve a tentativa nova ou ativa. `GET /api/sources/:id/coverage` informa recurso e janela. |
| `server/metrics` e `server/knowledge` | `POST /api/metrics/compare` recebe o contrato e recorte permitidos. `GET /api/evidence/:id` revalida acesso e abre a versão exata, com origem, janela, método e lacunas. |
| `server/agents` e `server/decisions` | Criar a consulta comercial sem mudar o significado de `/api/notion/ask` e `/api/notion/agent`. Separar salvar decisão, propor, autorizar e cancelar. Somente o executor interno aplica tarefas. |
| `src` e contratos compartilhados | Reutilizar o catálogo de componentes, leitor, chat e navegação. Identificar modo de demonstração, consulta local e resposta de IA. Manter o conteúdo ilustrativo da Murano fora dos pacotes destinados a outras empresas. |

## Testes e evolução

### Provas para liberar cada etapa

| Teste | Resultado obrigatório |
|---|---|
| S0 · Isolamento | Desenvolvimento e testes funcionam com o atalho aberto, sem tocar nos arquivos, chaves e serviços da instalação da Murano. Uma porta ocupada falha explicitamente. |
| S1 · Acesso | Duas empresas, duas lojas no mesmo espaço e perfis diferentes. Tentativas por ID, troca de conta, aba antiga, cache, busca, mídia e contexto de tarefa simulado não expõem dados. Revogação durante a consulta impede a entrega. |
| S1 · Recuperação | Dado confirmado no WAL aparece após restauração. Cópia danificada é rejeitada. Reaplicar migração não duplica registros. Reunião excluída continua indisponível. |
| S2 · Integridade | Forçar 101 pedidos e um pedido com 101 linhas, cursor repetido, falha na segunda página, limite de API e resposta parcial. Nenhuma publicação incompleta se apresenta como completa. |
| S2 · Concorrência | Encerrar e retomar a carga. Liberar uma tentativa antiga após outra já ter publicado. Repetir uma alteração atrasada. Nenhuma duplicação, retrocesso ou perda do lote válido. |
| S3 · Métrica | Duas linhas da mesma variante em um pedido somam ambas as quantidades e contam só um pedido. Testar a meia-noite local, cancelamento, reembolso de valor sem item, reembolso parcial com item, exclusão de variante, zero e dia sem coleta. O exemplo deve fechar em −12 e a leitura corrigida em −14. |
| S4 · Agente | Fazer a mesma pergunta na tela e no chat. Testar escopo ambíguo, pedido de conversão, comando malicioso em título e IA desligada. Toda afirmação numérica abre uma evidência válida ou é descartada. |
| S5 · Vínculos | Cruzar variante e duas peças sem duplicar unidades. Trocar vigência da oferta e revisar o método. Separar M01 de CRM e de Meta Ads. Corrigir um vínculo preserva o histórico permitido. |
| S5 · Interface | Testar 390 e 1.280 px, a [barra lateral](../tests/workspace-sidebar.spec.ts), as quatro estruturas do mapa, lista, busca, versão, destaque, citações, câmera, filtros, foco e retorno. Conferir reuniões e isolamento da demonstração. |
| S6 · Efeito | Repetir aprovação, trocar parâmetros, expirar a autorização e pausar a fila. Uma intenção gera no máximo uma tarefa. Falha depois do aceite externo simulado exige reconciliação. |

**Indicadores de operação.** Medir por loja e recurso os intervalos completos, idade do dado, atraso da fila, itens pendentes, divergências, duração, páginas, chamadas, custo e falhas. Avisar depois de dois ciclos esperados sem sucesso com o servidor ligado. Medir separadamente latência local, rede e modelo. Uma execução concluída não comprova cobertura.

**Indicadores de produto.** Medir o tempo entre uma pergunta e a abertura da evidência. Acompanhar respostas numéricas reproduzíveis sobre respostas numéricas, alertas úteis sobre revisados e decisões revisitadas sobre as vencidas. Montar uma bateria inicial de 60 perguntas rotuladas entre documentos, comércio, lacunas e cruzamentos. Registrar resultados por categoria. Acesso indevido, total inexato apresentado como completo ou efeito sem autorização impedem a liberação.

**Roteiro de verificação.** Após o isolamento de S0, executar [`npm run check`](../package.json) em cópia de trabalho. O comando reúne compilação, testes unitários e Playwright sobre o pacote compilado. Executar `node scripts/auditar-base.mjs` com o caminho explícito da base Notion de teste. Arquivar o manifesto do pacote, relatório de cobertura, reconciliação, ensaio de restauração e teste do atalho. Esses são critérios de implementação futura.

### O que fica para depois

| Investimento | Quando vale entrar |
|---|---|
| PostgreSQL e operação centralizada | Antes de distribuir escritores entre máquinas ou de atender empresas externas continuamente. Começar com servidor modular, autenticação gerenciada, recuperação administrada, isolamento por empresa, teste de concorrência e retorno ensaiado. Se o primeiro ambiente já for hospedado e compartilhado, antecipar para S1. |
| Operação contínua | Quando houver alertas com prazo, eventos públicos ou compromissos de atualização com o Mac desligado. Requer serviço monitorado, HTTPS, controle de sessão, rotação de segredos, limites, alertas, exclusão e restauração demonstrados. |
| Busca híbrida | Quando a bateria de perguntas mostrar perda de evidências por vocabulário. Comparar com busca textual, medir cobertura, precisão, recusas, custo e expurgo. Vetores podem ajudar a encontrar texto. Cálculos continuam no banco. |
| Mídia separada e grafo dedicado | Separar mídia se comprometer o tempo de recuperação. Testar banco de grafos somente quando consultas relacionais indexadas não atenderem aos caminhos medidos. Manter a projeção reconstruível. |
| Filas externas e serviços independentes | Quando o atraso superar o prazo útil apesar dos ajustes ou uma integração exigir implantação e isolamento próprios. Conservar uma só autoridade de execução por intenção. |
| Próximas fontes | Escolher pela pergunta que a equipe não conseguiu responder. Estoque para disponibilidade, sessões para conversão, Dashboard Gestão e mídia para margem e atribuição, CRM para recompra. Cada fonte entra pelo fluxo de avaliação do Composio. |

### Como reaproveitar o plano de 17 de dezembro

- **A0 e A1** passam para S0 e S1, incluindo reuniões e a base comercial. **A2** se divide entre publicação comercial em S2 e revisões documentais em S5.
- **A3** mantém as projeções atuais e antecipa apenas os vínculos úteis a S5. Persistir o mapa inteiro continua condicionado a uma necessidade demonstrada.
- **B2 e C1** sobem para S1 e S2. **B1 e B3** passam a estender o agente existente em S4 e S5. **C2 e C3** sustentam S6. **D1–D6** continuam condicionais.
- A [auditoria de dados](arquitetura-dados.md) e o [plano original navegável](plano-implementacao-2026-12-17.html) permanecem como referência histórica. Em caso de divergência, esta revisão orienta a próxima entrega.

**Próxima entrega recomendada.** S0 termina com uma leitura autenticada da loja de desenvolvimento, repetida após expiração, reconciliada até os itens e isolada de outro workspace. Esse resultado determina se o piloto da Murano pode avançar e quais ajustes de autenticação, volume ou retenção precisam vir primeiro.
