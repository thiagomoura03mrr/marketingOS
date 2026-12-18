# Reuniões no MarketingOS

Abra o menu **Transcrição** pelo botão com ondas sonoras no topo do mapa ou da lista. Escolha a origem do áudio ou abra o **Histórico de transcrições**. O [atalho para Reuniões](http://127.0.0.1:5274/#reunioes) abre o painel diretamente. A transcrição acontece **depois de gravar e revisar**. Você pode fechar o painel e usar o mapa durante a reunião. Mantenha a aba do MarketingOS e o servidor abertos. Recarregar ou fechar a aba pode perder uma gravação ainda sem cópia.

## Primeira utilização

1. [Crie uma chave na ElevenLabs](https://elevenlabs.io/app/api/api-keys) com acesso a Speech to Text. Em **Configurar chave**, cole a chave e clique em **Salvar chave**. O acesso e o saldo só são verificados ao transcrever. Para mudar ou remover a chave, abra **Chave configurada**.
2. Abra **Vocabulário** para ajustar as grafias de siglas, campanhas, marcas e produtos. Separe os termos por vírgulas ou linhas e salve. Os termos valem para os próximos envios. A lista inicial inclui ROAS, CAC, CBO, UGC, hold rate e Murano Joias.
3. Peça autorização a todos antes de gravar ou processar uma conversa. Escolha a origem e clique em **Iniciar gravação**, ou use **Importar áudio**.
4. Clique em **Parar e revisar**. Confira o título e o áudio. Para guardar uma cópia, use **Baixar áudio** antes de enviar.
5. Clique em **Transcrever com Scribe v3**. A ElevenLabs recebe o arquivo completo e o vocabulário salvo. Arquivos de vídeo importados também incluem as imagens. A API pode cobrar pela transcrição e pelo uso de termos personalizados. Esvaziar e salvar o vocabulário remove os termos do pedido. Cancelar após o envio pode gerar cobrança. Confira os [preços da API](https://elevenlabs.io/pt/pricing/api).

## Áudio

- **Presencial** usa o microfone selecionado no navegador.
- **Chamada** mistura o microfone com o áudio compartilhado. No Chrome, escolha a aba da reunião e marque a opção de compartilhar áudio. Para obter o som, o navegador também pede acesso à imagem da aba. O gravador salva somente a trilha de áudio. Se o compartilhamento terminar, a gravação para e o trecho capturado fica disponível para revisão.
- A captura de outros aplicativos depende do navegador e do macOS. Se não houver trilha de áudio compartilhado, a gravação da chamada não começa. Abra a reunião no Chrome ou importe uma gravação pronta.
- O gravador para após 3 horas ou ao se aproximar de 200 MiB. O servidor aceita arquivos de até 200 MiB em MP3, M4A, MP4, WebM, WAV, OGG, Opus, FLAC ou AAC. O navegador pode não reproduzir todos esses formatos na prévia.
- Se a transcrição falhar, o áudio permanece disponível na aba para baixar ou tentar novamente. Não há reenvio automático. Uma nova chamada após falha pode ser cobrada pelo provedor.

## Resumo da reunião

1. Abra uma transcrição e clique em **Gerar resumo**. Confira o aviso e selecione **Gerar com IA**. Cada geração pode consumir créditos. A aba pode continuar em uso enquanto o resumo é preparado.
2. No cartão, passe o ponteiro sobre o horário ou toque nele para conferir a fala original. Use **Esc** para fechar a citação. **Ver transcrição** volta ao texto completo e permite editar os nomes dos falantes.
3. Marque as tarefas concluídas no cartão. O histórico guarda o resumo e as marcações neste Mac. O botão de cópia inclui as notas e a lista de tarefas em Markdown.
4. **Gerar resumo novamente** substitui o resumo após uma resposta válida. Só tarefas com o mesmo texto, fala, responsável e prazo mantêm a marca de conclusão. Se a solicitação falhar, **Ver resumo anterior** recupera o último resultado.

O resumo usa a configuração do OpenRouter do MarketingOS (`OPENROUTER_API_KEY` e `STUDIO_AI_*`). O servidor envia as falas completas da reunião escolhida com índices e identificadores de falantes. Não inclui áudio, título, nomes editados ou documentos do Notion. As próprias falas podem conter nomes e informações privadas. Se o pedido completo ultrapassar o limite de tamanho ou o orçamento estimado, o servidor avisa antes do envio. Revise decisões, responsáveis e prazos nas citações antes de agir.

## Consulta e privacidade

O [Scribe v3](https://elevenlabs.io/docs/eleven-api/guides/how-to/speech-to-text/batch/number-and-language-options) recebe português como idioma principal, inglês como secundário, números em dígitos e separação de falantes. O [vocabulário](https://elevenlabs.io/docs/eleven-api/guides/how-to/speech-to-text/batch/keyterm-prompting) admite até 1.000 termos, cada um com até 5 palavras e 50 caracteres. Revise siglas, valores e atribuição de falas antes de usar a transcrição.

A busca do histórico consulta títulos e falas. No leitor, use **Falas** para ver horários e ajustar os nomes dos participantes. **Original** preserva o texto fornecido pela ElevenLabs. Copiar e baixar TXT incluem o conteúdo completo da visualização selecionada, mesmo durante uma busca. Excluir remove a transcrição, os nomes, o resumo e as tarefas locais. Downloads, documentos no Notion e dados mantidos pelos provedores não são afetados.

O servidor local salva o histórico e o vocabulário em `~/Library/Application Support/MarketingOS/meetings.sqlite`. Os dados ficam fora do índice de documentos aprovados, do chat com OpenRouter e da sincronização do Notion. O áudio é preparado em uma pasta temporária privada e removido ao terminar o pedido. A [política da API](https://elevenlabs.io/docs/api-reference/speech-to-text/convert) permite retenção no provedor. Esta integração usa o comportamento padrão.

A chave cadastrada no painel fica no arquivo local `elevenlabs.key` na mesma pasta, legível e gravável pelo usuário do Mac (0600), sem criptografia própria. O servidor nunca devolve a chave. Qualquer pessoa com acesso à sessão do Mac pode consultar reuniões e usar a integração. Para gerenciar a chave pelo ambiente, defina `ELEVENLABS_API_KEY` no processo ou no `.env` local. Essa opção tem precedência sobre o arquivo privado. Nunca use o prefixo `VITE_` para credenciais. O modo de testes `--isolated` usa um banco em memória, ignora as credenciais reais e desabilita o cadastro de chaves.
