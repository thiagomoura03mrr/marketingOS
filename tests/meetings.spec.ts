import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { fixture } from './notion-fixture'
import { defaultTerms, type Meeting, type Settings } from '../src/meetings/types'

test.use({ reducedMotion: 'reduce' })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const option = (page: Page, name: string) => page.getByRole('menuitem', { name, exact: true })

async function setup(page: Page, initial?: Meeting) {
  await fixture(page, 'expanded')
  const settings: Settings = { credential: 'missing', terms: defaultTerms }
  const calls: string[] = []
  let saved = initial
  let generations = 0
  let finish: () => void = () => {}
  const waiting = new Promise<void>(resolve => { finish = resolve })
  await page.route('**/api/meetings**', async route => {
    const req = route.request()
    expect(req.headers()['x-marketingos']).toBe('1')
    const url = new URL(req.url())
    const action = url.pathname.slice('/api/meetings'.length)
    if (action === '/transcribe') {
      calls.push(req.headers()['x-meeting-id'])
      if (calls.length === 1) return route.fulfill({ status: 429, json: { error: 'Tente novamente mais tarde.' } })
      expect(req.headers()['x-audio-format']).toBe('mp3')
      expect(req.postDataBuffer()?.toString()).toBe('audio-simulado')
      saved = {
        id: calls[0], title: decodeURIComponent(req.headers()['x-meeting-title']), createdAt: new Date().toISOString(),
        text: 'O CPA foi R$ 42. E a conversão?',
        segments: [
          { text: 'O CPA foi R$ 42.', speaker: 'speaker_0', start: 0, end: 2 },
          { text: 'E a conversão?', speaker: 'speaker_1', start: 62, end: 64 },
        ],
      }
      return route.fulfill({ json: saved })
    }
    if (action === '') return route.fulfill({ json: saved ? [saved] : [] })
    if (action === '/key') settings.credential = 'local'
    if (action === '/terms') settings.terms = req.postDataJSON().terms
    if (saved && action === '/' + saved.id + '/summary') {
      if (req.method() === 'POST') {
        generations++
        await waiting
        if (generations === 2)
          return route.fulfill({ status: 429, json: { error: 'Limite de solicitações atingido.' } })
        saved.summary = {
          model: 'openai/gpt-5-mini', generatedAt: new Date().toISOString(),
          summary: [{ id: 'a', text: 'O CPA da campanha de retargeting ficou em R$ 42.', segment: 0 }],
          decisions: [{ id: 'b', text: 'Manter o orçamento de Meta Ads nesta semana.', segment: 1 }],
          actionItems: [{ id: 'c', text: 'Revisar o checkout da Shopify.', done: false,
            segment: 2, ownerId: 'speaker_1', due: '2026-12-23' }],
        }
      } else {
        const { actionId, done } = req.postDataJSON()
        expect(actionId).toBe('c')
        saved.summary!.actionItems[0].done = done
      }
      return route.fulfill({ json: saved.summary })
    }
    if (saved && action === '/' + saved.id) {
      if (req.method() === 'PATCH') {
        const { speaker, name } = req.postDataJSON()
        saved.speakerNames = { [speaker]: name }
        return route.fulfill({ json: saved.speakerNames })
      }
      if (req.method() === 'DELETE') saved = undefined
      return route.fulfill({ json: saved ?? { deleted: true } })
    }
    return route.fulfill({ json: settings })
  })
  return { calls, settings, finish, generations: () => generations }
}

