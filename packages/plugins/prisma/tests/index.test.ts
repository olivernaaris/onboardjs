import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
    PrismaPersistencePlugin,
    PrismaClientLike,
    PrismaPluginUser,
    PrismaPersistencePluginConfig,
    createPrismaPlugin,
} from '../src/index'
import { OnboardingEngine, OnboardingContext } from '@onboardjs/core'

// ─── Mock Factories ─────────────────────────────────────────────────────────────

/**
 * Creates a mock Prisma client with configurable model name.
 * Defaults to `onboardingState` to match the plugin's default `modelName`.
 */
const createMockPrismaClient = (modelName: string = 'onboardingState') => {
    const mockFindUnique = vi.fn()
    const mockUpsert = vi.fn().mockResolvedValue({})
    const mockUpdate = vi.fn().mockResolvedValue({})

    return {
        [modelName]: {
            findUnique: mockFindUnique,
            upsert: mockUpsert,
            update: mockUpdate,
        },
        _spies: {
            findUnique: mockFindUnique,
            upsert: mockUpsert,
            update: mockUpdate,
        },
    }
}

/**
 * Creates a mock OnboardingEngine with all methods the plugin uses.
 */
const createMockEngine = (initialContext: OnboardingContext = { flowData: {} }) => {
    let context = initialContext
    const eventListeners: Record<string, ((...args: any[]) => any)[]> = {}

    return {
        setDataLoadHandler: vi.fn(),
        setDataPersistHandler: vi.fn(),
        setClearPersistedDataHandler: vi.fn(),
        reportError: vi.fn(),
        getState: vi.fn().mockImplementation(() => ({ context })),
        generatePersistenceKey: vi.fn().mockReturnValue('onboarding_test-flow_v1'),
        addEventListener: vi.fn().mockImplementation((event: string, handler: (...args: any[]) => any) => {
            if (!eventListeners[event]) eventListeners[event] = []
            eventListeners[event].push(handler)
            return vi.fn() // return mock unsubscribe
        }),
        // Test helpers
        _setContext(newContext: OnboardingContext) {
            context = newContext
        },
        _emitEvent(event: string, data: any) {
            eventListeners[event]?.forEach((handler) => handler(data))
        },
        _getEventListeners() {
            return eventListeners
        },
    }
}

type MockPrismaClient = ReturnType<typeof createMockPrismaClient>
type MockEngine = ReturnType<typeof createMockEngine>

// ─── Helper: Install and extract handlers ───────────────────────────────────────

async function installAndGetHandlers(plugin: PrismaPersistencePlugin<any>, engine: MockEngine) {
    const cleanup = await plugin.install(engine as unknown as OnboardingEngine)
    const loadHandler = vi.mocked(engine.setDataLoadHandler).mock.calls[0][0]
    const persistHandler = vi.mocked(engine.setDataPersistHandler).mock.calls[0][0]
    const clearHandler = vi.mocked(engine.setClearPersistedDataHandler).mock.calls[0][0]
    return { cleanup, loadHandler, persistHandler, clearHandler }
}

// ─── Tests ──────────────────────────────────────────────────────────────────────

