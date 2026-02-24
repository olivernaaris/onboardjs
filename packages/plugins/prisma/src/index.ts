import { BasePlugin, OnboardingContext, PluginConfig, LoadedData, OnboardingEngine } from '@onboardjs/core'

type PrismaOperation = 'load' | 'persist' | 'clear'

/**
 * Represents the user object returned by the `getUserId` callback.
 * Must include at least an `id` field.
 */
export interface PrismaPluginUser {
    id: string
    [key: string]: any
}

/**
 * Minimal interface for a Prisma model delegate used by this plugin.
 * This avoids requiring a generated PrismaClient at the type level,
 * while still providing type safety for the operations we perform.
 *
 * The actual field names are configurable via `userIdField` and `stateDataField`.
 */
export interface OnboardingStateDelegate {
    findUnique(args: {
        where: Record<string, string>
        select?: Record<string, boolean>
    }): Promise<Record<string, any> | null>
    upsert(args: {
        where: Record<string, string>
        create: Record<string, any>
        update: Record<string, any>
    }): Promise<any>
    update(args: { where: Record<string, string>; data: Record<string, any> }): Promise<any>
}

/**
 * Minimal interface for the Prisma client instance expected by this plugin.
 * The consumer's PrismaClient must have a model matching `modelName` (default: `onboardingState`)
 * with `findUnique`, `upsert`, and `update` methods.
 */
export interface PrismaClientLike {
    [modelName: string]: OnboardingStateDelegate
}

/**
 * Configuration options for the Prisma persistence plugin.
 */
export interface PrismaPersistencePluginConfig extends PluginConfig {
    /** The Prisma client instance. Must have a model matching `modelName`. */
    prisma: PrismaClientLike

    /**
     * The name of the Prisma model to use for persistence.
     * Must match the camelCase accessor on your PrismaClient (e.g., `prisma.onboardingState`).
     * @default 'onboardingState'
     */
    modelName?: string

    /**
     * The field name used for the user ID in your Prisma model.
     * Must be a unique field on the model.
     * @default 'userId'
     */
    userIdField?: string

    /**
     * The field name used for the JSON state data in your Prisma model.
     * Should be a `Json?` (nullable JSON) field.
     * @default 'stateData'
     */
    stateDataField?: string

    /**
     * Async function that resolves the current authenticated user.
     * Wire this to your auth system (Better Auth, NextAuth, Clerk, etc.).
     * When provided, the resolved user object is injected into `context.currentUser`.
     *
     * @example
     * // Better Auth
     * getUserId: async () => {
     *     const session = await authClient.getSession();
     *     return session?.data?.user ?? null;
     * }
     */
    getUserId?: () => Promise<PrismaPluginUser | null> | PrismaPluginUser | null

    /** The key in the OnboardingContext where the user id's value can be found (e.g., 'currentUser.id'). */
    contextKeyForId?: string

    /**
     * Optional callback to handle persistence errors.
     * Called before the error is passed to the engine's global error handler.
     */
    onError?: (error: Error, operation: PrismaOperation) => void

    /**
     * Optional callback invoked on every successful persistence operation.
     * Wired to the engine's `persistenceSuccess` event.
     */
    onSuccess?: (event: { context: any; persistenceTime: number }) => void

    /**
     * Debounce delay in milliseconds for persist operations.
     * When set to a value > 0, rapid context updates will be coalesced
     * into a single database write after the specified delay.
     *
     * Recommended: 300-500ms for form inputs, 0 for navigation-only persistence.
     * @default 0 (no debounce)
     */
    debounceMs?: number

    /**
     * When true, includes the engine's flow ID in the persistence key.
     * This allows multiple onboarding flows per user without state collisions.
     *
     * The userId value stored in the database will be namespaced as `userId::flowKey`.
     * Requires the engine to be configured with a `flowId` or `flowName`.
     * @default false
     */
    flowAware?: boolean

    /**
     * When true, automatically clears persisted data when the flow completes.
     * Useful for one-time onboarding flows that should not be resumed after completion.
     * @default false
     */
    clearOnComplete?: boolean
}

export class PrismaPersistencePlugin<
    TContext extends OnboardingContext<PrismaPluginUser>,
