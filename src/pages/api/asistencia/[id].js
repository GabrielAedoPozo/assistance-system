import { query } from '../../../lib/db.js'
import { esHora, aMin } from '../../../lib/tiempo.js'
import { calcHoras } from '../../../lib/asistencia.js'
import { json, leerJson } from '../../../lib/http.js'

// Corregir entrada/receso/salida a mano
export const PUT = async ({ params, request }) => {
  const body = await leerJson(request)
  const [entrada, recesoIni, recesoFin, salida] = ['hora_entrada', 'receso_inicio', 'receso_fin', 'hora_salida']
    .map((k) => (esHora(body[k]) ? body[k] : null))

  // Que las horas tengan sentido: entrada < inicio receso < fin receso < salida
  if (!entrada) return json({ error: 'La hora de entrada es obligatoria' }, 400)
  if (recesoFin && !recesoIni) return json({ error: 'Si pones fin de receso, pon también el inicio' }, 400)
  const orden = [['entrada', entrada], ['inicio de receso', recesoIni], ['fin de receso', recesoFin], ['salida', salida]]
    .filter(([, h]) => h)
  for (let i = 1; i < orden.length; i++)
    if (aMin(orden[i][1]) <= aMin(orden[i - 1][1]))
      return json({ error: `La hora de ${orden[i][0]} debe ser después de la de ${orden[i - 1][0]}` }, 400)

  const horas = salida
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
