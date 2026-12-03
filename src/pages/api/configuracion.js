import { query } from '../../lib/db.js'
import { esHora, aMin } from '../../lib/tiempo.js'
import { json, leerJson } from '../../lib/http.js'

const CLAVE = 'horario_global'

// Días: '1'…'5' = lunes a viernes (siempre laborables), '6' = sábado, '0' = domingo
const DIAS = ['1', '2', '3', '4', '5', '6', '0']

const DEFECTO = {
  dias: Object.fromEntries(DIAS.map((d) => [d, { trabaja: !['6', '0'].includes(d), ingreso: '', salida: '' }])),
  receso_activo: false,
  receso_turnos: [{ inicio: '12:00', fin: '13:00' }, { inicio: '13:00', fin: '14:00' }],
}

const hora = (v) => (esHora(v) ? v.slice(0, 5) : '')

const leer = async () => {
  const [fila] = await query('SELECT valor FROM configuracion WHERE clave = ?', [CLAVE])
  const valor = (typeof fila?.valor === 'string' ? JSON.parse(fila.valor) : fila?.valor) || {}
  const dias = { ...DEFECTO.dias, ...valor.dias }
  // Versión anterior: un solo horario Lun–Vie
  if (!valor.dias && valor.hora_ingreso)
    for (const d of ['1', '2', '3', '4', '5']) dias[d] = { trabaja: true, ingreso: valor.hora_ingreso, salida: valor.hora_salida }
  return { ...DEFECTO, ...valor, dias }
}

// Horario global por día y receso de doble turno
export const GET = async () => json(await leer())

export const PUT = async ({ request }) => {
  const b = await leerJson(request)
  const turnos = Array.isArray(b.receso_turnos) ? b.receso_turnos.slice(0, 2).map((t) => ({ inicio: hora(t?.inicio), fin: hora(t?.fin) })) : []
  if (b.receso_activo) {
    if (turnos.length !== 2 || turnos.some((t) => !t.inicio || !t.fin))
      return json({ error: 'Completa el inicio y fin de los dos turnos de receso' }, 400)
    if (turnos.some((t) => aMin(t.fin) <= aMin(t.inicio)))
      return json({ error: 'En cada turno, la hora de fin debe ser después del inicio' }, 400)
  }
  const valor = {
    dias: Object.fromEntries(DIAS.map((d) => {
      const x = b.dias?.[d] || {}
      return [d, { trabaja: ['6', '0'].includes(d) ? !!x.trabaja : true, ingreso: hora(x.ingreso), salida: hora(x.salida) }]
    })),
    receso_activo: !!b.receso_activo,
    receso_turnos: turnos.length === 2 ? turnos : DEFECTO.receso_turnos,
  }
  await query(
    'INSERT INTO configuracion (clave, valor) VALUES (?, ?) ON DUPLICATE KEY UPDATE valor = VALUES(valor)',
    [CLAVE, JSON.stringify(valor)]
  )
  return json(valor)
}
