/**
 * 0077 — Garante o usuário profissional Janety Almeida (janetyalmeida@gmail.com).
 *
 * A conta foi efetivamente criada via hook de seed temporário (deploy_backend),
 * porque o runtime de migrations/hooks não enxerga variáveis definidas via
 * set_env nesta esteira — e a senha não pode ficar em arquivo do projeto.
 *
 * Esta migration ficou então APENAS como garantia idempotente: se o registro
 * existir, assegura role/access_status/verified/approved_* corretos; se não
 * existir, apenas registra no console (a criação exige senha, que nunca pode
 * vir de arquivo).
 */
migrate(
  (app) => {
    const email = 'janetyalmeida@gmail.com'
    let record = null
    try {
      record = app.findAuthRecordByEmail('_pb_users_auth_', email)
    } catch (_) {
      console.log(
        'Usuário janetyalmeida@gmail.com ainda não existe — criação com senha deve ser feita via hook/API (senha nunca em arquivo).',
      )
      return
    }

    let alterado = false
    if (record.getString('role') !== 'profissional') {
      record.set('role', 'profissional')
      alterado = true
    }
    if (record.getString('access_status') !== 'approved') {
      record.set('access_status', 'approved')
      alterado = true
    }
    if (!record.getBool('verified')) {
      record.setVerified(true)
      alterado = true
    }
    if (!record.getString('approved_at')) {
      record.set('approved_at', new Date().toISOString())
      record.set('approved_by', 'gcdealmeida@gmail.com')
      alterado = true
    }
    if (alterado) {
      app.save(record)
      console.log('Usuário profissional Janety Almeida normalizado com sucesso.')
    }
  },
  (app) => {
    try {
      const record = app.findAuthRecordByEmail('_pb_users_auth_', 'janetyalmeida@gmail.com')
      app.delete(record)
    } catch (_) {}
  },
)
