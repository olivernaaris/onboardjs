import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { PrismaPersistencePlugin, PrismaClientLike, PrismaPluginUser, createPrismaPlugin } from '../src/index'
import { OnboardingEngine, OnboardingContext } from '@onboardjs/core'

// --- Mocks ---

// A factory to create a mocked Prisma client with an onboardingState model
const createMockPrismaClient = () => {
    const mockFindUnique = vi.fn()
    const mockUpsert = vi.fn().mockResolvedValue({})
    const mockUpdate = vi.fn().mockResolvedValue({})

    return {
        onboardingState: {
            findUnique: mockFindUnique,
            upsert: mockUpsert,
            update: mockUpdate,
        },
        // Add spies for easy access in tests
        _spies: {
            findUnique: mockFindUnique,
            upsert: mockUpsert,
            update: mockUpdate,
        },
    }
}

// A factory to create a mock OnboardingEngine
const createMockEngine = (initialContext: OnboardingContext = { flowData: {} }) => {
    let context = initialContext
    return {
        setDataLoadHandler: vi.fn(),
        setDataPersistHandler: vi.fn(),
        setClearPersistedDataHandler: vi.fn(),
        reportError: vi.fn(),
        // Use mockImplementation to dynamically return the current context
        getState: vi.fn().mockImplementation(() => ({ context })),
        // This helper will now work as expected
        _setContext(newContext: OnboardingContext) {
            context = newContext
        },
    }
}

