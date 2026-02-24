'use client'

import { OnboardingProvider } from '@onboardjs/react'
import { LoadedData } from '@onboardjs/core'
import { AppOnboardingContext, flowSteps, flowRegistry } from './flow-config'
import { ReactNode } from 'react'

/**
 * Mock user for demo purposes. In a real app, resolve the user from your auth
 * system (Better Auth, NextAuth, Clerk, etc.) — either via a session cookie
 * that the API route reads, or by passing the userId from a server component.
 *
 * Example with Better Auth:
 *
 * ```ts
 * import { authClient } from '@/lib/auth-client'
 *
 * // In a server component or layout:
 * const session = await authClient.getSession()
 * const user = session?.data?.user
 *
 * // Pass user to client component:
 * <OnboardingProviderWrapper user={user}>
 *     {children}
 * </OnboardingProviderWrapper>
 * ```
 */
const MOCK_USER = { id: 'demo-user-001', name: 'Demo User', email: 'demo@example.com' }

/**
 * Persistence via API routes.
 *
 * The @onboardjs/prisma-plugin is designed for server-side runtimes (Node.js,
 * serverless functions) where PrismaClient has direct database access. In a
 * Next.js app, the browser can't run PrismaClient, so we use API routes as a
 * thin server-side layer and wire the OnboardingProvider's custom persistence
 * callbacks to call them via fetch().
 *
 * The API route at /api/onboarding handles all three operations (GET, POST, DELETE)
 * and uses the @onboardjs/prisma-plugin's Prisma model on the server side.
 */

async function loadOnboardingData(): Promise<LoadedData<AppOnboardingContext> | null> {
    try {
        const res = await fetch(`/api/onboarding?userId=${encodeURIComponent(MOCK_USER.id)}`)
        if (!res.ok) return null

        const { data } = await res.json()
        if (!data) return null

        // Inject the current user into the loaded state (mirrors what the plugin does)
        return { ...data, currentUser: MOCK_USER }
    } catch (error) {
        console.error('[Persistence] Failed to load onboarding state:', error)
        return null
    }
}

async function persistOnboardingData(
    context: AppOnboardingContext,
    currentStepId: string | number | null
): Promise<void> {
    try {
        await fetch('/api/onboarding', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                userId: MOCK_USER.id,
                stateData: { ...context, currentStepId },
            }),
        })
    } catch (error) {
        console.error('[Persistence] Failed to persist onboarding state:', error)
    }
}

async function clearOnboardingData(): Promise<void> {
    try {
        await fetch(`/api/onboarding?userId=${encodeURIComponent(MOCK_USER.id)}`, {
            method: 'DELETE',
        })
    } catch (error) {
        console.error('[Persistence] Failed to clear onboarding state:', error)
    }
}

export default function OnboardingProviderWrapper({ children }: Readonly<{ children: ReactNode }>) {
    return (
        <OnboardingProvider<AppOnboardingContext>
            initialContext={{
                flowData: {},
                currentUser: MOCK_USER,
            }}
            steps={flowSteps}
            customOnDataLoad={loadOnboardingData}
            customOnDataPersist={persistOnboardingData}
            customOnClearPersistedData={clearOnboardingData}
            componentRegistry={flowRegistry}
        >
            {children}
        </OnboardingProvider>
    )
}
