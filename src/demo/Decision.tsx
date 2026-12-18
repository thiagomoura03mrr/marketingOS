import { useState } from 'react'
import { ArrowLeft, CalendarClock, Check, FilePenLine, RotateCcw } from 'lucide-react'
import { Evidence } from './Evidence'
import { BriefForm, BriefPreview, proposal } from './Brief'
import { link, meetings } from './catalog'
import {
  approve,
  cases,
  changed,
  dateLabel,
  diagnosis,
  distribution,
  draft,
  fronts,
  samples,
  scope,
  snapshot,
  statuses,
  today,
  type CaseId,
  type Task,
} from './model'
import { Ask, Facts, Head, History, RefRow, Row, Select, Sheet, SourceRow, useDemo } from './ui'

function NextStep({ id }: { id: CaseId }) {
  const { state, open, commit } = useDemo()
  const entry = state.decisions[id]
  const { task, status, baseline, resolution } = entry
  const stale = baseline && baseline !== snapshot(state, id)
  const pendingAd = id === 'conceitos' && distribution(state.labels).pending[0]
  const suggested = proposal(state, id).title
  const pending = status === 'open' || status === 'draft'
  const title =
    status === 'approved'
      ? 'Tarefa aprovada'
      : pending
        ? task
          ? 'Rascunho de tarefa'
          : 'Próximo passo'
        : statuses[status]
  return (
    <div className="mo-box mo-next">
      <h2>{title}</h2>
      {pending && !task && (
        <>
          {pendingAd && state.complete && (
            <button className="ds-button is-primary" onClick={() => open({ kind: 'ad', id: pendingAd.id })}>
              Revisar {pendingAd.id}
            </button>
          )}
          <p>{suggested}</p>
        </>
      )}
      {task && (
        <>
          <p>{task.title}</p>
          <span className="mo-note">
            {task.owner} · Rever em {dateLabel(task.due)}
          </span>
          <details>
            <summary>Hipótese e evidência</summary>
            {task.brief && <BriefPreview brief={task.brief} />}
            <p>{task.why}</p>
            <p>Medição · {task.metric}</p>
            <p>{baseline}</p>
          </details>
        </>
      )}
      {stale && (
        <p className="mo-note">
          {status === 'draft'
            ? 'A evidência mudou. Revise e salve novamente antes de aprovar.'
            : 'A evidência atual difere do registro original.'}
        </p>
      )}
      {entry.reason && <p>{entry.reason}</p>}
      {entry.resume && (
        <p>{status === 'later' ? 'Retomar em ' + dateLabel(entry.resume) : 'Reabrir se ' + entry.resume}</p>
      )}
      {resolution && (
        <>
          <p>
            {resolution.outcome} · {resolution.observation}
          </p>
          <p>{resolution.conclusion}</p>
        </>
      )}
      {pending && (
        <>
          {task && !stale && (
            <button className="ds-button is-primary" onClick={() => open({ kind: 'approve', id })}>
              <Check />
              Revisar e aprovar
            </button>
          )}
          <button
            className={
              'ds-button' + ((task && !stale) || (!task && pendingAd && state.complete) ? '' : ' is-primary')
            }
            onClick={() => open({ kind: 'task', id })}
          >
            <FilePenLine />
            {task ? 'Editar rascunho' : 'Preparar tarefa'}
          </button>
          <div className="mo-tools">
            <button className="ds-button is-ghost" onClick={() => open({ kind: 'postpone', id })}>
              <CalendarClock />
              Adiar
            </button>
            <button className="ds-button is-ghost" onClick={() => open({ kind: 'skip', id })}>
              Não agir
            </button>
          </div>
        </>
      )}
      {status === 'approved' && (
        <>
          <button className="ds-button is-primary" onClick={() => open({ kind: 'result', id })}>
            Registrar resultado
          </button>
          <button className="ds-button is-ghost" onClick={() => open({ kind: 'task', id })}>
            Revisar tarefa
          </button>
        </>
      )}
      {!pending && status !== 'approved' && (
        <button
          className="ds-button"
          onClick={() => {
            const next =
              status === 'later' && task ? { status: 'draft' as const, task, baseline } : { status: 'open' as const }
            commit(changed(state, id, next, 'Decisão reaberta', diagnosis(state, id)), 'Decisão reaberta')
          }}
        >
          <RotateCcw />
          {status === 'later' ? 'Retomar agora' : 'Reabrir decisão'}
        </button>
      )}
    </div>
  )
}

