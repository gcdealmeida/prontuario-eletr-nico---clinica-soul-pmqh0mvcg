/**
 * Parser de endereço legado em texto livre.
 *
 * Pacientes antigos têm o endereço gravado apenas no campo `endereco`
 * (texto livre, ex. "Rua Rovigo, nº 73, Bairro: Cond Villagio capriccio,
 * Louveira - SP, CEP: 13291356"), enquanto os campos estruturados
 * (endereco_rua, endereco_numero, …) estão vazios. Este módulo extrai
 * o que conseguir desses campos para preencher o formulário de edição,
 * sem descartar o texto original quando o parse falha.
 */

export type EnderecoParseado = {
  endereco_rua: string
  endereco_numero: string
  endereco_complemento: string
  endereco_bairro: string
  endereco_cidade: string
  endereco_estado: string
  endereco_cep: string
}

export function enderecoLegadoVazio(): EnderecoParseado {
  return {
    endereco_rua: '',
    endereco_numero: '',
    endereco_complemento: '',
    endereco_bairro: '',
    endereco_cidade: '',
    endereco_estado: '',
    endereco_cep: '',
  }
}

const UFS = [
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
]

const UF_POR_NOME: Record<string, string> = {
  'sao paulo': 'SP',
  'são paulo': 'SP',
  'rio de janeiro': 'RJ',
  'minas gerais': 'MG',
  'espirito santo': 'ES',
  'espírito santo': 'ES',
  'rio grande do sul': 'RS',
  'rio grande do norte': 'RN',
  'santa catarina': 'SC',
  'mato grosso': 'MT',
  'mato grosso do sul': 'MS',
  goias: 'GO',
  goiás: 'GO',
  'distrito federal': 'DF',
  para: 'PA',
  pará: 'PA',
  parana: 'PR',
  paraná: 'PR',
  pernambuco: 'PE',
  ceara: 'CE',
  ceará: 'CE',
  bahia: 'BA',
  maranhao: 'MA',
  maranhão: 'MA',
  paraiba: 'PB',
  paraíba: 'PB',
  alagoas: 'AL',
  sergipe: 'SE',
  amazonas: 'AM',
  roraima: 'RR',
  rondonia: 'RO',
  rondônia: 'RO',
  acre: 'AC',
  amapa: 'AP',
  amapá: 'AP',
  tocantins: 'TO',
  piaui: 'PI',
  piauí: 'PI',
}

const normalizar = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/**
 * Extrai os campos estruturados de um endereço em texto livre.
 * Caminha de trás para frente (CEP → UF → cidade → bairro → rua/número),
 * que é a ordem mais estável dos formatos usados no campo legado.
 */