test('abre sobre o mapa e a lista, configura, envia só após revisão, repete e consulta', async ({ page }) => {
  const { calls, settings } = await setup(page)
  await page.goto('/')
  await button(page, 'Transcrição').click()
  await option(page, 'Gravar presencialmente').click()
  const dialog = page.getByRole('dialog', { name: 'Reuniões' })
  await expect(dialog).toBeVisible()
  await expect(page).toHaveURL(/#reunioes$/)
  if (process.env.VISUAL) await page.screenshot({ path: '/private/tmp/mos-meetings-desktop.png' })
  await button(page, 'Configurar chave').click()
  await page.getByLabel('Chave da ElevenLabs', { exact: true }).fill('teste-simulado-sem-valor')
  await button(page, 'Salvar chave').click()
  await expect(button(page, 'Chave configurada')).toBeVisible()
  await page.getByRole('button', { name: /Vocabulário/ }).click()
  await page.getByLabel('Vocabulário da Murano').fill('CAC, ROAS, cac, Murano Joias')
  await button(page, 'Salvar vocabulário').click()
  await expect.poll(() => settings.terms).toEqual(['CAC', 'ROAS', 'Murano Joias'])
  await page.getByLabel('Arquivo de áudio').setInputFiles({
    name: 'Desempenho e conversão.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('audio-simulado'),
  })
  await expect(page.getByLabel('Título da reunião')).toHaveValue('Desempenho e conversão')
  expect(calls).toHaveLength(0)
  await page.keyboard.press('Escape')
  await expect(button(page, 'Revisar áudio')).toBeFocused()
  await button(page, 'Lista').click()
  await button(page, 'Revisar áudio').click()
  await option(page, 'Revisar áudio').click()
  await button(page, 'Transcrever com Scribe v3').click()
  await expect(page.getByText('Tente novamente mais tarde.')).toBeVisible()
  await button(page, 'Transcrever com Scribe v3').click()
  await expect(dialog.getByText('01:02')).toBeVisible()
  expect(calls).toEqual([calls[0], calls[0]])
  await button(page, 'Editar nomes dos falantes').click()
  await page.getByLabel('Nome do falante').fill('Pessoa de teste')
  await button(page, 'Salvar nome').click()
  await expect(dialog.getByText('Pessoa de teste')).toBeVisible()
  await page.getByLabel('Buscar na transcrição').fill('conversao')
  await expect(dialog.locator('mark')).toHaveText('conversão')
  await dialog.getByRole('button', { name: 'Voltar', exact: true }).click()
  await page.getByRole('button', { name: /Desempenho e conversão/ }).click()
  await button(page, 'Excluir transcrição').click()
  await button(page, 'Excluir').click()
  await expect(page.getByText(/Suas transcrições aparecerão/)).toBeVisible()
})

test('grava com MediaRecorder no Chrome sem microfone real e conserva o áudio ao fechar o painel', async ({ page }) => {
  const { calls } = await setup(page)
  await page.addInitScript(() => {
    const source = () => {
      const context = new AudioContext()
      const output = context.createMediaStreamDestination()
      const tone = context.createOscillator()
      tone.connect(output)
      tone.start()
      return output.stream
    }
    navigator.mediaDevices.getUserMedia = async () => source()
    navigator.mediaDevices.getDisplayMedia = async () => source()
  })
  await page.goto('/#reunioes')
  await button(page, 'Chamada').click()
  await button(page, 'Iniciar gravação').click()
  await expect(button(page, 'Parar e revisar')).toBeVisible()
  await button(page, 'Fechar painel').click()
  await expect(button(page, 'Gravando')).toHaveAttribute('data-phase', 'recording')
  await button(page, 'Gravando').click()
  await expect(option(page, 'Importar áudio')).toHaveCount(0)
  await option(page, 'Ver gravação').click()
  await expect(page.getByText('00:00:01')).toBeVisible()
  await button(page, 'Parar e revisar').click()
  const audio = page.getByLabel('Ouvir gravação')
  await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.readyState)).toBeGreaterThan(0)
  const download = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Baixar áudio' }).click()
  const bytes = await readFile(await (await download).path())
  expect(bytes.length).toBeGreaterThan(1000)
  expect([...bytes.slice(0, 4)]).toEqual([26, 69, 223, 163])
  await expect(button(page, 'Transcrever com Scribe v3')).toBeDisabled()
  await button(page, 'Descartar áudio').click()
  await button(page, 'Descartar gravação').click()
  await expect(button(page, 'Iniciar gravação')).toBeVisible()
  expect(calls).toHaveLength(0)
})

