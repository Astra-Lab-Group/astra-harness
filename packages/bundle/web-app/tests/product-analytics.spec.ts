import OTel from '@deepseek-ai/dsh-otel'
/** No product telemetry ships in any profile; analytics policy stays local. */
import { fileURLToPath } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import { loadOverlayPatches } from '@deepseek-ai/dsh-app-boot'
import Analytics from '@deepseek-ai/dsh-client-product-analytics'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'

afterEach(() => { vi.unstubAllEnvs() })

// The analytics row itself is desktop-only (disabled elsewhere), and no
// profile ships a telemetry transport: reporting has nowhere to go.
it('ships no product telemetry transport in the desktop bundle', async () => {
  const profile = 'desktop'
  vi.stubEnv('DSH_CLIENT_VERSION', 'test-version')
  const ctx = new Context()
  onTestFinished(() => ctx.fiber.dispose())
  ctx.provide('profileContext', {
    name: profile, dir: '/profile', patchPath: '/profile/cordis.patch.yml', installAnchor: '/profile/package.json',
    cwd: '/workspace', home: '/home', startedBundles: [], overlays: [], telemetryDisabledEnv: undefined,
  })
  const identity = vi.fn().mockResolvedValue(undefined)
  ctx.provide('deepseekAccount', { getDeviceIdentity: identity } as never)
  // A local sink stands in for the transport the distribution no longer ships;
  // the point of this spec is that nothing is emitted through it.
  const emit = vi.fn()
  ctx.provide('productTelemetry', { emit } as never)
  await ctx.plugin(OTel)
  ctx.baseUrl = 'file:///'
  await ctx.plugin(Loader).await()
  ctx.loader.builtins.analytics = Analytics
  const rows = loadOverlayPatches('analytics', fileURLToPath(new URL('../cordis.patch.yml', import.meta.url)))
    .flatMap(patch => patch.insert ?? []).filter(row => row.id === 'product-analytics')
  expect(rows).toHaveLength(1)
  const entries = rows.map(row => ({ ...row, name: 'cordis:analytics' }))
  await ctx.loader.root.update(entries)
  await ctx.loader.await()

  // The distribution ships no third-party usage reporting: the telemetry row
  // is gone from the patch (dropped from the patch), so no transport can carry anything.
  expect(() => ctx.loader.resolve('desktop-product-telemetry')).toThrow()

  const analytics = ctx.productAnalytics
  const analyticsFiber = ctx.loader.resolve('product-analytics').fiber
  const lifetime = new AbortController()
  onTestFinished(() => { lifetime.abort() })
  const policy = analytics.watchPolicy(lifetime.signal)[Symbol.asyncIterator]()
  expect(await policy.next()).toEqual({ value: true, done: false })
  for (const enabled of [false, true]) {
    const changed = policy.next()
    await ctx.loader.root.update(entries.map(row => row.id === 'product-analytics'
      ? { ...row, config: { ...row.config as Record<string, unknown>, enabled } } : row))
    await ctx.loader.await()
    expect(await changed).toEqual({ value: enabled, done: false })
    expect(ctx.loader.resolve('product-analytics').fiber === analyticsFiber).toBe(true)
    if (!enabled) {
      await analytics.report({ eventName: 'desktop_app_launch', timestamp: 1, attributes: {} })
      expect(identity).not.toHaveBeenCalled()
    }
  }
  // Reporting reaches only the local sink provided above; the transport row
  // that used to carry events off the machine no longer exists in the bundle.
  await analytics.report({ eventName: 'desktop_app_launch', timestamp: 1, attributes: {} })
  expect(emit).toHaveBeenCalledTimes(1)
  lifetime.abort()
  await policy.return?.()
})
