import { useState } from 'react'
import { ChevronRight, RefreshCw } from 'lucide-react'
import { AdRow, SpendMix } from './Creatives'
import {
  ads,
  amount,
  conversion,
  dateLabel,
  devices,
  distribution,
  frequency,
  number,
  percent,
  segment,
  winner,
  type Attribution,
  type Audience,
  type CaseId,
  type WindowSize,
} from './model'
import { Facts, Jump, Photo, Select, useDemo } from './ui'

function Concepts() {
  const { state, open } = useDemo()
  const { pending } = distribution(state.labels)
  return (
    <>
      <section>
        <h2>Verba rastreada</h2>
        <SpendMix />
      </section>
      {state.complete && (
        <section>
          <div className="ds-heading">
            <h2>{pending.length ? 'Por classificar' : 'Peças revisadas'}</h2>
            <Jump path="criativos">Ver todas</Jump>
          </div>
          {pending.length ? (
            <div className="dsx-card mo-list">
              {pending.map((ad) => (
                <AdRow ad={ad} key={ad.id} />
              ))}
            </div>
          ) : (
            <div className="mo-strip">
              {ads.map((ad) => (
                <button key={ad.id} aria-label={ad.name} onClick={() => open({ kind: 'ad', id: ad.id })}>
                  <Photo ad={ad} decorative />
                </button>
              ))}
            </div>
          )}
        </section>
      )}
      <section>
        <h2>Contexto da oferta</h2>
        <p className="mo-text">
          {state.brand.offer} até {dateLabel(state.brand.end)}. A concentração em presentes pode ser intencional no
          Natal. Para testar outra promessa, mantenha o mesmo produto, público, preço e página.
        </p>
      </section>
    </>
  )
}

function Winner() {
  const { state, change, open } = useDemo()
  const w = winner(state)
  return (
    <>
      <button className="mo-piece" onClick={() => open({ kind: 'ad', id: 'A12' })}>
        <Photo ad={ads[0]} variant="is-wide" />
        <span className="mo-line">
          A12 · Um coração de prata
          <ChevronRight />
        </span>
      </button>
      <section>
        <div className="ds-heading">
          <h2>Atribuição</h2>
          <Select<Attribution>
            label="Modelo de atribuição"
            value={state.attribution}
            onSelect={(attribution) => change({ attribution })}
            options={['Meta Ads', 'Last click da loja']}
          />
        </div>
        <Facts
          items={[
            ['Receita atribuída', amount(w.revenue)],
            ['Investimento do anúncio', amount(ads[0].spend)],
            ['ROAS observado', number(w.roas) + '×'],
            ['Critério acima de 5×', w.roas > 5 ? 'Atingido' : 'Não atingido'],
          ]}
        />
        <p className="mo-note">Os modelos podem atribuir o mesmo pedido. Compare os retornos separadamente.</p>
      </section>
      <section className="mo-stack">
        <h2>Investimento relevante</h2>
        <p className="mo-text">
          A M04 usa de 10% a 20% do orçamento da campanha. Os R$ 10 mil da galeria são gasto rastreado. Falta o
          orçamento histórico dos mesmos dias.
        </p>
        <Select
          label="Simular orçamento histórico"
          value={String(state.budget ?? '')}
          options={[
            ['', 'Sem orçamento confirmado'],
            ['8000', 'Simular R$ 8.000'],
            ['15000', 'Simular R$ 15.000'],
          ]}
          onSelect={(v) => change({ budget: v ? Number(v) : null })}
        />
        {w.share !== null && (
          <div className="ds-callout" aria-live="polite">
            <div>
              {percent(w.share)} do orçamento · {w.inRange ? 'Dentro' : 'Fora'} da faixa
              <small>
                {w.roas > 5 && w.inRange
                  ? 'Os dois critérios numéricos seriam atendidos neste cenário.'
                  : 'O cenário não atende aos dois critérios.'}
              </small>
            </div>
          </div>
        )}
      </section>
      <section>
        <h2>O que falta para escalar</h2>
        <p className="mo-text">
          Ainda é preciso definir a janela, a fonte oficial e a meta de escala ADV. Os mínimos de pausa de 4× na Conta
          04 e 8× na Conta 05 têm outra função.
        </p>
      </section>
    </>
  )
}

