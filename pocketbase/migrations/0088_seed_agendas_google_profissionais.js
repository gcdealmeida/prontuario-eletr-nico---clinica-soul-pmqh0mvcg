/**
 * 0088 — Cadastro das agendas Google dos demais profissionais (pedido do ADM:
 * "vamos já deixar cadastradas e testar").
 *
 * Seed idempotente: define users.google_agenda_id (campo criado na 0087) para
 * cada profissional, localizando o usuário pelo e-mail. Só grava quando o campo
 * está vazio — nunca sobrescreve um ID que o ADM tenha ajustado manualmente.
 * Não toca na agenda do Guilherme (já cadastrada pela 0087).
 *
 * IDs informados pela clínica (agendas do Google de cada profissional).
 */
migrate(
  (app) => {
    const AGENDAS = [
      {
        email: 'vicky.brisque@gmail.com',
        nome: 'Vicky Brisque',
        agenda: 'iq8h4k8j7vjfbc3k9nbfnjp704@group.calendar.google.com',
      },
      {
        email: 'dave.elias.godinho@gmail.com',
        nome: 'Dave Godinho',
        agenda: 'aeh73bprc8maa70tnfaak5nlp0@group.calendar.google.com',
      },
      {
        email: 'gleicelenerocha@gmail.com',
        nome: 'Gleicelene Rocha Araújo',
        agenda:
          '608e835cf3becf1ec708b8cca6daa850fcba8a700785cdd0f3aeca1ad7c69610@group.calendar.google.com',
      },
    ]

    for (const item of AGENDAS) {
      try {
        const usuario = app.findAuthRecordByEmail('_pb_users_auth_', item.email)
        if (usuario.getString('google_agenda_id') === '') {
          usuario.set('google_agenda_id', item.agenda)
          app.save(usuario)
          console.log('Agenda Google pré-cadastrada para ' + item.nome + '.')
        }
      } catch (_) {
        console.log('Usuário ' + item.email + ' ainda não existe — seed da agenda ignorado.')
      }
    }
  },
  (app) => {
    // Down: limpa apenas os IDs exatos que este seed gravou.
    const AGENDAS = [
      {
        email: 'vicky.brisque@gmail.com',
        agenda: 'iq8h4k8j7vjfbc3k9nbfnjp704@group.calendar.google.com',
      },
      {
        email: 'dave.elias.godinho@gmail.com',
        agenda: 'aeh73bprc8maa70tnfaak5nlp0@group.calendar.google.com',
      },
      {
        email: 'gleicelenerocha@gmail.com',
        agenda:
          '608e835cf3becf1ec708b8cca6daa850fcba8a700785cdd0f3aeca1ad7c69610@group.calendar.google.com',
      },
    ]
    for (const item of AGENDAS) {
      try {
        const usuario = app.findAuthRecordByEmail('_pb_users_auth_', item.email)
        if (usuario.getString('google_agenda_id') === item.agenda) {
          usuario.set('google_agenda_id', '')
          app.save(usuario)
        }
      } catch (_) {}
    }
  },
)
