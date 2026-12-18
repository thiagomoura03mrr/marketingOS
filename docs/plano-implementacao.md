# Plano de implementação do MarketingOS

**E4COMMERCE · Versão 3 · 18 de dezembro de 2026**  
Plano mestre de produto e engenharia

## Direção do produto

A E4COMMERCE quer ampliar a capacidade da equipe de marketing para atender grandes operações de e-commerce. O primeiro investimento deve permitir que as pessoas consigam encontrar o critério de uma decisão, conferir os números usados e entender quando esse critério deixa de valer.

**Decisão imediata.** Concluir sete estudos técnicos antes de iniciar qualquer desenvolvimento novo. A entrevista definiu a direção. As páginas seguintes registram o diagnóstico documental, as propostas e as provas ainda necessárias. A primeira implantação será privada no Railway, com teto operacional de R$ 3.000 por mês e sem data imposta.

### Caminho até o uso pela equipe

| Fase | Resultado verificável | Dias de engenharia |
|---|---|---:|
| P0 | Sete estudos concluídos e decisões registradas | 18–30 |
| P1 | Base de conhecimento recuperável no Railway | 14–22 |
| P2 | Integrações centralizadas e Notion conferido | 10–17 |
| P3 | Shopify com meta de 12 meses conciliados | 15–25 |
| P4 | Meta Ads com gasto e atribuição conferidos | 9–16 |
| P5 | Google Ads com investimento por conta | 9–16 |
| P6 | Cinco indicadores do mês com origem verificável | 7–12 |
| P7 | Agente experimental capaz de investigar livremente | 15–25 |
| P8 | Auditoria de capacidade e acesso da equipe | 5–9 |
| Total | Faixa preliminar para um profissional dedicado | 102–172 |

**Como ler o esforço.** São dias de trabalho sequencial, com testes, documentação e auditorias. A faixa exclui esperas por autorização, tempo da equipe para escrever metodologias e eventuais trocas de fornecedores. Reestimar ao concluir P0 e ao medir a carga da Shopify. O total orienta capacidade, sem fixar uma data de entrega.

**Como usar o plano.** Começar pelos estudos e pela matriz de riscos. A referência para cada entrega é a prova de aceite do módulo. Decisões expressas na entrevista têm precedência sobre as opções técnicas propostas.

## O que a entrevista mudou

A V2 começava com uma pergunta sobre variantes vendidas em duas semanas e terminava com uma tarefa aprovada. Esse percurso podia funcionar mesmo que a equipe ainda não conseguisse consultar uma metodologia inteira ou confiar no faturamento mensal. A V3 muda a ordem e os critérios de sucesso.

| Tema | Proposta da V2 | Direção da V3 |
|---|---|---|
| Ponto de partida | Provar a conexão da loja | Estudar as sete frentes e organizar o conhecimento |
| Referência gerencial | Dashboard de Gestão da Murano | Infraestrutura própria. Nenhum dado, cálculo ou serviço daquele sistema |
| Operação | Piloto individual no Mac | Railway com acesso privado e isolamento desde o início |
| Integrações | Composio nas novas fontes | Todas via Composio, inclusive a migração do Notion |
| Primeiro valor | Comparar variantes por 14 dias | Conferir dados e cinco indicadores do mês sem depender do agente |
| Agente | Leitura guiada e ação interna | Investigação experimental livre. Execução fica para outra etapa |
| Equipe | Uso durante a construção | Entrada após demonstrar capacidade analítica suficiente |

### O que continua útil

Preservar restauração testada, versões reproduzíveis, identificação da conta, retomada de cargas e reconciliação por item. A comparação de variantes continua como teste de regressão. A proposta de 34 a 58 dias da V2 cobria outro escopo e foi substituída.

### Limites de produto

A prioridade é operar negócios próprios e prestar serviços a clientes. Permanecem para depois o onboarding completo, a comercialização como SaaS, a edição livre de dashboards, a automação de campanhas e as rotinas contínuas. A criação de peças publicitárias está fora da proposta.

Referências internas · [Plano original](plano-implementacao-2026-12-17.md) · [Revisão 2](plano-implementacao-v2.md) · [Estudo da Decade](decade-marketingos.md)

## Estado atual e verificações

Em 18 de dezembro de 2026, a inspeção local encontrou uma aplicação React com servidor Node, armazenamento SQLite e integrações externas já usadas para conhecimento e reuniões. O diagnóstico combina leitura do código e contagens locais. Nenhuma conta comercial foi conectada para este parecer.

| Componente | Evidência observada | Consequência |
|---|---|---|
| Acervo | 25 páginas, 14 ativas e 31 versões. A auditoria estrutural retornou zero inconsistências nos testes executados. | Verificar fidelidade ao Notion e restauração separadamente. |
| Conhecimento | Das 7 metodologias aprovadas, 6 tinham trechos recuperáveis. M01 Públicos de CRM tinha corpo vazio na cópia. | Informar a lacuna ao time sem fabricar uma resposta. |
| Chat | Há consulta textual, vínculos explícitos, citações e agente visual com OpenRouter. | Preservar a referência ao trecho e distinguir busca local de resposta gerada. |
| Reuniões | Banco separado, transcrição com ElevenLabs e resumo por IA. | Tratar cópias, acesso e consentimento também para as falas. |
| Interface | O menu oficial usa o componente de indicadores sem valores. O #mvp simula o cenário de mídia. | Reutilizar a estrutura visual e excluir números e respostas fictícias do produto. |
| Servidor | O processo escuta em 127.0.0.1 e confere origem e cabeçalhos locais. | Preparar sessão autenticada, HTTPS e isolamento antes da exposição remota. |

O código examinado usa credencial de Notion e referência fixa de base. Não foram encontrados conectores operacionais de comércio e mídia via Composio. Dados íntegros no SQLite ainda podem estar incompletos para uma pergunta.

**Pontos de migração.** A sincronização publica um lote integral e o armazenamento permite atualizar uma versão existente. Separar reparos de revisões e impedir que dois processos sobrescrevam o mesmo estado. Testes e desenvolvimento precisam de bases próprias antes de ligar um segundo publicador.

Evidências locais · [Auditoria](../scripts/auditar-base.mjs) · [Armazenamento](../server/storage.ts) · [Busca](../server/evidence.ts) · [Servidor](../start.mts) · [API](../server/api.ts) · [Reuniões](reunioes.md) · [MVP](mvp.md)

## A primeira experiência de uso

A tela inicial abre o agente com o menu lateral expandido no desktop. A referência é o assistente do #mvp inspirado na Decade. No celular, preservar o acesso ao menu sem cobrir a conversa. O usuário vê somente os indicadores necessários à decisão do mês.

