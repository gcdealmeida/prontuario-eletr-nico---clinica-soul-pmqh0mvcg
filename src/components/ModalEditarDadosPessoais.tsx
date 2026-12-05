import { useEffect, useState } from 'react'
import { Loader2, UserRound, MapPin } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { updatePaciente, formatarEnderecoCompleto } from '@/services/pacientes'
import { parseEnderecoLegado, deveUsarEnderecoLegado } from '@/lib/enderecoLegado'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { traduzirErroSalvamento } from '@/lib/errosSalvamento'
import { useToast } from '@/hooks/use-toast'
import type { PacienteRecord } from '@/types/database'

type ModalEditarDadosPessoaisProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  paciente: PacienteRecord
  onSaved: (atualizado: PacienteRecord) => void
}

const camposVazios = {
  nome: '',
  cpf: '',
  data_nascimento: '',
  telefone: '',
  email: '',
  endereco_rua: '',
  endereco_numero: '',
  endereco_complemento: '',
  endereco_bairro: '',
  endereco_cidade: '',
  endereco_estado: '',
  endereco_cep: '',
  observacoes: '',
}

type CamposForm = typeof camposVazios

/** Máscara progressiva de telefone: (DD) DDDDD-DDDD */
const mascararTelefone = (valor: string) => {
  const raw = valor.replace(/\D/g, '').slice(0, 11)
  if (raw.length <= 2) return raw
  if (raw.length <= 6) return `(${raw.slice(0, 2)}) ${raw.slice(2)}`
  if (raw.length <= 10) return `(${raw.slice(0, 2)}) ${raw.slice(2, 6)}-${raw.slice(6)}`
  return `(${raw.slice(0, 2)}) ${raw.slice(2, 7)}-${raw.slice(7, 11)}`
}

/**
 * Texto do endereço legado (campo `endereco`, livre) quando os campos
 * estruturados estão vazios — exibido para não perder o dado.
 */
function enderecoLegadoDoPaciente(p: PacienteRecord): string {
  return deveUsarEnderecoLegado(p) ? (p.endereco || '').trim() : ''
}

/**
 * Campos de endereço iniciais do formulário: usa os estruturados; se todos
 * estiverem vazios e existir o texto legado, preenche via parse do legado.
 */
function inicializarEndereco(
  p: PacienteRecord,
): Pick<
  CamposForm,
  | 'endereco_rua'
  | 'endereco_numero'
  | 'endereco_complemento'
  | 'endereco_bairro'
  | 'endereco_cidade'
  | 'endereco_estado'
  | 'endereco_cep'
> {
  if (!deveUsarEnderecoLegado(p)) {
    return {
      endereco_rua: p.endereco_rua || '',
      endereco_numero: p.endereco_numero || '',
      endereco_complemento: p.endereco_complemento || '',
      endereco_bairro: p.endereco_bairro || '',
      endereco_cidade: p.endereco_cidade || '',
      endereco_estado: p.endereco_estado || '',
      endereco_cep: p.endereco_cep || '',
    }
  }
  return parseEnderecoLegado(p.endereco || '')
}

/**
 * Janela rápida de edição dos DADOS PESSOAIS do paciente (mesmo padrão do
 * ModalEditarCadastroInicial): abre ali mesmo, campos preenchidos, salva via
 * updatePaciente sem recarregar a página. O formulário longo continua
 * acessível pela seção "dados" da régua.
 */
