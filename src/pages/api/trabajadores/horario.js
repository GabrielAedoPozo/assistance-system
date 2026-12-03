import { query } from '../../../lib/db.js'
import { esHora } from '../../../lib/tiempo.js'
import { json, leerJson } from '../../../lib/http.js'

// Aplicar un mismo horario Lun–Vie a varios trabajadores a la vez
export const POST = async ({ request }) => {
  const { ids, hora_ingreso, hora_salida } = await leerJson(request)
  const lista = Array.isArray(ids) ? ids.map(Number).filter(Number.isInteger) : []
  if (!lista.length) return json({ error: 'Elige al menos un trabajador' }, 400)
  if (!esHora(hora_ingreso) || !esHora(hora_salida)) return json({ error: 'Completa la hora de ingreso y de salida' }, 400)
  const r = await query(
    'UPDATE trabajadores SET hora_ingreso = ?, hora_salida = ? WHERE id IN (?)', [hora_ingreso, hora_salida, lista]
  )
  return json({ actualizados: r.affectedRows })
}