> extends BasePlugin<TContext> {
    // Adhere to the OnboardingPlugin interface
    public readonly name = 'onboardjs-prisma-plugin'
    public readonly version = '1.0.0'

    config: PrismaPersistencePluginConfig

    // Schema configuration with defaults
    private _modelName: string
    private _userIdField: string
    private _stateDataField: string

    constructor(config: PrismaPersistencePluginConfig) {
        super(config)

        // Validate required config
        if (!config.prisma) {
            throw new Error('[Prisma Plugin] Prisma client instance is required.')
        }

        // Validate that one identification method is provided
        if (!config.getUserId && !config.contextKeyForId) {
            throw new Error(
                '[Prisma Plugin] Either `getUserId` must be provided or `contextKeyForId` must be provided.'
            )
        }

        // Store schema configuration with defaults
        this._modelName = config.modelName ?? 'onboardingState'
        this._userIdField = config.userIdField ?? 'userId'
        this._stateDataField = config.stateDataField ?? 'stateData'

        // Validate the model exists on the prisma client
        if (!config.prisma[this._modelName]) {
            throw new Error(
                `[Prisma Plugin] Model '${this._modelName}' not found on the Prisma client. ` +
                    `Ensure your Prisma schema has a model accessible via prisma.${this._modelName}.`
            )
        }

        this.config = config
    }

    /**
     * Returns the Prisma model delegate for the configured model name.
     */
    private _getModel(): OnboardingStateDelegate {
        return this.config.prisma[this._modelName]
    }

    /**
     * Installs the Prisma persistence plugin into the OnboardingEngine.
     * @param engine The OnboardingEngine instance to install the plugin into.
     * @returns A cleanup function to remove the plugin's handlers.
     */
    async install(engine: OnboardingEngine<TContext>): Promise<() => Promise<void>> {
        await super.install(engine) // Call base install — sets this.engine, calls setupHooks()

        const model = this._getModel()

        // ── User ID resolution ──────────────────────────────────────────────

        const getUserIdFromContext = (): string | undefined => {
            const context = engine.getState().context
            const key = this.config.getUserId
                ? 'currentUser.id' // The key we use when we auto-inject the user
                : this.config.contextKeyForId

            if (!key) return undefined

            const result = key
                .split('.')
                .reduce((obj: any, keyPart: string) => (obj ? obj[keyPart] : undefined), context)

            // Final safety check: ensure the retrieved value is actually a string before returning.
            if (typeof result === 'string') {
                return result
            }

            if (result !== undefined) {
                console.warn(
                    `[Prisma Plugin] Expected a string at context key '${key}', but found type '${typeof result}'.`
                )
            }

            return undefined
        }

        /**
         * Resolves the persistence key for the current user.
         * When `flowAware` is enabled, namespaces the userId with the engine's flow key.
         */
        const getPersistenceUserId = (userId: string): string => {
            if (this.config.flowAware) {
                const flowKey = engine.generatePersistenceKey()
                return `${userId}::${flowKey}`
            }
            return userId
        }

        // ── Debounce infrastructure ─────────────────────────────────────────

        let debounceTimer: ReturnType<typeof setTimeout> | null = null
        let debounceResolve: (() => void) | null = null

        const clearDebounce = () => {
            if (debounceTimer) {
                clearTimeout(debounceTimer)
                debounceTimer = null
            }
            if (debounceResolve) {
                debounceResolve()
                debounceResolve = null
            }
        }

        // ── Persist logic (shared between immediate and debounced paths) ────

        const executePersist = async (
            context: TContext,
            currentStepId: string | number | null,
            userId: string
        ): Promise<void> => {
            const persistenceUserId = getPersistenceUserId(userId)
            const stateToPersist = {
                ...context,
                currentStepId,
            }

            try {
                await model.upsert({
                    where: { [this._userIdField]: persistenceUserId },
                    create: {
                        [this._userIdField]: persistenceUserId,
                        [this._stateDataField]: stateToPersist,
                    },
                    update: {
                        [this._stateDataField]: stateToPersist,
                    },
                })
            } catch (error) {
                this._handleError(error as Error, 'persist')
                throw error // Re-throw so PersistenceService emits persistenceFailure
            }
        }

        // ── Wire up the persistence handlers ────────────────────────────────

        engine.setDataLoadHandler(async (): Promise<LoadedData<TContext> | null> => {
            let userId: string | undefined
            let user: PrismaPluginUser | null = null

            // If using getUserId callback, fetch the user first.
            if (this.config.getUserId) {
                user = await this.config.getUserId()
                userId = user?.id
            } else {
                // Otherwise, get the ID from the initial context provided to the engine.
                userId = getUserIdFromContext()
            }

            if (!userId) return null

            const persistenceUserId = getPersistenceUserId(userId)

            try {
                const record = await model.findUnique({
                    where: { [this._userIdField]: persistenceUserId },
                    select: { [this._stateDataField]: true },
                })

                const loadedState =
                    (record?.[this._stateDataField] as LoadedData<TContext>) || ({} as LoadedData<TContext>)

                // Add the user to the loaded state if using getUserId callback.
                if (this.config.getUserId && user) {
                    loadedState.currentUser = user
                }

                return loadedState
            } catch (error) {
                this._handleError(error as Error, 'load')
                return null
            }
        })

        engine.setDataPersistHandler(async (context, currentStepId) => {
            const userId = getUserIdFromContext()
            if (!userId) return

            const debounceMs = this.config.debounceMs
            if (debounceMs && debounceMs > 0) {
                // Clear any pending debounce
                clearDebounce()

                return new Promise<void>((resolve) => {
                    debounceResolve = resolve
                    debounceTimer = setTimeout(async () => {
                        debounceTimer = null
                        debounceResolve = null
                        try {
                            await executePersist(context, currentStepId, userId)
                        } catch {
                            // Error already handled in executePersist via _handleError + rethrow.
                            // The PersistenceService will catch this from the outer promise.
                        }
                        resolve()
                    }, debounceMs)
                })
            }

            await executePersist(context, currentStepId, userId)
        })

        engine.setClearPersistedDataHandler(async () => {
            const userId = getUserIdFromContext()
            if (!userId) return

            const persistenceUserId = getPersistenceUserId(userId)

            try {
                await model.update({
                    where: { [this._userIdField]: persistenceUserId },
                    data: {
                        [this._stateDataField]: null,
                    },
                })
            } catch (error) {
                this._handleError(error as Error, 'clear')
                throw error // Re-throw so PersistenceService can propagate
            }
        })

        // ── Event listeners (lifecycle hooks) ───────────────────────────────

        const eventCleanups: (() => void)[] = []

        if (this.config.onSuccess) {
            const unsubscribe = engine.addEventListener('persistenceSuccess', (event) => {
                this.config.onSuccess!(event)
            })
            eventCleanups.push(unsubscribe)
        }

        if (this.config.clearOnComplete) {
            const unsubscribe = engine.addEventListener('flowCompleted', async () => {
                const userId = getUserIdFromContext()
                if (!userId) return

                const persistenceUserId = getPersistenceUserId(userId)

                try {
                    await model.update({
                        where: { [this._userIdField]: persistenceUserId },
                        data: {
                            [this._stateDataField]: null,
                        },
                    })
                } catch (error) {
                    this._handleError(error as Error, 'clear')
                    // Don't rethrow in event handler — it's fire-and-forget
                }
            })
            eventCleanups.push(unsubscribe)
        }

        // ── Cleanup function ────────────────────────────────────────────────

        return async () => {
            clearDebounce()
            eventCleanups.forEach((unsub) => unsub())
            engine.setDataLoadHandler(undefined)
            engine.setDataPersistHandler(undefined)
            engine.setClearPersistedDataHandler(undefined)
        }
    }

    private _handleError(error: Error, operation: PrismaOperation) {
        if (this.config.onError) {
            this.config.onError(error, operation)
        }

        if (this.engine) {
            const wrappedError = new Error(`[Prisma Plugin] Operation '${operation}' failed: ${error.message}`)
            ;(wrappedError as any).cause = error

            this.engine.reportError(wrappedError, `PrismaPlugin.${operation}`)
        } else {
            console.error(`[Prisma Plugin] Operation '${operation}' failed:`, error)
        }
    }
}