test('painel, gravação e vocabulário cabem na tela pequena', async ({ page }) => {
  await setup(page)
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('/')
  await button(page, 'Transcrição').click()
  await option(page, 'Gravar chamada').click()
  const dialog = page.getByRole('dialog', { name: 'Reuniões' })
  await expect(button(page, 'Chamada')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Iniciar gravação')).toBeVisible()
  if (process.env.VISUAL) await page.screenshot({ path: '/private/tmp/mos-meetings-mobile.png' })
  await page.getByRole('button', { name: /Vocabulário/ }).click()
  await page.getByLabel('Vocabulário da Murano').fill('um dois três quatro cinco seis')
  await button(page, 'Salvar vocabulário').click()
  await expect(dialog.getByRole('alert')).toContainText('5 palavras')
  expect(await dialog.locator('.meetings').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
})

test('pill abre o menu por teclado e leva às configurações e à importação sem enviar áudio', async ({ page }) => {
  const { calls } = await setup(page)
  await page.goto('/')
  const pill = button(page, 'Transcrição')
  await expect(pill).toHaveAttribute('aria-haspopup', 'menu')
  expect(await pill.evaluate(el => parseFloat(getComputedStyle(el).borderRadius) >= el.clientHeight / 2)).toBe(true)
  await pill.press('ArrowDown')
  await expect(option(page, 'Gravar presencialmente')).toBeFocused()
  await page.keyboard.press('End')
  await expect(option(page, 'Chave da ElevenLabs')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(option(page, 'Gravar presencialmente')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(pill).toBeFocused()
  await pill.click()
  await expect(page.getByRole('menuitem')).toHaveCount(6)
  if (process.env.VISUAL) await page.screenshot({ path: '/private/tmp/mos-transcription-menu.png' })
  await option(page, 'Vocabulário').click()
  await expect(page.getByLabel('Vocabulário da Murano')).toHaveValue(defaultTerms.join(', '))
  await button(page, 'Fechar painel').click()
  await pill.click()
  await option(page, 'Chave da ElevenLabs').click()
  await expect(page.getByLabel('Chave da ElevenLabs', { exact: true })).toBeVisible()
  await button(page, 'Fechar painel').click()
  await pill.click()
  const picker = page.waitForEvent('filechooser')
  await option(page, 'Importar áudio').click()
  await (await picker).setFiles({ name: 'Campanha.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('teste') })
  await expect(page.getByLabel('Título da reunião')).toHaveValue('Campanha')
  expect(calls).toHaveLength(0)
})

function recordedMeeting(): Meeting {
  const segments = [
    { speaker: 'speaker_0', text: 'O CPA da campanha de retargeting ficou em R$ 42.', start: 2, end: 8 },
    { speaker: 'speaker_0', text: 'Fechado. Vamos manter o orçamento de Meta Ads nesta semana.', start: 33, end: 40 },
    { speaker: 'speaker_1', text: 'Eu vou revisar o checkout da Shopify até 23/12/2026.', start: 95, end: 100 },
  ]
  return {
    id: '4d356255-d1b2-45e6-b5d7-6d00235cad9c', title: 'Performance e aquisição',
    segments, text: segments.map(s => s.text).join(' '), createdAt: '2026-12-18T12:30:00Z',
    speakerNames: { speaker_0: 'Bruno', speaker_1: 'Marina Lima' },
  }
}

test('resumo sob demanda, fontes, tarefas salvas e recuperação após erro', async ({ page }) => {
  const source = recordedMeeting()
  const api = await setup(page, source)
  await page.goto('/')
  await button(page, 'Transcrição').click()
  await option(page, 'Histórico de transcrições').click()
  const dialog = page.getByRole('dialog', { name: 'Reuniões' })
  const meeting = page.getByRole('button', { name: new RegExp(source.title) })
  await meeting.click()
  await button(page, 'Gerar resumo').click()
  await expect(page.getByRole('dialog', { name: /Gerar resumo/ })).toContainText('OpenRouter')
  expect(api.generations()).toBe(0)
  await button(page, 'Gerar com IA').click()
  const card = page.getByRole('article', { name: 'Resumo da reunião — ' + source.title })
  await expect(card).toHaveAttribute('aria-busy', 'true')
  await button(page, 'Fechar painel').click()
  await button(page, 'Transcrição').click()
  await option(page, 'Retomar leitura').click()
  await expect(card).toHaveAttribute('aria-busy', 'true')
  api.finish()
  await expect(card.getByRole('heading', { name: 'Decisões' })).toBeVisible()
  await expect(card).toContainText('Marina Lima')
  await expect(card).toContainText('23/12/2026')
  if (process.env.VISUAL) await page.screenshot({ path: '/private/tmp/mos-summary.png' })
  const timestamp = button(page, 'Trecho da transcrição em 00:33')
  await timestamp.click()
  await expect(card.getByRole('tooltip')).toContainText(source.segments[1].text)
  await page.keyboard.press('Escape')
  await expect(card.getByRole('tooltip')).toHaveCount(0)
  const task = card.getByRole('checkbox', { name: 'Revisar o checkout da Shopify.' })
  await task.click()
  await expect(task).toBeChecked()
  await button(page, 'Ver transcrição').click()
  await expect(dialog.getByText(source.segments[2].text)).toBeVisible()
  await dialog.getByRole('button', { name: 'Voltar', exact: true }).click()
  await meeting.click()
  await expect(task).toBeChecked()
  expect(api.generations()).toBe(1)
  await button(page, 'Gerar resumo novamente').click()
  await button(page, 'Gerar com IA').click()
  await expect(card.getByRole('alert')).toContainText('Limite de solicitações atingido.')
  await button(page, 'Ver resumo anterior').click()
  await expect(task).toBeChecked()
  await page.setViewportSize({ width: 320, height: 720 })
  await expect(card).toBeVisible()
  await expect.poll(() => card.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  if (process.env.VISUAL) await page.screenshot({ path: '/private/tmp/mos-summary-small.png' })
})
