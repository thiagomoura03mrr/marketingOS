import {
  audiences,
  distribution,
  frequencyRange,
  frequencyWindows,
  type CaseId,
  type Front,
  type State,
} from './model'

export const pages = {
  hoje: 'Hoje',
  decisoes: 'Decisões',
  criativos: 'Criativos',
  resultados: 'Resultados',
  assistente: 'Assistente',
  mapa: 'Mapa e lista',
  reunioes: 'Reuniões',
  murano: 'Sobre a Murano',
  fontes: 'Fontes de informação',
}
export type Page = keyof typeof pages
export const navigation: [string, Page[]][] = [
  ['Operação', ['hoje', 'decisoes', 'criativos', 'resultados', 'assistente']],
  ['Conhecimento', ['mapa', 'reunioes', 'murano', 'fontes']],
]
export const link = (path = '') => '#mvp' + (path && path !== 'hoje' ? '/' + path : '')
export const decisionLink = (id: CaseId) => link('decisoes/' + id)

export type DocStatus = 'Aprovado' | 'Rascunho' | 'Precisa de alteração' | 'A construir'
export type Method = {
  key: string
  code: string
  title: string
  version: number
  status: DocStatus
  front: Front
  excerpt: string
  info: string
  related?: CaseId
}
const meta = (
  code: string,
  title: string,
  status: DocStatus,
  version: number,
  excerpt: string,
  info: string,
  related?: CaseId,
): Method => ({ key: code.toLowerCase(), code, title, status, version, excerpt, info, front: 'meta', related })

// Títulos, versões e excertos curtos da cópia local de 18/12. O campo info é orientação da demonstração.
export const methods: Method[] = [
  meta(
    'M01',
    'Contas de anúncio e funções',
    'Aprovado',
    1,
    'Definir o papel de cada conta e o que pode ou não rodar em cada uma.',
    'Confira a conta antes de escolher o critério de mídia.',
  ),
  meta(
    'M02',
    'Estrutura de campanhas',
    'Precisa de alteração',
    4,
    'Definir a estrutura padrão de cada tipo de campanha.',
    'A revisão da estrutura está em aberto.',
  ),
  meta(
    'M03',
    'Alocação de verba',
    'Precisa de alteração',
    2,
    'Definir quanto da verba vai para cada conta, campanha e público.',
    'Há alternativas para períodos sem lançamento. Aguarde a revisão antes de aplicar uma distribuição.',
    'vencedor',
  ),
  meta(
    'M04',
    'Metas, KPIs e fonte da verdade',
    'Aprovado',
    2,
    'Criativo vencedor: investimento relevante com ROAS acima de 5.',
    'Faltam a fonte oficial, a janela de atribuição e o ROAS de escala ADV.',
    'vencedor',
  ),
  meta(
    'M05',
    'Nomenclatura',
    'Aprovado',
    1,
    'Estabelecer um padrão de nomes para campanhas, conjuntos e anúncios.',
    'Preserve os identificadores ao comparar o board e a conta.',
  ),
  meta(
    'M06',
    'Públicos',
    'Aprovado',
    1,
    'Definir quais públicos usar em cada tipo de campanha e quando.',
    'A classificação do público orienta a leitura de frequência.',
    'frequencia',
  ),
  meta(
    'M07',
    'Gerenciamento de frequência',
    'Aprovado',
    1,
    'Orientar a análise de frequência nas campanhas de Prospecting e Remarketing.',
    'A janela precisa de alcance único da campanha. A faixa orienta a investigação de criativos e público.',
    'frequencia',
  ),
  meta(
    'M08',
    'O que é um criativo vencedor',
    'Rascunho',
    2,
    'Investir pelo menos 10% da verba da campanha',
    'O rascunho considera 14 dias e deixa o ROAS em aberto. A v1 está no histórico. Nenhuma delas define a janela oficial vigente.',
    'vencedor',
  ),
  meta(
    'M09',
    'Atribuição incremental',
    'Aprovado',
    1,
    'Documentar o entendimento e o uso da atribuição incremental.',
    'Receita atribuída isoladamente não comprova incremento.',
  ),
  meta(
    'Rotina',
    'Rotinas · diária, semanal e mensal',
    'Rascunho',
    1,
    'saber o que acontece e quando.',
    'Revisar prazos com o responsável.',
  ),
  meta(
    'Governança',
    'Alçadas e aprovações',
    'A construir',
    1,
    'deixar claro o que o gestor decide sozinho e o que precisa de aprovação.',
    'Nenhuma autorização de execução é concedida pela demonstração.',
  ),
  meta(
    'Auditoria',
    'Checklist de auditoria semanal',
    'A construir',
    1,
    'revisar em poucos minutos se tudo foi executado conforme os POPs, sem precisar falar com o gestor.',
    'Definir as evidências necessárias para marcar cada item.',
  ),
  meta(
    'Contingência',
    'Contingência',
    'A construir',
    1,
    'saber o que fazer quando algo quebra, sem improviso.',
    'Registrar responsáveis e procedimentos antes de usar.',
  ),
  {
    key: 'crm01',
    code: 'M01',
    title: 'Públicos de CRM',
    version: 1,
    status: 'Aprovado',
    front: 'crm',
    excerpt: '',
    info: 'O documento está sem corpo. Definir evento de entrada, consentimento, exclusões e período de recompra.',
    related: 'crm',
  },
]
export const investmentClause = 'Investimento relevante: entre 10% e 20% do orçamento total da campanha.'
export const roasCriteria: [string, string][] = [
  ['ROAS mínimo para pausa · Conta 04', '4×'],
  ['ROAS mínimo para pausa · Conta 05', '8×'],
  ['ROAS para escalar ADV', 'A definir'],
]

