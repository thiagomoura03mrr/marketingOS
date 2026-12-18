const fold = (q: string) => q.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
const presentation = /\b(?:graficos?|tabelas?|matriz|quadro|barras)\b/
const guide =
  /\b(?:guias?|checklist|roteiro|passo a passo|criterios?|fluxograma|regras|divergencias?|criativo vencedor)\b/
export function wantsGuide(question: string) {
  const q = fold(question)
  return !presentation.test(q) && guide.test(q)
}

export function visualRequest(question: string, hasPrevious: boolean) {
  const q = fold(question)
  const same =
    /^(?:agora\b|so\b|apenas\b|somente\b|e (?:o|a|os|as|se|em)\b|filtre\b|troque\b|transforme\b|mude\b|converta\b|remova\b|inclua\b|adicione\b|(?:mostre |coloque )?em (?:uma? )?(?:tabela|grafico)\b)|\b(?:isso|disso|anterior|mesm[ao]s? (?:dados|fontes|contas))\b/
  if (hasPrevious && !/\bm[ -]?\d+\b/.test(q) && same.test(q)) return 'continue'
  return presentation.test(q) ||
    guide.test(q) ||
    /\b(?:compar\w*|visualiz\w*|frequencias?|metas por conta|contas? 0?4 e 0?5|dashboard|painel)\b/.test(q)
    ? 'visual'
    : 'standard'
}