describe('PrismaPersistencePlugin', () => {
    let mockPrismaClient: MockPrismaClient
    let mockEngine: MockEngine

    beforeEach(() => {
        mockPrismaClient = createMockPrismaClient()
        mockEngine = createMockEngine()
    })

    afterEach(() => {
        vi.restoreAllMocks()
    })

    // ════════════════════════════════════════════════════════════════════════
    // Constructor
    // ════════════════════════════════════════════════════════════════════════

    describe('Constructor', () => {
        it('should throw if no prisma client is provided', () => {
            expect(() => new PrismaPersistencePlugin({} as any)).toThrow(
                '[Prisma Plugin] Prisma client instance is required.'
            )
        })

        it('should throw if no identification method is provided', () => {
            expect(
                () =>
                    new PrismaPersistencePlugin({
                        prisma: mockPrismaClient as unknown as PrismaClientLike,
                    })
            ).toThrow('[Prisma Plugin] Either `getUserId` must be provided or `contextKeyForId` must be provided.')
        })

        it('should throw if the configured model does not exist on the prisma client', () => {
            expect(
                () =>
                    new PrismaPersistencePlugin({
                        prisma: mockPrismaClient as unknown as PrismaClientLike,
                        modelName: 'nonExistentModel',
                        contextKeyForId: 'user.id',
                    })
            ).toThrow("Model 'nonExistentModel' not found on the Prisma client")
        })

        it('should create successfully with getUserId', () => {
            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                getUserId: async () => ({ id: 'user-123' }),
            })
            expect(plugin.name).toBe('onboardjs-prisma-plugin')
        })

        it('should create successfully with contextKeyForId', () => {
            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                contextKeyForId: 'currentUser.id',
            })
            expect(plugin.name).toBe('onboardjs-prisma-plugin')
        })

        it('should apply default schema field names', () => {
            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                contextKeyForId: 'user.id',
            })
            // Defaults are validated via behavior tests below, but we can verify
            // the plugin was created without error (default modelName 'onboardingState' exists)
            expect(plugin).toBeInstanceOf(PrismaPersistencePlugin)
        })

        it('should accept custom schema field names', () => {
            const customClient = createMockPrismaClient('onboardingProgress')
            const plugin = new PrismaPersistencePlugin({
                prisma: customClient as unknown as PrismaClientLike,
                modelName: 'onboardingProgress',
                userIdField: 'user_uuid',
                stateDataField: 'flow_data',
                contextKeyForId: 'user.id',
            })
            expect(plugin).toBeInstanceOf(PrismaPersistencePlugin)
        })
    })

    // ════════════════════════════════════════════════════════════════════════
    // Installation and Handlers
    // ════════════════════════════════════════════════════════════════════════

    describe('Installation and Handlers', () => {
        it('should set all persistence handlers on the engine', async () => {
            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                contextKeyForId: 'user.id',
            })
            await plugin.install(mockEngine as unknown as OnboardingEngine)

            expect(mockEngine.setDataLoadHandler).toHaveBeenCalledWith(expect.any(Function))
            expect(mockEngine.setDataPersistHandler).toHaveBeenCalledWith(expect.any(Function))
            expect(mockEngine.setClearPersistedDataHandler).toHaveBeenCalledWith(expect.any(Function))
        })

        it('should return a cleanup function that removes all handlers', async () => {
            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                contextKeyForId: 'user.id',
            })
            const cleanup = await plugin.install(mockEngine as unknown as OnboardingEngine)

            await cleanup()

            expect(mockEngine.setDataLoadHandler).toHaveBeenCalledWith(undefined)
            expect(mockEngine.setDataPersistHandler).toHaveBeenCalledWith(undefined)
            expect(mockEngine.setClearPersistedDataHandler).toHaveBeenCalledWith(undefined)
        })
    })

    // ════════════════════════════════════════════════════════════════════════
    // Data Loading
    // ════════════════════════════════════════════════════════════════════════

    describe('Data Loading (`setDataLoadHandler`)', () => {
        const mockUser: PrismaPluginUser = { id: 'user-abc-123', email: 'test@example.com' }
        const mockState = {
            flowData: { key: 'value' },
            currentStepId: 'step2',
        }

        it('mode `getUserId`: should load data for an authenticated user', async () => {
            mockPrismaClient._spies.findUnique.mockResolvedValue({
                stateData: mockState,
            })

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                getUserId: async () => mockUser,
            })
            const { loadHandler } = await installAndGetHandlers(plugin, mockEngine)
            const result = await loadHandler()

            expect(mockPrismaClient._spies.findUnique).toHaveBeenCalledWith({
                where: { userId: mockUser.id },
                select: { stateData: true },
            })
            expect(result).toEqual({ ...mockState, currentUser: mockUser })
        })

        it('mode `getUserId`: should return null if no user is authenticated', async () => {
            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                getUserId: async () => null,
            })
            const { loadHandler } = await installAndGetHandlers(plugin, mockEngine)
            const result = await loadHandler()

            expect(mockPrismaClient._spies.findUnique).not.toHaveBeenCalled()
            expect(result).toBeNull()
        })

        it('mode `contextKeyForId`: should load data using a nested context key', async () => {
            mockEngine._setContext({
                flowData: {},
                currentUser: { id: 'user-xyz-789' },
            })
            mockPrismaClient._spies.findUnique.mockResolvedValue({
                stateData: mockState,
            })

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                contextKeyForId: 'currentUser.id',
            })
            const { loadHandler } = await installAndGetHandlers(plugin, mockEngine)
            const result = await loadHandler()

            expect(mockPrismaClient._spies.findUnique).toHaveBeenCalledWith({
                where: { userId: 'user-xyz-789' },
                select: { stateData: true },
            })
            expect(result).toEqual(mockState)
        })

        it('mode `contextKeyForId`: should return null if context key is invalid', async () => {
            mockEngine._setContext({ flowData: {}, user: {} })
            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                contextKeyForId: 'user.nonexistent.id',
            })
            const { loadHandler } = await installAndGetHandlers(plugin, mockEngine)
            const result = await loadHandler()

            expect(mockPrismaClient._spies.findUnique).not.toHaveBeenCalled()
            expect(result).toBeNull()
        })

        it('should return an empty object with currentUser if no state is found in DB', async () => {
            mockPrismaClient._spies.findUnique.mockResolvedValue(null)

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                getUserId: async () => mockUser,
            })
            const { loadHandler } = await installAndGetHandlers(plugin, mockEngine)
            const result = await loadHandler()

            expect(result).toEqual({ currentUser: mockUser })
        })

        it('should return an empty object without currentUser if no state found in contextKeyForId mode', async () => {
            mockEngine._setContext({
                flowData: {},
                currentUser: { id: 'user-xyz-789' },
            })
            mockPrismaClient._spies.findUnique.mockResolvedValue(null)

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                contextKeyForId: 'currentUser.id',
            })
            const { loadHandler } = await installAndGetHandlers(plugin, mockEngine)
            const result = await loadHandler()

            expect(result).toEqual({})
        })

        it('should use select projection to fetch only the state data field', async () => {
            mockPrismaClient._spies.findUnique.mockResolvedValue({ stateData: mockState })

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                getUserId: async () => mockUser,
            })
            const { loadHandler } = await installAndGetHandlers(plugin, mockEngine)
            await loadHandler()

            const callArgs = mockPrismaClient._spies.findUnique.mock.calls[0][0]
            expect(callArgs.select).toEqual({ stateData: true })
        })
    })

    // ════════════════════════════════════════════════════════════════════════
    // Data Persisting
    // ════════════════════════════════════════════════════════════════════════

    describe('Data Persisting (`setDataPersistHandler`)', () => {
        it('should upsert the correct state structure to Prisma', async () => {
            const contextToSave: OnboardingContext = {
                flowData: { name: 'Soma' },
                currentUser: { id: 'user-abc-123' },
            }
            const currentStepId = 'step3'

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                getUserId: async () => ({ id: 'user-abc-123' }),
            })
            const { persistHandler } = await installAndGetHandlers(plugin, mockEngine)

            mockEngine._setContext(contextToSave)
            await persistHandler(contextToSave, currentStepId)

            expect(mockPrismaClient._spies.upsert).toHaveBeenCalledWith({
                where: { userId: 'user-abc-123' },
                create: {
                    userId: 'user-abc-123',
                    stateData: {
                        currentStepId,
                        currentUser: { id: 'user-abc-123' },
                        flowData: { name: 'Soma' },
                    },
                },
                update: {
                    stateData: {
                        currentStepId,
                        currentUser: { id: 'user-abc-123' },
                        flowData: { name: 'Soma' },
                    },
                },
            })
        })

        it('should not attempt to persist if no user ID can be found', async () => {
            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                contextKeyForId: 'user.id', // Context is empty, so this will fail
            })
            const { persistHandler } = await installAndGetHandlers(plugin, mockEngine)
            await persistHandler({ flowData: {} }, 'step1')

            expect(mockPrismaClient._spies.upsert).not.toHaveBeenCalled()
        })
    })

    // ════════════════════════════════════════════════════════════════════════
    // Data Clearing
    // ════════════════════════════════════════════════════════════════════════

    describe('Data Clearing (`setClearPersistedDataHandler`)', () => {
        it('should clear the state data column in Prisma', async () => {
            mockEngine._setContext({
                flowData: {},
                user: { id: 'user-to-delete' },
            })

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                contextKeyForId: 'user.id',
            })
            const { clearHandler } = await installAndGetHandlers(plugin, mockEngine)
            await clearHandler()

            expect(mockPrismaClient._spies.update).toHaveBeenCalledWith({
                where: { userId: 'user-to-delete' },
                data: { stateData: null },
            })
        })

        it('should not attempt to update if no user ID can be found', async () => {
            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                contextKeyForId: 'user.id',
            })
            const { clearHandler } = await installAndGetHandlers(plugin, mockEngine)
            await clearHandler()

            expect(mockPrismaClient._spies.update).not.toHaveBeenCalled()
        })
    })

    // ════════════════════════════════════════════════════════════════════════
    // Error Handling (with propagation fix)
    // ════════════════════════════════════════════════════════════════════════

    describe('Error Handling', () => {
        const dbError = new Error('Connection refused')

        it('should call onError and engine.reportError on load failure', async () => {
            const onError = vi.fn()
            mockPrismaClient._spies.findUnique.mockRejectedValue(dbError)

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                getUserId: async () => ({ id: 'user-123' }),
                onError,
            })
            const { loadHandler } = await installAndGetHandlers(plugin, mockEngine)
            const result = await loadHandler()

            // Load errors return null (don't throw) — graceful degradation
            expect(result).toBeNull()
            expect(onError).toHaveBeenCalledWith(dbError, 'load')
            expect(mockEngine.reportError).toHaveBeenCalled()
            const [errorArg, operationArg] = mockEngine.reportError.mock.calls[0]
            expect(errorArg).toBeInstanceOf(Error)
            expect(errorArg.message).toContain("Operation 'load' failed")
            expect(operationArg).toBe('PrismaPlugin.load')
        })

        it('should call onError, engine.reportError, and re-throw on persist failure', async () => {
            const onError = vi.fn()
            mockPrismaClient._spies.upsert.mockRejectedValue(dbError)

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                getUserId: async () => ({ id: 'user-123' }),
                onError,
            })
            const { persistHandler } = await installAndGetHandlers(plugin, mockEngine)

            mockEngine._setContext({
                flowData: {},
                currentUser: { id: 'user-123' },
            })

            // Persist errors should now re-throw for PersistenceService to catch
            await expect(persistHandler({ flowData: {} }, 'step1')).rejects.toThrow('Connection refused')

            expect(onError).toHaveBeenCalledWith(dbError, 'persist')
            expect(mockEngine.reportError).toHaveBeenCalled()
            const [errorArg, operationArg] = mockEngine.reportError.mock.calls[0]
            expect(errorArg.message).toContain("Operation 'persist' failed")
            expect(operationArg).toBe('PrismaPlugin.persist')
        })

        it('should call onError, engine.reportError, and re-throw on clear failure', async () => {
            const onError = vi.fn()
            mockPrismaClient._spies.update.mockRejectedValue(dbError)

            mockEngine._setContext({
                flowData: {},
                user: { id: 'user-123' },
            })

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                contextKeyForId: 'user.id',
                onError,
            })
            const { clearHandler } = await installAndGetHandlers(plugin, mockEngine)

            // Clear errors should now re-throw for PersistenceService to catch
            await expect(clearHandler()).rejects.toThrow('Connection refused')

            expect(onError).toHaveBeenCalledWith(dbError, 'clear')
            expect(mockEngine.reportError).toHaveBeenCalled()
            const [errorArg, operationArg] = mockEngine.reportError.mock.calls[0]
            expect(errorArg.message).toContain("Operation 'clear' failed")
            expect(operationArg).toBe('PrismaPlugin.clear')
        })

        it('should fallback to console.error if engine is not available', async () => {
            const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                contextKeyForId: 'user.id',
            })

            // Access the private _handleError method before install (engine is not set)
            ;(plugin as any)._handleError(new Error('test error'), 'load')

            expect(errorSpy).toHaveBeenCalledWith("[Prisma Plugin] Operation 'load' failed:", expect.any(Error))
            errorSpy.mockRestore()
        })
    })

    // ════════════════════════════════════════════════════════════════════════
    // Context Key Type Warning
    // ════════════════════════════════════════════════════════════════════════

    describe('Context Key Type Warning', () => {
        it('should warn if context key resolves to a non-string value', async () => {
            const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
            mockEngine._setContext({
                flowData: {},
                user: { id: 12345 }, // number, not string
            })

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                contextKeyForId: 'user.id',
            })
            const { loadHandler } = await installAndGetHandlers(plugin, mockEngine)
            const result = await loadHandler()

            expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("Expected a string at context key 'user.id'"))
            expect(result).toBeNull()
            warnSpy.mockRestore()
        })
    })

    // ════════════════════════════════════════════════════════════════════════
    // Schema Flexibility (custom model/field names)
    // ════════════════════════════════════════════════════════════════════════

    describe('Schema Flexibility', () => {
        const customModelName = 'onboardingProgress'
        const customUserIdField = 'user_uuid'
        const customStateDataField = 'flow_data'

        let customClient: MockPrismaClient

        beforeEach(() => {
            customClient = createMockPrismaClient(customModelName)
        })

        it('should load data using custom model and field names', async () => {
            const mockState = { flowData: { theme: 'dark' }, currentStepId: 'step1' }
            customClient._spies.findUnique.mockResolvedValue({ [customStateDataField]: mockState })

            const plugin = new PrismaPersistencePlugin({
                prisma: customClient as unknown as PrismaClientLike,
                modelName: customModelName,
                userIdField: customUserIdField,
                stateDataField: customStateDataField,
                getUserId: async () => ({ id: 'user-custom' }),
            })
            const { loadHandler } = await installAndGetHandlers(plugin, mockEngine)
            const result = await loadHandler()

            expect(customClient._spies.findUnique).toHaveBeenCalledWith({
                where: { [customUserIdField]: 'user-custom' },
                select: { [customStateDataField]: true },
            })
            expect(result).toEqual({ ...mockState, currentUser: { id: 'user-custom' } })
        })

        it('should persist data using custom model and field names', async () => {
            const contextToSave: OnboardingContext = {
                flowData: { name: 'Test' },
                currentUser: { id: 'user-custom' },
            }
            mockEngine._setContext(contextToSave)

            const plugin = new PrismaPersistencePlugin({
                prisma: customClient as unknown as PrismaClientLike,
                modelName: customModelName,
                userIdField: customUserIdField,
                stateDataField: customStateDataField,
                getUserId: async () => ({ id: 'user-custom' }),
            })
            const { persistHandler } = await installAndGetHandlers(plugin, mockEngine)
            await persistHandler(contextToSave, 'step2')

            expect(customClient._spies.upsert).toHaveBeenCalledWith({
                where: { [customUserIdField]: 'user-custom' },
                create: {
                    [customUserIdField]: 'user-custom',
                    [customStateDataField]: { ...contextToSave, currentStepId: 'step2' },
                },
                update: {
                    [customStateDataField]: { ...contextToSave, currentStepId: 'step2' },
                },
            })
        })

        it('should clear data using custom model and field names', async () => {
            mockEngine._setContext({
                flowData: {},
                currentUser: { id: 'user-custom' },
            })

            const plugin = new PrismaPersistencePlugin({
                prisma: customClient as unknown as PrismaClientLike,
                modelName: customModelName,
                userIdField: customUserIdField,
                stateDataField: customStateDataField,
                contextKeyForId: 'currentUser.id',
            })
            const { clearHandler } = await installAndGetHandlers(plugin, mockEngine)
            await clearHandler()

            expect(customClient._spies.update).toHaveBeenCalledWith({
                where: { [customUserIdField]: 'user-custom' },
                data: { [customStateDataField]: null },
            })
        })
    })

    // ════════════════════════════════════════════════════════════════════════
    // Selective Column Projection
    // ════════════════════════════════════════════════════════════════════════

    describe('Selective Column Projection', () => {
        it('should use select with default stateData field', async () => {
            mockPrismaClient._spies.findUnique.mockResolvedValue({ stateData: {} })

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                getUserId: async () => ({ id: 'user-123' }),
            })
            const { loadHandler } = await installAndGetHandlers(plugin, mockEngine)
            await loadHandler()

            expect(mockPrismaClient._spies.findUnique).toHaveBeenCalledWith(
                expect.objectContaining({
                    select: { stateData: true },
                })
            )
        })

        it('should use select with custom stateData field name', async () => {
            const customClient = createMockPrismaClient('onboardingState')
            customClient._spies.findUnique.mockResolvedValue({ flow_data: {} })

            const plugin = new PrismaPersistencePlugin({
                prisma: customClient as unknown as PrismaClientLike,
                stateDataField: 'flow_data',
                getUserId: async () => ({ id: 'user-123' }),
            })
            const { loadHandler } = await installAndGetHandlers(plugin, mockEngine)
            await loadHandler()

            expect(customClient._spies.findUnique).toHaveBeenCalledWith(
                expect.objectContaining({
                    select: { flow_data: true },
                })
            )
        })
    })

    // ════════════════════════════════════════════════════════════════════════
    // Debounce Support
    // ════════════════════════════════════════════════════════════════════════

    describe('Debounce Support', () => {
        beforeEach(() => {
            vi.useFakeTimers()
        })

        afterEach(() => {
            vi.useRealTimers()
        })

        it('should execute persist immediately when debounceMs is 0 (default)', async () => {
            mockEngine._setContext({
                flowData: {},
                currentUser: { id: 'user-123' },
            })

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                getUserId: async () => ({ id: 'user-123' }),
                // No debounceMs — defaults to 0
            })
            const { persistHandler } = await installAndGetHandlers(plugin, mockEngine)
            await persistHandler({ flowData: {} }, 'step1')

            expect(mockPrismaClient._spies.upsert).toHaveBeenCalledTimes(1)
        })

        it('should debounce persist calls when debounceMs is set', async () => {
            mockEngine._setContext({
                flowData: {},
                currentUser: { id: 'user-123' },
            })

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                getUserId: async () => ({ id: 'user-123' }),
                debounceMs: 200,
            })
            const { persistHandler } = await installAndGetHandlers(plugin, mockEngine)

            // Fire multiple rapid calls
            const p1 = persistHandler({ flowData: { v: 1 } }, 'step1')
            const p2 = persistHandler({ flowData: { v: 2 } }, 'step1')
            const p3 = persistHandler({ flowData: { v: 3 } }, 'step1')

            // Nothing should have been called yet
            expect(mockPrismaClient._spies.upsert).not.toHaveBeenCalled()

            // Advance past the debounce window
            await vi.advanceTimersByTimeAsync(250)

            // Wait for all promises to settle
            await Promise.all([p1, p2, p3])

            // Only the last call's data should be persisted
            expect(mockPrismaClient._spies.upsert).toHaveBeenCalledTimes(1)
            const callArgs = mockPrismaClient._spies.upsert.mock.calls[0][0]
            expect(callArgs.create.stateData.flowData).toEqual({ v: 3 })
        })

        it('should execute a single debounced persist after the timeout', async () => {
            mockEngine._setContext({
                flowData: {},
                currentUser: { id: 'user-123' },
            })

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                getUserId: async () => ({ id: 'user-123' }),
                debounceMs: 100,
            })
            const { persistHandler } = await installAndGetHandlers(plugin, mockEngine)

            const promise = persistHandler({ flowData: { single: true } }, 'step1')

            // Not yet called
            expect(mockPrismaClient._spies.upsert).not.toHaveBeenCalled()

            // Advance past debounce
            await vi.advanceTimersByTimeAsync(150)
            await promise

            expect(mockPrismaClient._spies.upsert).toHaveBeenCalledTimes(1)
        })

        it('should clear pending debounce timer on cleanup', async () => {
            mockEngine._setContext({
                flowData: {},
                currentUser: { id: 'user-123' },
            })

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                getUserId: async () => ({ id: 'user-123' }),
                debounceMs: 500,
            })
            const { persistHandler, cleanup } = await installAndGetHandlers(plugin, mockEngine)

            // Fire a persist that will be debounced
            const promise = persistHandler({ flowData: {} }, 'step1')

            // Clean up before debounce fires
            await cleanup()

            // Advance timers — the debounced persist should NOT fire
            await vi.advanceTimersByTimeAsync(600)
            await promise

            expect(mockPrismaClient._spies.upsert).not.toHaveBeenCalled()
        })

        it('should handle errors gracefully in debounced persist (catch block)', async () => {
            mockEngine._setContext({
                flowData: {},
                currentUser: { id: 'user-123' },
            })
            mockPrismaClient._spies.upsert.mockRejectedValue(new Error('Debounced DB error'))

            const onError = vi.fn()
            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                getUserId: async () => ({ id: 'user-123' }),
                debounceMs: 100,
                onError,
            })
            const { persistHandler } = await installAndGetHandlers(plugin, mockEngine)

            // Fire persist — will be debounced
            const promise = persistHandler({ flowData: {} }, 'step1')

            // Advance past debounce
            await vi.advanceTimersByTimeAsync(150)

            // The debounced path catches the error internally (doesn't reject the outer promise)
            await promise

            // But _handleError should still have been called
            expect(onError).toHaveBeenCalledWith(expect.any(Error), 'persist')
        })
    })

    // ════════════════════════════════════════════════════════════════════════
    // Multi-Flow Awareness
    // ════════════════════════════════════════════════════════════════════════

    describe('Multi-Flow Awareness', () => {
        const mockUser: PrismaPluginUser = { id: 'user-123' }

        it('should use plain userId when flowAware is false (default)', async () => {
            mockPrismaClient._spies.findUnique.mockResolvedValue({ stateData: {} })

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                getUserId: async () => mockUser,
            })
            const { loadHandler } = await installAndGetHandlers(plugin, mockEngine)
            await loadHandler()

            expect(mockPrismaClient._spies.findUnique).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { userId: 'user-123' },
                })
            )
            expect(mockEngine.generatePersistenceKey).not.toHaveBeenCalled()
        })

        it('should namespace userId with flow key when flowAware is true (load)', async () => {
            mockPrismaClient._spies.findUnique.mockResolvedValue({ stateData: {} })

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                getUserId: async () => mockUser,
                flowAware: true,
            })
            const { loadHandler } = await installAndGetHandlers(plugin, mockEngine)
            await loadHandler()

            expect(mockEngine.generatePersistenceKey).toHaveBeenCalled()
            expect(mockPrismaClient._spies.findUnique).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { userId: 'user-123::onboarding_test-flow_v1' },
                })
            )
        })

        it('should namespace userId with flow key when flowAware is true (persist)', async () => {
            mockEngine._setContext({
                flowData: {},
                currentUser: { id: 'user-123' },
            })

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                getUserId: async () => mockUser,
                flowAware: true,
            })
            const { persistHandler } = await installAndGetHandlers(plugin, mockEngine)
            await persistHandler({ flowData: {} }, 'step1')

            const callArgs = mockPrismaClient._spies.upsert.mock.calls[0][0]
            expect(callArgs.where).toEqual({ userId: 'user-123::onboarding_test-flow_v1' })
            expect(callArgs.create.userId).toBe('user-123::onboarding_test-flow_v1')
        })

        it('should namespace userId with flow key when flowAware is true (clear)', async () => {
            mockEngine._setContext({
                flowData: {},
                currentUser: { id: 'user-123' },
            })

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                contextKeyForId: 'currentUser.id',
                flowAware: true,
            })
            const { clearHandler } = await installAndGetHandlers(plugin, mockEngine)
            await clearHandler()

            expect(mockPrismaClient._spies.update).toHaveBeenCalledWith({
                where: { userId: 'user-123::onboarding_test-flow_v1' },
                data: { stateData: null },
            })
        })
    })

    // ════════════════════════════════════════════════════════════════════════
    // Lifecycle Hooks (onSuccess, clearOnComplete)
    // ════════════════════════════════════════════════════════════════════════

    describe('Lifecycle Hooks', () => {
        describe('onSuccess callback', () => {
            it('should register a persistenceSuccess event listener when onSuccess is provided', async () => {
                const onSuccess = vi.fn()

                const plugin = new PrismaPersistencePlugin({
                    prisma: mockPrismaClient as unknown as PrismaClientLike,
                    contextKeyForId: 'user.id',
                    onSuccess,
                })
                await plugin.install(mockEngine as unknown as OnboardingEngine)

                expect(mockEngine.addEventListener).toHaveBeenCalledWith('persistenceSuccess', expect.any(Function))
            })

            it('should invoke onSuccess when persistenceSuccess event fires', async () => {
                const onSuccess = vi.fn()

                const plugin = new PrismaPersistencePlugin({
                    prisma: mockPrismaClient as unknown as PrismaClientLike,
                    contextKeyForId: 'user.id',
                    onSuccess,
                })
                await plugin.install(mockEngine as unknown as OnboardingEngine)

                const eventData = { context: { flowData: {} }, persistenceTime: 42 }
                mockEngine._emitEvent('persistenceSuccess', eventData)

                expect(onSuccess).toHaveBeenCalledWith(eventData)
            })

            it('should not register a listener when onSuccess is not provided', async () => {
                const plugin = new PrismaPersistencePlugin({
                    prisma: mockPrismaClient as unknown as PrismaClientLike,
                    contextKeyForId: 'user.id',
                })
                await plugin.install(mockEngine as unknown as OnboardingEngine)

                const persistenceSuccessCalls = mockEngine.addEventListener.mock.calls.filter(
                    (call: any[]) => call[0] === 'persistenceSuccess'
                )
                expect(persistenceSuccessCalls).toHaveLength(0)
            })
        })

        describe('clearOnComplete', () => {
            it('should register a flowCompleted event listener when clearOnComplete is true', async () => {
                const plugin = new PrismaPersistencePlugin({
                    prisma: mockPrismaClient as unknown as PrismaClientLike,
                    contextKeyForId: 'user.id',
                    clearOnComplete: true,
                })
                await plugin.install(mockEngine as unknown as OnboardingEngine)

                expect(mockEngine.addEventListener).toHaveBeenCalledWith('flowCompleted', expect.any(Function))
            })

            it('should clear data when flow completes', async () => {
                mockEngine._setContext({
                    flowData: {},
                    currentUser: { id: 'user-123' },
                })

                const plugin = new PrismaPersistencePlugin({
                    prisma: mockPrismaClient as unknown as PrismaClientLike,
                    contextKeyForId: 'currentUser.id',
                    clearOnComplete: true,
                })
                await plugin.install(mockEngine as unknown as OnboardingEngine)

                // Simulate flow completed event
                await mockEngine._emitEvent('flowCompleted', { context: { flowData: {} } })

                expect(mockPrismaClient._spies.update).toHaveBeenCalledWith({
                    where: { userId: 'user-123' },
                    data: { stateData: null },
                })
            })

            it('should handle errors gracefully during clearOnComplete', async () => {
                mockEngine._setContext({
                    flowData: {},
                    currentUser: { id: 'user-123' },
                })
                mockPrismaClient._spies.update.mockRejectedValue(new Error('DB down'))

                const onError = vi.fn()
                const plugin = new PrismaPersistencePlugin({
                    prisma: mockPrismaClient as unknown as PrismaClientLike,
                    contextKeyForId: 'currentUser.id',
                    clearOnComplete: true,
                    onError,
                })
                await plugin.install(mockEngine as unknown as OnboardingEngine)

                // Should not throw — event handlers are fire-and-forget
                await mockEngine._emitEvent('flowCompleted', { context: { flowData: {} } })

                expect(onError).toHaveBeenCalledWith(expect.any(Error), 'clear')
            })

            it('should not register a listener when clearOnComplete is false', async () => {
                const plugin = new PrismaPersistencePlugin({
                    prisma: mockPrismaClient as unknown as PrismaClientLike,
                    contextKeyForId: 'user.id',
                    clearOnComplete: false,
                })
                await plugin.install(mockEngine as unknown as OnboardingEngine)

                const flowCompletedCalls = mockEngine.addEventListener.mock.calls.filter(
                    (call: any[]) => call[0] === 'flowCompleted'
                )
                expect(flowCompletedCalls).toHaveLength(0)
            })
        })

        describe('cleanup', () => {
            it('should unsubscribe event listeners on cleanup', async () => {
                const mockUnsubscribe = vi.fn()
                mockEngine.addEventListener.mockReturnValue(mockUnsubscribe)

                const plugin = new PrismaPersistencePlugin({
                    prisma: mockPrismaClient as unknown as PrismaClientLike,
                    contextKeyForId: 'user.id',
                    onSuccess: vi.fn(),
                    clearOnComplete: true,
                })
                const cleanup = await plugin.install(mockEngine as unknown as OnboardingEngine)

                await cleanup()

                // Two event listeners were registered (persistenceSuccess + flowCompleted)
                // Each should have had its unsubscribe called
                expect(mockUnsubscribe).toHaveBeenCalledTimes(2)
            })
        })
    })

    // ════════════════════════════════════════════════════════════════════════
    // Factory Function
    // ════════════════════════════════════════════════════════════════════════

    describe('Factory Function', () => {
        it('should create a PrismaPersistencePlugin instance via createPrismaPlugin', () => {
            const plugin = createPrismaPlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                contextKeyForId: 'currentUser.id',
            })
            expect(plugin).toBeInstanceOf(PrismaPersistencePlugin)
            expect(plugin.name).toBe('onboardjs-prisma-plugin')
        })

        it('should pass all config options through to the plugin', () => {
            const config: PrismaPersistencePluginConfig = {
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                contextKeyForId: 'currentUser.id',
                modelName: 'onboardingState',
                userIdField: 'userId',
                stateDataField: 'stateData',
                debounceMs: 300,
                flowAware: true,
                clearOnComplete: true,
            }
            const plugin = createPrismaPlugin(config)
            expect(plugin).toBeInstanceOf(PrismaPersistencePlugin)
            expect(plugin.config).toEqual(config)
        })
    })
})