export function Decision({ id }: { id: CaseId }) {
  const { state } = useDemo()
  const item = cases[id]
  const entry = state.decisions[id]
  const meeting = meetings.find((m) => m.lines.some((line) => line.id === id))
  return (
    <>
      <div className="mo-path">
        <a href={link('mapa/' + item.front)}>{fronts[item.front]}</a> / {item.object}
        <span className="ds-badge">{statuses[entry.status]}</span>
      </div>
      <Head title={item.title} lead={scope(id)} />
      <div className="ds-editorial mo-decision">
        <Evidence id={id} />
        <aside className="mo-context">
          <NextStep id={id} />
          <section>
            <h2>Critérios e fontes</h2>
            {'method' in item && <RefRow doc={item.method} />}
            <SourceRow source={item.source} />
            {id === 'vencedor' && <SourceRow source="shopify" />}
            {(id === 'conceitos' || id === 'crm') && <SourceRow source="calendar" />}
            {meeting && (
              <Row title={meeting.title} sub={'Reunião · ' + meeting.date} href={link('reunioes/' + meeting.id)} />
            )}
            <Ask id={id} />
          </section>
        </aside>
      </div>
      <History id={id} />
      <a className="ds-button is-ghost mo-back" href={link('decisoes')}>
        <ArrowLeft />
        Todas as decisões
      </a>
    </>
  )
}

