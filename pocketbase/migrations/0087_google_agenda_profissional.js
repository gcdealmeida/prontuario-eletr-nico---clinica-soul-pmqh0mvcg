/**
 * 0087 — Agenda do Google de cada profissional incorporada no app.
 *
 * (a) Campo novo `google_agenda_id` (texto) na collection de usuários:
 *     guarda o ID puro da agenda do Google do profissional — ex.
 *     "71cjmv9ofke7t0et36mf56s9a0@group.calendar.google.com". Nunca o iframe
 *     inteiro (a normalização de URL/iframe colado acontece no frontend).
 * (b) Seed idempotente: pré-cadastra a agenda do fisioterapeuta Guilherme
 *     Almeida (guivemax@hotmail.com) com o ID informado pela clínica.
 *
 * API rules da collection users não mudam: lista/visualização já permitem
 * gestores (adm/admin/secretaria/emails master) e o próprio usuário ver o
 * registro dele — que é exatamente o necessário para exibir a agenda.
 */
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    if (!users.fields.getByName('google_agenda_id')) {
      users.fields.add(
        new TextField({
          name: 'google_agenda_id',
          max: 300,
        }),
      )
      app.save(users)
    }

    // Seed idempotente: agenda do Guilherme.
    const ID_AGENDA_GUILHERME = '71cjmv9ofke7t0et36mf56s9a0@group.calendar.google.com'
    try {
      const guilherme = app.findAuthRecordByEmail('_pb_users_auth_', 'guivemax@hotmail.com')
      if (guilherme && guilherme.getString('google_agenda_id') === '') {
        guilherme.set('google_agenda_id', ID_AGENDA_GUILHERME)
        app.save(guilherme)
        console.log('Agenda Google pré-cadastrada para Guilherme Almeida.')
      }
    } catch (_) {
      console.log('Usuário guivemax@hotmail.com ainda não existe — seed da agenda ignorado.')
    }
  },
  (app) => {
    try {
      const users = app.findCollectionByNameOrId('_pb_users_auth_')
      const field = users.fields.getByName('google_agenda_id')
      if (field) {
        users.fields.remove(field)
        app.save(users)
      }
    } catch (_) {}
  },
)
