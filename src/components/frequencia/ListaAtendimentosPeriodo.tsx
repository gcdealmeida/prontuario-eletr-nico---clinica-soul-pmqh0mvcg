import type { PresencaRecord } from '@/types/database'
import {
  formatarDataCurta,
  nomePessoa,
  nomeServico,
  ymdDe,
  type PessoaContagem,
  type ResumoAtendimentos,
} from '@/lib/frequenciaAtendimentos'

interface ListaAtendimentosPeriodoProps {
  atendimentos: PresencaRecord[]
  resumo: ResumoAtendimentos
  /** Contagem por pessoa: só no recorte mensal. */
  ranking: PessoaContagem[] | null
}

export function ListaAtendimentosPeriodo({
  atendimentos,
  resumo,
  ranking,
}: ListaAtendimentosPeriodoProps) {
  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-semibold text-[#4A322A] mb-2">Por serviço</h3>
        {resumo.servicos.length === 0 ? (
          <p className="text-sm text-gray-500">Nenhum serviço registrado no período.</p>
        ) : (
          <ul className="space-y-1 text-sm text-[#4A322A]">
            {resumo.servicos.map((s) => (
              <li key={s.nome} className="flex justify-between gap-4">
                <span>{s.nome}</span>
                <span className="font-semibold">{s.total}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {ranking && (
        <div>
          <h3 className="text-sm font-semibold text-[#4A322A] mb-2">
            Quantas vezes atendeu cada pessoa
          </h3>
          {ranking.length === 0 ? (
            <p className="text-sm text-gray-500">Nenhum atendimento no mês.</p>
          ) : (
            <ul className="space-y-1 text-sm text-[#4A322A]">
              {ranking.map((r) => (
                <li key={r.chave} className="flex justify-between gap-4">
                  <span>{r.nome}</span>
                  <span className="font-semibold">
                    {r.total} {r.total === 1 ? 'vez' : 'vezes'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div>
        <h3 className="text-sm font-semibold text-[#4A322A] mb-2">Atendimentos realizados</h3>
        {atendimentos.length === 0 ? (
          <p className="text-sm text-gray-500">Nenhum atendimento realizado neste período.</p>
        ) : (
          <ul className="divide-y divide-[#E9E1D2] border border-[#E9E1D2] rounded-xl bg-white">
            {atendimentos.map((p) => (
              <li key={p.id} className="px-4 py-3 text-sm flex flex-wrap gap-x-4 gap-y-1">
                <span className="text-gray-500 tabular-nums">
                  {formatarDataCurta(ymdDe(p.data_atendimento))}
                  {p.horario ? ` · ${p.horario.slice(0, 5)}` : ''}
                </span>
                <span className="font-medium text-[#4A322A]">{nomeServico(p)}</span>
                <span className="text-[#73574A]">{nomePessoa(p)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-gray-500 mt-2">
          {resumo.total} {resumo.total === 1 ? 'atendimento' : 'atendimentos'} · {resumo.pessoas}{' '}
          {resumo.pessoas === 1 ? 'pessoa' : 'pessoas'}
        </p>
      </div>
    </div>
  )
}