// The deep zoom shows exactly the same rules as the reader. The scenario never rewrites them.
export function methodSections(m: Method) {
  if (!m.excerpt) return []
  const heading = m.key === 'm04' ? 'Criativo vencedor' : m.key === 'm08' ? 'Critérios em revisão' : 'Objetivo'
  const sections = [{ heading, text: m.excerpt }]
  if (m.key === 'm07') {
    for (const audience of audiences)
      sections.push({
        heading: audience,
        text: frequencyWindows.map((days) => days + ' dias · ' + frequencyRange(audience, days)).join('   /   '),
      })
  }
  if (m.key === 'm04') {
    sections.push({ heading: 'Investimento relevante', text: investmentClause })
    sections.push({
      heading: 'Pausa e escala',
      text: roasCriteria.map(([key, value]) => key + ' · ' + value).join(' / '),
    })
  }
  return sections
}
export const method = (key: string) => methods.find((m) => m.key === key)!
export const version = (m: Method) => m.code + ' v' + m.version

export const meetings = [
  {
    id: 'midia',
    title: 'Revisão de mídia e oferta',
    date: '18 dez 2026',
    duration: '24 min',
    team: 'Thiago e Alan',
    description: 'O time quer conferir o ROAS de Natal e o peso de cada promessa antes de liberar verba.',
    lines: [
      {
        time: '03:12',
        name: 'Alan',
        text: 'O anúncio do colar de coração está com retorno alto. Ainda precisamos validar qual janela vamos usar.',
        doc: 'm04',
        id: 'vencedor' as CaseId,
        proposal: 'Registrar a janela e a fonte de ROAS do anúncio antes de classificá-lo.',
      },
      {
        time: '12:42',
        name: 'Thiago',
        text: 'E se a gente usasse um ROAS de referência só durante a oferta de Natal? Depois voltamos para a regra normal.',
        doc: 'm04',
        id: 'vencedor' as CaseId,
        proposal:
          'Durante a oferta de Natal, comparar o ROAS observado com a margem da oferta antes de propor escala. Manter a regra atual até a validação.',
      },
      {
        time: '18:05',
        name: 'Alan',
        text: 'Vamos testar a mesma joia para uso pessoal também, com a mesma página e o mesmo preço.',
        doc: 'm08',
        id: 'conceitos' as CaseId,
        proposal: 'Comparar criativos em pares, mantendo produto, oferta, página e público constantes.',
      },
    ],
  },
  {
    id: 'crm',
    title: 'Planejamento do guia de presentes',
    date: '17 dez 2026',
    duration: '16 min',
    team: 'Thiago e equipe de CRM',
    description: 'A equipe propôs excluir compras recentes da comunicação de Natal.',
    lines: [
      {
        time: '04:36',
        name: 'Thiago',
        text: 'Vamos conferir quantas pessoas ficam na lista se tirarmos quem comprou nos últimos trinta dias.',
        doc: 'crm01',
        id: 'crm' as CaseId,
        proposal:
          'Exigir consentimento de e-mail e excluir quem comprou nos últimos 30 dias. Conferir a lista antes da aprovação.',
      },
    ],
  },
]
export type Line = (typeof meetings)[number]['lines'][number]

