import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'

import { prisma } from '@/lib/prisma'

/**
 * In a real app, you would resolve the userId from your auth system
 * (e.g., Better Auth session, NextAuth, Clerk, etc.) instead of
 * reading it from the request body/query params.
 *
 * Example with Better Auth:
 * ```ts
 * import { auth } from '@/lib/auth'
 * const session = await auth.api.getSession({ headers: request.headers })
 * const userId = session?.user?.id
 * ```
 */

/** GET /api/onboarding?userId=... — Load persisted onboarding state */
export async function GET(request: NextRequest) {
    const userId = request.nextUrl.searchParams.get('userId')

    if (!userId) {
        return NextResponse.json({ error: 'userId is required' }, { status: 400 })
    }

    try {
        const record = await prisma.onboardingState.findUnique({
            where: { userId },
        })

        return NextResponse.json({ data: record?.stateData ?? null })
    } catch (error) {
        console.error('[API] Failed to load onboarding state:', error)
        return NextResponse.json({ error: 'Failed to load onboarding state' }, { status: 500 })
    }
}

/** POST /api/onboarding — Persist onboarding state */
export async function POST(request: NextRequest) {
    const body = await request.json()
    const { userId, stateData } = body

    if (!userId) {
        return NextResponse.json({ error: 'userId is required' }, { status: 400 })
    }

    try {
        await prisma.onboardingState.upsert({
            where: { userId },
            create: { userId, stateData },
            update: { stateData },
        })

        return NextResponse.json({ success: true })
    } catch (error) {
        console.error('[API] Failed to persist onboarding state:', error)
        return NextResponse.json({ error: 'Failed to persist onboarding state' }, { status: 500 })
    }
}

/** DELETE /api/onboarding?userId=... — Clear persisted onboarding state */
export async function DELETE(request: NextRequest) {
    const userId = request.nextUrl.searchParams.get('userId')

    if (!userId) {
        return NextResponse.json({ error: 'userId is required' }, { status: 400 })
    }

    try {
        await prisma.onboardingState.update({
            where: { userId },
            data: { stateData: Prisma.JsonNull },
        })

        return NextResponse.json({ success: true })
    } catch (error) {
        console.error('[API] Failed to clear onboarding state:', error)
        return NextResponse.json({ error: 'Failed to clear onboarding state' }, { status: 500 })
    }
}
