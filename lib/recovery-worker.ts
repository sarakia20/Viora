// Only long-running Node servers start the reaper. Each operation is fenced in
// MongoDB, so a restart or overlapping application instances can safely resume.
export async function startRecovery() {
  if (process.env.NODE_ENV !== 'production' || process.env.NEXT_PHASE === 'phase-production-build' ||
      !process.env.MONGODB_URI || process.env.SKIP_DB === 'true') return
  const { connectToDatabase } = await import('./db')
  const { recoverInventory } = await import('./inventory')
  const { recoverPayments } = await import('./verify-payment')
  // A slow gateway must not delay releasing other orders.
  function schedule(task: () => Promise<void>) {
    let running = false
    const tick = async () => {
      if (running) return
      running = true
      try {
        await connectToDatabase()
        await task()
      } catch { console.error('[recovery] reconciliation pass interrupted') }
      finally { running = false }
    }
    setInterval(tick, 60_000).unref()
  }
  schedule(recoverInventory)
  schedule(recoverPayments)
}
