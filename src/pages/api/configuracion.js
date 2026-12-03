import { query } from '../../lib/db.js'
import { esHora, aMin } from '../../lib/tiempo.js'
import { json, leerJson } from '../../lib/http.js'

const CLAVE = 'horario_global'

const HORARIO_GLOBAL_DEFECTO = {
  hora_ingreso: '', hora_salida: '',
  receso_activo: false,
  receso_turnos: [{ inicio: '12:00', fin: '13:00' }, { inicio: '13:00', fin: '14:00' }],
}

const leer = async () => {
  const [fila] = await query('SELECT valor FROM configuracion WHERE clave = ?', [CLAVE])
  const valor = typeof fila?.valor === 'string' ? JSON.parse(fila.valor) : fila?.valor
  return { ...HORARIO_GLOBAL_DEFECTO, ...valor }
}

// Horario global: entrada/salida de referencia y receso de doble turno
export const GET = async () => json(await leer())

export const PUT = async ({ request }) => {
  const b = await leerJson(request)
  const hora = (v) => (esHora(v) ? v.slice(0, 5) : '')
  const turnos = Array.isArray(b.receso_turnos) ? b.receso_turnos.slice(0, 2).map((t) => ({ inicio: hora(t?.inicio), fin: hora(t?.fin) })) : []
  if (b.receso_activo) {
    if (turnos.length !== 2 || turnos.some((t) => !t.inicio || !t.fin))
      return json({ error: 'Completa el inicio y fin de los dos turnos de receso' }, 400)
    if (turnos.some((t) => aMin(t.fin) <= aMin(t.inicio)))
      return json({ error: 'En cada turno, la hora de fin debe ser después del inicio' }, 400)
  }
  const valor = {
    hora_ingreso: hora(b.hora_ingreso),
    hora_salida: hora(b.hora_salida),
    receso_activo: !!b.receso_activo,
    receso_turnos: turnos.length === 2 ? turnos : HORARIO_GLOBAL_DEFECTO.receso_turnos,
  }
  await query(
    'INSERT INTO configuracion (clave, valor) VALUES (?, ?) ON DUPLICATE KEY UPDATE valor = VALUES(valor)',
    [CLAVE, JSON.stringify(valor)]
  )
  return json(valor)
}
