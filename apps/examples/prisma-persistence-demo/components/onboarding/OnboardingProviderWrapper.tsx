'use client'

import { OnboardingProvider } from '@onboardjs/react'
import { createPrismaPlugin } from '@onboardjs/prisma-plugin'
import { prisma } from '@/lib/prisma'
import { AppOnboardingContext, flowSteps, flowRegistry } from './flow-config'
import { ReactNode } from 'react'

/**
 * Mock user for demo purposes. In a real app, wire getUserId to your auth system.
 *
 * Example with Better Auth:
 *
 * ```ts
 * import { authClient } from '@/lib/auth-client'
 *
 * const prismaPlugin = createPrismaPlugin<AppOnboardingContext>({
 *     prisma,
 *     getUserId: async () => {
 *         const session = await authClient.getSession()
 *         return session?.data?.user ?? null
 *     },
 * })
 * ```
 */
const MOCK_USER = { id: 'demo-user-001', name: 'Demo User', email: 'demo@example.com' }

const prismaPlugin = createPrismaPlugin<AppOnboardingContext>({
    prisma,
    getUserId: () => MOCK_USER,
    onError(error, operation) {
        console.error(`[PrismaPlugin] Error during ${operation}:`, error.message)
    },
})

export default function OnboardingProviderWrapper({ children }: Readonly<{ children: ReactNode }>) {
    return (
        <OnboardingProvider<AppOnboardingContext>
            initialContext={{
                flowData: {},
                currentUser: MOCK_USER,
            }}
            steps={flowSteps}
            plugins={[prismaPlugin]}
            componentRegistry={flowRegistry}
        >
            {children}
        </OnboardingProvider>
    )
}
