import { query } from '../../../lib/db.js'
import { esHora } from '../../../lib/tiempo.js'
import { calcHoras } from '../../../lib/asistencia.js'
import { json, leerJson } from '../../../lib/http.js'

// Corregir entrada/receso/salida a mano
export const PUT = async ({ params, request }) => {
  const body = await leerJson(request)
  const [entrada, recesoIni, recesoFin, salida] = ['hora_entrada', 'receso_inicio', 'receso_fin', 'hora_salida']
    .map((k) => (esHora(body[k]) ? body[k] : null))
  const horas = entrada && salida
    ? calcHoras({ hora_entrada: entrada, hora_salida: salida, receso_inicio: recesoIni, receso_fin: recesoFin }).toFixed(2)
    : null
  await query(
    'UPDATE asistencia SET hora_entrada = ?, receso_inicio = ?, receso_fin = ?, hora_salida = ?, horas_trabajadas = ? WHERE id = ?',
    [entrada, recesoIni, recesoFin, salida, horas, params.id]
  )
  return json({ ok: true })
}

export const DELETE = async ({ params }) => {
  await query('DELETE FROM asistencia WHERE id = ?', [params.id])
  return json({ ok: true })
}
