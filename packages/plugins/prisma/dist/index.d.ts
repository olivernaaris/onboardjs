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
 * Minimal interface for the Prisma model delegate used by this plugin.
 * This avoids requiring a generated PrismaClient with the exact `onboardingState` model
 * at the type level, while still providing type safety for the operations we perform.
 */
export interface OnboardingStateDelegate {
    findUnique(args: {
        where: {
            userId: string
        }
    }): Promise<{
        stateData: any
    } | null>
    upsert(args: {
        where: {
            userId: string
        }
        create: {
            userId: string
            stateData: any
        }
        update: {
            stateData: any
        }
    }): Promise<any>
    update(args: {
        where: {
            userId: string
        }
        data: {
            stateData: any
        }
    }): Promise<any>
}
/**
 * Minimal interface for the Prisma client instance expected by this plugin.
 * The consumer's PrismaClient must have an `onboardingState` model with
 * `findUnique`, `upsert`, and `update` methods.
 */
export interface PrismaClientLike {
    onboardingState: OnboardingStateDelegate
}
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
export declare class PrismaPersistencePlugin<
    TContext extends OnboardingContext<PrismaPluginUser>,
> extends BasePlugin<TContext> {
    readonly name = 'onboardjs-prisma-plugin'
    readonly version = '1.0.0'
    config: PrismaPersistencePluginConfig
    constructor(config: PrismaPersistencePluginConfig)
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
 * // Usage with OnboardingProvider
 * <OnboardingProvider steps={steps} plugins={[plugin]}>
 *     <App />
 * </OnboardingProvider>
 */
export declare function createPrismaPlugin<TContext extends OnboardingContext<PrismaPluginUser>>(
    config: PrismaPersistencePluginConfig
): PrismaPersistencePlugin<TContext>
export {}