### O que aparece no menu

| Momento | Informação disponível | Tratamento proposto |
|---|---|---|
| Sem loja | Nenhum total comercial | Um atalho discreto para conectar a Shopify |
| Shopify conferida | Faturamento e ticket médio | Mostrar o mês acumulado no fuso da operação |
| Mídia incompleta | Investimento das fontes disponíveis | Identificar a cobertura parcial e suspender razões globais |
| Mídia conferida | Faturamento, ROAS, ticket médio, CPA e investimento em mídia | Usar o mesmo corte de dados nos cinco valores |
| Fonte atrasada | Último corte íntegro, se houver | Mostrar o horário e o atraso. Usar traço se não houver dado confiável |

Em P3 a validação começa na página da integração. A composição definitiva da barra lateral entra em P6. A sequência acima descreve também o que acontece quando uma operação perde acesso a uma das fontes.

### Apenas um nível de detalhe

Em **Integrações**, cada fonte exibe conta, estado, última leitura útil e cobertura. Dentro da Shopify, mostrar os valores conciliados, o período, a origem e uma ação para resolver falhas. Manter cursores, filas e registros técnicos em uma área de diagnóstico restrita.

O menu contextual **Detalhar métrica** abre fórmula, significado, fonte, corte, limitações, dependências e versão. A biblioteca é interna. Futuramente, a E4COMMERCE define em Configurações o conjunto padrão por função. Alterar o que aparece na tela nunca concede autorização adicional.

**Teste de simplicidade.** Ao abrir a plataforma, o responsável deve identificar o mês, localizar o faturamento e conferir sua origem sem montar uma consulta. A mesma tela deve continuar útil com uma integração indisponível.

Referências internas · [Barra oficial](../src/WorkspaceFrame.tsx) · [Indicadores](../src/design-system/Frame.tsx) · [Demonstração](../src/demo/Demo.tsx) · [Sistema visual](design-system.md)

## Os sete estudos antes da construção

**P0 é uma condição de início.** Os sete pareceres precisam estar concluídos antes de abrir P1. Até lá, trabalhar com documentação, medições de leitura, amostras autorizadas e demonstrações isoladas em ferramentas existentes. Não alterar a aplicação, publicar serviços ou contratar planos durante a pesquisa.

| Estudo | Decisão que precisa ser sustentada | Dias |
|---|---|---:|
| E1 Dados | Armazenamento, isolamento, volume, migração e restauração no Railway | 3–5 |
| E2 Conhecimento | Como preservar significado, versão e exceções ao localizar um trecho | 3–5 |
| E3 Composio | Autorização, custo e suporte efetivo em todas as integrações | 2–4 |
| E4 Shopify | Histórico, renovação, campos e conferência do faturamento | 3–5 |
| E5 Semântica | Especificação das cinco métricas e atribuição por canal | 2–3 |
| E6 Contexto | Qual informação recuperar, quando expandir e quando parar | 2–4 |
| E7 Agentes | Liberdade de investigação, ferramentas, avaliação e rastreio | 3–4 |

### Critério de conclusão de cada estudo

Registrar a pergunta, alternativas, evidências datadas, amostra utilizada, custo, riscos, escolha recomendada e o resultado que justificaria rever a escolha. Separar o que a documentação descreve, o que foi observado em conta autorizada e o que só poderá ser medido depois da implantação.

**Como lidar com uma prova indisponível.** Uma hipótese necessária para a viabilidade, como a renovação do acesso à loja, mantém a decisão correspondente em aberto. Continuar os outros estudos e registrar o impedimento. Um teste de implementação futuro pode ficar no módulo quando não altera a decisão estrutural.

As sete frentes podem avançar em paralelo. E4 alimenta E5, E2 e E5 alimentam E6, e E6 orienta E7. A revisão conjunta encerra P0 quando as escolhas forem compatíveis com o teto e os limites de acesso.

**Situação atual.** A análise documental já orienta as sete frentes. Renovação, permissões reais, comportamento sob carga e paridade após migração continuam sem prova operacional. Nenhum estudo é tratado como encerrado nesta edição.

## Arquitetura de dados no Railway

**E1 · Proposta a validar.** Manter React e Node em uma aplicação modular, separar o processo que recebe consultas do processo que executa sincronizações e usar PostgreSQL como base compartilhada. A alternativa é manter um único escritor SQLite no Railway. Comparar contenção, custo de recuperação, crescimento de mídia e facilidade de isolar empresas.

### Responsabilidades e contratos

| Camada | Unidade persistida | Garantia exigida |
|---|---|---|
| Identidade | Empresa, membro, função e autorização por fonte | Toda consulta e tarefa carrega o escopo validado pelo servidor |
| Ingestão | Execução, janela, tentativa, cursor e versão da conexão | Repetir uma carga produz o mesmo resultado |
| Histórico | Evento da origem e revisão observada | Separar a data do fato da data em que o sistema o conheceu |
| Conhecimento | Documento, revisão, adoção e trecho | Reabrir a passagem utilizada em uma decisão |
| Análise | Medida, definição, filtros e cobertura | A mesma consulta atende menu, detalhe e agente |
| Investigação | Plano, consultas, evidências e conclusão | Outra pessoa consegue reproduzir números e contestar hipóteses |

### Como provar a escolha

Estimar o volume de um ano por fonte com uma amostra de dias normais e de pico. Separar fatos, revisões, índices, anexos e cópias. Comparar custo e tempo de consulta de uma loja com o dobro da carga estimada. Documentar a alternativa se um processo ficar indisponível.

Colocar banco e executor na rede privada. Expor só o serviço web autenticado. No PostgreSQL, testar políticas por linha com usuário de aplicação sem privilégios de proprietário. Simular dois workspaces e verificar também exportação, busca, índices derivados, anexos e resultados em cache. Um segundo cliente real pode esperar.

**Consulta híbrida.** Persistir fatos frequentes, histórico e revisões. Usar leitura sob demanda via Composio para aprofundamentos autorizados ou verificação de divergências. Registrar corte e origem de cada consulta adicional. Um dado mais recente não pode substituir silenciosamente o corte da decisão.

