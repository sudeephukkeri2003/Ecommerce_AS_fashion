let pool

export async function preferenceQuery(statement, parameters) {
  if (Deno.env.get('PREFERENCES_BACKEND_ENABLED') !== 'true' ||
      Deno.env.get('SHOP_ASSISTANT_LIVE') !== 'true') throw new Error('Preferences disabled')
  if (!pool) {
    const url = new URL(Deno.env.get('SHOP_PREFERENCE_DATABASE_URL'))
    if (url.protocol !== 'postgresql:' || url.hostname !== 'db-spy-chatbot-catalogue-disposable' ||
        url.port !== '5432' || url.pathname !== '/postgres' || url.username !== 'spy_preference_backend' ||
        !url.password || url.search || url.hash) throw new Error('Invalid preference configuration')
    const { Pool } = await import('npm:pg@8.16.3')
    pool ??= new Pool({
      host: url.hostname, port: 5432, user: url.username, password: decodeURIComponent(url.password),
      database: 'postgres', max: 2, connectionTimeoutMillis: 3000, idleTimeoutMillis: 10000,
      statement_timeout: 5000, query_timeout: 6000,
    })
    // pg removes failed idle clients. Avoid logging errors containing connection details.
    if (!pool.listenerCount('error')) pool.on('error', () => {})
  }
  return (await pool.query(statement, parameters)).rows
}
