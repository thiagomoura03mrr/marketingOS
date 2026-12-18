# Visualizações no chat do MarketingOS

**Integrado ao MarketingOS local em 17 de dezembro de 2026**

Abra o [MarketingOS](http://127.0.0.1:5274/#notion), clique em **Perguntar** e escolha uma das três perguntas editáveis. O aplicativo usa o modelo configurado e os documentos aprovados do Notion. [O guia de uso](../README.md#visualizações-no-próprio-chat) descreve os limites da consulta.

O [chat](../src/notion/Questions.tsx) identifica pedidos visuais e continuações. O [cliente AG-UI](../src/notion/agent-client.ts) envia a pergunta ao endpoint local `POST /api/notion/agent`, acompanha as etapas em SSE e valida o resultado final. As perguntas comuns e a busca com IA desligada continuam em `/api/notion/ask`.

O [agente](../server/visual-agent.ts) planeja a busca. A [consulta local](../server/visual-evidence.ts) limita os documentos, compara o texto das tabelas com as citações e verifica a versão. Para um limite e uma pendência explícita sobre a mesma métrica em dois materiais, o servidor já pode compor o guia com as passagens encontradas. Nos outros casos o modelo seleciona linhas de uma tabela, organiza passagens ou responde em texto. Quando as referências falham, o chat informa o problema e oferece os trechos disponíveis.

O [componente de visualização](../src/notion/KnowledgeVisual.tsx) usa o catálogo do [UIArc](https://uiarc.dev/llms.txt). Todos os controles são locais. O agente só pode escolher as operações definidas no servidor. A aplicação não executa código, HTML ou componentes enviados pelo modelo. O gráfico depende de uma tabela legível, e a verificação de referências e números não garante a interpretação semântica de texto livre.

### Validação da integração

As chamadas reais adicionais ao GPT-5 mini usaram uma cópia em memória dos documentos e a tela compilada. A M04 retornou as quatro linhas pedidas. Em dois testes do guia, as buscas chegaram aos trechos corretos, mas a síntese repetiu uma instrução em uma tentativa e foi rejeitada na outra. O fluxo final resolve esse caso com uma comparação local depois da busca do agente. O teste de regressão usa os dois planos de busca gravados. A verificação da tabela da M07 reaproveita as decisões registradas no piloto. Os três pedidos e os 47 eventos finais passaram pelo esquema JSON do AG-UI 1.0.

O OpenRouter informou US$ 0,00295825 para as seis chamadas adicionais. A reserva conservadora adicional foi US$ 0,02121225, totalizando US$ 0,099575 com o estudo. A soma das reservas é uma estimativa para controlar os testes, não uma fatura.

## Estudo e piloto anteriores à integração

**Recomendação.** Adicionar uma opção experimental a **Perguntar** para gerar comparações e organizar critérios dos documentos. Manter o chat React, o SQLite e o GPT-5 mini já configurado. O agente escolhe o que buscar e quais referências apresentar. O servidor lê as células originais. A interface escolhe entre barras, tabela e trechos citados.

O caso mais confiável foi comparar valores documentados. O guia de decisão é útil para localizar divergências, mas ainda exige que alguém confira as condições. Eu começaria pelos comparativos e liberaria os guias como apoio à leitura, sem classificar campanhas ou criativos automaticamente.

[Experimentar com o agente local](http://127.0.0.1:5294/) · [Explorar as três respostas gravadas](../data/ag-ui/MarketingOS-agente.html) · [Código do laboratório](../scripts/ag-ui/)

## Como testar

No laboratório, selecione **Metas por conta** e envie. Troque a métrica para **ROAS mínimo (regra de pausa)** e depois para **ROAS para escalar (ADV)**. Clique em uma barra ou no nome da linha em **Tabela**. A fonte abre na versão consultada, com a linha destacada. Alterar a exibição não chama o modelo.

O [atalho do Mac](../scripts/ag-ui/Abrir%20agente%20experimental.command) reabre o laboratório se ele estiver desligado. A alternativa pelo Terminal, na raiz do MarketingOS, é `node scripts/ag-ui/lab.mjs --live`. O processo escuta em `127.0.0.1:5294` e usa Node 24, as dependências já instaladas e a configuração local. A versão habitual continua na porta 5274.

Cada envio ao vivo é uma consulta independente e paga. O primeiro pedido ao OpenRouter leva a pergunta, inclusive se a busca acabar sem resultados. O segundo, quando necessário, inclui até seis trechos aprovados de até três documentos. Abrir a página ou escolher um exemplo não envia nada. A demonstração HTML contém informações internas da Murano, funciona offline e reproduz os resultados registrados, sem novas consultas.

## O que os documentos permitem afirmar

A cópia local consultada tinha 14 páginas ativas, 10 aprovadas e 9 aprovadas com corpo. A busca ainda exclui importações incompletas e partes incompatíveis. Os documentos descrevem métodos e referências de marketing. Para responder sobre o desempenho de ontem, seria preciso ligar uma fonte de resultados com período, atribuição e permissões bem definidos.

### 1. Comparar metas por conta

A tabela **Metas por conta**, da M04 v2, contém seis linhas. O agente selecionou as quatro solicitadas na execução exibida. A aplicação obtém cada valor da célula correspondente e permite alternar entre tabela e barras.

| Métrica da M04 | Conta 04 | Conta 05 |
|---|---:|---:|
| CPA alvo de referência de junho | R$ 52,72 | R$ 36,56 |
| ROAS de referência de junho | 7,88 | 12,14 |
| ROAS mínimo para pausa | 4 | 8 |
| ROAS para escalar ADV | A definir | A definir |

A referência de junho não traz ano nessa tabela. Ela não estabelece o desempenho ou a meta do mês corrente. A linha “Menor ROAS em Junho” tem outro significado e ficou fora da seleção final.

### 2. Comparar faixas de frequência

Na M07 v1, o intervalo de 14 dias é de 2 a 5 vezes para Prospecting e de 4 a 10 para Remarketing. Em 30 dias, o documento traz “15x Max” para Remarketing. A interface mostra a tabela para preservar a distinção entre faixa e teto. Transformar um teto em uma barra de valor realizado induziria a uma leitura errada.

### 3. Verificar um criativo vencedor

A M04 v2 associa investimento relevante a ROAS **acima de 5**. O dicionário define investimento relevante como 10% a 20% do orçamento total da campanha. A M08 v1 usa os últimos 14 dias, exige pelo menos 10% da verba e deixa o ROAS em aberto. O ROAS móvel aparece como proposta em avaliação.

O modelo encontrou a divergência, mas omitiu a janela e a definição de investimento mesmo depois de recebê-las. A interface ganhou uma área separada de **contexto recuperado pela busca local** para essas passagens. A síntese automática ainda descreveu a adaptação à oferta como recomendação. A fonte fala em avaliar a proposta. Essa diferença impede tratar o resumo como regra operacional.

## O que é do AG-UI e o que é do MarketingOS

O [AG-UI](https://docs.ag-ui.com/introduction#supported-integrations) padroniza a comunicação entre o agente e o aplicativo. A [documentação de interfaces generativas](https://docs.ag-ui.com/concepts/generative-ui-specs) permite usar componentes próprios. A integração direta com o modelo aproveita a infraestrutura atual. CopilotKit é uma alternativa de cliente. A2UI faz sentido se precisarmos que o agente componha telas mais variadas a partir de um catálogo.

| Responsabilidade | Implementação no laboratório |
|---|---|
| Interpretar a pergunta e escolher as buscas | GPT-5 mini via [chamadas de ferramentas do OpenRouter](https://openrouter.ai/docs/guides/features/tool-calling). O modelo envia até três consultas lexicais. |
| Selecionar conhecimento | [Busca local](../scripts/ag-ui/sources.mjs) reutiliza os filtros de [evidências](../server/evidence.ts#L112) e mantém a conexão SQLite em leitura. Reconstrói apenas tabelas simples que coincidem integralmente com a citação. |
| Escolher a apresentação | [Agente](../scripts/ag-ui/agent.mjs) recebe os trechos e IDs disponíveis. O servidor limita as ferramentas pelo tipo de evidência e pela pergunta. O modelo escolhe as referências e uma ferramenta permitida. |
| Transmitir a execução | [Servidor HTTP](../scripts/ag-ui/http.mjs) e [cliente](../scripts/ag-ui/client.mjs) usam um subconjunto do AG-UI 1.0 por [POST e SSE](https://docs.ag-ui.com/spec/1.0/basic/transports/http-sse). A interface acompanha as etapas reais. O texto sai inteiro após validação. |
| Mostrar o resultado | [Visual.tsx](../scripts/ag-ui/Visual.tsx) usa React dentro do [ChatThread existente](../src/arc/chat-thread.tsx#L137). As barras dependem de valores únicos de mesma unidade. O modelo não fornece código executável nem a altura das barras. |

Em uma execução completa, o servidor emite `RUN_STARTED`, duas etapas com os [eventos de ferramenta](https://docs.ag-ui.com/spec/1.0/events/tool-calls), uma mensagem de texto e `RUN_FINISHED`. O resultado estruturado da ferramenta de apresentação viaja no `TOOL_CALL_RESULT`. O cliente só confirma a resposta após o evento terminal. Uma falha após a abertura do fluxo gera `RUN_ERROR`. Uma interrupção sem evento terminal não equivale a sucesso.

A primeira versão usa o protocolo diretamente, sem uma nova dependência de execução. A validação do [esquema oficial](https://docs.ag-ui.com/spec/1.0/schema-files) confirma a estrutura das mensagens. Ela não comprova conformidade completa do protocolo nem a veracidade de uma interpretação.

## Evidência do teste e custo

Os três casos abaixo correspondem às respostas da demonstração. Cada caso fez duas chamadas ao modelo. A duração mede o processamento no servidor e inclui as duas chamadas. O custo vem de `usage.cost` retornado pelo OpenRouter.

| Caso gravado | Resultado | Duração | Custo informado |
|---|---|---:|---:|
| M04 | Gráfico e tabela | 20,05 s | US$ 0,001627 |
| M04 e M08 | Guia com fontes | 7,23 s | US$ 0,0007965 |
| M07 | Tabela de faixas | 8,56 s | US$ 0,00081325 |
| **Total dos exemplos** | **6 chamadas** | **35,84 s** | **US$ 0,00323675** |

**O estudo inteiro teve 12 tentativas**, incluindo ajustes. Dez chegaram ao fim, uma delas sem evidências. O custo informado para essas dez foi US$ 0,01159375. Duas falharam, uma por recusa de roteamento e outra por validação da resposta. O custo exato dessas duas ficou desconhecido. A soma das reservas estimadas, inclusive para falhas, foi US$ 0,07836275, dentro do teto combinado de US$ 0,10. Reserva é um cálculo conservador a partir do tamanho do pedido, preço configurado e máximo de saída. O valor faturado total não foi conferido.

Uma tentativa incluiu uma métrica extra. Outra escolheu um guia apesar de receber a tabela. Uma terceira perdeu as janelas por procurar “dias” onde a fonte escrevia “7D”. A versão atual restringe as apresentações disponíveis e testa também a abreviação de dias. Essa amostra é exploratória. Houve ajustes entre tentativas e os três exemplos selecionados não são uma taxa de acerto.

- Os três pedidos e os 51 eventos das respostas exibidas passaram pelo esquema JSON oficial 1.0. O cliente local reproduziu esses eventos para gerar o HTML.
- Passaram 13 testes automatizados do laboratório e a compilação de tipos da interface. Para repetir os testes sem IA, use `node --test scripts/ag-ui/*.test.mjs`.
- No Chrome, validei os três casos em 360 e 1280 px, inclusive mudança de métrica, pendência, tabela, fontes e destaque. A página offline não fez requisições HTTP. Testei o formulário ao vivo com eventos registrados e uma falha controlada. As chamadas reais foram feitas por um cliente HTTP no servidor isolado.
- Na etapa do laboratório, o aplicativo habitual, as páginas do Notion e o esquema do banco permaneceram inalterados. O formato compacto não cobre todas as tabelas possíveis. Cada pergunta substitui a anterior no laboratório.

## Plano original do estudo, anterior à integração

O [plano de 17 de dezembro](plano-implementacao-2026-12-17.md#b--agente-de-leitura) separa o piloto de leitura da operação compartilhada. A proposta original previa um piloto individual no Mac. A versão integrada usa o recurso automaticamente com o modelo configurado e **Usar IA** ativo. Login, distribuição para a equipe e ações externas continuam fora do escopo.

| Etapa | Entrega e critério de aceite |
|---|---|
| 1 · Servidor e busca, 1–2 dias | Criar `POST /api/notion/agent` em [server/api.ts](../server/api.ts#L115), preservar `/ask` e compartilhar limites, cancelamento e configuração com [server/ask.ts](../server/ask.ts#L198). Aplicar **Só este documento** em toda subconsulta. Com **Usar IA** desligado, fazer zero chamadas ao modelo. Se um código como M01 for ambíguo, pedir o título. |
| 2 · Conversa e fontes, 1–2 dias | Integrar o fluxo em [Questions.tsx](../src/notion/Questions.tsx#L148) sob chave experimental. Acrescentar o resultado opcional a [MaterialAnswer](../src/notion/answers.ts) e ligar todas as referências à [origem da resposta](../src/AnswerSources.tsx) e ao leitor com revisão e citação. Alternar entre gráfico e tabela localmente. Para “agora mostre só a pausa”, guardar o recorte anterior em memória por conversa e revalidar versão e escopo. |
| 3 · Aceite, 1 dia | Repetir casos conhecidos e perguntas inéditas. Conferir células, unidades, decisões pendentes, filtro por documento, versão alterada, falta de fonte, cancelamento e falha do provedor. Exigir que todo valor exibido tenha origem conferível e que referência inválida impeça o gráfico. Preservar a busca local como alternativa e desligar a chave experimental se houver regressão. |

Antes do uso por mais pessoas, implementar autorização no servidor, definir quem pode enviar evidências ao provedor e manter a referência à revisão consultada. O laboratório usa proteções locais de origem e servidor de loopback. Não há autenticação individual. O [filtro de coleta do OpenRouter](https://openrouter.ai/docs/guides/routing/provider-selection) foi mantido. Retenção zero não foi comprovada.

**Critério de produto para a primeira entrega.** A pessoa deve conseguir perguntar, entender a comparação e conferir a linha original sem sair da conversa. Quando a base divergir, o agente deve mostrar as fontes e manter a decisão em aberto.
