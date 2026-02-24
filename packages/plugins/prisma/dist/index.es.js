import { BasePlugin as d } from '@onboardjs/core'
class c extends d {
    constructor(t) {
        if ((super(t), (this.name = 'onboardjs-prisma-plugin'), (this.version = '1.0.0'), !t.prisma))
            throw new Error('[Prisma Plugin] Prisma client instance is required.')
        if (!t.getUserId && !t.contextKeyForId)
            throw new Error(
                '[Prisma Plugin] Either `getUserId` must be provided or `contextKeyForId` must be provided.'
            )
        this.config = t
    }
    /**
     * Installs the Prisma persistence plugin into the OnboardingEngine.
     * @param engine The OnboardingEngine instance to install the plugin into.
     * @returns A cleanup function to remove the plugin's handlers.
     */
    async install(t) {
        await super.install(t)
        const a = () => {
            const r = t.getState().context,
                e = this.config.getUserId ? 'currentUser.id' : this.config.contextKeyForId
            if (!e) return
            const s = e.split('.').reduce((i, n) => (i ? i[n] : void 0), r)
            if (typeof s == 'string') return s
            s !== void 0 &&
                console.warn(`[Prisma Plugin] Expected a string at context key '${e}', but found type '${typeof s}'.`)
        }
        return (
            t.setDataLoadHandler(async () => {
                let r,
                    e = null
                if ((this.config.getUserId ? ((e = await this.config.getUserId()), (r = e?.id)) : (r = a()), !r))
                    return null
                try {
                    const i =
                        (
                            await this.config.prisma.onboardingState.findUnique({
                                where: { userId: r },
                            })
                        )?.stateData || {}
                    return (this.config.getUserId && e && (i.currentUser = e), i)
                } catch (s) {
                    return (this._handleError(s, 'load'), null)
                }
            }),
            t.setDataPersistHandler(async (r, e) => {
                const s = a()
                if (!s) return
                const i = {
                    ...r,
                    currentStepId: e,
                    // Include the current step ID in the persisted state
                }
                try {
                    await this.config.prisma.onboardingState.upsert({
                        where: { userId: s },
                        create: {
                            userId: s,
                            stateData: i,
                        },
                        update: {
                            stateData: i,
                        },
                    })
                } catch (n) {
                    this._handleError(n, 'persist')
                }
            }),
            t.setClearPersistedDataHandler(async () => {
                const r = a()
                if (r)
                    try {
                        await this.config.prisma.onboardingState.update({
                            where: { userId: r },
                            data: {
                                stateData: null,
                            },
                        })
                    } catch (e) {
                        this._handleError(e, 'clear')
                    }
            }),
            async () => {
                ;(t.setDataLoadHandler(void 0), t.setDataPersistHandler(void 0), t.setClearPersistedDataHandler(void 0))
            }
        )
    }
    _handleError(t, a) {
        if ((this.config.onError && this.config.onError(t, a), this.engine)) {
            const r = new Error(`[Prisma Plugin] Operation '${a}' failed: ${t.message}`)
            ;((r.cause = t), this.engine.reportError(r, `PrismaPlugin.${a}`))
        } else console.error(`[Prisma Plugin] Operation '${a}' failed:`, t)
    }
}
function u(o) {
    return new c(o)
}
export { c as PrismaPersistencePlugin, u as createPrismaPlugin }
