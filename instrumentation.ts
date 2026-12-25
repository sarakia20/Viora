export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startRecovery } = await import('./lib/recovery-worker')
    await startRecovery()
  }
}
