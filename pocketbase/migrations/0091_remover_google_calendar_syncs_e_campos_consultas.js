/// <reference path="../pb_data/types.d.ts" />
/**
 * 0091 — Remoção FINAL dos resquícios da Agenda / integração Google Calendar.
 *
 * A tela de Agenda já foi removida do app (rota, menus, sino, hook agenda_ics.js).
 * Este passo apaga no banco:
 *   1. Coleção google_calendar_syncs (inteira, com registros, regras e índice).
 *   2. Registros de consultas importados do Google (origem = 'google').
 *      Consultas de origem interna (origem vazia, 'interno' ou 'app') são mantidas.
 *   3. Campos google_event_uid, google_sync_id e titulo_externo de consultas.
 *   4. Índices de consultas que referenciam campos Google/origem.
 *
 * NÃO toca em: pacientes, prontuários, avaliações_*, evolucoes, timeline,
 * presencas, registros_atendimento, users, vínculos, documentos_prontuario.
 */
migrate(
  (app) => {
    // 1. Deletar consultas importadas do Google (origem = 'google').
    try {
      const totalGoogle = app.countRecords('consultas', "origem = 'google'")
      console.log('[Migração 0091] Consultas com origem=google a deletar: ' + totalGoogle)
      if (totalGoogle > 0) {
        app.db().newQuery("DELETE FROM consultas WHERE origem = 'google'").execute()
        console.log('[Migração 0091] Consultas de origem google deletadas: ' + totalGoogle)
      }
    } catch (e) {
      console.log('[Migração 0091] Aviso ao deletar consultas google: ' + e)
    }

    // 2. Remover índices de consultas ligados à integração Google / origem.
    const consultas = app.findCollectionByNameOrId('consultas')
    const indicesGoogle = [
      'idx_consultas_google_uid',
      'idx_consultas_origem',
      'idx_consultas_user_origem_uid',
    ]
    indicesGoogle.forEach((nome) => {
      try {
        consultas.removeIndex(nome)
      } catch (e) {
        // índice inexistente em cópias novas — ok
      }
    })
    app.save(consultas)

    // 3. Remover campos google_* e titulo_externo de consultas.
    const nomesCampos = ['google_event_uid', 'google_sync_id', 'titulo_externo']
    nomesCampos.forEach((nome) => {
      try {
        consultas.fields.removeByName(nome)
      } catch (e) {
        // campo inexistente em cópias novas — ok
      }
    })
    app.save(consultas)
    console.log('[Migração 0091] Campos google_* e titulo_externo removidos de consultas')

    // 4. Deletar a coleção google_calendar_syncs (dados, regras e índices vão junto).
    try {
      const syncCol = app.findCollectionByNameOrId('google_calendar_syncs')
      app.delete(syncCol)
      console.log('[Migração 0091] Coleção google_calendar_syncs deletada')
    } catch (e) {
      console.log('[Migração 0091] google_calendar_syncs não existe (já removida): ' + e)
    }
  },
  (app) => {
    // down: recria o mínimo estrutural (sem dados — os dados não voltam).
    const consultas = app.findCollectionByNameOrId('consultas')
    if (!consultas.fields.getByName('google_event_uid')) {
      consultas.fields.add(new TextField({ name: 'google_event_uid' }))
    }
    if (!consultas.fields.getByName('google_sync_id')) {
      consultas.fields.add(new TextField({ name: 'google_sync_id' }))
    }
    if (!consultas.fields.getByName('titulo_externo')) {
      consultas.fields.add(new TextField({ name: 'titulo_externo' }))
    }
    app.save(consultas)
  },
)
