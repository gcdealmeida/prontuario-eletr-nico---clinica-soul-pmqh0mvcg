/**
 * Copia o app standalone "Programas de Exercícios - Clínica Soul" para
 * public/programas/index.html no build, BYTE A BYTE, a partir do anexo
 * original salvo em src/assets/programas-exercicios-clinica-soul-0b047.html.
 *
 * NÃO altera, minifica ou reordena nenhum byte do HTML — é uma cópia via fs.
 * O Vite copia public/ inteiro para dist/, então o arquivo chega a
 * dist/programas/index.html idêntico ao anexo.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ORIGEM = path.resolve(__dirname, 'src/assets/programas-exercicios-clinica-soul-0b047.html')
const DESTINO_PUBLIC = path.resolve(__dirname, 'public/programas/index.html')
const DESTINO_DIST = path.resolve(__dirname, 'dist/programas/index.html')

function copiar(destino) {
  fs.mkdirSync(path.dirname(destino), { recursive: true })
  fs.copyFileSync(ORIGEM, destino)
}

export default function programasCopyPlugin() {
  return {
    name: 'programas-copy-static',
    // grava em public/ já no início (útil p/ preview) e de novo em closeBundle
    // (garante dist/ mesmo se a cópia de public/ rodar antes)
    buildStart() {
      copiar(DESTINO_PUBLIC)
    },
    closeBundle() {
      copiar(DESTINO_PUBLIC)
      copiar(DESTINO_DIST)
    },
  }
}
