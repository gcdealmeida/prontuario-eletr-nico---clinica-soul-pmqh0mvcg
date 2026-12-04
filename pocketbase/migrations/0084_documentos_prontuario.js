/// <reference path="../pb_data/types.d.ts" />
// migration 0084 — nova coleção `documentos_prontuario`.
//
// Documentos emitidos dentro do prontuário (atestado, relatório de
// acompanhamento médico, encaminhamento, relatório para convênio).
// O texto é editado pelo profissional antes da emissão e persistido como
// texto puro — NUNCA base64 dentro do registro.
//
// Lições do projeto aplicadas:
//  - Campos autodate created/updated desde a criação (0082 ficou sem e deu 400
//    no sort=-created; 0083 corrigiu).
//  - Regras de API no padrão 0061/0062/0064: usuário autenticado e vinculado
//    ao paciente (vinculos_pacientes) ou autor do registro; admin/adm vê tudo;
//    nada de user_id vazio/null.

migrate(
  (app) => {
    let col
    try {
      col = app.findCollectionByNameOrId('documentos_prontuario')
      console.log('[0084] documentos_prontuario já existe — garantindo campos/regras.')
    } catch (_) {
      col = new Collection({
        name: 'documentos_prontuario',
        type: 'base',
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
      })
      console.log('[0084] criando coleção documentos_prontuario.')
    }

    const garantirCampo = (config) => {
      if (!col.fields.getByName(config.name)) {
        col.fields.add(config)
        console.log('[0084] campo ' + config.name + ' adicionado.')
      }
    }

    garantirCampo(new TextField({ name: 'paciente_id', required: true, max: 30 }))
    garantirCampo(new TextField({ name: 'avaliacao_id', required: true, max: 30 }))
    garantirCampo(new TextField({ name: 'especialidade', max: 60 }))
    garantirCampo(new TextField({ name: 'tipo_documento', required: true, max: 60 }))
    garantirCampo(new TextField({ name: 'titulo', max: 200 }))
    garantirCampo(new TextField({ name: 'conteudo', max: 60000 }))
    garantirCampo(new TextField({ name: 'campos_extras', max: 8000 }))
    garantirCampo(new TextField({ name: 'autor_id', max: 30 }))
    garantirCampo(new TextField({ name: 'autor_nome', max: 200 }))
    garantirCampo(new TextField({ name: 'registro_profissional', max: 120 }))
    garantirCampo(new TextField({ name: 'cidade', max: 120 }))
    garantirCampo(new BoolField({ name: 'emitido', default: false }))

    if (!col.fields.getByName('created')) {
      col.fields.add(new AutodateField({ name: 'created', onCreate: true, onUpdate: false }))
    }
    if (!col.fields.getByName('updated')) {
      col.fields.add(new AutodateField({ name: 'updated', onCreate: true, onUpdate: true }))
    }

    // A criação real do índice acontece no app.save — se algum já existir
    // (deploy anterior), o save lança "index definition already exists" e é
    // ignorado: campos/regras já foram salvos no save anterior.
    try {
      col.addIndex('idx_docpront_paciente', ['paciente_id'], {})
      col.addIndex('idx_docpront_avaliacao', ['avaliacao_id'], {})
      col.addIndex('idx_docpront_autor', ['autor_id'], {})
      app.save(col)
    } catch (_) {
      // Índice já existe em deploy anterior: segue.
    }

    // Regras de API no padrão 0064: acesso aprovado + (adm/secretária via
    // e-mails master, roles) OU autor do registro OU vínculo/liberação do
    // paciente (@collection back-reference, como nas coleções de avaliação).
    const admSec =
      "@request.auth.role = 'adm' || @request.auth.role = 'admin' || @request.auth.role = 'secretaria' || @request.auth.email = 'gcdealmeida@gmail.com' || @request.auth.email = 'guivemax@hotmail.com'"
    const approved = "@request.auth.id != '' && @request.auth.access_status = 'approved'"
    const vinculo =
      '(@collection.vinculos_pacientes.paciente_id ?= paciente_id && @collection.vinculos_pacientes.profissional_id ?= @request.auth.id)'
    const liberados =
      '(@collection.prontuarios_liberados.paciente_id ?= paciente_id && @collection.prontuarios_liberados.profissional_id ?= @request.auth.id)'

    col.listRule = `${approved} && ((${admSec}) || autor_id = @request.auth.id || ${liberados} || ${vinculo})`
    col.viewRule = col.listRule
    col.createRule = `${approved} && ((${admSec}) || @request.body.autor_id = @request.auth.id)`
    col.updateRule = `${approved} && ((${admSec}) || autor_id = @request.auth.id)`
    col.deleteRule = col.updateRule

    app.save(col)
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('documentos_prontuario')
      app.delete(col)
    } catch (_) {}
  },
)
