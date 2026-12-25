const { spawn } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const net = require('node:net')
const { once } = require('node:events')
const mongoose = require('mongoose')
const { randomUUID } = require('node:crypto')

// Never use application environment credentials or an existing MongoDB server.
module.exports = async function standalone(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'viora-local-test-'))
  const probe = net.createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const { port } = probe.address()
  probe.close()
  await once(probe, 'close')
  const child = spawn(process.env.TEST_MONGOD || 'mongod', [
    '--dbpath', dir, '--bind_ip', '127.0.0.1', '--port', String(port),
    '--wiredTigerCacheSizeGB', '0.25', '--logpath', path.join(dir,'mongo.log'),
  ], { windowsHide: true, stdio: 'ignore' })
  let failure
  child.on('error', e => { failure = e })
  let connection
  t.after(async () => {
    await connection?.close()
    if (child.pid && child.exitCode === null && child.signalCode === null) {
      const closed = once(child, 'close')
      child.kill()
      await closed
    }
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 })
  })
  for (let i=0; i<300; i++) {
    if (failure) throw failure
    const log = fs.existsSync(path.join(dir,'mongo.log')) ? fs.readFileSync(path.join(dir,'mongo.log'),'utf8') : ''
    if (child.exitCode !== null || i === 299) throw Error(log.slice(-1200))
    if (log.includes('Waiting for connections')) break
    await new Promise(resolve => setTimeout(resolve,100))
  }
  connection = await mongoose.createConnection('mongodb://127.0.0.1:' + port + '/test_' + randomUUID().replaceAll('-',''),
    { directConnection:true, serverSelectionTimeoutMS:5000 }).asPromise()
  const hello = await connection.db.admin().command({hello:1})
  const status = await connection.db.admin().command({serverStatus:1})
  if (status.pid !== child.pid || hello.setName || hello.msg === 'isdbgrid') throw Error('Wrong server')
  t.diagnostic('MongoDB ' + status.version + ' standalone, isolated pid ' + status.pid)
  return connection
}
