import { randomUUID } from 'node:crypto'
import { query } from '../../../lib/db.js'
import { camposTrabajador } from '../../../lib/trabajadores.js'
import { json, leerJson } from '../../../lib/http.js'

// Lista de trabajadores (sin los eliminados).
// ?eliminados → los eliminados que conservan historial, con cuántos registros tienen
export const GET = async ({ url }) => {
  if (url.searchParams.has('eliminados')) return json(await query(`
    SELECT t.id, t.nombre, t.cargo, COUNT(a.id) AS registros, MIN(a.fecha) AS desde, MAX(a.fecha) AS hasta
    FROM trabajadores t LEFT JOIN asistencia a ON a.trabajador_id = t.id
    WHERE t.eliminado = 1
    GROUP BY t.id, t.nombre, t.cargo
    ORDER BY t.nombre
  `))
  return json(await query('SELECT * FROM trabajadores WHERE eliminado = 0 ORDER BY nombre ASC'))
}

export const POST = async ({ request }) => {
  const campos = camposTrabajador(await leerJson(request))
  if (!campos.nombre) return json({ error: 'Nombre requerido' }, 400)
  const r = await query('INSERT INTO trabajadores SET ?', [{ ...campos, qr_token: randomUUID() }])
  const [trabajador] = await query('SELECT * FROM trabajadores WHERE id = ?', [r.insertId])
  return json(trabajador)
}
