# Design system do MarketingOS

## Interface oficial, MVP e catálogo

Abra **Configurações → Design System** ou acesse a [visão geral](http://127.0.0.1:5274/#design-system). A [versão oficial](http://127.0.0.1:5274/#metodologias), o [MVP](http://127.0.0.1:5274/#mvp) e o catálogo usam as mesmas variáveis em `:root`. O menu, o cabeçalho, o mapa, a lista, o leitor e os painéis recebem o tema desde a primeira renderização. A operação usa `.ds-workspace`. O catálogo e a demonstração usam `.ds-preview`.

- Use ⌘K ou Ctrl+K para buscar páginas e tokens. Em Cores, clique no nome para copiar a variável e no valor para copiar o código. Em Tipografia, digite uma frase para compará-la em nove tamanhos.
- O catálogo, a interface e a exportação **Tokens CSS** usam o mesmo [arquivo de tokens](../src/design-system/preview/tokens.css). O download preserva o arquivo com as variáveis em `:root`. As fontes precisam estar disponíveis no projeto de destino.
- Os neutros, as superfícies e as medidas seguem o material de referência. Newsreader e Inter são alternativas locais às fontes estimadas. Estados de interação, avisos e sombras sem medição estão identificados no catálogo.
- Os [indicadores de mídia](http://127.0.0.1:5274/#design-system/analise) usam uma série fictícia de 2026. O menu acompanha o mês escolhido e o ícone de olho oculta valores. O [assistente](http://127.0.0.1:5274/#design-system/assistente) simula respostas, anexos e ditado. Os registros manuais em [fontes](http://127.0.0.1:5274/#design-system/fontes) duram até sair da tela.

Os [testes da prévia](../tests/design-preview.spec.ts) cobrem o retorno ao tema atual, o download, a cópia, o menu no celular e as simulações locais. [Ver captura da visão geral](./design-system-preview.png).

## Barra lateral

A operação compartilha a marca, os botões de busca e privacidade, o resumo de mídia e o menu móvel com o MVP. O conteúdo é diferente em cada ambiente.

- A [barra oficial](../src/WorkspaceFrame.tsx) contém as visualizações da base e o painel de reuniões. A lupa abre a busca de documentos. Ajuda e configurações ficam no rodapé. O histórico, a câmera e os filtros são os mesmos do seletor de visualização do mapa.
- [SidebarMetrics](../src/design-system/Frame.tsx) recebe um relatório opcional. Sem relatório, os valores ficam em **—**, com a barra vazia e sem links para resultados. Só a [prévia](../src/design-system/preview/Frame.tsx) fornece a série de exemplo ao catálogo e ao MVP.
- A barra ocupa 25% da janela, com largura mínima de 304 px e máxima de 408 px. Até 960 px, o menu abre como diálogo. O estado da barra oficial é independente do cenário salvo na aba do MVP.
- [Testes da lateral](../tests/workspace-sidebar.spec.ts) cobrem essa separação, a troca de telas, a retomada de foco e a navegação móvel. `npm run check` valida os dois ambientes e o catálogo na mesma compilação.

## Tema em uso

O [Semantic Zoom](https://uiarc.dev/components/blocks/semantic-zoom) organiza a navegação espacial. O [mapa da base](http://127.0.0.1:5274/#metodologias) e o [mapa do MVP](http://127.0.0.1:5274/#mvp/mapa) compartilham câmera, minimapa, tour, gestos, atalhos e painel de detalhes. A demonstração mantém seus próprios documentos, histórico e ações.

O canvas usa Newsreader nos títulos, Inter nos metadados e uma versão compacta em espaços estreitos. O fundo usa `--surface-page`, as frentes usam `--surface-sunken` e os cartões partem de `--surface-card`. Aprovado mantém o cinza neutro mesmo com avisos. As etapas em revisão usam a cor de status e um símbolo. Ao aproximar, cada documento revela seus próprios trechos e seu estado. A barra de progresso do cartão indica aprovação quando existem vários documentos.

O [teste do mapa](../tests/semantic-demo.spec.ts) compara as duas superfícies e verifica as transições entre conhecimento, leitura, lista e decisão. [Ver a tela da demonstração](./marketingos-mapa.png).

[Mapa de metodologias](http://127.0.0.1:5274/#metodologias) · [Documentos](http://127.0.0.1:5274/#documentos)

## Onde editar

| Arquivo | O que controla |
| --- | --- |
| [tokens.css](../src/design-system/tokens.css) | Nomes usados pelos componentes da operação, cores do Notion e tempos de animação. A escala compartilhada vem de [preview/tokens.css](../src/design-system/preview/tokens.css). |
| [base.css](../src/design-system/base.css) | Tipografia global, foco visível, seleção e movimento reduzido. |
| [components.css](../src/design-system/components.css) | Barras, ações, campos, estados, listas e espaçamento das páginas. |
| [palette.ts](../src/arc/palette.ts) | Leitura dos mesmos valores para o canvas. O mapa atualiza a paleta quando muda o tema. |
| [ui.tsx](../src/ui.tsx) | Ação de pergunta, ícones por camada, filtros e estados vazios. |
| [src/arc](../src/arc) | Componentes do Arc adaptados à plataforma, com os [tempos e curvas de animação](../src/arc/motion-tokens.ts). |

## Hierarquia visual da biblioteca e dos controles

| Uso | Padrão |
| --- | --- |
| Fundo e níveis | `--surface` nas páginas e nos painéis. `--surface-raised` em cabeçalhos e menus. `--surface-muted` para o próximo nível. |
| Controles flutuantes | `.toolbar-surface` combina `--glass`, `--edge`, `--blur` e `--float-shadow`. A borda tem 1 px. O raio padrão da biblioteca é de 6 px. O mapa usa o raio de 8 px do catálogo. |
| Medidas | `--control` de 32 px, `--control-inner` de 26 px e `--control-gap` de 8 px. O mapa começa com margem de 16 px e reduz para 12 px em telas estreitas. Os controles do MVP usam 32 px. |
| Tipografia | Newsreader nos títulos de página em 36 px e nos títulos de painéis em 24 px. Inter na interface e na leitura em 14 px, nos controles em 12 a 14 px e nos metadados em 11 a 12 px. |
| Texto | `--foreground` para a informação principal, `--text-secondary` para contexto, `--text-muted` para apoio e `--text-reading` para passagens longas. |
| Ações | `.btn.primary` destaca a ação principal em fundo claro. `.btn` atende ações secundárias. `.btn.sm` cabe em grupos compactos. `.btn.destructive` identifica ações destrutivas. |
| Páginas e listas | `.page-sheet` limita a largura a 1200 px. Use ScrollArea para a rolagem. Alinhe colunas com `.data-list`, `.data-head` e `.data-row`. Em telas estreitas, leve os metadados para baixo do título. |

## Cor e significado

- O atributo `data-kind` define `--kind-color`. Metodologia usa `--accent-flow`, Governança usa `--text-emphasis` e Rotina usa `--status-warning-text`. Combine a cor com o ícone e o nome do tipo.
- O [estado editorial](../src/notion/status.ts) mantém Aprovado em cinza e respeita a cor da opção do Notion nos outros estados. Os avisos são independentes. Use `--success` para uma operação concluída, `--warning` para avisos e `--danger` para erros.
- Preserve as marcações de cor do conteúdo importado do Notion. A interface que o cerca segue o tema da plataforma.

## Como escolher um componente

Para novos fluxos, procure primeiro a interação no [catálogo do Arc](https://uiarc.dev/components/drawer). Reutilize a adaptação local quando ela existir. Ao trazer uma nova peça, registre a origem no arquivo, conecte os estilos aos tokens acima e mantenha a lógica de negócio na tela que a utiliza.

| Necessidade | Componentes |
| --- | --- |
| Navegar e executar ações | Use [WorkspaceMenu](../src/WorkspaceMenu.tsx) para manter Mapa e Lista no menu flutuante inferior. A barra superior agrupa busca e transcrição. Mantenha a pergunta junto da área de trabalho. |
| Alternar visualização ou preferência | SegmentedControl para opções exclusivas e Switch para ligar e desligar. |
| Filtrar e selecionar | DropdownMenu para filtros e ações. Select mantém a seleção nativa e os grupos de opções de documentos e versões. |
| Buscar | SearchField em Documentos. Use o mesmo campo para a busca pelo teclado. |
| Navegar na lista | Agrupe por frente e organize as camadas na ordem Metodologias, Governança e Rotinas. Exiba apenas as seções com resultados. |
| Sincronizar | Mantenha a conexão com o Notion, os controles de sincronização e o acesso à base em Configurações. |
| Abrir um painel | Drawer à direita para leitura, ajuda, configurações e perguntas. O cabeçalho permite arrastar para fechar quando há movimento. |
| Ler | Use [DocumentDrawer](../src/notion/DocumentDrawer.tsx) para exibir NotionReader sobre o mapa ou a lista. Preserve a posição da tela de origem e devolva o foco ao acionador quando o painel fechar. |
| Conversar | ChatThread e ChatComposer para ler e enviar perguntas. |
| Acompanhar o agente | [Text Shimmer](https://uiarc.dev/r/text-shimmer.json) acompanha as etapas reais. Button permite cancelar o pedido. |
| Comparar documentos e métricas | [Bar Chart](https://uiarc.dev/r/bar-chart.json) e [Sortable Data Table](https://uiarc.dev/r/sortable-data-table.json) usam as células recuperadas. SegmentedControl troca a apresentação e Select escolhe a métrica. |
| Explorar um guia | [Accordion](https://uiarc.dev/r/accordion.json) agrupa as citações com Badge e Button. Alert sinaliza valores pendentes na comparação. |
| Mostrar estado | Badge para contagem, Skeleton ao carregar, EmptyState sem resultados, Alert para aviso persistente e Toast para confirmação breve. |

## Exemplo de uso

```tsx
import { Button } from './arc/button'
import { Drawer, DrawerContent, DrawerTrigger } from './arc/drawer'

export function Details({ text }: { text: string }) {
  return (
    <Drawer>
      <DrawerTrigger asChild>
        <Button>Ver detalhes</Button>
      </DrawerTrigger>
      <DrawerContent title="Detalhes">
        <div className="page-sheet">{text}</div>
      </DrawerContent>
    </Drawer>
  )
}
```

## Validação

Confira a tela em largura de celular e desktop. Use Tab para percorrer os controles, setas nas opções, Enter para escolher e Esc para fechar. O foco deve voltar ao acionador. Mantenha os nomes acessíveis quando os rótulos forem ocultos. Respeite a preferência de movimento reduzido do sistema e a escolha em Configurações.

Ao migrar uma tela para a versão oficial, mantenha a rota correspondente em `#mvp` com o cenário de exemplo. Compartilhe os componentes visuais e passe os dados e as ações de cada ambiente por propriedades. Os [testes do MVP](../tests/demo.spec.ts) verificam a navegação em seis larguras de tela e detectam chamadas às APIs da operação durante a simulação.

Execute `npm run check` para compilar e rodar os testes de lógica e de interface. A [verificação visual automatizada](../tests/design-system.spec.ts) compara estilos computados no mapa e na biblioteca, testa o tema nos painéis e verifica foco e largura no celular.