export function ModalEditarDadosPessoais({
  open,
  onOpenChange,
  paciente,
  onSaved,
}: ModalEditarDadosPessoaisProps) {
  const { toast } = useToast()
  const [campos, setCampos] = useState<CamposForm>(camposVazios)
  const [saving, setSaving] = useState(false)
  const [loadingCep, setLoadingCep] = useState(false)
  const [cepFeedback, setCepFeedback] = useState<string | null>(null)
  const enderecoLegado = enderecoLegadoDoPaciente(paciente)

  // Recarrega os dados atuais do paciente sempre que o modal abre.
  useEffect(() => {
    if (!open) return
    setCampos({
      nome: paciente.nome || '',
      cpf: paciente.cpf || '',
      data_nascimento: paciente.data_nascimento ? paciente.data_nascimento.substring(0, 10) : '',
      telefone: paciente.telefone || '',
      email: paciente.email || '',
      ...inicializarEndereco(paciente),
      observacoes: paciente.observacoes || '',
    })
    setCepFeedback(null)
  }, [open, paciente])

  const set = (campo: keyof CamposForm) => (valor: string) =>
    setCampos((prev) => ({ ...prev, [campo]: valor }))

  // Busca endereço pelo CEP (ViaCEP), igual à seção ?secao=dados.
  const handleCepChange = async (valor: string) => {
    const raw = valor.replace(/\D/g, '').slice(0, 8)
    const formatted = raw.length > 5 ? `${raw.slice(0, 5)}-${raw.slice(5)}` : raw
    set('endereco_cep')(formatted)
    setCepFeedback(null)

    if (raw.length === 8) {
      setLoadingCep(true)
      try {
        const res = await fetch(`https://viacep.com.br/ws/${raw}/json/`)
        if (res.ok) {
          const data = await res.json()
          if (!data.erro) {
            setCampos((prev) => ({
              ...prev,
              endereco_rua: data.logradouro || prev.endereco_rua,
              endereco_bairro: data.bairro || prev.endereco_bairro,
              endereco_cidade: data.localidade || prev.endereco_cidade,
              endereco_estado: data.uf ? String(data.uf).toUpperCase() : prev.endereco_estado,
            }))
            setCepFeedback('Endereço localizado pelo CEP!')
          } else {
            setCepFeedback('CEP não localizado.')
          }
        }
      } catch {
        setCepFeedback('Falha ao consultar CEP.')
      } finally {
        setLoadingCep(false)
      }
    }
  }

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!campos.nome.trim()) return
    try {
      setSaving(true)
      const enderecoMontado = formatarEnderecoCompleto({
        endereco_rua: campos.endereco_rua.trim() || undefined,
        endereco_numero: campos.endereco_numero.trim() || undefined,
        endereco_complemento: campos.endereco_complemento.trim() || undefined,
        endereco_bairro: campos.endereco_bairro.trim() || undefined,
        endereco_cidade: campos.endereco_cidade.trim() || undefined,
        endereco_estado: campos.endereco_estado.trim()
          ? campos.endereco_estado.trim().toUpperCase()
          : undefined,
        endereco_cep: campos.endereco_cep.trim() || undefined,
      })

      const atualizado = await updatePaciente(paciente.id, {
        nome: campos.nome.trim(),
        cpf: campos.cpf.trim() || undefined,
        data_nascimento: campos.data_nascimento
          ? `${campos.data_nascimento} 00:00:00.000Z`
          : undefined,
        telefone: campos.telefone.trim() || undefined,
        email: campos.email.trim() || undefined,
        endereco: enderecoMontado || undefined,
        endereco_rua: campos.endereco_rua.trim() || undefined,
        endereco_numero: campos.endereco_numero.trim() || undefined,
        endereco_complemento: campos.endereco_complemento.trim() || undefined,
        endereco_bairro: campos.endereco_bairro.trim() || undefined,
        endereco_cidade: campos.endereco_cidade.trim() || undefined,
        endereco_estado: campos.endereco_estado.trim()
          ? campos.endereco_estado.trim().toUpperCase()
          : undefined,
        endereco_cep: campos.endereco_cep.trim() || undefined,
        observacoes: campos.observacoes.trim() || undefined,
      })
      toast({
        title: 'Dados atualizados com sucesso!',
        description: 'As informações pessoais do paciente foram salvas.',
      })
      onOpenChange(false)
      onSaved(atualizado)
    } catch (err) {
      console.error('Erro salvando dados pessoais do paciente:', err)
      toast({
        title: 'Não foi possível salvar os dados',
        description: traduzirErroSalvamento(getErrorMessage(err), 'os dados do paciente'),
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl bg-[#FDFBF7] border-[#E3C89A] rounded-3xl p-0 overflow-hidden">
        <div className="bg-gradient-to-br from-[#1E2530] to-[#2C3848] text-white px-6 pt-6 pb-5">
          <DialogHeader>
            <DialogTitle
              id="modal-editar-dados-pessoais-titulo"
              tabIndex={-1}
              className="flex items-center gap-2 text-xl font-bold text-white outline-none"
            >
              <UserRound className="h-5 w-5 text-[#C9A46A]" />
              Editar Dados Pessoais
            </DialogTitle>
            <DialogDescription className="text-sm text-white/70">
              Informações pessoais de {paciente.nome} — salvas direto no prontuário, sem sair da
              tela.
            </DialogDescription>
          </DialogHeader>
        </div>

        <form onSubmit={handleSalvar}>
          <div className="overflow-y-auto max-h-[55vh] min-h-0">
            <div className="px-6 py-4 space-y-4">
              <div className="space-y-1.5">
                <Label
                  htmlFor="dados-pessoais-nome"
                  className="text-xs font-semibold text-gray-700"
                >
                  Nome completo *
                </Label>
                <Input
                  id="dados-pessoais-nome"
                  required
                  autoComplete="name"
                  value={campos.nome}
                  onChange={(e) => set('nome')(e.target.value)}
                  className="h-10 rounded-xl border-gray-200 text-xs sm:text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="dados-pessoais-cpf"
                    className="text-xs font-semibold text-gray-700"
                  >
                    CPF
                  </Label>
                  <Input
                    id="dados-pessoais-cpf"
                    inputMode="numeric"
                    autoComplete="off"
                    value={campos.cpf}
                    onChange={(e) => set('cpf')(e.target.value)}
                    className="h-10 rounded-xl border-gray-200 font-mono text-xs sm:text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label
                    htmlFor="dados-pessoais-nascimento"
                    className="text-xs font-semibold text-gray-700"
                  >
                    Data de Nascimento
                  </Label>
                  <Input
                    id="dados-pessoais-nascimento"
                    type="date"
                    autoComplete="bday"
                    value={campos.data_nascimento}
                    onChange={(e) => set('data_nascimento')(e.target.value)}
                    className="h-10 rounded-xl border-gray-200 text-xs sm:text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="dados-pessoais-telefone"
                    className="text-xs font-semibold text-gray-700"
                  >
                    Celular / WhatsApp
                  </Label>
                  <Input
                    id="dados-pessoais-telefone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    value={campos.telefone}
                    onChange={(e) => set('telefone')(mascararTelefone(e.target.value))}
                    className="h-10 rounded-xl border-gray-200 font-mono text-xs sm:text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label
                    htmlFor="dados-pessoais-email"
                    className="text-xs font-semibold text-gray-700"
                  >
                    E-mail
                  </Label>
                  <Input
                    id="dados-pessoais-email"
                    type="email"
                    autoComplete="email"
                    value={campos.email}
                    onChange={(e) => set('email')(e.target.value)}
                    className="h-10 rounded-xl border-gray-200 text-xs sm:text-sm"
                  />
                </div>
              </div>

              {/* Bloco de Endereço Estruturado */}
              <div className="p-4 rounded-2xl bg-gray-50/70 border border-gray-200/70 space-y-3.5">
                <div className="flex items-center justify-between pb-1 border-b border-gray-200/50">
                  <span className="text-xs font-bold text-[#8C6527] uppercase tracking-wider flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" /> Endereço Residencial
                  </span>
                  {cepFeedback && (
                    <span className="text-[11px] text-[#8C6527] font-medium">{cepFeedback}</span>
                  )}
                </div>

                {enderecoLegado && (
                  <div className="rounded-xl bg-[#FAF5EE] border border-[#E3C89A]/60 px-3 py-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C6527] mb-0.5">
                      Endereço antigo (texto original)
                    </p>
                    <p className="text-[11px] text-[#33221C] leading-snug">{enderecoLegado}</p>
                    <p className="text-[10px] text-gray-500 mt-1">
                      Confira os campos abaixo — ao salvar, eles passam a valer como endereço
                      oficial.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label
                      htmlFor="dados-pessoais-cep"
                      className="text-[11px] font-semibold text-gray-600"
                    >
                      CEP
                    </Label>
                    <div className="relative">
                      <Input
                        id="dados-pessoais-cep"
                        placeholder="00000-000"
                        inputMode="numeric"
                        autoComplete="postal-code"
                        value={campos.endereco_cep}
                        onChange={(e) => handleCepChange(e.target.value)}
                        className="h-10 rounded-xl border-gray-200 bg-white font-mono text-xs pr-7"
                      />
                      {loadingCep && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8C6527] absolute right-2.5 top-3" />
                      )}
                    </div>
                  </div>

                  <div className="space-y-1 sm:col-span-2">
                    <Label
                      htmlFor="dados-pessoais-rua"
                      className="text-[11px] font-semibold text-gray-600"
                    >
                      Rua / Logradouro
                    </Label>
                    <Input
                      id="dados-pessoais-rua"
                      placeholder="Ex: Rua das Flores"
                      autoComplete="street-address"
                      value={campos.endereco_rua}
                      onChange={(e) => set('endereco_rua')(e.target.value)}
                      className="h-10 rounded-xl border-gray-200 bg-white text-xs sm:text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label
                      htmlFor="dados-pessoais-numero"
                      className="text-[11px] font-semibold text-gray-600"
                    >
                      Número
                    </Label>
                    <Input
                      id="dados-pessoais-numero"
                      placeholder="Ex: 123"
                      value={campos.endereco_numero}
                      onChange={(e) => set('endereco_numero')(e.target.value)}
                      className="h-10 rounded-xl border-gray-200 bg-white text-xs sm:text-sm"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label
                      htmlFor="dados-pessoais-complemento"
                      className="text-[11px] font-semibold text-gray-600"
                    >
                      Complemento
                    </Label>
                    <Input
                      id="dados-pessoais-complemento"
                      placeholder="Apto, Bloco..."
                      value={campos.endereco_complemento}
                      onChange={(e) => set('endereco_complemento')(e.target.value)}
                      className="h-10 rounded-xl border-gray-200 bg-white text-xs sm:text-sm"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label
                      htmlFor="dados-pessoais-bairro"
                      className="text-[11px] font-semibold text-gray-600"
                    >
                      Bairro
                    </Label>
                    <Input
                      id="dados-pessoais-bairro"
                      placeholder="Ex: Centro"
                      value={campos.endereco_bairro}
                      onChange={(e) => set('endereco_bairro')(e.target.value)}
                      className="h-10 rounded-xl border-gray-200 bg-white text-xs sm:text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1 sm:col-span-2">
                    <Label
                      htmlFor="dados-pessoais-cidade"
                      className="text-[11px] font-semibold text-gray-600"
                    >
                      Cidade
                    </Label>
                    <Input
                      id="dados-pessoais-cidade"
                      placeholder="Ex: Vinhedo"
                      value={campos.endereco_cidade}
                      onChange={(e) => set('endereco_cidade')(e.target.value)}
                      className="h-10 rounded-xl border-gray-200 bg-white text-xs sm:text-sm"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label
                      htmlFor="dados-pessoais-uf"
                      className="text-[11px] font-semibold text-gray-600"
                    >
                      Estado (UF)
                    </Label>
                    <Input
                      id="dados-pessoais-uf"
                      maxLength={2}
                      placeholder="SP"
                      value={campos.endereco_estado}
                      onChange={(e) => set('endereco_estado')(e.target.value.toUpperCase())}
                      className="h-10 rounded-xl border-gray-200 bg-white font-mono uppercase text-xs sm:text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="dados-pessoais-obs" className="text-xs font-semibold text-gray-700">
                  Observações
                </Label>
                <Textarea
                  id="dados-pessoais-obs"
                  rows={3}
                  value={campos.observacoes}
                  onChange={(e) => set('observacoes')(e.target.value)}
                  className="rounded-xl border-gray-200 text-xs sm:text-sm"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="px-6 py-4 bg-[#FDFBF7] border-t border-[#E9E1D2]/70">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
              className="rounded-xl"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="bg-[#C9A46A] hover:bg-[#B88E52] text-[#33221C] font-bold rounded-xl"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> Salvando...
                </>
              ) : (
                'Salvar'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
