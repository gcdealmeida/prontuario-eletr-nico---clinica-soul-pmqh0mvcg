/// <reference path="../pb_data/types.d.ts" />
// 0090 — Remove resquício de banco da Agenda removida na v0.0.274:
//   - campo calendar_token de users (feed .ics da agenda — hook agenda_ics.js apagado)
//   - registros de notificações legados cujo link aponta para /agenda
// Não altera pacientes, prontuários, consultas, avaliações, evoluções ou profissionais.

migrate(
  (app) => {
    // 1. Remover o campo calendar_token da coleção users (se ainda existir)
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    const restantes = users.fields.filter((f) => f.name !== 'calendar_token')
    if (restantes.length !== users.fields.length) {
      users.fields = restantes
      app.save(users)
    }

    // 2. Marcar como lidas as notificações legadas que apontavam para a Agenda
    const old = app.findRecordsByFilter('notifications', "link ~ '/agenda'", '-created', 500, 0)
    for (let i = 0; i < old.length; i++) {
      old[i].set('lida', true)
      app.save(old[i])
    }
  },
  (app) => {
    // Down: nada a restaurar (a Agenda foi removida em definitivo)
  },
)
