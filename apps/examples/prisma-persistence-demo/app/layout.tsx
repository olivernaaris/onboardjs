import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import OnboardingProviderWrapper from '@/components/onboarding/OnboardingProviderWrapper'
import { ReactNode } from 'react'

const inter = Inter({
    variable: '--font-sans',
    subsets: ['latin'],
})

export const metadata: Metadata = {
    title: 'OnboardJS Prisma Persistence Demo',
    description: 'Demonstrating @onboardjs/prisma-plugin with SQLite persistence',
}

export default function RootLayout({
    children,
}: Readonly<{
    children: ReactNode
}>) {
    return (
        <html lang="en">
            <body className={`${inter.variable} antialiased font-sans`}>
                <OnboardingProviderWrapper>{children}</OnboardingProviderWrapper>
            </body>
        </html>
    )
}
