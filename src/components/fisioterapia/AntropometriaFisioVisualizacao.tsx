import { FileText, Ruler } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  abrirAnexo,
  baixarAnexo,
  formatarTamanhoAnexo,
  normalizarAnexos,
  type AnexoProntuario,
} from '@/services/anexos'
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

interface AntropometriaFisioVisualizacaoProps {
  antropometria: AntropometriaFisio | undefined
}

const CAMPOS_BIOIMPEDANCIA: Array<{
  id: keyof Omit<NonNullable<AntropometriaFisio['bioimpedancia']>, 'anexo'>
  label: string
}> = [
  { id: 'percentual_gordura', label: '% de gordura' },
  { id: 'massa_gorda_kg', label: 'Massa gorda (kg)' },
  { id: 'massa_magra_kg', label: 'Massa magra (kg)' },
  { id: 'imc', label: 'IMC (kg/m²)' },
  { id: 'agua_corporal_pct', label: 'Água corporal (%)' },
]

/**
 * Leitura da Avaliação Antropométrica (Testes Complementares da Fisioterapia):
 * dobras/circunferências com resultado Pollock, ou dados de bioimpedância com
 * o exame anexado (abrir/baixar). Não exibe nada se a seção não estiver ativa.
 */
export function AntropometriaFisioVisualizacao({
  antropometria,
}: AntropometriaFisioVisualizacaoProps) {
  if (!antropometria?.ativo) return null

  const metodo = antropometria.metodo
  const bio = antropometria.bioimpedancia
  const anexoBio: AnexoProntuario | null =
    normalizarAnexos(bio?.anexo ? [bio.anexo] : [])[0] ?? null

  const protocolo: ProtocoloPollock = antropometria.protocolo === '3' ? '3' : '7'
  const sexo: SexoAntropometria | null =
    antropometria.sexo === 'feminino'
      ? 'feminino'
      : antropometria.sexo === 'masculino'
        ? 'masculino'
        : null
  const resultado = calcularPollock({
    sexo: antropometria.sexo,
    protocolo: antropometria.protocolo,
    idade: antropometria.idade,
    dobras: antropometria.dobras,
  })
  const camposDobras = dobrasDoProtocolo(sexo ?? 'masculino', protocolo)
  // IMC derivado dos peso/altura SALVOS na reabertura — sempre consistente com o registro.
  const imcVisualizacao = calcularIMC(antropometria.peso_kg, antropometria.altura_cm)

  return (
    <section
      aria-label="Avaliação antropométrica"
      className="space-y-4 p-4 bg-gray-50/70 rounded-2xl border border-gray-200 text-xs"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-2 border-b border-gray-200">
        <span className="font-bold text-sm text-gray-900 block">Avaliação Antropométrica</span>
        <span className="text-[11px] text-gray-500">
          {metodo === 'bioimpedancia'
            ? 'Método: exame de bioimpedância'
            : metodo === 'pollock'
              ? 'Método: dobras e circunferências (Pollock)'
              : 'Método não escolhido'}
        </span>
      </div>

      {metodo === 'pollock' && (
        <div className="space-y-3">
          <p className="text-gray-700">
            Sexo: {sexo === 'feminino' ? 'Feminino' : sexo === 'masculino' ? 'Masculino' : '—'} ·
            Idade: {antropometria.idade || '—'} anos · Peso: {antropometria.peso_kg || '—'} kg ·
            Altura: {antropometria.altura_cm || '—'} cm · Protocolo: {protocolo} dobras
          </p>

          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
            <table className="w-full text-xs">
              <caption className="sr-only">Dobras cutâneas em milímetros</caption>
              <thead className="bg-gray-50 text-[10px] uppercase text-gray-500 border-b border-gray-200">
                <tr>
                  <th scope="col" className="py-2 px-3 text-left font-bold">
                    Dobra
                  </th>
                  <th scope="col" className="py-2 px-3 text-right font-bold">
                    mm
                  </th>
                </tr>
              </thead>
              <tbody>
                {camposDobras.map((c) => (
                  <tr key={c.id} className="border-b border-gray-100 last:border-0">
                    <th scope="row" className="py-1.5 px-3 text-left font-medium text-gray-700">
                      {c.label}
                    </th>
                    <td className="py-1.5 px-3 text-right">
                      {antropometria.dobras?.[c.id] || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
            <table className="w-full text-xs">
              <caption className="sr-only">Circunferências em centímetros</caption>
              <thead className="bg-gray-50 text-[10px] uppercase text-gray-500 border-b border-gray-200">
                <tr>
                  <th scope="col" className="py-2 px-3 text-left font-bold">
                    Circunferência
                  </th>
                  <th scope="col" className="py-2 px-3 text-right font-bold">
                    cm
                  </th>
                </tr>
              </thead>
              <tbody>
                {CIRCUNFERENCIAS_ANTROPOMETRIA.map((c) => (
                  <tr key={c.id} className="border-b border-gray-100 last:border-0">
                    <th scope="row" className="py-1.5 px-3 text-left font-medium text-gray-700">
                      {c.label}
                    </th>
                    <td className="py-1.5 px-3 text-right">
                      {antropometria.circunferencias?.[c.id] || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {imcVisualizacao && (
            <p className="text-gray-700" aria-live="polite">
              <span className="font-bold">IMC:</span>{' '}
              <span className="font-mono font-black text-[#8C6527]">
                {formatarNumeroAntropometria(imcVisualizacao.valor)} kg/m²
              </span>{' '}
              <span className="text-gray-500">· {imcVisualizacao.classificacao}</span>
            </p>
          )}

          <div className="rounded-xl border border-[#E9E1D2] bg-[#FDF9F0] p-3 text-gray-800">
            <p className="flex items-center gap-2 font-semibold text-[#8C6527] mb-1">
              <Ruler className="h-4 w-4" aria-hidden="true" /> Resultado Pollock
            </p>
            {resultado.ok ? (
              <ul className="space-y-0.5">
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
              <p className="text-gray-500">
                Dados incompletos para o cálculo.
                {resultado.faltando.length > 0 && <> Faltando: {resultado.faltando.join(', ')}.</>}
              </p>
            )}
          </div>
        </div>
      )}

      {metodo === 'bioimpedancia' && (
        <div className="space-y-3">
          <p className="text-gray-700">
            Idade: {antropometria.idade || '—'} anos · Peso: {antropometria.peso_kg || '—'} kg ·
            Altura: {antropometria.altura_cm || '—'} cm
          </p>
          {imcVisualizacao && (
            <p className="text-gray-700" aria-live="polite">
              <span className="font-bold">IMC:</span>{' '}
              <span className="font-mono font-black text-[#8C6527]">
                {formatarNumeroAntropometria(imcVisualizacao.valor)} kg/m²
              </span>{' '}
              <span className="text-gray-500">· {imcVisualizacao.classificacao}</span>
            </p>
          )}
          <dl className="grid grid-cols-2 md:grid-cols-3 gap-2">
            {CAMPOS_BIOIMPEDANCIA.map((c) => (
              <div key={c.id} className="rounded-xl bg-white border border-gray-200 p-2.5">
                <dt className="text-[10px] uppercase text-gray-500">{c.label}</dt>
                <dd className="font-bold text-gray-900">{bio?.[c.id] || '—'}</dd>
              </div>
            ))}
          </dl>
          {bio?.observacao && (
            <p className="text-gray-700">
              <span className="font-bold">Observações:</span> {bio.observacao}
            </p>
          )}

          {anexoBio ? (
            <div className="flex items-center gap-3 p-3 rounded-2xl border border-gray-100 bg-white">
              <span className="h-10 w-10 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-center shrink-0">
                <FileText className="h-4 w-4 text-[#8C6527]" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-gray-900 truncate" title={anexoBio.nome}>
                  {anexoBio.nome}
                </p>
                <p className="text-[11px] text-gray-400">
                  Exame de bioimpedância · {formatarTamanhoAnexo(anexoBio.tamanho)}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {(anexoBio.tipo || '').toLowerCase().includes('pdf') && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => abrirAnexo(anexoBio)}
                    aria-label={`Abrir ${anexoBio.nome}`}
                    title="Abrir em nova aba"
                    className="h-8 px-2 text-[11px] font-semibold text-gray-600 hover:text-gray-900"
                  >
                    Abrir
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => baixarAnexo(anexoBio)}
                  aria-label={`Baixar ${anexoBio.nome}`}
                  title="Baixar arquivo"
                  className="h-8 px-2 text-[11px] font-semibold text-gray-600 hover:text-gray-900"
                >
                  Baixar
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-gray-500">Nenhum exame de bioimpedância anexado.</p>
          )}
        </div>
      )}

      {!metodo && <p className="text-gray-500">Nenhum método de avaliação escolhido.</p>}
    </section>
  )
}
