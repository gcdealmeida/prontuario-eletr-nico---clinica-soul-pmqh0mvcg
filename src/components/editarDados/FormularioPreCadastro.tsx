import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { AlertTriangle } from 'lucide-react'
import {
  mascararCpf,
  mascararTelefone,
  type CamposAnamnese,
  type CamposPessoais,
} from './camposEditarDados'

const OPCOES_SIM_NAO = [
  { valor: 'sim', rotulo: 'Sim' },
  { valor: 'nao', rotulo: 'Não' },
  { valor: 'as-vezes', rotulo: 'Às vezes' },
] as const

interface FormularioPreCadastroProps {
  pessoais: CamposPessoais
  anamnese: CamposAnamnese
  enderecoLegado: string
  setPessoais: (campo: keyof CamposPessoais, valor: string) => void
  setAnamnese: (campo: keyof CamposAnamnese, valor: string) => void
}

const rotuloInput = 'h-10 rounded-xl border-gray-200 bg-white text-sm focus-visible:ring-[#B9905F]'
const textareaInput =
  'min-h-[70px] rounded-xl border-gray-200 bg-white text-sm resize-y focus-visible:ring-[#B9905F]'

/** Caixa de texto de resposta livre (anamnese). */
function CaixaTexto({
  id,
  rotulo,
  valor,
  placeholder,
  onChange,
}: {
  id: string
  rotulo: string
  valor: string
  placeholder: string
  onChange: (v: string) => void
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs font-semibold text-gray-700">
        {rotulo}
      </Label>
      <Textarea
        id={id}
        value={valor}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={textareaInput}
      />
    </div>
  )
}

