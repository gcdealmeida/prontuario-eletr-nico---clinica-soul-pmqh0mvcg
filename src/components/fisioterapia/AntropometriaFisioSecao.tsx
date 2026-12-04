import { useState } from 'react'
import { FileText, Loader2, Ruler, Trash2 } from 'lucide-react'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { prepararAnexos, formatarTamanhoAnexo, ROTULO_TIPOS_ACEITOS } from '@/services/anexos'
import {
  CIRCUNFERENCIAS_ANTROPOMETRIA,
  calcularPollock,
  dobrasDoProtocolo,
  formatarNumeroAntropometria,
  type ProtocoloPollock,
  type SexoAntropometria,
} from '@/lib/antropometriaPollock'
import { calcularIMC } from '@/lib/imcAntropometria'
import type { AntropometriaFisio } from '@/types/database'
import {
  dadosIniciaisAntropometria,
  type DadosIniciaisAntropometria,
} from '@/lib/antropometriaPreenchimento'

type Bioimpedancia = NonNullable<AntropometriaFisio['bioimpedancia']>

interface AntropometriaFisioSecaoProps {
  /** Campo `antropometria` da seção Testes Complementares. */
  antropometria: AntropometriaFisio | undefined
  /** Recebe o objeto completo da antropometria a cada alteração. */
  onChange: (valor: AntropometriaFisio) => void
  /** Dados iniciais (peso/altura/idade) vindos da Etapa 1, para pré-preencher campos vazios. */
  dadosIniciais?: DadosIniciaisAntropometria
}

const CAMPOS_BIOIMPEDANCIA: Array<{ id: keyof Omit<Bioimpedancia, 'anexo'>; label: string }> = [
  { id: 'percentual_gordura', label: '% de gordura' },
  { id: 'massa_gorda_kg', label: 'Massa gorda (kg)' },
  { id: 'massa_magra_kg', label: 'Massa magra (kg)' },
  { id: 'imc', label: 'IMC (kg/m²)' },
  { id: 'agua_corporal_pct', label: 'Água corporal (%)' },
]

const classeSelect =
  'h-9 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C6527]'

/**
 * Subseção "Avaliação Antropométrica" dentro de Testes Complementares.
 * Ao abrir, oferece duas opções: dobras + circunferências (cálculo automático
 * de % de gordura por Pollock) ou exame de bioimpedância (dados manuais e/ou
 * exame anexado). Os dados ficam no campo JSON `antropometria` da avaliação.
 */
