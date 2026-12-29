#!/usr/bin/env node
/**
 * Live ACP smoke over both transports — the check unit tests cannot make.
 *
 * stdio: the editor's shape. The profile process is spawned and spoken to
 *        over its pipes.
 * ws:    the remote shape. The same profile boots with a temporary `acp-ws`
 *        overlay (via --patch; the profile itself is never modified), the
 *        listener reports its ephemeral URL, and the client dials it with the
 *        probe token.
 *
 * Both modes drive one real turn through the gateway, so the fleet key must
 * be in the environment:
 *
 *   . ~/.dsh/executor.env
 *   node probes/live-smoke.mjs --mode stdio
 *   node probes/live-smoke.mjs --mode ws
 *
 * Exits 0 only when the turn echoes back over the chosen transport.
 */
import { spawn } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { AcpClient } from '../packages/astra/acp/lib/index.js'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const modeIndex = process.argv.indexOf('--mode')
const mode = modeIndex === -1 ? 'stdio' : process.argv[modeIndex + 1]
const TURN = `live smoke ${new Date().toISOString()}`
const TOKEN = 'live-smoke'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** One real turn: the agent must answer and settle on end_turn. */
async function runTurn(client, label) {
  const { sessionId } = await client.newSession(process.cwd())
  const result = await client.prompt(sessionId, TURN)
  if (result.stopReason !== 'end_turn') {
    throw new Error(`${label}: stopReason ${result.stopReason}`)
  }
  const text = (result.text ?? '').trim()
  if (text.length === 0) {
    throw new Error(`${label}: the agent answered with an empty message`)
  }
  console.log(`${label}: OK — one real turn over the wire (session ${sessionId})`)
  console.log(`${label}: reply head: ${JSON.stringify(text.slice(0, 120))}`)
}

/** The editor's shape: spawn the profile, talk over its pipes. */
async function smokeStdio() {
  // The production wrapper: guix node + executor tree + profile + its overlays.
  const client = await AcpClient.open({
    kind: 'stdio',
    options: {
      command: [join(process.env.HOME, '.astra/agents/dsh/executor/bin/executor-acp.sh')],
      cwd: join(process.env.HOME, '.astra/agents/dsh/executor/workspace'),
    },
  })
  try {
    await runTurn(client, 'stdio')
  } finally {
    await client.close()
  }
}

/** The remote shape: overlay an acp-ws row, dial the listener it opens. */
async function smokeWs() {
  const overlayDir = await mkdtemp(join(tmpdir(), 'acp-ws-overlay-'))
  const patch = join(overlayDir, 'patch.yml')
  await writeFile(patch, [
    '- insert:',
    '    - id: acp-ws',
    "      name: '@astra-lab-group/astra-dsh-acp/ws'",
    '      config:',
    '        port: 0',
    `        token: ${TOKEN}`,
    '',
  ].join('\n'))

  const tree = join(process.env.HOME, '.astra/repos/astra-harness-executor')
  const profileBin = join(process.env.HOME, '.guix-profiles/dsh-executor/bin')
  const child = spawn(join(profileBin, 'node'), [
    'apps/cli/lib/bin.js',
    '--profile', 'acp',
    '--patch', join(tree, 'executor/acp-overlay.yml'),
    '--patch', join(process.env.HOME, '.dsh/identity/executor-skills.yml'),
    '--patch', patch,
  ], {
    cwd: tree,
    env: {
      ...process.env,
      PATH: `${profileBin}:${process.env.PATH}`,
      SSL_CERT_DIR: join(process.env.HOME, '.guix-profiles/dsh-executor/etc/ssl/certs'),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let output = ''
  const collect = (chunk) => { output += String(chunk) }
  child.stdout.on('data', collect)
  child.stderr.on('data', collect)

  try {
    const url = await new Promise((resolveUrl, reject) => {
      const deadline = Date.now() + 60_000
      const timer = setInterval(() => {
        const match = output.match(/acp-ws: listening on (ws:\/\/\S+)/)
        if (match) {
          clearInterval(timer)
          resolveUrl(match[1])
        } else if (Date.now() > deadline) {
          clearInterval(timer)
          reject(new Error(`ws listener never reported a URL; boot output:\\n${output}`))
        } else if (child.exitCode !== null) {
          clearInterval(timer)
          reject(new Error(`profile exited with ${child.exitCode} before listening:\\n${output}`))
        }
      }, 250)
    })

    let client
    let lastError
    for (let attempt = 0; attempt < 20 && client === undefined; attempt += 1) {
      try {
        client = await AcpClient.open({
          kind: 'websocket',
          url,
          options: { headers: { authorization: `Bearer ${TOKEN}` } },
        })
      } catch (error) {
        lastError = error
        await sleep(500)
      }
    }
    if (client === undefined) throw lastError

    try {
      await runTurn(client, 'ws')
    } finally {
      await client.close()
    }
  } finally {
    child.kill('SIGTERM')
    await rm(overlayDir, { recursive: true, force: true })
  }
}

const smoke = mode === 'ws' ? smokeWs : mode === 'stdio' ? smokeStdio : undefined
if (smoke === undefined) {
  console.error(`unknown --mode ${JSON.stringify(mode)}; expected stdio or ws`)
  process.exit(2)
}
await smoke()
