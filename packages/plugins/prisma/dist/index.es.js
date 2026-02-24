import { BasePlugin as P } from '@onboardjs/core'
class w extends P {
    constructor(e) {
        if ((super(e), (this.name = 'onboardjs-prisma-plugin'), (this.version = '1.0.0'), !e.prisma))
            throw new Error('[Prisma Plugin] Prisma client instance is required.')
        if (!e.getUserId && !e.contextKeyForId)
            throw new Error(
                '[Prisma Plugin] Either `getUserId` must be provided or `contextKeyForId` must be provided.'
            )
        if (
            ((this._modelName = e.modelName ?? 'onboardingState'),
            (this._userIdField = e.userIdField ?? 'userId'),
            (this._stateDataField = e.stateDataField ?? 'stateData'),
            !e.prisma[this._modelName])
        )
            throw new Error(
                `[Prisma Plugin] Model '${this._modelName}' not found on the Prisma client. Ensure your Prisma schema has a model accessible via prisma.${this._modelName}.`
            )
        this.config = e
    }
    /**
     * Returns the Prisma model delegate for the configured model name.
     */
    _getModel() {
        return this.config.prisma[this._modelName]
    }
    /**
     * Installs the Prisma persistence plugin into the OnboardingEngine.
     * @param engine The OnboardingEngine instance to install the plugin into.
     * @returns A cleanup function to remove the plugin's handlers.
     */
    async install(e) {
        await super.install(e)
        const n = this._getModel(),
            o = () => {
                const t = e.getState().context,
                    s = this.config.getUserId ? 'currentUser.id' : this.config.contextKeyForId
                if (!s) return
                const r = s.split('.').reduce((i, a) => (i ? i[a] : void 0), t)
                if (typeof r == 'string') return r
                r !== void 0 &&
                    console.warn(
                        `[Prisma Plugin] Expected a string at context key '${s}', but found type '${typeof r}'.`
                    )
            },
            c = (t) => {
                if (this.config.flowAware) {
                    const s = e.generatePersistenceKey()
                    return `${t}::${s}`
                }
                return t
            }
        let d = null,
            l = null
        const m = () => {
                ;(d && (clearTimeout(d), (d = null)), l && (l(), (l = null)))
            },
            f = async (t, s, r) => {
                const i = c(r),
                    a = {
                        ...t,
                        currentStepId: s,
                    }
                try {
                    await n.upsert({
                        where: { [this._userIdField]: i },
                        create: {
                            [this._userIdField]: i,
                            [this._stateDataField]: a,
                        },
                        update: {
                            [this._stateDataField]: a,
                        },
                    })
                } catch (p) {
                    throw (this._handleError(p, 'persist'), p)
                }
            }
        ;(e.setDataLoadHandler(async () => {
            let t,
                s = null
            if ((this.config.getUserId ? ((s = await this.config.getUserId()), (t = s?.id)) : (t = o()), !t))
                return null
            const r = c(t)
            try {
                const a =
                    (
                        await n.findUnique({
                            where: { [this._userIdField]: r },
                            select: { [this._stateDataField]: !0 },
                        })
                    )?.[this._stateDataField] || {}
                return (this.config.getUserId && s && (a.currentUser = s), a)
            } catch (i) {
                return (this._handleError(i, 'load'), null)
            }
        }),
            e.setDataPersistHandler(async (t, s) => {
                const r = o()
                if (!r) return
                const i = this.config.debounceMs
                if (i && i > 0)
                    return (
                        m(),
                        new Promise((a) => {
                            ;((l = a),
                                (d = setTimeout(async () => {
                                    ;((d = null), (l = null))
                                    try {
                                        await f(t, s, r)
                                    } catch {}
                                    a()
                                }, i)))
                        })
                    )
                await f(t, s, r)
            }),
            e.setClearPersistedDataHandler(async () => {
                const t = o()
                if (!t) return
                const s = c(t)
                try {
                    await n.update({
                        where: { [this._userIdField]: s },
                        data: {
                            [this._stateDataField]: null,
                        },
                    })
                } catch (r) {
                    throw (this._handleError(r, 'clear'), r)
                }
            }))
        const u = []
        if (this.config.onSuccess) {
            const t = e.addEventListener('persistenceSuccess', (s) => {
                this.config.onSuccess(s)
            })
            u.push(t)
        }
        if (this.config.clearOnComplete) {
            const t = e.addEventListener('flowCompleted', async () => {
                const s = o()
                if (!s) return
                const r = c(s)
                try {
                    await n.update({
                        where: { [this._userIdField]: r },
                        data: {
                            [this._stateDataField]: null,
                        },
                    })
                } catch (i) {
                    this._handleError(i, 'clear')
                }
            })
            u.push(t)
        }
        return async () => {
            ;(m(),
                u.forEach((t) => t()),
                e.setDataLoadHandler(void 0),
                e.setDataPersistHandler(void 0),
                e.setClearPersistedDataHandler(void 0))
        }
    }
    _handleError(e, n) {
        if ((this.config.onError && this.config.onError(e, n), this.engine)) {
            const o = new Error(`[Prisma Plugin] Operation '${n}' failed: ${e.message}`)
            ;((o.cause = e), this.engine.reportError(o, `PrismaPlugin.${n}`))
        } else console.error(`[Prisma Plugin] Operation '${n}' failed:`, e)
    }
}
function I(h) {
    return new w(h)
}
export { w as PrismaPersistencePlugin, I as createPrismaPlugin }