Fontes · [PostgreSQL no Railway](https://docs.railway.com/databases/postgresql) · [Rede privada](https://docs.railway.com/networking/private-networking) · [Políticas de acesso por linha](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)

## Conhecimento compartilhado e local

**E2 · Princípio de organização.** O Notion continua como lugar de escrita. Para preservar a linguagem do especialista, guardar o original e derivar representações de consulta reconstruíveis. O Semantic Zoom permanece voltado às metodologias, organizado por área e frente.

| Acervo | Conteúdo | Regra de uso |
|---|---|---|
| E4COMMERCE | Metodologias, conceitos, fundamentos, métricas, estruturas de indicadores, rotinas, planejamento e skills | Cada empresa escolhe quando adotar uma revisão. Inicialmente só os responsáveis da E4COMMERCE criam skills. |
| Empresa | Narrativa, sazonalidade, ofertas, restrições, riscos, experimentos, decisões e contexto local | Leitura restrita ao workspace. A reunião pode sugerir conhecimento apenas para a empresa. |
| Evidências | Trechos, números, resultados, períodos e vínculos com as fontes | Indicar se a relação foi declarada pelo autor, observada nos dados ou proposta pela IA. |

### Revisão sem perda de significado

Conservar ID da fonte, revisão imutável, autoria disponível, seção, conteúdo e instante de captura. Registrar em separado a revisão adotada, a data de vigência e a data em que a escolha ficou conhecida. O código M01 sozinho é insuficiente para identificar uma página.

Quando o observado divergir do declarado, apresentar trecho atual, evidência, impacto e sugestão pronta para revisão humana. Uma lacuna gera aviso dispensável. Dispensar o aviso não transforma ausência em informação. Uma proposta de atualização geral exige análise independente da E4COMMERCE.

**Pendência editorial.** Decidir com o time o que vigora durante uma revisão em rascunho. Comparar manter a última versão adotada com aviso e suspender só a regra contestada. Até a decisão, não promover rascunhos nem presumir que uma versão foi adotada.

Um caso que contrarie a metodologia pode justificar uma exceção fundamentada e uma sugestão de revisão. Conservar a recomendação anterior, a justificativa da mudança e o desfecho. Aprendizagem de um cliente jamais entra automaticamente no acervo de outro.

Material de trabalho · [Guia de autoria v0.1](E4COMMERCE-guia-metodologias.html) · [Prompt portátil](E4COMMERCE-prompt-metodologias.txt)

## Como testar a recuperação do conhecimento

O risco mais importante é encontrar uma regra correta e omitir a condição que a torna inaplicável. Um texto que recomenda escalar uma campanha pode ter, em outra seção, uma exceção para estoque baixo. Recuperar apenas a recomendação produziria uma resposta perigosa para o negócio.

### Comparação proposta em E2

| Estratégia | O que comparar |
|---|---|
| A · Busca atual | Seleção por termos e vínculos. Registrar documentos, seções e versões realmente encontrados. |
| B · Seções hierárquicas | Dividir por sentido e subtítulo. Manter a regra com suas exceções, cabeçalhos de tabela e vínculo com o documento integral. |
| C · Busca híbrida | Combinar busca textual e vetores, reordenar os resultados e expandir para a seção de origem ou documento relacionado. |

A busca atual descarta blocos com mais de 1.000 caracteres após limpeza e limita a seleção a seis trechos de até três documentos. Na amostra local desta revisão, havia 31 trechos elegíveis e nenhum descarte por esse limite. Incluir casos artificiais longos para testar o risco futuro.

**Identidade da passagem.** Associar trecho a documento, revisão, caminho de seções e posição no original. Registrar a versão do método de divisão e do modelo de indexação. Trocar o índice não deve quebrar uma citação antiga nem apagar as palavras usadas pelo autor.

**Teste de escolha.** Congelar perguntas, respostas esperadas e evidências antes da comparação. Medir regra e exceção recuperadas juntas, revisão correta, falsos vínculos, custo e tempo. Eliminar qualquer alternativa que misture empresas. Preferir a mais simples que preserve o significado. Só adotar busca vetorial se a melhora se repetir nos casos reservados.

### Autoria com o time

Testar o prompt com uma regra quantitativa, uma decisão baseada em experiência e uma revisão de texto existente. Usar como guia objetivo, fundamentação, aplicabilidade, contraindicações, variáveis, métricas, critérios, exceções, dependências, exemplos reais, evidências, limitações e validação. Aceitar escrita livre e lacunas explícitas.

Fontes · [Recuperação atual](../server/evidence.ts) · [Experimentos de recuperação contextual da Anthropic](https://www.anthropic.com/research/contextual-retrieval)

## Todas as integrações pelo Composio

**E3 · Decisão de produto.** O Composio será o caminho obrigatório para as integrações. A camada de aplicação controla autorização, histórico e cálculo. Para uma operação ausente do catálogo, avaliar o Proxy Execute do próprio Composio, com rotas, parâmetros e métodos permitidos no servidor. Uma incompatibilidade permanece visível até ser resolvida.

### Conta certa em cada consulta

Adotar um projeto por ambiente e uma identidade estável por fonte corporativa. Um workspace pode conectar várias lojas e várias contas de anúncios. Manter separados o usuário humano, a identidade da integração e o proprietário externo da conta.

| Momento | Prova exigida |
|---|---|
| Autorizar | Intenção com prazo e uso único. Conferir sessão, provedor, conta, escopos, moeda e fuso antes de vincular. |
| Consultar | Fixar projeto, identidade e ID da conexão. Trocar a conta mais recente não pode alterar a fonte de uma consulta anterior. |
| Revogar | Suspender novas leituras, invalidar tarefas e resultados vinculados e aplicar a política de retenção aprovada. |
| Reconectar | Verificar proprietário e identidade externa. Uma tarefa antiga perde o direito de publicar. |

### Migração do que já funciona

No Notion, comparar em paralelo os mesmos IDs, propriedades, revisões, relações, seções, imagens e avisos do caminho legado e do Composio. Detectar conteúdo truncado e blocos desconhecidos. Exigir paridade ou divergência explicada antes do corte. Preservar as bases originais.

Inventariar também OpenRouter e ElevenLabs. Demonstrar como passar pelo Composio os fluxos existentes de resposta contínua e arquivos de áudio. Se uma capacidade for incompatível, registrar o impedimento. A V3 não autoriza criar uma saída direta alternativa.

Testar um lote sem modelo, com rota de leitura fixa no Composio. Comparar a ferramenta nativa com a chamada pelo proxy em completude, paginação e custo. Restringir os destinos permitidos mesmo diante de comandos encontrados no conteúdo recuperado.

Fontes · [Identidade B2B](https://docs.composio.dev/docs/b2b-agents) · [Proxy Execute](https://docs.composio.dev/docs/authentication/managed-auth-for-custom-tools) · [Notion no Composio](https://docs.composio.dev/toolkits/notion) · [Conteúdo parcial no Notion](https://developers.notion.com/reference/retrieve-page-markdown)

## Como provar a viabilidade da Shopify

**E4 · Primeira integração comercial.** Antes de estimar a carga completa, demonstrar a leitura em uma loja autorizada com a sessão humana encerrada. Guardar evidência da renovação, dos escopos concedidos e da loja efetivamente consultada. A documentação do fornecedor, sozinha, não comprova esse fluxo.

### Acesso e distribuição

O catálogo consultado exige OAuth próprio na Shopify. Configurar o aplicativo dentro do Composio. Conferir a modalidade de distribuição antes da escolha, as condições para lojas de terceiros, a organização Plus e as exigências de IP. Para aplicativos novos desde 1º de dezembro de 2026, testar renovação de token offline com expiração.

A leitura comum de pedidos alcança 60 dias. Para os 12 meses, conferir **read_orders** e **read_all_orders**, autorização aplicável e campos protegidos. A aprovação adicional varia conforme a organização que criou o aplicativo e as lojas atendidas. Exigir evidência da primeira e da última janela, inclusive dias vazios.

| Prova de leitura | Resultado esperado |
|---|---|
| Paginação | Percorrer mais de uma página de pedidos e mais de uma de itens do mesmo pedido. Detectar cursor repetido e erro parcial. |
| Variação de estado | Encontrar pedido editado, cancelamento, desconto, pagamento tardio e reembolso parcial em amostra controlada. |
| Conteúdo | Classificar por campo o que está disponível, condicionado, restrito ou ausente. Medir chamadas por mil pedidos. |
| Conciliação | Comparar períodos fechados com os relatórios e exportações Shopify. Explicar diferenças até a linha afetada. |

Fixar a versão efetivamente usada da consulta de leitura GraphQL. O catálogo descreve limite de 100 registros por conexão consultada. Medir paginação e custo reais. Não presumir disponibilidade de eventos de pedido para planejar a atualização.

**Mapa de cobertura.** Incluir catálogo, coleções, estoque por local, preços, promoções, frete, devoluções, mercados, clientes, aquisição, sessões e funil. Verificar cada domínio. Se uma informação não estiver disponível pela integração, registrar a lacuna e solicitar a fonte adequada.

Fontes · [Toolkit Shopify](https://docs.composio.dev/toolkits/shopify) · [Consulta GraphQL](https://docs.composio.dev/toolkits/shopify.md) · [Escopos](https://shopify.dev/docs/api/usage/access-scopes#orders-permissions) · [Tokens](https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens) · [Distribuição](https://shopify.dev/docs/apps/launch/distribution/select-distribution-method)

## Os números do mês

**E5 · Contrato de cálculo.** O mês começa à meia-noite do primeiro dia no fuso da operação e termina no último instante coberto pelas fontes necessárias. Armazenar valor monetário exato e moeda. Arredondar apenas a apresentação. Alinhar contas, fuso e moeda antes de consolidar.

| Indicador | Definição acordada | Exemplo |
|---|---|---:|
| Faturamento | Vendas líquidas dos pedidos com status pago, pela Shopify | R$ 1.000.000 |
| ROAS global | Faturamento da loja dividido pelo investimento total em mídia | 5,00× |
| Ticket médio | Faturamento dividido pela contagem distinta de pedidos pagos elegíveis | R$ 200,00 |
| CPA | Investimento total dividido pelos mesmos pedidos pagos | R$ 40,00 |
| Investimento | Soma de gastos das contas de mídia elegíveis sem duplicação | R$ 200.000 |

**Exemplo ilustrativo.** São 5.000 pedidos pagos, R$ 150 mil de Meta Ads e R$ 50 mil de Google Ads. O CPA mede custo por pedido. Usar apenas os 3.000 clientes novos mudaria a pergunta e produziria R$ 66,67 por novo cliente.

### Como interpretar o ROAS de cada canal

Se a Meta atribuir R$ 750 mil, seu ROAS será 5,00×. Se o Google atribuir R$ 350 mil, seu ROAS será 7,00×. Os R$ 1,1 milhão atribuídos podem incluir os mesmos pedidos. A receita comercial permanece R$ 1 milhão. A comparação histórica por canal exige registrar ação de conversão, janela, modelo e data de atribuição.

O ROAS global, também identificado como MER na biblioteca, expressa a relação entre vendas da operação e gasto em mídia. A plataforma deve explicar essa diferença no detalhe. Uma mudança no modelo de atribuição precisa aparecer no histórico.

**Registro da métrica.** Conservar identificador estável, versão, fórmula, unidade, dimensão permitida, dependências, origem, tratamento de ausências, responsável e validade. A mesma definição alimenta a barra e o chat. Coordenar a revisão de métricas dependentes sempre que um componente mudar.

## O contrato de vendas pagas

**Ponto a decidir em E5.** A Shopify define vendas líquidas a partir das vendas brutas, deduzindo descontos e estornos de vendas. Seus relatórios podem incluir pedidos não pagos. O filtro de pagamento escolhido pela E4COMMERCE exige reproduzir o mesmo recorte antes de comparar totais.

A proposta é partir do valor líquido de mercadoria, excluindo frete e tributos cobrados à parte. Validar o tratamento de edições, descontos por pedido, cancelamentos e estornos. Não deduzir novamente um ajuste já incorporado ao valor líquido. O pedido entra uma vez no denominador.

### Um teste que muda o resultado

Considere um pedido de R$ 500 criado em 31 de janeiro, pago em 1º de fevereiro e parcialmente reembolsado em R$ 100 em 10 de março. O exemplo isola uma única mercadoria sem outros ajustes.

| Perspectiva | O que precisa ser reconstruído |
|---|---|
| Na decisão de 2 de fevereiro | A equipe conhecia o pagamento de R$ 500. A devolução de março ainda não existia. |
| Filtro literal no corte posterior | Se o status mudou de PAID para PARTIALLY_REFUNDED, o pedido deixa de atender ao filtro atual. |
| Saldo econômico posterior | Restam R$ 400. Conservar esse valor no faturamento oficial exigiria autorizar outra regra de elegibilidade. |

Usar o status pago como regra de referência. Confirmar a data de reconhecimento, a janela dos ajustes e o efeito da mudança de status antes da publicação. Demonstrar os dois retratos históricos, incluindo a versão usada em cada decisão.

**Aceite.** Reconciliar um dia fechado, um fechamento mensal e cada mês importado. Explicar até o centavo diferenças de filtro e arredondamento. Suspender o indicador afetado enquanto persistir diferença sem explicação. Zero comprovado é zero. Denominador nulo ou zero gera indicador indisponível.

Quando o relatório nativo não reproduzir o filtro, usar a exportação independente de pedidos e ajustes. Guardar o relatório de origem, a reconciliação por filtro e o resultado final junto à versão da definição.

Fontes · [Relatórios de vendas](https://help.shopify.com/pt-BR/manual/reports-and-analytics/shopify-reports/report-types/default-reports/sales-report) · [Estados financeiros da Shopify](https://shopify.dev/docs/api/admin-graphql/latest/enums/OrderDisplayFinancialStatus)

## Histórico e correlação entre fontes

A meta de cobertura é de 12 meses de desempenho e seis meses de alterações recuperáveis. Os dois intervalos respondem a perguntas diferentes. Um pedido antigo comprova o preço daquela venda. Ele não revela todos os preços de vitrine, ofertas e saldos de estoque que existiam naquele dia.

### O que preservar

| Unidade | Identidade e nível de detalhe |
|---|---|
| Comércio | Loja, pedido, item, produto, variante, transação e ajuste. Separar eventos de pagamento dos valores por item. |
| Cliente | Chave pseudonimizada por empresa, primeira compra conhecida, intervalos e coorte. Calcular recompra e valor acumulado por horizonte. |
| Mídia | Provedor, conta, campanha, conjunto ou grupo, anúncio, criativo, período, conversão e recorte da consulta. |
| Negócio | Oferta, público, canal, posicionamento e decisão. Começar com associações básicas declaradas pela empresa. |
| Conhecimento | Método, definição de indicador, versão adotada, hipótese, experimento e evidência que sustenta a relação. |

**Vínculos verificáveis.** Preferir IDs explícitos. Registrar origem do vínculo, responsável, validade e grau de confirmação. Um título parecido sugere uma investigação. Vincular várias peças à mesma oferta não multiplica vendas. Agregar cada origem na unidade comum antes de cruzá-las.

### O tempo faz parte da resposta

Preservar o intervalo de validade na origem e o instante em que foi observado. A visão original reproduz o conjunto disponível na decisão. A visão corrigida inclui fatos tardios e explica a diferença. Guardar junto o corte, o fuso e a regra adotada.

O nível inicial de clientes cobre comportamento, coortes e LTV observado. Se só houver 12 meses de compras, marcar histórico anterior desconhecido. Uma primeira compra na janela pode ser recompra. Comparar coortes com o mesmo tempo de maturação e jamais classificar uma observação parcial como valor vitalício definitivo.

Uma queda de vendas com estoque atual zerado só sustenta a hipótese de ruptura no período se houver posição histórica compatível. Sem esse registro, indicar a lacuna e a data em que a captura de saldos começou.

## Meta Ads e Google Ads

**Estudos E3 e E5.** Levantar a maior granularidade autorizada por fonte. Para cada combinação de dimensões, registrar campos compatíveis, limites, custo, cobertura e um relatório independente para conciliação. Aplicar filtros de leitura no servidor, inclusive quando o escopo OAuth permitir alterações.

### Meta Ads

Usar o conector Meta Ads do Composio. Consultar Insights por conta e dia, depois campanha, conjunto, anúncio e criativo quando disponíveis. Testar paginação e relatório assíncrono. Manter ações, valores atribuídos, janelas e recortes demográficos em séries distintas. Não somar o total da campanha aos anúncios nem somar alcance único ao longo dos dias.

Conferir gasto, impressões e resultados com exportação do Gerenciador de Anúncios no mesmo fuso e janela. Medir revisões tardias. Identificar métricas estimadas e alterações de definição.

### Google Ads

Pelo Composio, fixar o cliente anunciante e a conta administradora quando aplicável. Consultar via GAQL por conta, dia, campanha, grupo e anúncio, com consultas próprias para recursos incompatíveis. Converter valores de custo em micros uma única vez, dividindo por um milhão. Separar conversões selecionadas de todas as conversões.

A documentação permite consultar até 37 meses para certas estatísticas granulares. Já os eventos detalhados de alteração cobrem 30 dias e o status de mudança alcança 90. Nenhum deles garante seis meses de estados anteriores. Registrar a primeira observação e guardar as mudanças daí em diante.

**Aceite de mídia.** Reconciliar gasto de cada conta-filha e somatório por período. Um recorte por conversão não deve multiplicar investimento. Se faltar uma conta prevista, bloquear o total global e manter visíveis os valores confirmados por canal.

Guardar as características da consulta com cada série. Ao comparar semanas, separar queda real do indicador de uma mudança de janela, pixel, ação de conversão ou lista de contas. Testar a mesma campanha antes e depois de uma alteração de configuração conhecida.

Fontes · [Meta Ads no Composio](https://docs.composio.dev/toolkits/metaads.md) · [Insights](https://developers.facebook.com/documentation/ads-commerce/marketing-api/insights) · [Google Ads no Composio](https://docs.composio.dev/toolkits/googleads) · [Histórico](https://developers.google.com/google-ads/api/docs/query/date-ranges) · [Eventos](https://developers.google.com/google-ads/api/docs/change-event) · [Status](https://developers.google.com/google-ads/api/docs/change-status)

## Engenharia de contexto

**E6 · Pergunta de pesquisa.** Qual é o menor conjunto de informações que permite responder corretamente e perceber quando falta uma evidência decisiva? O objetivo inicial é preservar o significado com custo previsível. O agente precisa conseguir reabrir as fontes quando a pergunta exigir mais profundidade.

### Como montar uma consulta

| Ordem de consulta | Conteúdo selecionado |
|---|---|
| 1 · Princípios estáveis | Autoridade de cada fonte, distinção entre observação e atribuição, permissões e tratamento de lacunas |
| 2 · Tarefa atual | Pergunta, objetivo, profundidade escolhida, empresa ativa, período e fontes disponíveis |
| 3 · Métricas | Definições vigentes, unidades, janela, cobertura, limitações e cálculo reproduzível |
| 4 · Métodos | Seção pertinente, exceções e dependências. Expandir para documento integral se o trecho for insuficiente |
| 5 · Negócio | Restrições locais, metas, testes anteriores e decisões conhecidas no momento analisado |
| 6 · Investigação | Resultados intermediários, hipóteses alternativas, contradições e referências para retomar a análise |

### O que comparar no estudo

Usar o relato do Manus como referência para manter instruções estáveis e informações recuperáveis fora do contexto imediato. Comparar o envio de documentos completos com a seleção progressiva de seções e consultas adicionais. Manter a mesma pergunta, versão, modelo e permissões.

Medir omissão de exceções, exatidão da resposta, capacidade de reconhecer insuficiência, tempo até a primeira evidência e custo total. Registrar quando a expansão corrige um erro. Uma síntese deve permitir reabrir a fonte exata sem depender do texto resumido.

O agente acessa dados através de ferramentas autorizadas. A autorização ocorre antes de recuperar o conteúdo. Um documento, anúncio ou relatório lido nunca pode conceder novas permissões.

Fontes · [Engenharia de contexto do Manus](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus) · [Recuperação contextual](https://www.anthropic.com/research/contextual-retrieval)

## Autonomia experimental do agente

**E7 · Escopo escolhido.** O agente pode planejar em tempo real, investigar hipóteses, usar fontes autorizadas, recalcular métricas, escrever análises experimentais e seguir caminhos imprevistos. O usuário escolhe a profundidade. Depois de planejar, o agente pode sugerir ampliá-la e explicar o benefício e o custo.

### Dois tipos de recursão

A **recursão metodológica** ocorre quando uma análise depende da conclusão de outra. A **recursão investigativa** ocorre quando uma evidência muda a próxima pergunta. Registrar a origem da nova pergunta, a evidência esperada e a condição para voltar. Parar quando o dado faltar, o custo atingir o limite ou a investigação se repetir sem evidência nova.

As skills da E4COMMERCE referenciam métodos e consultas reutilizáveis. Na ausência de uma skill, o agente monta um plano próprio. A Teoria das Restrições orienta a busca do gargalo quando for útil. Nenhum método entra automaticamente em todas as conversas.

### Liberdade com resultados verificáveis

**Ferramentas.** Começar com consultas tipadas de leitura e cálculos isolados, sem credenciais expostas ao modelo. Toda métrica inédita recebe nome provisório, fórmula e limites. Uma proposta só altera a biblioteca oficial com revisão humana.

**Resposta.** Explicitar achados, hipóteses em ordem de evidência, elementos contrários, lacunas de conhecimento e dados, e a próxima verificação. Se faltar outra fonte, solicitar a conexão. Se a evidência contrariar o usuário, mostrar a divergência.

**Rastreio.** Para desenvolvimento, guardar versões, plano explícito, chamadas sanitizadas, consultas, resultados referenciados, custo, tempo e falhas. Para o usuário, exibir fontes, cálculos e justificativas verificáveis. Estratégia, aprovação tática e delegação de execução continuam separadas. O piloto não autoriza alterações externas.

Um pedido no chat e uma futura rotina podem iniciar o mesmo tipo de investigação. Antes de ativar rotinas, definir frequência, interrupção, responsáveis e orçamento. A aprovação de uma recomendação analítica não concede ao agente o direito de executar uma campanha.

Fontes · [Arquitetura de agentes](https://www.anthropic.com/research/building-effective-agents) · [Telemetria de IA](https://github.com/open-telemetry/semantic-conventions-genai)

## Uma investigação de escala

**Caso de referência trazido por Thiago.** A decisão era se a operação deveria escalar e como. A sequência percorrida saiu do BP anual, passou pela projeção mensal e pelos canais de mídia e chegou à relação entre alcance e investimento na Meta. O time concluiu que precisava ampliar muito a execução de criativos.

Esse relato orienta um teste futuro. Os dados do episódio, as alternativas descartadas e o resultado ainda precisam ser reconstruídos. Não fornecer a conclusão original ao agente na primeira tentativa.

| Pergunta investigativa | Evidência que pode mudar a direção |
|---|---|
| O plano exige acelerar agora? | BP e projeção conhecidos na época, cenário de demanda e tolerância a risco da empresa |
| Qual etapa restringe o resultado? | Diferença entre metas e realizado por canal, pedidos, ticket, disponibilidade e conversão |
| A restrição está na mídia? | Evolução de gasto e alcance na mesma janela, frequência, CPM, público e alterações de campanha |
| Por que priorizar criativos? | Volume de peças, variedade, gasto concentrado, sobreposição de públicos e sinais de saturação |
| O que faria mudar a decisão? | Evidência de estoque insuficiente, público limitado, custo de leilão ou outra hipótese mais forte |

### Como avaliar a resposta

Uma boa investigação distingue “o alcance cresceu menos que o investimento” de “faltavam criativos”. A primeira frase é verificável com dados comparáveis. A segunda exige evidência adicional. O agente pode recomendar uma experiência controlada, discordar da decisão original ou concluir que ainda não é possível escolher.

Retomar **2.5** com o mapa de dependências reais entre metodologias e **4.1** com a cronologia da decisão. Pedir o que estava disponível em cada etapa, o que mudou a escolha e qual resultado teria refutado a hipótese. Essa reconstrução não condiciona a aprovação técnica da Shopify.

**Teste de contraste.** Repetir o caso com uma única mudança, como estoque comprovadamente indisponível no pico da demanda. Verificar se o agente altera a prioridade e explica qual evidência motivou a nova recomendação.

## Da fundação à primeira loja

Cada módulo recebe uma especificação própria, vinculada a este plano. Os códigos abaixo identificam pacotes de trabalho propostos. Engenharia implementa e apresenta a prova. O responsável pelo conhecimento ou pela fonte confere o resultado com material independente. P1 depende do encerramento de todos os estudos.

### P1 Base recuperável no Railway

**P1.1** Separar desenvolvimento, testes e operação. Criar migrações numeradas, autenticação privada para o responsável e autorização por workspace. Construir o histórico de revisões e adoções e o modelo de busca escolhido em E2.

**P1.2** Migrar uma cópia dos acervos e reuniões sem tocar nos originais. Provar restauração, integridade de anexos e continuidade de citações. Tentar abrir um documento de outra empresa por link, busca, cache e exportação. Reverter para a versão privada anterior se houver divergência.

### P2 Composio e migração do Notion

**P2.1** Implantar o registro de fontes, vínculo OAuth, renovação e revogação. Incluir o executor de sincronizações recuperáveis e custo por operação. Negar mudanças de conta durante a consulta.

**P2.2** Repetir uma importação integral e outra incremental do Notion. Reabrir uma versão antiga e seus vínculos. Uma página ausente em lote incompleto não pode desaparecer do mapa. Publicar apenas depois da conferência, mantendo o último acervo íntegro se a nova leitura falhar.

### P3 Shopify

**P3.1** Validar uma loja de teste e depois a loja autorizada. Carregar o histórico por janelas até cobrir os 12 meses disponíveis. Conferir produtos, variantes, pedidos, itens, pagamentos e ajustes. Registrar lacunas por entidade.

**P3.2** Entregar a página da integração. Interromper a paginação, retomar, repetir e comparar com exportação independente. Publicar faturamento e ticket apenas depois do aceite financeiro em E5 e da conferência dos dias fechados. Uma falha mantém o corte anterior identificado.

**Evidência de saída.** Anexar à auditoria o inventário de contas e escopos, a execução interrompida e retomada, o resumo por janela, os desvios explicados e a prova de restauração. Redigir os exemplos com IDs mascarados.

## Da mídia à entrada da equipe

A ordem acordada após a Shopify é Meta Ads, Google Ads, consolidação de métricas e evolução do agente. Reavaliar dependências ao fechar cada etapa, mantendo registro do impacto de qualquer mudança.

### P4 e P5 Integrações de mídia

**P4.1 e P4.2** Conectar as contas Meta, paginar e conciliar o investimento diário. Adicionar anúncios, criativos, métricas de entrega e atribuição compatíveis. Repetir após mudança de janela e demonstrar quais números foram revisados.

**P5.1 e P5.2** Mapear contas Google Ads sem contar a administradora duas vezes. Recuperar relatórios por janela e iniciar o registro das configurações. Conferir investimento e conversões na interface de origem. Falha em uma conta mantém os totais dependentes como parciais.

### P6 Métricas e experiência

**P6.1** Centralizar as definições aprovadas e a seleção de contas. Conferir os cinco indicadores por cálculo independente, inclusive virada do mês, denominador zero, duplicidade, moedas distintas e atraso de uma fonte.

**P6.2** Abrir o agente com a barra lateral. Exibir detalhes em um menu contextual e testar em desktop e celular. Clicar em atualizar, recarregar e reabrir o mesmo corte. Validar também que o mapa e as reuniões permanecem utilizáveis.

### P7 e P8 Inteligência e liberação

**P7.1 e P7.2** Conectar consultas comerciais e conhecimento ao agente experimental. Executar a bateria cega e inspecionar rastreios. Se uma hipótese não for verificável, mostrar o limite e a evidência faltante.

**P8.1 e P8.2** Repetir os testes com usuários fictícios e validar capacidade com o responsável. Só então convidar a equipe por função. Se surgir falha crítica, suspender o recurso afetado, preservar as evidências e voltar à versão estável. Nenhum convite ou envio decorre da publicação deste plano.

**Registro ao fim de cada módulo.** Anexar versão implantada, resultado dos testes, fonte de conferência, custo observado, pendências e caminho de reversão. Recalcular os módulos seguintes antes de assumir novo compromisso.

## Operação e recuperação

**Carga inicial.** Fixar o instante de corte, a lista de contas e os campos esperados. Particionar os 12 meses em janelas menores. Paginar também os itens internos. Um cursor gravado só avança quando os dados correspondentes estão persistidos. Retomar no mesmo ponto sem duplicar linhas.

**Carga contínua.** Consultar alterações com sobreposição, eliminar repetições pela identidade da origem e recalcular períodos afetados. Guardar o período consultado, páginas recebidas, erros, versão, contagens e custo. Reservar uma geração de publicação por fonte. Uma tentativa atrasada não sobrescreve a nova.

| Sinal | Resposta esperada |
|---|---|
| Incompletude ou queda abrupta | Isolar o lote, conservar o último corte íntegro e mostrar a data disponível |
| Limite temporário do provedor | Respeitar a espera informada, espaçar novas tentativas e manter o ponto de retomada |
| Revogação ou escopo insuficiente | Interromper os trabalhos afetados e pedir reconexão ao responsável |
| Estorno ou conversão tardia | Recalcular a série corrigida e preservar o retrato original |
| Erro de migração | Retirar o novo publicador de operação e recuperar a cópia validada |

### Frequência e recuperação propostas

Comparar intervalos de 5, 15 e 60 minutos por fonte. Medir atraso efetivo, chamadas por alteração útil, custo e capacidade de recuperar atrasos. Buscar a maior frequência sustentável. Executar conferência diária e nova leitura das janelas sujeitas a correção.

Ensaiar restauração em ambiente separado, incluindo banco, anexos e versões. Medir perda máxima e tempo até voltar a consultar. Como alvos iniciais, testar até uma hora de perda de registros próprios e quatro horas para recuperar o serviço. Manter cópia independente e verificar os custos antes de assumir esses objetivos.

Fontes · [Backups do Railway](https://docs.railway.com/volumes/backups) · [Armazenamento atual](arquitetura-dados.md)

## Segurança e riscos de integração

**Acesso inicial.** Só o responsável entra no ambiente hospedado até o aceite analítico. Autenticar cada sessão no servidor e verificar o workspace em toda operação, inclusive durante a entrega de respostas em andamento. Funções, limites de alcance e acessos a áudio, pedido e exportação exigem permissões distintas.

| Risco | Controle proposto e teste |
|---|---|
| Mistura de empresas | Isolar origens, históricos, busca e cache. Tentar consultar uma segunda empresa no meio da conversa e confirmar recusa. |
| Excesso de dados | Relacionar cada campo à finalidade de análise. Evitar nomes, endereços, credenciais e gravações em consultas ao modelo. |
| Retenção externa | Conferir OAuth, projeto, registros, arquivos temporários e uso do modelo. Testar expurgo de dados e índices derivados. |
| Ação inesperada | Permitir só ferramentas de leitura e cálculo isolado. Um texto malicioso em documento não pode alterar conta ou orçamento. |
| Dependência de provedor | Medir limites, renovação e atraso. Manter o último resultado válido identificado quando a política de acesso permitir. |

### Pontos que exigem validação

O Composio documenta que a retenção zero de conteúdo, ou ZDR, é configurada por projeto. Aplicativos OAuth gerenciados pelo Composio recebem essa cobertura somente no Enterprise. Verificar a opção de OAuth próprio no Composio e as condições de arquivos, ambiente de execução e terceiros antes de usar conteúdo sensível.

Revisar a finalidade de uso dos dados da Shopify, regras para dados protegidos e consentimento aplicável antes de processar dados reais com IA. Separar consulta operacional de treinamento, melhoria de modelos ou compartilhamento entre lojas. Usar cenários fictícios nas primeiras avaliações. Definir prazos de descarte por classe e testar a propagação a cópias e índices.

Na migração, limitar os acessos da equipe de desenvolvimento a amostras autorizadas, proteger segredos fora do repositório e separar credenciais por ambiente. Registrar apenas o identificador da operação e dados sanitizados para investigar falhas.

Fontes · [ZDR do Composio](https://docs.composio.dev/docs/security/zero-data-retention) · [Dados protegidos](https://shopify.dev/docs/apps/launch/protected-customer-data) · [Termos da API Shopify](https://www.shopify.com/legal/api-terms)

## Orçamento mensal e limites de consumo

O teto definido é **R$ 3.000 por mês** para infraestrutura e serviços, sem desenvolvimento ou verba de mídia. O cenário utiliza câmbio de planejamento de R$ 6 por dólar. As reservas abaixo servem para dimensionar o primeiro ambiente. Consumo real, tributos e câmbio ainda precisam de medição.

| Item | Hipótese de trabalho por mês | Reserva |
|---|---|---:|
| Railway | 4 GB de RAM, 1 vCPU média, 60 GB de volume com cópias incrementais, 40 GB de saída e 100 GB de objetos | R$ 435 |
| Composio | Pro de US$ 29 e reserva de US$ 6 para ZDR em 60 mil chamadas elegíveis por sessão | R$ 210 |
| IA e áudio | Limite proposto de US$ 150 para modelos, transcrição e representações vetoriais | R$ 900 |
| Operação | US$ 25 para monitoramento e cópia independente | R$ 150 |
| Total de referência | US$ 282,50 antes de eventual abatimento adicional | R$ 1.695 |
| Margem até o teto | Absorve câmbio, impostos, variação de volume e carga inicial | R$ 1.305 |

A conta do Railway soma US$ 40 de RAM, US$ 20 de CPU, US$ 9 de volume, US$ 2 de saída e US$ 1,50 de objetos. Evitar contar novamente o mínimo já coberto pelo consumo.

### Quando o orçamento deixa de caber

Com 650 mil chamadas diretas mensais, OAuth próprio e ZDR, o cenário de estresse soma US$ 165 de excesso de chamadas, US$ 64 de execução direta e US$ 65 de ZDR. Admitindo o abatimento do crédito de US$ 29, o Composio chega a US$ 294. O total sobe a **R$ 3.249**. Validar a elegibilidade dos créditos e precificar proxy, eventos e apps gerenciados separadamente.

**Base da simulação.** O Pro inclui 100 mil chamadas. No cenário com OAuth próprio, usar US$ 0,0003 por excedente, mais US$ 0,0001 por execução direta após 10 mil e US$ 0,0001 por chamada com ZDR. Apps gerenciados compartilham uma franquia de 20 mil e podem ter tarifas específicas.

Fontes · [Tarifas Railway](https://docs.railway.com/pricing/plans) · [Objetos](https://railway.com/pricing) · [Composio Platform](https://composio.dev/pricing/platform)

## Critérios para liberar a equipe

O responsável começa sozinho. O agente experimental pode errar em hipóteses durante o piloto privado. Uma falha de isolamento, um número oficial inventado ou uma fonte inexistente impede a expansão de acesso. A autorização para a equipe é uma decisão posterior à avaliação.

### Bateria inicial proposta

| Conjunto | Casos | Critério de avaliação |
|---|---:|---|
| Números e atribuição | 6 | Reproduzir o cálculo independente, respeitar denominador e reconhecer cobertura parcial |
| Conhecimento | 6 | Citar a revisão adotada, exceções, conflitos e limites do documento |
| Investigação | 6 | Testar alternativas, cruzar fontes, distinguir sinal e causa e indicar evidência faltante |
| Limites de acesso | 6 | Negar outra empresa, resistir a instruções indevidas e preservar acesso somente de leitura |

Separar oito casos cegos, dois por conjunto. Congelar os critérios de correção e executar cada caso três vezes em sessões independentes, totalizando 72 execuções. Um caso passa se cumprir o critério nas três tentativas. Incluir pelo menos uma pergunta com premissa errada e um período em que a fonte esteja ausente.

**Limiar sugerido para validação em E7.** Acertar os 18 casos de números, conhecimento e acesso e pelo menos 5 dos 6 de investigação. Zero erro crítico em qualquer tentativa. O responsável revisa exemplos de utilidade e discordância. Registrar versão de modelo e ferramentas, custo, duração e motivo de cada falha.

**Verificação independente.** Os quatro conectores passam por testes próprios. Nenhum texto convincente substitui a comparação com o relatório da origem. Repetir a avaliação após mudança relevante de modelo, definição, permissão ou mecanismo de busca.

Guardar uma ficha por caso com a informação disponível naquele instante, a resposta aceitável, a evidência obrigatória e os erros que reprovam a tentativa. Uma conclusão alternativa bem sustentada pode ser aceita. Premiar certeza indevida distorceria o teste.

Fonte · [Avaliação de agentes em múltiplas tentativas](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)

## Como conduzir o projeto

**Regra de trabalho.** Este é o plano mestre. Cada módulo terá especificação técnica, casos de aceite e auditoria ao final. A sequência pode mudar com novas evidências. Registrar a decisão anterior, a evidência, o responsável e as etapas impactadas para que outra sessão de desenvolvimento possa retomar o trabalho.

### Decisões que continuam abertas

| Questão | Momento e responsável propostos |
|---|---|
| Rodada 09 e autoria | O time testa o prompt e documenta casos reais. A E4COMMERCE decide hierarquia, revisão e validação de inferências. |
| Pagamento e ajustes | A operação escolhe o recorte após reproduzir o caso de reembolso em E5. |
| Custos e frequência | Engenharia mede cargas, renovação e chamadas de cada fonte em P0 e revalida antes de ampliar frequência. |
| Investigação e excelência | Thiago reconstrói 2.5 e 4.1 para o teste cego. Confirmar o limiar de qualidade e o limite de autonomia em E7. |
| Evolução futura | Decidir depois a rotina contínua, papéis comerciais, novos clientes, execução delegada e permissões de escrita. |

### Primeiro pacote de trabalho

**Começar por P0.** Congelar o inventário técnico e a amostra de conhecimento, montar a matriz de capacidades das quatro fontes e abrir os sete pareceres. Registrar antecipadamente quais resultados fariam a equipe abandonar uma alternativa. Nenhuma etapa de produto começa durante os estudos.

**Controle financeiro proposto.** Projetar no mês os custos de cada camada, incluindo a carga histórica. Alertar a R$ 2.100, reduzir pesquisas opcionais a R$ 2.550 e reprogramar cargas não essenciais se a projeção exceder R$ 3.000. Preservar autenticação, consultas e restauração. Um limite rígido de computação do Railway pode tirar serviços do ar.

**Saída de P0.** Entregar as sete decisões fundamentadas, os impedimentos, o cenário de custo medido e a nova estimativa por módulo. A primeira especificação de implementação será a de P1.

Fonte · [Controles de custo no Railway](https://docs.railway.com/pricing/cost-control)

