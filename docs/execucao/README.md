# Como executar a V3 com o Codex

[Abrir o guia visual e copiar prompts](index.html) · [Preparação técnica](index.html#tecnica) · [Arquivos e referências](index.html#links)

Use o projeto local MarketingOS. O [plano mestre](../plano-implementacao.md) define o produto e os critérios de aceite. O [registro de andamento](estado.md) informa onde retomar. A conversa serve para conduzir o trabalho e resolver decisões. Os arquivos preservam as conclusões entre conversas.

## Primeira mensagem

Abra uma conversa no projeto, por exemplo **P0 · Estudos técnicos**, e envie o texto abaixo. Uma única conversa coordena os sete estudos.

```text
Leia docs/execucao/README.md, docs/execucao/estado.md e a V3 em docs/plano-implementacao.md. Conduza a P0 até o limite das evidências disponíveis. Execute os estudos, use subagentes quando útil e mantenha o registro atualizado. Avance nas frentes independentes se houver bloqueios. Traga para mim apenas decisões, acessos ou autorizações indispensáveis. Encerre com a revisão conjunta de P0. Não inicie P1.
```

## Como conduzir P0

**Primeiro levantamento.** Confira a versão da V3, as restrições na seção “Os sete estudos antes da construção” e as decisões em “Como conduzir o projeto”. Registre em `docs/execucao/P0/inventario.md` o ponto de partida datado, o recorte de conhecimento e a matriz de capacidades de Notion, Shopify, Meta Ads e Google Ads. Aproveite a auditoria existente e verifique o que pode ter mudado. Guarde contagens, referências e método de conferência sem copiar segredos nem dados de clientes.

**Pesquisa.** Conduza a análise com leitura de código, documentação primária atual, fontes já autorizadas e demonstrações isoladas em ferramentas existentes. Durante P0, os resultados escritos vão para `docs/execucao/`. Preserve a aplicação, as bases de uso e a V3. Deixe fora de P0 a implementação, a implantação e a contratação de serviços. Uma prova que exija acesso ou ação indisponível fica identificada no parecer com o menor teste que resolveria a dúvida.

**Divisão sugerida.** Avance em E1, E2, E3 e no levantamento de E4 em paralelo. Se houver subagentes, distribua perguntas delimitadas. Cada um pode redigir apenas seu parecer. O coordenador revisa as evidências, resolve incompatibilidades e é o único a atualizar `estado.md`. Sem subagentes, a mesma sequência funciona em uma conversa.

| Parecer em docs/execucao/P0 | O que precisa ficar demonstrado | Dependência para fechar |
|---|---|---|
| E1.md · Dados | Comparação de armazenamento no Railway, isolamento entre empresas, carga, recuperação e custos | Inventário e volumes disponíveis |
| E2.md · Conhecimento | Recuperação conjunta de regra e exceção, versão adotada, separação E4COMMERCE e empresa, escolha entre busca textual e híbrida | Amostra fixa e lacunas editoriais explícitas |
| E3.md · Composio | Matriz de contas, escopos, retenção, custo e capacidade de cada conector, incluindo paridade do Notion | Distinguir catálogo de acesso verificado |
| E4.md · Shopify | Renovação, histórico, paginação de pedidos e itens, ajustes e reconciliação independente | Cruzar o fluxo de acesso com E3 |
| E5.md · Métricas | Cinco indicadores do mês, atribuição por canal, datas, reembolsos e dados incompletos | Incorporar E4 e os limites das fontes de mídia |
| E6.md · Contexto | Comparar envio integral e expansão progressiva com as mesmas perguntas, permissões, custos e evidências | Incorporar E2 e E5 |
| E7.md · Agentes | Liberdade de investigação, ferramentas, rastreabilidade, testes cegos e critério de entrada da equipe | Incorporar E6 e confrontar com E1 e E3 |

**Entrega de cada parecer.** Escreva a pergunta, as alternativas, as evidências com data e origem, a escolha recomendada, as condições que mudariam a decisão, custo e impacto nos próximos módulos. Identifique separadamente o que foi observado, o que só está documentado pelo fornecedor e o que falta provar. Se a conclusão depender de uma prova ausente, registre exatamente o impedimento. Associe cada decisão de negócio ao trecho da V3 ou à orientação posterior de Thiago.

**Revisão conjunta.** Em `docs/execucao/P0/revisao.md`, confronte os sete pareceres, o teto mensal de R$ 3.000, privacidade, dependências, esforço revisado e alternativas descartadas. Aponte quais incertezas mudam a arquitetura e quais são testes futuros de implementação. Só declare P0 concluída com os sete pareceres completos e compatíveis. Se houver um impedimento estrutural, mantenha P0 aberta e registre o próximo passo possível. O encerramento deste pedido não inicia desenvolvimento.

## Mensagens curtas para voltar ao trabalho

### Retomar o que estava em andamento

```text
Retome o MarketingOS por docs/execucao/README.md e docs/execucao/estado.md. Confira a próxima ação com os artefatos e a V3. Continue a fase em curso a partir da primeira evidência pendente. Não refaça o que já foi validado sem motivo. Atualize o estado ao terminar.
```

### Pedir uma auditoria independente

Use em uma conversa nova quando a etapa tiver uma entrega verificável. A auditoria recebe os arquivos e os critérios, sem precisar do histórico da conversa que produziu a entrega.

```text
Faça uma revisão independente da fase indicada em docs/execucao/estado.md. Leia a V3 e confronte os critérios de aceite com as evidências originais. Verifique cálculos, dependências, permissões e casos de falha. Separe problemas bloqueantes de melhorias. Mostre o arquivo, o achado, a consequência e o menor teste que resolve cada dúvida. Responda no chat, sem editar arquivos ou iniciar a próxima fase.
```

### Especificar o primeiro módulo depois de P0

```text
Confira docs/execucao/estado.md, docs/execucao/P0/revisao.md e a V3. Se P0 estiver concluída, escreva a especificação de P1 em docs/execucao/P1/plano.md. Divida P1.1 e P1.2 em entregas pequenas, com escopo, dependências, dados de teste, critério de aceite e reversão. Registre a primeira entrega executável no estado. Nesta conversa entregue a especificação, sem implementar.
```

### Implementar uma entrega definida

```text
Leia docs/execucao/estado.md, a especificação do módulo e os critérios aplicáveis da V3. Execute a próxima entrega de implementação já especificada, preservando alterações alheias. Confira o ambiente de teste antes de usar qualquer banco. Implemente, teste, corrija e verifique o resultado observável. Registre arquivos, testes executados, resultados, limitações e reversão. Termine com a próxima ação recomendada. Não publique em produção por iniciativa própria.
```

## Como manter a continuidade

Use a mesma conversa para concluir uma entrega e corrigir falhas dela. Abra outra para um módulo distinto ou uma revisão independente. Antes de encerrar, atualize o [estado](estado.md) com a evidência, a próxima ação e uma mensagem pronta para a próxima conversa. Ao retomar, confira se as premissas mudaram. Uma decisão nova deve registrar motivo, impacto e quais conclusões anteriores precisam ser revistas.

Na implementação, evite alterações simultâneas nos mesmos arquivos ou na mesma base. O projeto atual pode ser usado em pasta local. Antes de paralelizar escrita de código, verifique se há controle de versão, cópia recuperável e ambientes de teste isolados.

Referências de uso · [Boas práticas do Codex](https://learn.chatgpt.com/guides/best-practices) · [Subagentes](https://learn.chatgpt.com/docs/agent-configuration/subagents) · [Planos de execução](https://developers.openai.com/cookbook/articles/codex_exec_plans)
