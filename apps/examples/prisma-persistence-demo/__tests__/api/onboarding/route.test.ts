import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// ─── Mock Prisma ────────────────────────────────────────────────────────────────
// vi.mock factories are hoisted above imports, so we use vi.hoisted() to ensure
// the mock fns are available at hoist time.

const { mockFindUnique, mockUpsert, mockUpdate } = vi.hoisted(() => ({
    mockFindUnique: vi.fn(),
    mockUpsert: vi.fn(),
    mockUpdate: vi.fn(),
}))

vi.mock('@/lib/prisma', () => ({
    prisma: {
        onboardingState: {
            findUnique: mockFindUnique,
            upsert: mockUpsert,
            update: mockUpdate,
        },
    },
}))

// Mock Prisma.JsonNull — the sentinel value Prisma uses for nullable JSON columns
vi.mock('@prisma/client', () => ({
    Prisma: {
        JsonNull: 'DbNull', // The actual value doesn't matter for tests; we just verify it's passed through
    },
}))

import { GET, POST, DELETE } from '@/app/api/onboarding/route'

// ─── Helpers ────────────────────────────────────────────────────────────────────

/** Create a NextRequest for GET/DELETE with query params */
function createGetRequest(params?: Record<string, string>): NextRequest {
    const url = new URL('http://localhost:3000/api/onboarding')
    if (params) {
        for (const [key, value] of Object.entries(params)) {
            url.searchParams.set(key, value)
        }
    }
    return new NextRequest(url)
}

/** Create a NextRequest for POST with a JSON body */
function createPostRequest(body: Record<string, unknown>): NextRequest {
    return new NextRequest('http://localhost:3000/api/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    })
}

// ─── Tests ──────────────────────────────────────────────────────────────────────

describe('API Route: /api/onboarding', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        // Suppress console.error output during tests
        vi.spyOn(console, 'error').mockImplementation(() => {})
    })

    // ── GET (load) ──────────────────────────────────────────────────────────

    describe('GET — Load onboarding state', () => {
        it('returns persisted state data for a valid userId', async () => {
            const stateData = {
                flowData: { userName: 'Test' },
                currentStepId: 'profile',
            }
            mockFindUnique.mockResolvedValueOnce({ stateData })

            const response = await GET(createGetRequest({ userId: 'user-123' }))
            const json = await response.json()

            expect(response.status).toBe(200)
            expect(json).toEqual({ data: stateData })
            expect(mockFindUnique).toHaveBeenCalledWith({
                where: { userId: 'user-123' },
            })
        })

        it('returns { data: null } when no record exists', async () => {
            mockFindUnique.mockResolvedValueOnce(null)

            const response = await GET(createGetRequest({ userId: 'user-123' }))
            const json = await response.json()

            expect(response.status).toBe(200)
            expect(json).toEqual({ data: null })
        })

        it('returns 400 if userId query param is missing', async () => {
            const response = await GET(createGetRequest())
            const json = await response.json()

            expect(response.status).toBe(400)
            expect(json).toEqual({ error: 'userId is required' })
            expect(mockFindUnique).not.toHaveBeenCalled()
        })

        it('returns 500 if Prisma throws', async () => {
            mockFindUnique.mockRejectedValueOnce(new Error('Connection refused'))

            const response = await GET(createGetRequest({ userId: 'user-123' }))
            const json = await response.json()

            expect(response.status).toBe(500)
            expect(json).toEqual({ error: 'Failed to load onboarding state' })
        })
    })

    // ── POST (persist) ──────────────────────────────────────────────────────

    describe('POST — Persist onboarding state', () => {
        const stateData = {
            flowData: { userName: 'Test', selectedTheme: 'dark' },
            currentStepId: 'preferences',
        }

        it('upserts state data with correct structure', async () => {
            mockUpsert.mockResolvedValueOnce({})

            const response = await POST(createPostRequest({ userId: 'user-123', stateData }))
            const json = await response.json()

            expect(response.status).toBe(200)
            expect(json).toEqual({ success: true })
            expect(mockUpsert).toHaveBeenCalledWith({
                where: { userId: 'user-123' },
                create: { userId: 'user-123', stateData },
                update: { stateData },
            })
        })

        it('returns 400 if userId is missing from body', async () => {
            const response = await POST(createPostRequest({ stateData }))
            const json = await response.json()

            expect(response.status).toBe(400)
            expect(json).toEqual({ error: 'userId is required' })
            expect(mockUpsert).not.toHaveBeenCalled()
        })

        it('returns 500 if Prisma throws', async () => {
            mockUpsert.mockRejectedValueOnce(new Error('Unique constraint failed'))

            const response = await POST(createPostRequest({ userId: 'user-123', stateData }))
            const json = await response.json()

            expect(response.status).toBe(500)
            expect(json).toEqual({ error: 'Failed to persist onboarding state' })
        })
    })

    // ── DELETE (clear) ──────────────────────────────────────────────────────

    describe('DELETE — Clear onboarding state', () => {
        it('updates stateData to Prisma.JsonNull for the given userId', async () => {
            mockUpdate.mockResolvedValueOnce({})

            const response = await DELETE(createGetRequest({ userId: 'user-123' }))
            const json = await response.json()

            expect(response.status).toBe(200)
            expect(json).toEqual({ success: true })
            expect(mockUpdate).toHaveBeenCalledWith({
                where: { userId: 'user-123' },
                data: { stateData: 'DbNull' }, // Prisma.JsonNull sentinel
            })
        })

        it('returns 400 if userId query param is missing', async () => {
            const response = await DELETE(createGetRequest())
            const json = await response.json()

            expect(response.status).toBe(400)
            expect(json).toEqual({ error: 'userId is required' })
            expect(mockUpdate).not.toHaveBeenCalled()
        })

        it('returns 500 if Prisma throws', async () => {
            mockUpdate.mockRejectedValueOnce(new Error('Record not found'))

            const response = await DELETE(createGetRequest({ userId: 'user-123' }))
            const json = await response.json()

            expect(response.status).toBe(500)
            expect(json).toEqual({ error: 'Failed to clear onboarding state' })
        })
    })
})