type MockPrismaClient = ReturnType<typeof createMockPrismaClient>
type MockEngine = ReturnType<typeof createMockEngine>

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

    describe('Constructor', () => {
        it('should throw an error if no prisma client is provided', () => {
            expect(() => new PrismaPersistencePlugin({} as any)).toThrow(
                '[Prisma Plugin] Prisma client instance is required.'
            )
        })

        it('should throw an error if no identification method is provided', () => {
            expect(
                () =>
                    new PrismaPersistencePlugin({
                        prisma: mockPrismaClient as unknown as PrismaClientLike,
                    })
            ).toThrow('[Prisma Plugin] Either `getUserId` must be provided or `contextKeyForId` must be provided.')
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
    })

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
            await plugin.install(mockEngine as unknown as OnboardingEngine)

            const loadHandler = vi.mocked(mockEngine.setDataLoadHandler).mock.calls[0][0]
            const result = await loadHandler()

            expect(mockPrismaClient._spies.findUnique).toHaveBeenCalledWith({
                where: { userId: mockUser.id },
            })
            expect(result).toEqual({ ...mockState, currentUser: mockUser })
        })

        it('mode `getUserId`: should return null if no user is authenticated', async () => {
            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                getUserId: async () => null,
            })
            await plugin.install(mockEngine as unknown as OnboardingEngine)

            const loadHandler = vi.mocked(mockEngine.setDataLoadHandler).mock.calls[0][0]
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
            await plugin.install(mockEngine as unknown as OnboardingEngine)

            const loadHandler = vi.mocked(mockEngine.setDataLoadHandler).mock.calls[0][0]
            const result = await loadHandler()

            expect(mockPrismaClient._spies.findUnique).toHaveBeenCalledWith({
                where: { userId: 'user-xyz-789' },
            })
            expect(result).toEqual(mockState)
        })

        it('mode `contextKeyForId`: should return null if context key is invalid', async () => {
            mockEngine._setContext({ flowData: {}, user: {} })
            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                contextKeyForId: 'user.nonexistent.id',
            })
            await plugin.install(mockEngine as unknown as OnboardingEngine)

            const loadHandler = vi.mocked(mockEngine.setDataLoadHandler).mock.calls[0][0]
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
            await plugin.install(mockEngine as unknown as OnboardingEngine)

            const loadHandler = vi.mocked(mockEngine.setDataLoadHandler).mock.calls[0][0]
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
            await plugin.install(mockEngine as unknown as OnboardingEngine)

            const loadHandler = vi.mocked(mockEngine.setDataLoadHandler).mock.calls[0][0]
            const result = await loadHandler()

            expect(result).toEqual({})
        })
    })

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
            await plugin.install(mockEngine as unknown as OnboardingEngine)

            mockEngine._setContext(contextToSave)

            const persistHandler = vi.mocked(mockEngine.setDataPersistHandler).mock.calls[0][0]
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
            await plugin.install(mockEngine as unknown as OnboardingEngine)

            const persistHandler = vi.mocked(mockEngine.setDataPersistHandler).mock.calls[0][0]
            await persistHandler({ flowData: {} }, 'step1')

            expect(mockPrismaClient._spies.upsert).not.toHaveBeenCalled()
        })
    })

    describe('Data Clearing (`setClearPersistedDataHandler`)', () => {
        it('should clear the state data column in Prisma', async () => {
            // Set the context BEFORE installing the plugin
            mockEngine._setContext({
                flowData: {},
                user: { id: 'user-to-delete' },
            })

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                contextKeyForId: 'user.id',
            })

            await plugin.install(mockEngine as unknown as OnboardingEngine)

            const clearHandler = vi.mocked(mockEngine.setClearPersistedDataHandler).mock.calls[0][0]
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
            await plugin.install(mockEngine as unknown as OnboardingEngine)

            const clearHandler = vi.mocked(mockEngine.setClearPersistedDataHandler).mock.calls[0][0]
            await clearHandler()

            expect(mockPrismaClient._spies.update).not.toHaveBeenCalled()
        })
    })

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
            await plugin.install(mockEngine as unknown as OnboardingEngine)

            const loadHandler = vi.mocked(mockEngine.setDataLoadHandler).mock.calls[0][0]
            await loadHandler()

            // Assert custom callback was called
            expect(onError).toHaveBeenCalledWith(dbError, 'load')

            expect(mockEngine.reportError).toHaveBeenCalled()
            const [errorArg, operationArg] = mockEngine.reportError.mock.calls[0]
            expect(errorArg).toBeInstanceOf(Error)
            expect(errorArg.message).toContain("Operation 'load' failed")
            expect(operationArg).toBe('PrismaPlugin.load')
        })

        it('should call onError and engine.reportError on persist failure', async () => {
            const onError = vi.fn()
            mockPrismaClient._spies.upsert.mockRejectedValue(dbError)

            const plugin = new PrismaPersistencePlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                getUserId: async () => ({ id: 'user-123' }),
                onError,
            })
            await plugin.install(mockEngine as unknown as OnboardingEngine)

            mockEngine._setContext({
                flowData: {},
                currentUser: { id: 'user-123' },
            })

            const persistHandler = vi.mocked(mockEngine.setDataPersistHandler).mock.calls[0][0]
            await persistHandler({ flowData: {} }, 'step1')

            expect(onError).toHaveBeenCalledWith(dbError, 'persist')
            expect(mockEngine.reportError).toHaveBeenCalled()
            const [errorArg, operationArg] = mockEngine.reportError.mock.calls[0]
            expect(errorArg.message).toContain("Operation 'persist' failed")
            expect(operationArg).toBe('PrismaPlugin.persist')
        })

        it('should call onError and engine.reportError on clear failure', async () => {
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
            await plugin.install(mockEngine as unknown as OnboardingEngine)

            const clearHandler = vi.mocked(mockEngine.setClearPersistedDataHandler).mock.calls[0][0]
            await clearHandler()

            expect(onError).toHaveBeenCalledWith(dbError, 'clear')
            expect(mockEngine.reportError).toHaveBeenCalled()
            const [errorArg, operationArg] = mockEngine.reportError.mock.calls[0]
            expect(errorArg.message).toContain("Operation 'clear' failed")
            expect(operationArg).toBe('PrismaPlugin.clear')
        })
    })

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
            await plugin.install(mockEngine as unknown as OnboardingEngine)

            const loadHandler = vi.mocked(mockEngine.setDataLoadHandler).mock.calls[0][0]
            const result = await loadHandler()

            expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("Expected a string at context key 'user.id'"))
            expect(result).toBeNull()
            warnSpy.mockRestore()
        })
    })

    describe('Factory Function', () => {
        it('should create a PrismaPersistencePlugin instance via createPrismaPlugin', () => {
            const plugin = createPrismaPlugin({
                prisma: mockPrismaClient as unknown as PrismaClientLike,
                contextKeyForId: 'currentUser.id',
            })
            expect(plugin).toBeInstanceOf(PrismaPersistencePlugin)
            expect(plugin.name).toBe('onboardjs-prisma-plugin')
        })
    })
})