export function AntropometriaFisioSecao({
  antropometria,
  onChange,
  dadosIniciais,
}: AntropometriaFisioSecaoProps) {
  const antro: AntropometriaFisio = antropometria || {}
  const bio: Partial<Bioimpedancia> = antro.bioimpedancia || {}
  const [anexando, setAnexando] = useState(false)
  const [erroAnexo, setErroAnexo] = useState<string | null>(null)

  // Pré-preenchimento: só onde o campo está VAZIO — o que já foi digitado ou
  // salvo (inclusive edições manuais) nunca é sobrescrito.
  const valorComInicial = (salvo: string | undefined, inicial?: string): string =>
    salvo != null && String(salvo).trim() !== '' ? String(salvo) : inicial || ''
  const valorIdade = valorComInicial(antro.idade, dadosIniciais?.idade)
  const valorPeso = valorComInicial(antro.peso_kg, dadosIniciais?.peso_kg)
  const valorAltura = valorComInicial(antro.altura_cm, dadosIniciais?.altura_cm)

  const patch = (p: Partial<AntropometriaFisio>) => onChange({ ...antro, ...p })
  const patchBio = (p: Partial<Bioimpedancia>) => patch({ bioimpedancia: { ...bio, ...p } })

  const protocolo: ProtocoloPollock = antro.protocolo === '3' ? '3' : '7'
  const sexo: SexoAntropometria | null =
    antro.sexo === 'feminino' ? 'feminino' : antro.sexo === 'masculino' ? 'masculino' : null
  const camposDobras = dobrasDoProtocolo(sexo ?? 'masculino', protocolo)
  // O cálculo usa o valor EFETIVO dos campos (salvo ou pré-preenchido da Etapa 1),
  // então o % de gordura já aparece com os dados iniciais sem digitar nada.
  const resultado = calcularPollock({
    sexo: antro.sexo,
    protocolo: antro.protocolo,
    idade: valorIdade,
    dobras: antro.dobras,
  })
  // IMC em tempo real a partir do peso/altura EFETIVOS (salvos ou pré-preenchidos
  // da Etapa 1); null quando faltam dados — exibição fica vazia, sem NaN/Infinity.
  const imc = calcularIMC(valorPeso, valorAltura)

  const faltandoPollock: string[] = resultado.ok ? [] : resultado.faltando

  const handleAnexarBioimpedancia = async (arquivos: FileList | null) => {
    if (!arquivos || arquivos.length === 0) return
    setAnexando(true)
    setErroAnexo(null)
    try {
      const res = await prepararAnexos(Array.from(arquivos).slice(0, 1), [])
      const a = res.anexosSalvos[0]
      if (a) {
        patchBio({
          anexo: {
            id: a.id,
            nome: a.nome,
            tipo: a.tipo,
            tamanho: a.tamanho,
            data: a.data,
            arquivo_base64: a.arquivo_base64,
          },
        })
      } else {
        setErroAnexo(res.erros[0] || 'Não foi possível anexar o exame. Tente novamente.')
      }
    } catch {
      setErroAnexo('Não foi possível ler o arquivo selecionado. Tente novamente.')
    } finally {
      setAnexando(false)
    }
  }

  return (
    <div className="rounded-3xl border border-gray-200 bg-white p-5 space-y-4 shadow-xs">
      <div className="flex items-center justify-between pb-2 border-b border-gray-100">
        <div className="flex items-center gap-2.5">
          <Switch
            checked={!!antro.ativo}
            onCheckedChange={(val) => patch({ ativo: val })}
            aria-label="Ativar Avaliação Antropométrica"
          />
          <div>
            <span className="font-bold text-sm text-gray-900 block">Avaliação Antropométrica</span>
            <span className="text-[11px] text-gray-500">
              Composição corporal por dobras e circunferências (Pollock) ou por bioimpedância
            </span>
          </div>
        </div>
        {antro.ativo && resultado.ok && antro.metodo === 'pollock' && (
          <div className="text-right">
            <span className="text-xs text-gray-500 block">% de gordura (Pollock)</span>
            <span className="font-mono text-base font-black text-[#8C6527]">
              {formatarNumeroAntropometria(resultado.percentualGordura)}%
            </span>
          </div>
        )}
      </div>

      {antro.ativo && (
        <div className="space-y-5 pt-2">
          <fieldset className="space-y-2">
            <legend className="text-xs font-bold text-gray-700">Escolha o método</legend>
            <div className="flex flex-col sm:flex-row gap-2">
              <Button
                type="button"
                variant={antro.metodo === 'pollock' ? 'default' : 'outline'}
                aria-pressed={antro.metodo === 'pollock'}
                onClick={() => patch({ metodo: 'pollock' })}
                className="rounded-xl text-xs h-auto py-2 whitespace-normal text-left"
              >
                Dobras e circunferências (cálculo Pollock)
              </Button>
              <Button
                type="button"
                variant={antro.metodo === 'bioimpedancia' ? 'default' : 'outline'}
                aria-pressed={antro.metodo === 'bioimpedancia'}
                onClick={() => patch({ metodo: 'bioimpedancia' })}
                className="rounded-xl text-xs h-auto py-2 whitespace-normal text-left"
              >
                Exame de bioimpedância (dados ou anexo)
              </Button>
            </div>
          </fieldset>

          {antro.metodo === 'pollock' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="antro-sexo">Sexo</Label>
                  <select
                    id="antro-sexo"
                    value={antro.sexo || ''}
                    onChange={(e) => patch({ sexo: e.target.value as AntropometriaFisio['sexo'] })}
                    className={classeSelect}
                  >
                    <option value="">Selecione</option>
                    <option value="masculino">Masculino</option>
                    <option value="feminino">Feminino</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="antro-idade">Idade (anos)</Label>
                  <Input
                    id="antro-idade"
                    inputMode="numeric"
                    autoComplete="off"
                    value={valorIdade}
                    onChange={(e) => patch({ idade: e.target.value })}
                    title={
                      dadosIniciais?.idade && !antro.idade
                        ? 'Pré-preenchido com a idade calculada na Etapa 1 — editável'
                        : undefined
                    }
                    className="h-9 rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="antro-protocolo">Protocolo de dobras</Label>
                  <select
                    id="antro-protocolo"
                    value={protocolo}
                    onChange={(e) => patch({ protocolo: e.target.value as ProtocoloPollock })}
                    className={classeSelect}
                  >
                    <option value="3">3 dobras</option>
                    <option value="7">7 dobras</option>
                  </select>
                </div>
              </div>

              <div>
                <h5 className="text-xs font-bold text-gray-700 mb-2">Dobras cutâneas (mm)</h5>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="antro-peso">Peso (kg)</Label>
                    <Input
                      id="antro-peso"
                      inputMode="decimal"
                      autoComplete="off"
                      value={valorPeso}
                      onChange={(e) => patch({ peso_kg: e.target.value })}
                      title={
                        dadosIniciais?.peso_kg && !antro.peso_kg
                          ? 'Pré-preenchido com o peso da Etapa 1 — editável'
                          : undefined
                      }
                      className="h-9 rounded-xl"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="antro-altura">Altura (cm)</Label>
                    <Input
                      id="antro-altura"
                      inputMode="decimal"
                      autoComplete="off"
                      value={valorAltura}
                      onChange={(e) => patch({ altura_cm: e.target.value })}
                      title={
                        dadosIniciais?.altura_cm && !antro.altura_cm
                          ? 'Pré-preenchida com a altura da Etapa 1 — editável'
                          : undefined
                      }
                      className="h-9 rounded-xl"
                    />
                  </div>
                </div>
                <p aria-live="polite" className="mt-2 text-xs text-gray-700">
                  {imc ? (
                    <>
                      <span className="font-bold">IMC:</span>{' '}
                      <span className="font-mono font-black text-[#8C6527]">
                        {formatarNumeroAntropometria(imc.valor)} kg/m²
                      </span>{' '}
                      <span className="text-gray-500">· {imc.classificacao}</span>
                    </>
                  ) : (
                    <span className="text-gray-400">
                      IMC: preencha peso e altura para calcular automaticamente.
                    </span>
                  )}
                </p>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {camposDobras.map((c) => (
                    <div key={c.id} className="space-y-1.5">
                      <Label htmlFor={`antro-dobra-${c.id}`}>{c.label}</Label>
                      <Input
                        id={`antro-dobra-${c.id}`}
                        inputMode="decimal"
                        autoComplete="off"
                        value={antro.dobras?.[c.id] || ''}
                        onChange={(e) =>
                          patch({ dobras: { ...(antro.dobras || {}), [c.id]: e.target.value } })
                        }
                        className="h-9 rounded-xl"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h5 className="text-xs font-bold text-gray-700 mb-2">Circunferências (cm)</h5>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {CIRCUNFERENCIAS_ANTROPOMETRIA.map((c) => (
                    <div key={c.id} className="space-y-1.5">
                      <Label htmlFor={`antro-circ-${c.id}`}>{c.label}</Label>
                      <Input
                        id={`antro-circ-${c.id}`}
                        inputMode="decimal"
                        autoComplete="off"
                        value={antro.circunferencias?.[c.id] || ''}
                        onChange={(e) =>
                          patch({
                            circunferencias: {
                              ...(antro.circunferencias || {}),
                              [c.id]: e.target.value,
                            },
                          })
                        }
                        className="h-9 rounded-xl"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div
                aria-live="polite"
                className="rounded-2xl border border-[#E9E1D2] bg-[#FDF9F0] p-4 text-sm text-gray-800"
              >
                <p className="flex items-center gap-2 font-semibold text-[#8C6527] mb-1">
                  <Ruler className="h-4 w-4" aria-hidden="true" /> Resultado Pollock
                </p>
                {resultado.ok ? (
                  <ul className="space-y-0.5 text-xs">
                    <li>Soma das dobras: {formatarNumeroAntropometria(resultado.somaDobras)} mm</li>
                    <li>
                      Densidade corporal: {resultado.densidade.toFixed(4).replace('.', ',')} g/cm³
                    </li>
                    <li>
                      Percentual de gordura (Siri):{' '}
                      <span className="font-bold">
                        {formatarNumeroAntropometria(resultado.percentualGordura)}%
                      </span>
                    </li>
                  </ul>
                ) : (
                  <p className="text-xs text-gray-500">
                    Preencha sexo, idade e todas as dobras do protocolo para calcular.
                    {faltandoPollock.length > 0 && <> Faltando: {faltandoPollock.join(', ')}.</>}
                  </p>
                )}
              </div>
            </div>
          )}

          {antro.metodo === 'bioimpedancia' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {CAMPOS_BIOIMPEDANCIA.map((c) => (
                  <div key={c.id} className="space-y-1.5">
                    <Label htmlFor={`antro-bio-${c.id}`}>{c.label}</Label>
                    <Input
                      id={`antro-bio-${c.id}`}
                      inputMode="decimal"
                      autoComplete="off"
                      value={bio[c.id] || ''}
                      onChange={(e) => patchBio({ [c.id]: e.target.value })}
                      className="h-9 rounded-xl"
                    />
                  </div>
                ))}
              </div>
              <p aria-live="polite" className="text-xs text-gray-700">
                {imc ? (
                  <>
                    <span className="font-bold">IMC:</span>{' '}
                    <span className="font-mono font-black text-[#8C6527]">
                      {formatarNumeroAntropometria(imc.valor)} kg/m²
                    </span>{' '}
                    <span className="text-gray-500">· {imc.classificacao}</span>{' '}
                    <span className="text-gray-400">
                      (calculado com peso {valorPeso || '—'} kg e altura {valorAltura || '—'} cm)
                    </span>
                  </>
                ) : (
                  <span className="text-gray-400">
                    IMC: preencha o peso e a altura (Etapa 1 ou acima) para calcular
                    automaticamente.
                  </span>
                )}
              </p>
              <div className="space-y-1.5">
                <Label htmlFor="antro-bio-observacao">Observações</Label>
                <Input
                  id="antro-bio-observacao"
                  autoComplete="off"
                  value={bio.observacao || ''}
                  onChange={(e) => patchBio({ observacao: e.target.value })}
                  className="h-9 rounded-xl"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="antro-bio-arquivo">Anexar exame de bioimpedância</Label>
                <p className="text-[11px] text-gray-400">
                  {ROTULO_TIPOS_ACEITOS}. Um arquivo por exame.
                </p>
                {bio.anexo ? (
                  <div className="flex items-center gap-3 p-3 rounded-2xl border border-gray-100 bg-gray-50/60">
                    <span className="h-9 w-9 rounded-xl bg-white border border-gray-200 flex items-center justify-center shrink-0">
                      <FileText className="h-4 w-4 text-[#8C6527]" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className="text-xs font-bold text-gray-900 truncate"
                        title={bio.anexo.nome}
                      >
                        {bio.anexo.nome}
                      </p>
                      <p className="text-[11px] text-gray-400">
                        {formatarTamanhoAnexo(bio.anexo.tamanho)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => patchBio({ anexo: null })}
                      aria-label={`Remover ${bio.anexo.nome}`}
                      title="Remover exame"
                      className="h-8 px-2 text-red-500 hover:text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                ) : (
                  <Input
                    id="antro-bio-arquivo"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp,.gif,.heic,.heif,.docx,application/pdf,image/*"
                    disabled={anexando}
                    onChange={(e) => handleAnexarBioimpedancia(e.target.files)}
                    className="rounded-xl text-xs"
                  />
                )}
                {anexando && (
                  <p className="text-xs text-gray-500 flex items-center gap-1.5" role="status">
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    Processando o arquivo…
                  </p>
                )}
                {erroAnexo && (
                  <p role="alert" className="text-xs text-red-600">
                    {erroAnexo}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
