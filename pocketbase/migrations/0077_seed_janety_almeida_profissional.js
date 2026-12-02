/**
 * 0077 — Cria o usuário profissional Janety Almeida (janetyalmeida@gmail.com).
 *
 * Segue exatamente o padrão da migration 0076 (seed de Leonardo Oshiro):
 * - conta auth em _pb_users_auth_ com email verificado
 * - role 'profissional' (reconhecido como Profissional por src/lib/roles.ts)
 * - access_status 'approved' (fluxo user_access_lifecycle exige aprovação)
 * - approved_at / approved_by preenchidos (como na aprovação manual da UI)
 * - log de auditoria em access_logs
 *
 * A senha NÃO fica registrada em nenhum arquivo do projeto: ela é lida da
 * variável de ambiente temporária SEED_JANETY_SENHA_TEMP (definida via set_env
 * apenas durante a execução desta migration e removida logo depois).
 *
 * Idempotente: se o e-mail já existir, apenas garante os campos acima.
 */
migrate(
  (app) => {
    const email = 'janetyalmeida@gmail.com'
    const name = 'Janety Almeida'
    const role = 'profissional'
    const accessStatus = 'approved'
    const password = $os.getenv('SEED_JANETY_SENHA_TEMP')
    if (!password) {
      throw new Error(
        'Variável de ambiente SEED_JANETY_SENHA_TEMP ausente — senha não pode ser gravada no código.',
      )
    }
    const nowIso = new Date().toISOString()

    const usersCol = app.findCollectionByNameOrId('_pb_users_auth_')

    let record = null
    try {
      record = app.findAuthRecordByEmail('_pb_users_auth_', email)
    } catch (_) {
      // Registro não existe ainda
      record = new Record(usersCol)
    }

    record.setEmail(email)
    record.setVerified(true)
    record.set('name', name)
    record.set('role', role)
    record.set('access_status', accessStatus)
    record.set('approved_at', nowIso)
    record.set('approved_by', 'gcdealmeida@gmail.com')

    try {
      // No PocketBase, senha vazia só é permitida via superuser; aqui o campo
      // é obrigatório e o save com '' falharia. Se o usuário já existe com
      // outra senha NÃO sobrescrevemos — idempotência não deve trocar senha.
      if (!record.id) {
        record.setPassword(password)
      }
    } catch (_) {}

    app.save(record)
    console.log('Usuário profissional Janety Almeida provisionado com sucesso.')

    // Log de auditoria em access_logs
    try {
      const logsCol = app.findCollectionByNameOrId('access_logs')
      const logRec = new Record(logsCol)
      logRec.set('user_id', record.id)
      logRec.set('user_email', email)
      logRec.set('user_name', name)
      logRec.set('action', 'access_approved')
      logRec.set('actor_id', record.id)
      logRec.set('actor_email', 'gcdealmeida@gmail.com')
      logRec.set(
        'details',
        'Conta profissional Janety Almeida provisionada e aprovada (role profissional).',
      )
      app.save(logRec)
    } catch (err) {
      console.log('Aviso ao registrar log de auditoria: ' + err)
    }
  },
  (app) => {
    try {
      const record = app.findAuthRecordByEmail('_pb_users_auth_', 'janetyalmeida@gmail.com')
      app.delete(record)
    } catch (_) {}
  },
)