export function parseEnderecoLegado(texto: string): EnderecoParseado {
  const resultado = enderecoLegadoVazio()
  if (!texto) return resultado

  let restante = texto.trim()

  // 1) CEP (com ou sem hífen, com ou sem prefixo "CEP:")
  const cepMatch = restante.match(/CEP:?\s*(\d{5})\s*-?\s*(\d{3})/i)
  if (cepMatch) {
    resultado.endereco_cep = `${cepMatch[1]}-${cepMatch[2]}`
    restante = (
      restante.slice(0, cepMatch.index) +
      ' ' +
      restante.slice(cepMatch.index + cepMatch[0].length)
    ).trim()
  }

  // 2) UF — sigla isolada no fim, ou nome do estado por extenso
  const ufMatch = restante.match(/(?:,|\s)-\s*([A-Za-z]{2})\s*$|(?:,|\s)([A-Za-z]{2})\s*$/)
  let ufConsumida = false
  if (ufMatch) {
    const uf = (ufMatch[1] || ufMatch[2] || '').toUpperCase()
    if (UFS.includes(uf)) {
      resultado.endereco_estado = uf
      restante = restante
        .slice(0, ufMatch.index)
        .trim()
        .replace(/[-,\s]+$/, '')
      ufConsumida = true
    }
  }
  if (!ufConsumida) {
    const norm = normalizar(restante)
    for (const [nome, uf] of Object.entries(UF_POR_NOME)) {
      const re = new RegExp(`(?:^|[\\s,\\-])${nome}(?=$|[\\s,\\-])`, 'i')
      const m = norm.match(re)
      if (m && m.index !== undefined) {
        resultado.endereco_estado = uf
        restante = restante
          .slice(0, m.index)
          .trim()
          .replace(/[-,\s]+$/, '')
        break
      }
    }
  }

  // 3) Cidade — "Cidade: X" no meio do texto
  const cidadeMatch = restante.match(/Cidade:?\s*([^,]+)/i)
  if (cidadeMatch) {
    resultado.endereco_cidade = cidadeMatch[1].trim()
    restante = restante.replace(cidadeMatch[0], '').trim()
  }

  // 4) Bairro — "Bairro: X" no meio do texto
  const bairroMatch = restante.match(/Bairro:?\s*([^,]+)/i)
  if (bairroMatch) {
    resultado.endereco_bairro = bairroMatch[1].trim()
    restante = restante.replace(bairroMatch[0], '').trim()
  }

  // 5) Rua / número / complemento — primeira parte significativa
  const primeiraParte = restante.split(',')[0]?.trim() || ''
  if (primeiraParte) {
    // "Rua X, nº 73" ou "Rua X, 73" → número vem logo após a rua
    const numJunta = primeiraParte.match(/^(.*?),?\s*(?:n[ºo°.]?|nº|no\.?)\s*(\d+)\s*(.*)$/i)
    if (numJunta && numJunta[2]) {
      resultado.endereco_rua = (numJunta[1] || '').trim()
      resultado.endereco_numero = numJunta[2]
      resultado.endereco_complemento = (numJunta[3] || '').trim()
    } else {
      // "Rua X, 73" → número após vírgula
      const virgula = primeiraParte.match(/^(.+),\s*(\d+)\s*(.*)$/)
      if (virgula) {
        resultado.endereco_rua = virgula[1].trim()
        resultado.endereco_numero = virgula[2]
        resultado.endereco_complemento = (virgula[3] || '').trim()
      } else {
        // "Rua X 73" → número grudado no fim
        const grudado = primeiraParte.match(/^(.+?)\s+(\d+)\s*$/)
        if (grudado) {
          resultado.endereco_rua = grudado[1].trim()
          resultado.endereco_numero = grudado[2]
        } else {
          resultado.endereco_rua = primeiraParte
        }
      }
    }
  }

  // 6) O que sobrou depois da primeira parte vira complemento/bairro
  const demaisPartes = restante
    .split(',')
    .slice(1)
    .map((p) => p.trim())
    .filter(Boolean)
  if (demaisPartes.length > 0 && !resultado.endereco_bairro) {
    resultado.endereco_bairro = demaisPartes[0].replace(/^Bairro:?\s*/i, '').trim()
  }
  if (demaisPartes.length > 1 && !resultado.endereco_cidade) {
    resultado.endereco_cidade = demaisPartes[1].trim()
  }

  return resultado
}

/**
 * Decide se o parse deve ser aplicado: só quando NÃO há nenhum campo
 * estruturado preenchido e o texto legado tem conteúdo.
 */
export function deveUsarEnderecoLegado(p: {
  endereco?: string
  endereco_rua?: string
  endereco_numero?: string
  endereco_bairro?: string
  endereco_cidade?: string
  endereco_estado?: string
  endereco_cep?: string
}): boolean {
  const estruturados = [
    p.endereco_rua,
    p.endereco_numero,
    p.endereco_bairro,
    p.endereco_cidade,
    p.endereco_estado,
    p.endereco_cep,
  ]
  const algumPreenchido = estruturados.some((v) => (v || '').trim().length > 0)
  return !algumPreenchido && (p.endereco || '').trim().length > 0
}
