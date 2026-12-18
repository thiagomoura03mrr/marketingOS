// Node 24. Só estrutura e contagens. Sem abrir os textos, carregar o .env ou iniciar o servidor.
// Não instanciar Storage aqui. O construtor abre a base para escrita.
import { homedir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const root = process.platform === 'darwin' ? ['Library', 'Application Support'] : ['.local', 'share']
const path = process.argv[2] ?? join(homedir(), ...root, 'MarketingOS', 'notion.sqlite')
const db = new DatabaseSync(path, { readOnly: true })
const scalar = (sql) => Object.values(db.prepare(sql).get())[0]

function audit() {
  db.exec('PRAGMA query_only=ON; PRAGMA busy_timeout=4000; BEGIN')
  const checks = {
    falhasSQLite: scalar("SELECT count(*) FROM pragma_integrity_check WHERE integrity_check!='ok'"),
    jsonInvalido: scalar(`SELECT count(*) FROM versions WHERE
      CASE WHEN json_valid(meta) AND json_valid(images)
      THEN json_type(meta)<>'object' OR json_type(images)<>'object' ELSE 1 END`),
    relatoriosInvalidos: scalar(`SELECT count(*) FROM sync WHERE CASE WHEN json_valid(report)
      THEN json_type(report, '$.at') IS NOT 'text' ELSE 1 END`),
    paginasInvalidas: scalar(`SELECT count(*) FROM pages WHERE
      id IS NULL OR length(id)<>32 OR id GLOB '*[^a-f0-9]*' OR active NOT IN (0,1)
      OR retry NOT IN (0,1) OR typeof(current)<>'integer' OR current<1`),
    versoesInvalidas: scalar(`SELECT count(*) FROM versions WHERE
      id IS NULL OR typeof(version)<>'integer' OR version<1 OR length(fingerprint)<>64
      OR fingerprint GLOB '*[^a-f0-9]*'`),
    ponteirosInvalidos: scalar(`SELECT count(*) FROM pages p
      LEFT JOIN versions v ON v.id=p.id AND v.version=p.current WHERE v.id IS NULL`),
    versoesOrfas: scalar('SELECT count(*) FROM versions v LEFT JOIN pages p USING(id) WHERE p.id IS NULL'),
    historicosInconsistentes: scalar(`SELECT count(*) FROM (
      SELECT p.id FROM pages p JOIN versions v USING(id) GROUP BY p.id, p.current
      HAVING min(v.version)<>1 OR max(v.version)<>p.current OR count(*)<>p.current)`),
    indiceAusenteOuDuplicado: scalar(`SELECT count(*) FROM pages p
      LEFT JOIN (SELECT id, count(*) n FROM text_index GROUP BY id) t USING(id)
      WHERE t.n IS NULL OR t.n<>1`),
    indiceOrfao: scalar('SELECT count(*) FROM text_index t LEFT JOIN pages p USING(id) WHERE p.id IS NULL'),
  }
  const result = {
    ultimaSincronizacaoUTC: checks.relatoriosInvalidos
      ? null
      : scalar("SELECT max(json_extract(report,'$.at')) FROM sync"),
    banco: {
      versaoDoEsquema: scalar('PRAGMA user_version'),
      modoDeJornal: scalar('PRAGMA journal_mode'),
      bytesLogicos: scalar('PRAGMA page_size') * scalar('PRAGMA page_count'),
      paginas: scalar('SELECT count(*) FROM pages'),
      ativas: scalar('SELECT count(*) FROM pages WHERE active=1'),
      reprocessar: scalar('SELECT count(*) FROM pages WHERE retry=1 AND active=1'),
      versoes: scalar('SELECT count(*) FROM versions'),
      indice: scalar('SELECT count(*) FROM text_index'),
      imagens: scalar('SELECT count(*) FROM assets'),
      bytesDeImagens: scalar('SELECT COALESCE(sum(length(bytes)),0) FROM assets'),
      relatorios: scalar('SELECT count(*) FROM sync'),
    },
    inconsistencias: checks,
  }
  if (checks.falhasSQLite || checks.jsonInvalido) return result
  checks.identidadesDivergentes = scalar(`SELECT count(*) FROM versions
    WHERE json_extract(meta,'$.id') IS NOT id OR json_extract(meta,'$.version') IS NOT version`)
  const refs = `SELECT DISTINCT j.value FROM versions v, json_each(v.images) j`
  const assets = "SELECT '/api/notion/assets/'||hash FROM assets"
  checks.imagensAusentes = scalar(`SELECT count(*) FROM (${refs} EXCEPT ${assets})`)
  checks.imagensOrfas = scalar(`SELECT count(*) FROM (${assets} EXCEPT ${refs})`)

  return result
}

try {
  const result = audit()
  console.log(JSON.stringify(result, null, 2))
  if (Object.values(result.inconsistencias).some((n) => n > 0)) process.exitCode = 1
} finally {
  db.close()
}