/**
 * A helper function to create an instance of the PrismaPersistencePlugin.
 * This is the recommended way to instantiate the plugin.
 *
 * @param config The configuration options for the plugin.
 * @returns An instance of PrismaPersistencePlugin.
 *
 * @example
 * // With Better Auth
 * const plugin = createPrismaPlugin({
 *     prisma,
 *     getUserId: async () => {
 *         const session = await authClient.getSession();
 *         return session?.data?.user ?? null;
 *     },
 * });
 *
 * @example
 * // With context key
 * const plugin = createPrismaPlugin({
 *     prisma,
 *     contextKeyForId: 'currentUser.id',
 * });
 *
 * @example
 * // With custom schema names
 * const plugin = createPrismaPlugin({
 *     prisma,
 *     modelName: 'onboardingProgress',
 *     userIdField: 'user_uuid',
 *     stateDataField: 'flow_data',
 *     contextKeyForId: 'currentUser.id',
 * });
 *
 * @example
 * // With debounce and flow awareness
 * const plugin = createPrismaPlugin({
 *     prisma,
 *     getUserId: async () => getUser(),
 *     debounceMs: 500,
 *     flowAware: true,
 *     clearOnComplete: true,
 *     onSuccess: ({ persistenceTime }) => console.log(`Saved in ${persistenceTime}ms`),
 * });
 *
 * @example
 * // Usage with OnboardingProvider
 * <OnboardingProvider steps={steps} plugins={[plugin]}>
 *     <App />
 * </OnboardingProvider>
 */
export function createPrismaPlugin<TContext extends OnboardingContext<PrismaPluginUser>>(
    config: PrismaPersistencePluginConfig
): PrismaPersistencePlugin<TContext> {
    return new PrismaPersistencePlugin<TContext>(config)
}