export function sources(s: State) {
  const { pending } = distribution(s.labels)
  return {
    dashboard: {
      title: 'Dashboard Gestão',
      subtitle: 'Pedidos, investimento e receita atribuída',
      status: 'Parcial',
      time: '18 dez · 13h00',
      body: 'A série mensal usa atribuição exclusiva por pedido em três canais. Dezembro cobre os dias 1 a 18. A referência de 4× é ilustrativa. O BP da Murano está fora da demonstração.',
      link: 'resultados',
      action: 'Análise de mídia',
    },
    meta: {
      title: 'Meta Ads',
      subtitle: 'Conta 04 · investimento e retorno',
      status: 'Parcial',
      time: '18 dez · 12h50',
      body:
        (s.collected
          ? 'Frequência disponível por campanha para 7, 14 e 30 dias. '
          : 'Falta o alcance único da campanha em cada janela. ') +
        'A receita do Meta e a receita de último clique da loja podem incluir os mesmos pedidos. A janela oficial e o orçamento histórico do A12 aguardam validação.',
      link: 'decisoes/frequencia',
      action: 'Investigar frequência',
    },
    board: {
      title: 'Board de criativos',
      subtitle: 'Natal em prata · anúncios e peças',
      status: !s.complete ? 'Coleta incompleta' : pending.length ? 'Em revisão' : 'Completo',
      time: '18 dez · 12h45',
      body:
        (s.complete
          ? 'Duas páginas recebidas. Seis anúncios rastreados entre 4 e 17 de dezembro. ' +
            pending.length +
            ' com classificação pendente.'
          : 'Uma de duas páginas recebida. O total da campanha e as participações estão indisponíveis.') +
        ' A verba vem das mesmas linhas de anúncio, sem ajuste adicional de imposto.',
      link: 'criativos',
      action: 'Abrir campanha',
    },
    shopify: {
      title: 'Shopify',
      subtitle: 'Loja · sessões e pedidos',
      status: 'Parcial',
      time: '18 dez · 12h40',
      body: 'Pedidos por sessão do Colar Elos, em duas semanas fechadas. Há cortes por dispositivo. Faltam origem por dispositivo e disponibilidade de estoque por variante.',
      link: 'decisoes/cro',
      action: 'Ver conversão',
    },
    klaviyo: {
      title: 'Klaviyo',
      subtitle: 'Guia de presentes · perfis agregados',
      status: 'Parcial',
      time: '18 dez · 11h30',
      body: 'Apenas contagens agregadas para os cenários de 7 e 30 dias. A definição do segmento está pendente. Nenhum endereço de cliente ou envio é usado aqui.',
      link: 'decisoes/crm',
      action: 'Comparar segmentos',
    },
    notion: {
      title: 'Notion',
      subtitle: '14 documentos · Meta Ads e CRM',
      status: 'Recorte local',
      time: '18 dez · 13h21',
      body: 'Excertos selecionados de 14 documentos. A aprovação editorial não garante que a regra esteja completa. O Notion segue como local de escrita. Propostas ficam separadas do texto vigente.',
      link: 'mapa/lista',
      action: 'Ver documentos',
    },
    calendar: {
      title: 'Calendário comercial',
      subtitle: 'Natal em prata · oferta e vigência',
      status: 'Exemplo',
      time: '18 dez · 09h00',
      body:
        s.brand.offer +
        ', até ' +
        s.brand.end.split('-').reverse().join('/') +
        '. Confirmar estoque e prazo de entrega por CEP antes de comunicar uma promessa.',
      link: 'murano',
      action: 'Ver oferta',
    },
  }
}
export type SourceKey = keyof ReturnType<typeof sources>
