# Murano · MarketingOS

Abra o [mapa de metodologias](http://127.0.0.1:5274/#metodologias) ou a [lista de documentos](http://127.0.0.1:5274/#documentos) no Mac. Se o servidor estiver desligado, dê dois cliques em **Abrir MarketingOS.command** no Finder e deixe o Terminal aberto enquanto usa o aplicativo.

O mapa e a lista de documentos usam a **Base de processos da Murano** no Notion. Por padrão, a importação inclui todas as frentes da área **Marketing** nas camadas **Metodologia**, **Governança** e **Rotina**. O aplicativo tem acesso de leitura. Para atualizar um material, edite a página original no Notion e sincronize a base.

## Menu da versão oficial

A barra lateral dá acesso ao [Mapa de metodologias](http://127.0.0.1:5274/#metodologias), aos [Documentos](http://127.0.0.1:5274/#documentos) e às [Reuniões](http://127.0.0.1:5274/#reunioes). A lupa leva à busca na base. **Perguntar** e **Transcrição** permanecem disponíveis na área de trabalho. **Ajuda e atalhos** e **Configurações** ficam no rodapé da lateral ou na barra superior quando ela está recolhida.

O ícone de olho oculta os indicadores e o ícone ao lado recolhe o menu. O navegador guarda essas preferências da versão oficial em `murano.workspace.sidebar.v1`. Em telas de até 960 px, o menu abre sobre o conteúdo. O mapa conserva a posição e a lista conserva os filtros ao trocar de visualização.

O resumo de mídia exibe **Mídia não conectada** e travessões enquanto não houver uma fonte de atribuição. A escala é apenas uma referência visual. As cifras, a meta e os links para resultados do exemplo ficam no MVP e no catálogo.

## MVP da operação de marketing

Abra a [demonstração do MarketingOS](http://127.0.0.1:5274/#mvp) ou selecione **Abrir MVP** no [Design System](http://127.0.0.1:5274/#design-system). O [roteiro de exploração](docs/mvp.md) acompanha uma campanha de Natal da classificação de anúncios até o briefing e a conclusão do teste. O cenário usa dados de exemplo e guarda suas decisões só na sessão da aba.

O [mapa da demonstração](http://127.0.0.1:5274/#mvp/mapa) usa o mesmo Semantic Zoom do mapa da base. Abra **Mostrar detalhes** e aproxime-se de **Marketing → Meta Ads → M07** para ver a metodologia junto da decisão sobre frequência.

## Reuniões

Abra o menu **Transcrição** no topo do mapa ou da lista, ou acesse [Reuniões](http://127.0.0.1:5274/#reunioes). Em **Chave da ElevenLabs**, cadastre uma chave com acesso a Speech to Text. Grave uma reunião ou importe um arquivo e revise o áudio e o vocabulário antes de enviar ao Scribe v3. Na transcrição salva, **Gerar resumo** envia as falas ao OpenRouter após confirmação. Cada serviço pode cobrar pelo uso. Consulte o [guia de gravação, resumo e privacidade](docs/reunioes.md).

## Primeira conexão e sincronização

1. Na [área de conexões do Notion](https://app.notion.com/developers/connections), configure uma conexão interna com permissão de leitura de conteúdo. Adicione a conexão à [base original](https://app.notion.com/p/murano-joias/a90ac3305237820987eb01030a6ef739?v=31eac33052378201a219081b1ad4dfa0).
2. Defina `NOTION_TOKEN` no arquivo local `.env` ou no ambiente do processo. O servidor lê a chave a cada sincronização. Nunca use o prefixo `VITE_` para segredos.
3. Abra **Configurações → Notion** pelo ícone no canto superior direito e clique em **Importar do Notion**. Confira a quantidade de documentos e a hora da última sincronização.

Com a conexão configurada, o servidor sincroniza ao iniciar e a cada 15 minutos. Para antecipar a atualização, clique em **Sincronizar** em **Configurações → Notion**. A busca, a leitura e o histórico usam a cópia local e dispensam IA.

O servidor preserva a última cópia local se a consulta falhar ou se uma base com documentos ativos passar a retornar zero registros. Nesse caso, confira as permissões e os filtros. Antes da primeira importação bem-sucedida, o mapa permanece vazio ou indica a indisponibilidade. Acesse **Configurações → Notion** para conferir a conexão e repetir a importação. Se o servidor local estiver desligado, abra **Abrir MarketingOS.command** antes de tentar de novo.

## Estrutura do mapa

Abra **Estrutura** no menu inferior do [mapa](http://127.0.0.1:5274/#metodologias). O botão tem um ícone de camadas e passa a mostrar o nome da visão escolhida. A prévia considera os filtros ativos e conta cada documento uma única vez. A escolha e as visões personalizadas ficam neste navegador, separadas por base.

- **Metodologias** é a configuração inicial. Agrupa por **Área → Frente → Metodologia → Documentos de apoio**. Quando há uma única área, o mapa já abre nela.
- **Notion** acompanha os agrupamentos, filtros e ordenações compatíveis da visualização escolhida a cada sincronização. Se a ordem manual dos grupos estiver ausente, vale a ordem de aparição nos dados. Uma visão com filtro incompatível fica indisponível para evitar exibir documentos fora da seleção.
- **Personalizada** permite nomear, salvar e editar várias visões. Adicione, remova ou arraste propriedades, por exemplo **Status → Camada → Frente**. Sem níveis, os documentos ficam lado a lado. Valores múltiplos criam ocorrências em diferentes grupos. Valores vazios ficam em um grupo próprio. Propriedades e opções com ID estável mantêm sua identidade após uma renomeação. Se um nível for excluído no Notion, remova ou substitua esse nível na visão.
- **Relações** organiza os documentos por vínculos, nos dois sentidos. Para um mesmo par e direção, a propriedade de relação do Notion tem prioridade, seguida por referência no conteúdo e sugestão por código. A opção de sugestões começa ligada quando só existem vínculos inferidos. O símbolo ↗ identifica um documento já visitado, inclusive em ciclos. **Mostrar detalhes** indica a origem e a direção de cada vínculo.

O servidor controla o acervo disponível no mapa, na lista, no histórico e nas consultas de IA. Para incluir outra área ou camada autorizada, altere as listas `MARKETINGOS_AREAS` e `MARKETINGOS_LAYERS` no `.env` conforme `.env.example`, reinicie e sincronize. A primeira leitura identifica a propriedade de área e a seleção de camada da base. Para novos tipos de documento, use **Personalizada**, **Notion** ou **Relações**. Trocar a estrutura do mapa mantém o escopo de acesso e o histórico de versões.

### Navegação

- Clique em uma frente e depois em uma metodologia para ver seus documentos. Aproxime um documento para ler as prévias de até cinco seções. Clique na prévia para abrir o trecho. Em **Leitura** e **Markdown**, um destaque amarelo aparece por alguns segundos e desaparece sem alterar o texto copiado. Feche o painel para voltar à mesma frente e ao mesmo enquadramento.
- Use a roda do mouse, o gesto de pinça ou os controles de zoom. Arraste para mover o mapa. As setas selecionam um item, **Enter** aproxima ou abre a seleção, **Esc** volta um nível e **0** reenquadra o mapa.
- Use **Iniciar tour** para percorrer o mapa. O menu flutuante na parte inferior alterna entre **Mapa** e **Lista**. Para ampliar a área de trabalho, use **Recolher menu**. O atalho **⌘ + barra invertida** alterna entre mapa e lista. Em **Configurações**, é possível ocultar o minimapa e reduzir o movimento. O navegador guarda essas preferências.
- Em **Metodologias**, **Governança** e **Rotina** abrem os documentos de apoio da frente selecionada. Uma sugestão por código exige um destino único na mesma frente e, se ambas as páginas informarem área, uma área em comum. **Mostrar detalhes** também dá acesso aos apoios sem vínculo.
- No mapa e no minimapa, os cards com status **Aprovado** ficam em cinza. Os demais usam a cor do status no Notion. Cada documento dentro do card segue o próprio status. As cores são atualizadas na sincronização e os avisos aparecem separadamente.
- No total do mapa, cada documento conta uma vez, mesmo quando está vinculado a várias metodologias. O percentual de aprovação considera os documentos aprovados entre os documentos do recorte. **Avisos** filtra as metodologias que precisam de conferência. Um documento aprovado ainda pode ter um aviso.

## Busca, leitura e histórico

Escolha **Lista** no menu flutuante. Ao alternar entre as visualizações, o mapa recupera o enquadramento e a lista mantém a rolagem, os filtros e as frentes recolhidas. Cada frente reúne as camadas na ordem configurada no servidor. Clique no nome da frente para recolher ou expandir seus documentos. Uma página vinculada a várias frentes aparece uma vez, em um grupo com os nomes dessas frentes.

Use **⌘ K** para buscar no título, no corpo e nos metadados da aba aberta. Combine os filtros de frente, camada, status e avisos. A busca e os filtros expandem os grupos com resultados. Ao limpar tudo, a lista volta a mostrar as frentes que estavam abertas.

- No mapa ou na lista, abra um documento para ler o texto formatado no painel lateral direito. No computador, **Expandir documento** amplia a área de leitura. Use **Esc**, **Fechar documento** ou clique fora do painel para voltar ao ponto de origem. **Markdown** mostra o texto armazenado e o botão de cópia preserva a marcação. **Propriedades** mostra os campos da base. O endereço do leitor abre o mesmo documento neste Mac.
- As menções a páginas importadas abrem no mesmo painel. **Documento anterior** volta à página que continha o link. Quando o Markdown traz um alias como bloco desconhecido, o servidor consulta o bloco na API e reconstrói a menção se conseguir identificar o destino. Um aviso indica conteúdo parcial ou mídia indisponível. **Abrir no Notion** leva ao original.
- Para o status, vale a propriedade da página no Notion. Uma divergência entre essa propriedade e o texto gera um aviso. Cada página tem uma identidade única e um histórico de versões.
- **Histórico privado** reúne as páginas com status **Migrado / arquivar** e as que saíram da consulta dentro das camadas permitidas. Cada aba exibe seu próprio total. A contagem abaixo da busca considera os filtros aplicados.
- Na configuração padrão, os POPs ficam fora da importação. Versões antigas de POPs continuam no SQLite, fora da navegação, do histórico visível, da busca e das fontes de respostas. O Markdown preserva as referências a procedimentos presentes nos documentos originais.

## Perguntar sobre os materiais

Abra **Perguntar** no mapa, na lista ou no leitor. A busca local seleciona até seis trechos de até três documentos a partir das palavras do título, da seção e do conteúdo. Só entram as versões atuais, aprovadas, ativas e completas. No leitor, **Só este documento** restringe a busca à versão atual aprovada, mesmo quando uma versão anterior está aberta. Imagens, blocos de código, conteúdo parcial, parágrafos com mais de mil caracteres e formatação não reconhecida podem ficar de fora.

Para perguntas sobre vínculos, a busca considera relações explícitas do Notion e referências diretas entre documentos elegíveis. A IA recebe o tipo e a direção dos vínculos entre as fontes selecionadas. Somente uma relação explícita de dependência pode sustentar essa conclusão. Sugestões por código ficam fora desses vínculos.

**Origem da resposta** mostra o que foi extraído de cada documento e a relação com a pergunta. Os números entre colchetes ligam o resumo aos trechos. Clique no documento ou no trecho para conferir a citação, os avisos e a afirmação associada. **Abrir versão** leva ao texto consultado. Use as setas para navegar e **Enter** para selecionar.

Nas perguntas de texto com IA, o servidor solicita a interpretação e a síntese na mesma consulta. A síntese aparece quando há uma comparação relevante entre dois ou mais documentos citados. Os botões do bloco abrem as evidências da comparação. O servidor descarta explicações com referências inválidas. Na ausência de uma interpretação válida, **Leitura local** seleciona uma frase do documento e aplica regras simples para contextualizá-la. A comparação local só aparece ao relacionar um limite numérico a uma pendência explícita sobre a mesma métrica. Rever a árvore ou mudar a velocidade não repete a consulta.

### Visualizações no próprio chat

Com **Usar IA** ligado, selecione um dos três atalhos para preencher o campo e edite a pergunta à vontade. Apenas **Enviar pergunta** ou **Enter** inicia a consulta. Também é possível pedir um gráfico, tabela, comparação ou guia com suas palavras.

- **Gráfico** permite trocar a métrica e abrir a linha da versão citada. As barras comparam valores exatos não negativos de mesma unidade, vindos de uma única tabela simples do Notion.
- **Tabela** preserva faixas, tetos e zeros. Uma interrogação na célula aparece como “A definir”. Clique nos cabeçalhos para ordenar ou no nome da linha para conferir a fonte.
- **Guia** agrupa trechos por documento e seção. Quando duas fontes permitem confrontar diretamente um limite numérico com uma pendência sobre o mesmo assunto, o aplicativo identifica a **Comparação local** e abre as duas passagens. O guia apoia a leitura. Ele não decide se uma campanha deve ser pausada.

Alternar a exibição, ordenar, explorar o guia e abrir uma citação não geram cobrança. Um novo envio como “Agora só o ROAS de pausa” usa o recorte da última visualização se as fontes continuarem iguais. O servidor guarda os termos da busca e a seleção em memória por até 15 minutos, com limite de 64 consultas. Outra pergunta com código de documento inicia uma busca nova. A [nota de implementação](docs/ag-ui-no-chat.md) detalha o protocolo e o catálogo de componentes.

### OpenRouter e privacidade

Se o OpenRouter estiver configurado, cada nova conversa começa com **Usar IA** ligado. Para uma visualização, a primeira chamada pode enviar a pergunta mesmo quando a busca não produzir resultados. Uma segunda chamada, quando necessária, recebe até seis trechos aprovados, com título, seção, avisos e as células identificadas. As duas compartilham o limite estimado da pergunta. **Pode haver cobrança**, inclusive pelo trabalho concluído antes de clicar em **Cancelar**. Para consultar apenas o conteúdo local, desligue a opção antes de enviar. A escolha é mantida ao reabrir a mesma conversa. As conversas ficam em memória até recarregar.

A chave `OPENROUTER_API_KEY` fica no servidor. Configure no `.env` também o provedor, o modelo, o tempo limite, o orçamento estimado por pergunta e os preços por milhão indicados no `.env.example`. O servidor confere se cada afirmação cita trechos fornecidos. Esse controle não garante que a interpretação esteja correta. **Resposta da IA** identifica uma resposta gerada pelo modelo. Se o provedor falhar ou as referências forem inválidas, o painel mostra o motivo e identifica os trechos como **Busca local**.

## Armazenamento e acesso

O banco SQLite com índice FTS5, versões e imagens fica em `~/Library/Application Support/MarketingOS/notion.sqlite` no Mac. A credencial do Notion não é gravada no banco nem enviada ao navegador. O servidor escuta apenas em `127.0.0.1`. Qualquer pessoa com acesso à sessão do Mac pode abrir o histórico.

O importador usa [Markdown v2 do Notion](https://developers.notion.com/guides/data-apis/working-with-markdown-content). Armazena imagens PNG, JPEG, WebP, GIF e AVIF de origens permitidas do Notion até 16 MiB por arquivo. Recursos de terceiros não são carregados automaticamente. A visualização preserva o texto de equações e oferece links para anexos.

## Desenvolvimento e validação

Use Node.js 24 e npm. As dependências estão fixadas em `package-lock.json`. Em uma instalação nova, execute `npm ci`. Para desenvolver, use `npm run dev`. O [guia visual do MarketingOS](docs/design-system.md) reúne os padrões do Semantic Zoom e os componentes do Arc.

Execute `npm run check` para compilar e validar a versão oficial, o catálogo e o MVP juntos. A verificação usa Chrome e reserva a porta 5287 para o servidor de testes com armazenamento isolado. Ela cobre a navegação entre os dois ambientes, os indicadores, o Semantic Zoom e as ações da demonstração.

Para compilar separadamente, use `npm run build`. Para servir a versão compilada no atalho, reinicie o servidor com `npm start`. O atalho carrega a pasta compilada em memória com Node.js. Com a versão já compilada, ele dispensa as dependências de desenvolvimento. Se o macOS descarregar a pasta para o iCloud, a abertura seguinte dependerá de baixar os arquivos novamente.

`npm test` valida a importação, a hierarquia, a renderização, a persistência, a busca e as versões. Depois de compilar, deixe a porta 5287 livre e execute `COMPILED=1 npm run test:ui` para iniciar uma cópia isolada com banco em memória e validar os fluxos com Playwright e Chrome.
