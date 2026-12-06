/// <reference path="../pb_data/types.d.ts" />
/**
 * 0089 — Remove a integração com Google Agenda dos usuários.
 *
 * A tela de Agenda e todos os componentes de espelhamento com o Google foram
 * descontinuados. O campo `google_agenda_id` (ID da agenda pública de cada
 * profissional para embed via iframe) deixou de ser usado pelo app.
 *
 * Nenhum dado de paciente, consulta, prontuário ou profissional é alterado.
 * A coleção google_calendar_syncs é mantida (apenas inativa) para não tocar
 * em dados de usuários além do campo removido.
 */
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    users.fields.removeByName('google_agenda_id')
    app.save(users)
  },
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    if (!users.fields.getByName('google_agenda_id')) {
      users.fields.add(new TextField({ name: 'google_agenda_id' }))
      app.save(users)
    }
  },
)