export function EditTask({ id }: { id: CaseId }) {
  const { state, commit, close } = useDemo()
  const e = state.decisions[id]
  const c = cases[id]
  const [task, set] = useState<Task>(() => proposal(state, id, e.task))
  const invalid =
    [task.title, task.owner, task.due, task.why, task.metric].some((v) => !v.trim()) ||
    (!!task.brief &&
      (!state.complete ||
        !task.brief.gift.trim() ||
        !task.brief.self.trim() ||
        task.brief.gift.trim() === task.brief.self.trim()))
  const input = (key: Exclude<keyof Task, 'brief'>, label: string, lines = false) => {
    const props = {
      className: 'ds-field',
      required: true,
      maxLength: lines ? 700 : 140,
      value: task[key],
      onChange: (event: { target: { value: string } }) => set({ ...task, [key]: event.target.value }),
    }
    return (
      <label>
        {label}
        {lines ? (
          <textarea rows={4} {...props} />
        ) : (
          <input type={key === 'due' ? 'date' : 'text'} min={key === 'due' ? today : undefined} {...props} />
        )}
      </label>
    )
  }
  return (
    <Sheet title={e.task ? 'Revisar tarefa' : 'Preparar tarefa'}>
      <form
        className="mo-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (invalid) return
          commit(draft(state, id, task), 'Rascunho salvo')
          close()
        }}
      >
        <p className="mo-note">
          {c.object} · {scope(id)}
        </p>
        {input('title', 'Tarefa')}
        {task.brief && <BriefForm state={state} brief={task.brief} set={(brief) => set({ ...task, brief })} />}
        {task.brief && !state.complete && <p>Restaure a coleta de anúncios antes de revisar o briefing.</p>}
        <div className="mo-pair">
          {input('owner', 'Responsável')}
          {input('due', 'Data de revisão')}
        </div>
        {input('why', 'Hipótese e o que faria você mudar de ideia', true)}
        {input('metric', 'O que medir')}
        <details>
          <summary>Evidência que ficará registrada</summary>
          <p>{snapshot(state, id)}</p>
        </details>
        <p className="mo-note">
          {e.status === 'approved'
            ? 'Ao salvar, a tarefa volta para aprovação.'
            : 'Rascunho interno. A aprovação acontece na próxima etapa.'}
        </p>
        <div className="mo-tools mo-sticky-actions">
          <button type="submit" className="ds-button is-primary" disabled={invalid}>
            Salvar rascunho
          </button>
          <button type="button" onClick={close} className="ds-button is-ghost">
            Cancelar
          </button>
        </div>
      </form>
    </Sheet>
  )
}
export function Approval({ id }: { id: CaseId }) {
  const { state, close, commit } = useDemo()
  const { task, baseline } = state.decisions[id]
  if (!task) return null
  return (
    <Sheet title="Aprovar tarefa interna" compact>
      <h3>{task.title}</h3>
      {task.brief && <BriefPreview brief={task.brief} />}
      <Facts
        items={[
          ['Destino', 'Decisões · A medir'],
          ['Responsável', task.owner],
          ['Revisão', dateLabel(task.due)],
          ['Aprovação', state.brand.owner],
        ]}
      />
      <p>{task.why}</p>
      <p>Medição · {task.metric}</p>
      <details>
        <summary>Dados e critérios desta decisão</summary>
        <p className="mo-note">{baseline}</p>
      </details>
      <p className="mo-note">
        O registro fica só nesta aba. Nenhuma campanha será alterada e ninguém receberá uma mensagem.
      </p>
      <div className="mo-tools mo-sticky-actions">
        <button
          className="ds-button is-primary"
          onClick={() => {
            const next = approve(state, id)
            if (next !== state) commit(next, 'Tarefa aprovada · aguardando medição')
            close()
          }}
        >
          Aprovar tarefa
        </button>
        <button className="ds-button is-ghost" onClick={close}>
          Voltar
        </button>
      </div>
    </Sheet>
  )
}
export function Resolve({ id, kind }: { id: CaseId; kind: 'result' | 'skip' | 'postpone' }) {
  const { state, commit, close } = useDemo()
  const current = state.decisions[id]
  const result = kind === 'result',
    later = kind === 'postpone'
  const [outcome, setOutcome] = useState('Inconclusivo')
  const [reason, setReason] = useState('')
  const [extra, setExtra] = useState(later ? '2026-12-21' : '')
  const title = result ? 'Registrar resultado' : later ? 'Adiar decisão' : 'Decidir não agir'
  return (
    <Sheet title={title} compact>
      <form
        className="mo-form"
        onSubmit={(e) => {
          e.preventDefault()
          const entry = result
            ? {
                ...current,
                status: 'closed' as const,
                resolution: { outcome, observation: reason, conclusion: extra },
              }
            : {
                ...current,
                status: later ? ('later' as const) : ('skipped' as const),
                reason,
                resume: extra,
                baseline: current.baseline ?? snapshot(state, id),
              }
          const action = result
            ? 'Resultado registrado · ' + outcome
            : later
              ? 'Decisão adiada'
              : 'Decisão dispensada'
          commit(
            changed(state, id, entry, action, [reason, later ? dateLabel(extra) : extra, entry.baseline].join(' · ')),
            action,
          )
          close()
        }}
      >
        <p>{cases[id].title}</p>
        {result && (
          <>
            <p className="mo-note">
              Revisão de {current.task && dateLabel(current.task.due)} · {current.task?.metric}
            </p>
            <details>
              <summary>Hipótese original</summary>
              <p>{current.task?.why}</p>
              {current.task?.brief && <BriefPreview brief={current.task.brief} />}
            </details>
            {!reason && (
              <button type="button" className="ds-button" onClick={() => setReason(samples[id])}>
                Usar resultado de exemplo
              </button>
            )}
            <Select
              label="Conclusão sobre a hipótese"
              value={outcome}
              options={['Inconclusivo', 'Hipótese sustentada', 'Hipótese refutada']}
              onSelect={setOutcome}
            />
          </>
        )}
        <label>
          {result ? 'Resultado observado e mudanças simultâneas' : 'Motivo'}
          <textarea
            className="ds-field"
            required
            rows={3}
            value={reason}
            maxLength={700}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <label>
          {result ? 'Conclusão e próximo passo' : later ? 'Retomar em' : 'O que justificaria reabrir?'}
          {later ? (
            <input
              className="ds-field"
              type="date"
              required
              min="2026-12-19"
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
            />
          ) : (
            <textarea
              className="ds-field"
              rows={3}
              maxLength={700}
              required
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
            />
          )}
        </label>
        {result && (
          <p className="mo-note">A conclusão fica nesta decisão. Alterações de metodologia passam por revisão.</p>
        )}
        <div className="mo-tools mo-sticky-actions">
          <button className="ds-button is-primary" disabled={!reason.trim() || !extra.trim()}>
            {result ? 'Concluir decisão' : later ? 'Confirmar data' : 'Salvar decisão'}
          </button>
          <button type="button" className="ds-button is-ghost" onClick={close}>
            Cancelar
          </button>
        </div>
      </form>
    </Sheet>
  )
}
