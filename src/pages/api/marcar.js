import { query } from '../../lib/db.js'
import { peruNow, aMin } from '../../lib/tiempo.js'
import { estadoDia, calcHoras, ultimaMarca, MINUTOS_ENTRE_MARCAS } from '../../lib/asistencia.js'
import { json, leerJson } from '../../lib/http.js'

const TIPOS = ['entrada', 'receso_inicio', 'receso_fin', 'salida']

// Registrar entrada, receso (inicio/fin) o salida. Pide el QR y no el id, para que nadie marque por otro sin su código.
export const POST = async ({ request }) => {
  const { qrToken, tipo } = await leerJson(request)
  if (!qrToken || !TIPOS.includes(tipo)) return json({ error: 'Datos inválidos' }, 400)
  const [trabajador] = await query('SELECT id FROM trabajadores WHERE qr_token = ? AND activo = 1', [qrToken])
  if (!trabajador) return json({ error: 'Trabajador no encontrado o inactivo' }, 404)
  const { fecha, hora } = peruNow()

  if (tipo === 'entrada') {
    try {
      await query(
        'INSERT INTO asistencia (trabajador_id, fecha, hora_entrada) VALUES (?, ?, ?)', [trabajador.id, fecha, hora]
      )
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') return json({ error: 'La entrada de hoy ya estaba registrada' }, 409)
      throw e
    }
  } else {
    const [hoy] = await query(
      'SELECT * FROM asistencia WHERE trabajador_id = ? AND fecha = ?', [trabajador.id, fecha]
    )
    const estado = estadoDia(hoy)
    if (estado === 'sin_registro') return json({ error: 'Primero debes marcar tu entrada de hoy' }, 409)
    if (estado === 'completo') return json({ error: 'Tu jornada de hoy ya fue terminada' }, 409)

    // Doble escaneo: una marca a menos de 5 min de la anterior casi siempre es un error, no se registra
    const ultima = ultimaMarca(hoy)
    if (ultima && aMin(hora) - aMin(ultima.hora) < MINUTOS_ENTRE_MARCAS)
      return json({ error: `Acabas de marcar tu ${ultima.nombre} a las ${ultima.hora.slice(0, 5)}. No hace falta volver a marcar.` }, 409)

    if (tipo === 'receso_inicio') {
      if (hoy.receso_inicio) return json({ error: 'Tu salida a refrigerio de hoy ya fue marcada' }, 409)
      await query('UPDATE asistencia SET receso_inicio = ? WHERE id = ? AND receso_inicio IS NULL', [hora, hoy.id])
    } else if (tipo === 'receso_fin') {
      if (estado !== 'en_receso') return json({ error: 'No has marcado tu salida a refrigerio hoy' }, 409)
      await query('UPDATE asistencia SET receso_fin = ? WHERE id = ? AND receso_fin IS NULL', [hora, hoy.id])
    } else {
      if (estado === 'en_receso') return json({ error: 'Primero marca tu regreso de refrigerio' }, 409)
      const horas = calcHoras({ ...hoy, hora_salida: hora })
      await query(
        'UPDATE asistencia SET hora_salida = ?, horas_trabajadas = ? WHERE id = ? AND hora_salida IS NULL',
        [hora, horas.toFixed(2), hoy.id]
      )
    }
  }

  const [asistencia] = await query(
    'SELECT * FROM asistencia WHERE trabajador_id = ? AND fecha = ?', [trabajador.id, fecha]
  )
  return json({ asistencia })
}
