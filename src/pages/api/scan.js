import { query } from '../../lib/db.js'
import { peruNow } from '../../lib/tiempo.js'
import { estadoDia, horarioDelDia } from '../../lib/asistencia.js'
import { json, leerJson } from '../../lib/http.js'

// Escanear QR — devuelve el trabajador, su estado de hoy, su horario de hoy y la hora actual
// (la tablet usa los dos últimos para advertir marcas sospechosas: refrigerio recién entrando, salida muy temprano…)
export const POST = async ({ request }) => {
  const { qrToken } = await leerJson(request)
  if (!qrToken) return json({ error: 'QR token requerido' }, 400)
  const [w] = await query('SELECT * FROM trabajadores WHERE qr_token = ? AND activo = 1', [qrToken])
  if (!w) return json({ error: 'Trabajador no encontrado o inactivo' }, 404)
  const { fecha, hora } = peruNow()
  const [asistencia] = await query(
    'SELECT * FROM asistencia WHERE trabajador_id = ? AND fecha = ?', [w.id, fecha]
  )
  return json({
    trabajador: { id: w.id, nombre: w.nombre, cargo: w.cargo },
    asistencia: asistencia || null,
    estado: estadoDia(asistencia),
    horario: horarioDelDia(w, fecha),
    ahora: hora.slice(0, 5),
  })
}