/** Pergunta de escolha única com opções Sim / Não / Às vezes (+ texto opcional). */
function PerguntaOpcoes({
  id,
  rotulo,
  valor,
  texto,
  placeholderTexto,
  onEscolher,
  onTexto,
}: {
  id: string
  rotulo: string
  valor: string
  texto: string
  placeholderTexto: string
  onEscolher: (v: string) => void
  onTexto: (v: string) => void
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-semibold text-gray-700">{rotulo}</Label>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={rotulo}>
        {OPCOES_SIM_NAO.map((op) => (
          <button
            key={op.valor}
            type="button"
            aria-pressed={valor === op.valor}
            onClick={() => onEscolher(valor === op.valor ? '' : op.valor)}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B9905F] ${
              valor === op.valor
                ? 'bg-[#1E2530] border-[#1E2530] text-white'
                : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
            }`}
          >
            {op.rotulo}
          </button>
        ))}
      </div>
      <Textarea
        id={id}
        value={texto}
        placeholder={placeholderTexto}
        onChange={(e) => onTexto(e.target.value)}
        className={textareaInput}
      />
    </div>
  )
}

/** Extrai o texto livre que acompanha uma resposta escolhida ("sim — texto"). */
function extrairTexto(valor: string, escolha: string): string {
  if (!valor) return ''
  const prefixos = [`sim — `, `não — `, `às vezes — `]
  const minuscula = valor.toLowerCase()
  for (const pref of prefixos) {
    if (minuscula.startsWith(pref)) return valor.slice(pref.length)
  }
  if (escolha && minuscula.startsWith(escolha.toLowerCase())) {
    return valor.slice(escolha.length).replace(/^[\s—-]+/, '')
  }
  return valor
}

/** Pergunta com escolha (sim/não/às vezes) derivada do texto salvo. */
function PerguntaComTexto({
  id,
  rotulo,
  valor,
  placeholder,
  onChange,
}: {
  id: string
  rotulo: string
  valor: string
  placeholder: string
  onChange: (v: string) => void
}) {
  const minuscula = (valor || '').toLowerCase()
  const escolha = OPCOES_SIM_NAO.find(
    (op) =>
      minuscula === op.rotulo.toLowerCase() ||
      minuscula.startsWith(`${op.rotulo.toLowerCase()} — `),
  )
  const texto = escolha ? extrairTexto(valor, escolha.rotulo) : valor
  return (
    <PerguntaOpcoes
      id={id}
      rotulo={rotulo}
      valor={escolha?.valor || ''}
      texto={texto}
      placeholderTexto={placeholder}
      onEscolher={(v) => onChange(v ? `${v}${texto ? ` — ${texto}` : ''}` : texto)}
      onTexto={(t) => onChange(escolha ? `${escolha.rotulo} — ${t}`.trimEnd() : t)}
    />
  )
}

/**
 * Formulário completo da janela EDITAR DADOS: mesmos campos que o paciente
 * preenche no pré-cadastro (/pre-cadastro) — dados pessoais, endereço e as
 * respostas da anamnese inicial.
 */
export function FormularioPreCadastro({
  pessoais,
  anamnese,
  enderecoLegado,
  setPessoais,
  setAnamnese,
}: FormularioPreCadastroProps) {
  return (
    <div className="space-y-5">
      <fieldset className="space-y-3">
        <legend className="text-xs font-bold uppercase tracking-wide text-[#8A7150]">
          Dados pessoais
        </legend>
        <div className="space-y-1.5">
          <Label htmlFor="ed-nome" className="text-xs font-semibold text-gray-700">
            Nome completo *
          </Label>
          <Input
            id="ed-nome"
            required
            autoComplete="name"
            value={pessoais.nome}
            onChange={(e) => setPessoais('nome', e.target.value)}
            className={rotuloInput}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="ed-cpf" className="text-xs font-semibold text-gray-700">
              CPF
            </Label>
            <Input
              id="ed-cpf"
              inputMode="numeric"
              autoComplete="off"
              value={pessoais.cpf}
              onChange={(e) => setPessoais('cpf', mascararCpf(e.target.value))}
              className={`${rotuloInput} font-mono text-xs`}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ed-nasc" className="text-xs font-semibold text-gray-700">
              Data de nascimento
            </Label>
            <Input
              id="ed-nasc"
              type="date"
              autoComplete="bday"
              value={pessoais.data_nascimento}
              onChange={(e) => setPessoais('data_nascimento', e.target.value)}
              className={rotuloInput}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="ed-tel" className="text-xs font-semibold text-gray-700">
              Celular / WhatsApp
            </Label>
            <Input
              id="ed-tel"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              value={pessoais.telefone}
              onChange={(e) => setPessoais('telefone', mascararTelefone(e.target.value))}
              className={`${rotuloInput} font-mono text-xs`}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ed-email" className="text-xs font-semibold text-gray-700">
              E-mail
            </Label>
            <Input
              id="ed-email"
              type="email"
              autoComplete="email"
              value={pessoais.email}
              onChange={(e) => setPessoais('email', e.target.value)}
              className={rotuloInput}
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold text-gray-700">Gênero</Label>
          <Select
            value={anamnese.genero || 'nao-informar'}
            onValueChange={(v) => setAnamnese('genero', v === 'nao-informar' ? '' : v)}
          >
            <SelectTrigger className={rotuloInput} aria-label="Gênero">
              <SelectValue placeholder="Selecione" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="feminino">Feminino</SelectItem>
              <SelectItem value="masculino">Masculino</SelectItem>
              <SelectItem value="outro">Outro</SelectItem>
              <SelectItem value="nao-informar">Prefiro não informar</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-xs font-bold uppercase tracking-wide text-[#8A7150]">
          Endereço
        </legend>
        {enderecoLegado && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
            <div className="min-w-0">
              <p className="font-semibold">Endereço antigo (campo livre):</p>
              <p className="break-words">{enderecoLegado}</p>
              <p className="mt-1 text-amber-800">
                Preencha os campos abaixo — o campo antigo será substituído ao salvar.
              </p>
            </div>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="ed-cep" className="text-xs font-semibold text-gray-700">
              CEP
            </Label>
            <Input
              id="ed-cep"
              inputMode="numeric"
              autoComplete="postal-code"
              value={pessoais.endereco_cep}
              onChange={(e) => setPessoais('endereco_cep', e.target.value)}
              className={`${rotuloInput} font-mono text-xs`}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ed-rua" className="text-xs font-semibold text-gray-700">
              Rua / Avenida
            </Label>
            <Input
              id="ed-rua"
              autoComplete="address-line1"
              value={pessoais.endereco_rua}
              onChange={(e) => setPessoais('endereco_rua', e.target.value)}
              className={rotuloInput}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="ed-numero" className="text-xs font-semibold text-gray-700">
              Número
            </Label>
            <Input
              id="ed-numero"
              value={pessoais.endereco_numero}
              onChange={(e) => setPessoais('endereco_numero', e.target.value)}
              className={rotuloInput}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ed-complemento" className="text-xs font-semibold text-gray-700">
              Complemento
            </Label>
            <Input
              id="ed-complemento"
              value={pessoais.endereco_complemento}
              onChange={(e) => setPessoais('endereco_complemento', e.target.value)}
              className={rotuloInput}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ed-bairro" className="text-xs font-semibold text-gray-700">
              Bairro
            </Label>
            <Input
              id="ed-bairro"
              autoComplete="address-level2"
              value={pessoais.endereco_bairro}
              onChange={(e) => setPessoais('endereco_bairro', e.target.value)}
              className={rotuloInput}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="ed-cidade" className="text-xs font-semibold text-gray-700">
              Cidade
            </Label>
            <Input
              id="ed-cidade"
              autoComplete="address-level1"
              value={pessoais.endereco_cidade}
              onChange={(e) => setPessoais('endereco_cidade', e.target.value)}
              className={rotuloInput}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ed-estado" className="text-xs font-semibold text-gray-700">
              Estado
            </Label>
            <Input
              id="ed-estado"
              autoComplete="address-level1"
              value={pessoais.endereco_estado}
              onChange={(e) => setPessoais('endereco_estado', e.target.value)}
              className={rotuloInput}
            />
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-xs font-bold uppercase tracking-wide text-[#8A7150]">
          Anamnese inicial
        </legend>
        <CaixaTexto
          id="ed-motivo"
          rotulo="O que motivou a procura pela clínica?"
          valor={anamnese.motivo_procura}
          placeholder="Conte brevemente o que trouxe você até aqui"
          onChange={(v) => setAnamnese('motivo_procura', v)}
        />
        <CaixaTexto
          id="ed-dor"
          rotulo="Sente dor ou limitações em algum movimento? Onde?"
          valor={anamnese.queixa_dor_onde}
          placeholder="Ex.: dor lombar ao agachar, limitação no ombro direito..."
          onChange={(v) => setAnamnese('queixa_dor_onde', v)}
        />
        <CaixaTexto
          id="ed-limitacoes"
          rotulo="Essas dores/limitações atrapalham no dia a dia? Como?"
          valor={anamnese.limitacoes_incomodo}
          placeholder="Descreva como isso afeta suas atividades diárias"
          onChange={(v) => setAnamnese('limitacoes_incomodo', v)}
        />
        <CaixaTexto
          id="ed-tratamentos"
          rotulo="Já fez tratamentos anteriores? Quais?"
          valor={anamnese.tratamentos_anteriores}
          placeholder="Ex.: fisioterapia em 2023, Pilates..."
          onChange={(v) => setAnamnese('tratamentos_anteriores', v)}
        />
        <CaixaTexto
          id="ed-resultado"
          rotulo="Qual resultado você espera do tratamento?"
          valor={anamnese.resultado_esperado}
          placeholder="O que você quer alcançar"
          onChange={(v) => setAnamnese('resultado_esperado', v)}
        />
        <CaixaTexto
          id="ed-diagnostico"
          rotulo="Possui diagnóstico médico? Qual?"
          valor={anamnese.diagnostico_medico}
          placeholder="Se tiver, escreva o diagnóstico e o médico que emitiu"
          onChange={(v) => setAnamnese('diagnostico_medico', v)}
        />
        <PerguntaComTexto
          id="ed-atividade"
          rotulo="Pratica atividade física?"
          valor={anamnese.atividade_fisica}
          placeholder="Se sim, qual atividade e com que frequência"
          onChange={(v) => setAnamnese('atividade_fisica', v)}
        />
        <PerguntaComTexto
          id="ed-controle"
          rotulo="Faz algum controle alimentar?"
          valor={anamnese.controle_alimentar}
          placeholder="Se sim, descreva"
          onChange={(v) => setAnamnese('controle_alimentar', v)}
        />
        <CaixaTexto
          id="ed-indicacao"
          rotulo="Quem indicou?"
          valor={anamnese.quem_indicou}
          placeholder="Nome de quem indicou (se aplicável)"
          onChange={(v) => setAnamnese('quem_indicou', v)}
        />
        <CaixaTexto
          id="ed-obs"
          rotulo="Outras observações"
          valor={anamnese.observacoes_formulario}
          placeholder="Algo mais que ache importante contar"
          onChange={(v) => setAnamnese('observacoes_formulario', v)}
        />
      </fieldset>
    </div>
  )
}
