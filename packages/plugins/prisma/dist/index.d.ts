import { BasePlugin, OnboardingContext, PluginConfig, OnboardingEngine } from '@onboardjs/core'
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
export declare class PrismaPersistencePlugin<
    TContext extends OnboardingContext<PrismaPluginUser>,
> extends BasePlugin<TContext> {
    readonly name = 'onboardjs-prisma-plugin'
    readonly version = '1.0.0'
    config: PrismaPersistencePluginConfig
    private _modelName
    private _userIdField
    private _stateDataField
    constructor(config: PrismaPersistencePluginConfig)
    /**
     * Returns the Prisma model delegate for the configured model name.
     */
    private _getModel
    /**
     * Installs the Prisma persistence plugin into the OnboardingEngine.
     * @param engine The OnboardingEngine instance to install the plugin into.
     * @returns A cleanup function to remove the plugin's handlers.
     */
    install(engine: OnboardingEngine<TContext>): Promise<() => Promise<void>>
    private _handleError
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
export declare function createPrismaPlugin<TContext extends OnboardingContext<PrismaPluginUser>>(
    config: PrismaPersistencePluginConfig
): PrismaPersistencePlugin<TContext>
export {}