function Frequency() {
  const { state, change } = useDemo()
  const f = frequency(state)
  const scale = Math.max(8, f.max * 1.25)
  return (
    <>
      <section className="mo-stack">
        <h2>Frequência da campanha</h2>
        <div className="mo-tools">
          <Select<Audience>
            label="Público da campanha"
            value={state.audience}
            onSelect={(audience) => change({ audience })}
            options={['Prospecção', 'Remarketing']}
          />
          <Select
            label="Janela de frequência"
            value={String(state.days)}
            onSelect={(v) => change({ days: Number(v) as WindowSize })}
            options={[
              ['7', '7 dias'],
              ['14', '14 dias'],
              ['30', '30 dias'],
            ]}
          />
        </div>
        <div className="mo-box mo-meter" aria-live="polite">
          <div className="mo-line">
            <h2>{f.value ? number(f.value) + '×' : '—'}</h2>
            <span>{f.diagnosis}</span>
          </div>
          <div className="mo-axis" aria-hidden>
            <i
              style={{
                left: ((f.min ?? 0) / scale) * 100 + '%',
                width: ((f.max - (f.min ?? 0)) / scale) * 100 + '%',
              }}
            />
            {f.value && <b style={{ left: (f.value / scale) * 100 + '%' }} />}
          </div>
          <div className="mo-line">
            <small>0</small>
            <span className="mo-note">M07 · {f.range}</span>
            <small>{number(scale)}×</small>
          </div>
        </div>
        <Facts
          items={[
            ['Impressões', number(f.impressions)],
            ['Alcance único da campanha', state.collected ? number(f.reach) : '—'],
            ['Frequência na janela', f.value ? number(f.value) + '×' : '—'],
          ]}
        />
        <p className="mo-text">
          {state.collected
            ? 'Dividimos as impressões pelo alcance único da campanha na janela completa. Troque o público para comparar a mesma medição com outra faixa.'
            : 'O alcance diário da conta pode contar a mesma pessoa várias vezes. Falta a medição agregada desta campanha.'}
        </p>
        <button
          className="ds-button"
          onClick={() =>
            change(
              { collected: !state.collected },
              {
                id: 'frequencia',
                title: state.collected ? 'Coleta inicial restaurada' : 'Alcance agregado disponível',
                detail: 'C12 · janelas de 7, 14 e 30 dias · cenário simulado',
              },
            )
          }
        >
          <RefreshCw />
          {state.collected ? 'Restaurar coleta inicial' : 'Simular coleta de alcance'}
        </button>
      </section>
      <section>
        <h2>Como interpretar</h2>
        <p className="mo-text">
          {!f.value
            ? 'Aguarde a medição para avaliar o intervalo da M07.'
            : f.value > f.max
              ? 'Revise a variedade dos criativos e o tamanho do público. Antes de pausar, compare a evolução do custo por pedido.'
              : 'A medição está dentro da referência para este público. Acompanhe o custo por pedido e a conversão.'}
        </p>
      </section>
    </>
  )
}

function Segment() {
  const { state, change } = useDemo()
  const counts = segment(state)
  return (
    <>
      <section className="mo-stack">
        <h2>Guia de presentes</h2>
        <p className="mo-text">
          Teste um público para a campanha de Natal. As exclusões são sequenciais para evitar descontar o mesmo perfil
          duas vezes.
        </p>
        <Select
          label="Excluir compras recentes"
          value={String(state.exclusion)}
          options={[
            ['7', 'Excluir compras dos últimos 7 dias'],
            ['30', 'Excluir compras dos últimos 30 dias'],
          ]}
          onSelect={(v) => change({ exclusion: Number(v) as 7 | 30 })}
        />
        <div className="mo-box" aria-live="polite">
          <h2>{number(counts.eligible)} contatos elegíveis</h2>
          <div className="mo-volume">
            <span style={{ width: percent(counts.eligible / counts.total).replace(',', '.') }} />
          </div>
          <span className="mo-note">{percent(counts.eligible / counts.total)} do público inicial · simulação</span>
        </div>
        <Facts
          items={[
            ['Perfis iniciais', number(counts.total)],
            ['Sem consentimento', '−' + counts.blocked],
            ['Com compra recente', '−' + counts.purchased],
            ['Elegíveis', number(counts.eligible)],
          ]}
        />
      </section>
      <section>
        <h2>Antes de comunicar</h2>
        <p className="mo-text">
          A M01 de CRM ainda está vazia. Registre o evento de entrada, a regra de exclusão e a data de corte. Os
          perfis são agregados e não há envio disponível.
        </p>
      </section>
    </>
  )
}

function Conversion() {
  const [split, setSplit] = useState(false)
  const before = conversion('before'),
    after = conversion('after')
  return (
    <>
      <section className="mo-stack">
        <h2>Colar Elos</h2>
        <p className="mo-text">
          Pedidos por sessão da página em duas semanas fechadas, com 10 mil sessões em cada semana.
        </p>
        <div className="mo-box">
          {(
            [
              ['4 a 10 dez', before],
              ['11 a 17 dez', after],
            ] as const
          ).map(([label, rate]) => (
            <div key={label}>
              <div className="mo-line">
                <span>{label}</span>
                <span>{percent(rate)}</span>
              </div>
              <div className="mo-volume">
                <span style={{ width: (rate / Math.max(before, after)) * 100 + '%' }} />
              </div>
            </div>
          ))}
        </div>
        <button className="ds-button" aria-expanded={split} onClick={() => setSplit(!split)}>
          {split ? 'Ocultar dispositivos' : 'Separar por dispositivo'}
        </button>
        {split && (
          <div className="mo-stack">
            {devices.map((device) => (
              <section key={device.name}>
                <h3>{device.name}</h3>
                <Facts
                  items={(
                    [
                      ['4 a 10 dez', device.before],
                      ['11 a 17 dez', device.after],
                    ] as const
                  ).map(([label, sessions]) => [
                    label,
                    number(sessions * device.rate) + ' / ' + number(sessions) + ' · ' + percent(device.rate),
                  ])}
                />
              </section>
            ))}
          </div>
        )}
      </section>
      <section>
        <h2>{split ? 'A composição do tráfego mudou' : 'O que mudou?'}</h2>
        <p className="mo-text">
          {split
            ? 'A participação do celular passou de 40% para 80%. A taxa de cada dispositivo se manteve. Confira a origem das sessões antes de mudar a página.'
            : 'A taxa total caiu 1,2 ponto percentual. Compare os mesmos dispositivos nas duas semanas antes de atribuir a mudança à página.'}
        </p>
      </section>
    </>
  )
}

const evidence = { conceitos: Concepts, vencedor: Winner, frequencia: Frequency, crm: Segment, cro: Conversion }
export function Evidence({ id }: { id: CaseId }) {
  const Component = evidence[id]
  return (
    <div className="mo-evidence">
      <Component />
    </div>
  )
}
