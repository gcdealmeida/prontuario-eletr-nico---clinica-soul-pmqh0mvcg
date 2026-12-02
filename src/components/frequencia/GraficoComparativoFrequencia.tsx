import { useMemo, useState } from 'react'
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Label } from '@/components/ui/label'
import type { PresencaRecord } from '@/types/database'
import { insightComparativo, serieComparativa } from '@/lib/frequenciaAtendimentos'

const JANELAS = [3, 6, 12] as const

interface GraficoComparativoFrequenciaProps {
  presencas: PresencaRecord[]
  hoje: string
}

/** Comparativo mês a mês até o mesmo dia, com filtro de janela e insight automático. */
export function GraficoComparativoFrequencia({
  presencas,
  hoje,
}: GraficoComparativoFrequenciaProps) {
  const [janela, setJanela] = useState<number>(6)
  const serie = useMemo(() => serieComparativa(presencas, hoje, janela), [presencas, hoje, janela])
  const dados = serie.pontos.map((p) => ({ ...p, media: serie.media }))
  const insight = insightComparativo(serie)

  return (
    <section
      aria-labelledby="titulo-comparativo-frequencia"
      className="bg-white rounded-2xl p-6 border border-[#E9E1D2] shadow-xs space-y-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="titulo-comparativo-frequencia"
            className="text-lg font-serif font-semibold text-[#4A322A]"
          >
            Comparativo mês a mês
          </h2>
          <p className="text-xs text-gray-500">
            Atendimentos realizados até o dia {serie.diaDoMes} de cada mês
          </p>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="janela-comparativo-frequencia">Período do gráfico</Label>
          <select
            id="janela-comparativo-frequencia"
            value={janela}
            onChange={(e) => setJanela(Number(e.target.value))}
            className="h-10 rounded-md border border-input bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {JANELAS.map((m) => (
              <option key={m} value={m}>
                Últimos {m} meses
              </option>
            ))}
          </select>
        </div>
      </div>

      <p
        role="status"
        className="rounded-xl bg-[#FAF4EA] border border-[#E3C89A]/40 p-3 text-sm text-[#4A322A]"
      >
        {insight}
      </p>

      <div
        role="img"
        aria-label={`Gráfico de barras: atendimentos até o dia ${serie.diaDoMes} nos últimos ${janela} meses, com a média dos meses anteriores`}
        className="h-72 w-full"
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={dados} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E9E1D2" />
            <XAxis dataKey="rotulo" tick={{ fontSize: 12 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 12 }} width={32} />
            <Tooltip />
            <Legend />
            <Bar
              dataKey="quantidade"
              name="Atendimentos até hoje"
              fill="#B87355"
              radius={[6, 6, 0, 0]}
            />
            <Line
              type="monotone"
              dataKey="media"
              name="Média dos meses anteriores"
              stroke="#4A322A"
              strokeDasharray="5 5"
              dot={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}
