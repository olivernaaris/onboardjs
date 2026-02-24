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
 * Minimal interface for the Prisma model delegate used by this plugin.
 * This avoids requiring a generated PrismaClient with the exact `onboardingState` model
 * at the type level, while still providing type safety for the operations we perform.
 */
export interface OnboardingStateDelegate {
    findUnique(args: { where: { userId: string } }): Promise<{ stateData: any } | null>
    upsert(args: {
        where: { userId: string }
        create: { userId: string; stateData: any }
        update: { stateData: any }
    }): Promise<any>
    update(args: { where: { userId: string }; data: { stateData: any } }): Promise<any>
}

/**
 * Minimal interface for the Prisma client instance expected by this plugin.
 * The consumer's PrismaClient must have an `onboardingState` model with
 * `findUnique`, `upsert`, and `update` methods.
 */
export interface PrismaClientLike {
    onboardingState: OnboardingStateDelegate
}

// Define the configuration options for our plugin
export interface PrismaPersistencePluginConfig extends PluginConfig {
    /** The Prisma client instance provided by the user. Must have an `onboardingState` model. */
    prisma: PrismaClientLike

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
     * If provided, this function is called before the error is passed to the engine's global error handler.
     */
    onError?: (error: Error, operation: PrismaOperation) => void
}

export class PrismaPersistencePlugin<
    TContext extends OnboardingContext<PrismaPluginUser>,
> extends BasePlugin<TContext> {
    // Adhere to the OnboardingPlugin interface
    public readonly name = 'onboardjs-prisma-plugin'
    public readonly version = '1.0.0' // Should match package.json

    config: PrismaPersistencePluginConfig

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

        this.config = config
    }

    /**
     * Installs the Prisma persistence plugin into the OnboardingEngine.
     * @param engine The OnboardingEngine instance to install the plugin into.
     * @returns A cleanup function to remove the plugin's handlers.
     */
    async install(engine: OnboardingEngine<TContext>): Promise<() => Promise<void>> {
        await super.install(engine) // Call base install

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

        // --- Wire up the persistence handlers ---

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

            try {
                const record = await this.config.prisma.onboardingState.findUnique({
                    where: { userId },
                })

                const loadedState = (record?.stateData as LoadedData<TContext>) || ({} as LoadedData<TContext>)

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
            // This now reliably gets the ID from the hydrated context.
            const userId = getUserIdFromContext()
            if (!userId) return

            const stateToPersist = {
                ...context,
                currentStepId, // Include the current step ID in the persisted state
            }

            try {
                await this.config.prisma.onboardingState.upsert({
                    where: { userId },
                    create: {
                        userId,
                        stateData: stateToPersist,
                    },
                    update: {
                        stateData: stateToPersist,
                    },
                })
            } catch (error) {
                this._handleError(error as Error, 'persist')
            }
        })

        engine.setClearPersistedDataHandler(async () => {
            const userId = getUserIdFromContext()
            if (!userId) return

            try {
                await this.config.prisma.onboardingState.update({
                    where: { userId },
                    data: {
                        stateData: null,
                    },
                })
            } catch (error) {
                this._handleError(error as Error, 'clear')
            }
        })

        // Return a cleanup function (optional but good practice)
        return async () => {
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
