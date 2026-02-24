'use client'

import React from 'react'
import { StepComponentProps, useOnboarding } from '@onboardjs/react'
import { Button } from '@/components/ui/button'
import { DatabaseIcon, RefreshCwIcon, HardDriveIcon } from 'lucide-react'
import { AppOnboardingContext } from '../flow-config'

export interface WelcomeStepPayload {
    mainText?: string
    subText?: string
}

const WelcomeStep: React.FC<StepComponentProps<WelcomeStepPayload, AppOnboardingContext>> = () => {
    const { next } = useOnboarding<AppOnboardingContext>()

    return (
        <div className="text-center space-y-8">
            <div className="space-y-4">
                <p className="text-muted-foreground">
                    This demo shows how the <strong>@onboardjs/prisma-plugin</strong> persists your onboarding state to
                    a database. Every step you complete and every field you fill in is saved automatically.
                </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
                <div className="flex flex-col items-center text-center p-4 rounded-lg border bg-card animate-fade-up">
                    <DatabaseIcon className="size-8 text-primary mb-3" />
                    <h3 className="font-semibold text-sm mb-1">SQLite + Prisma</h3>
                    <p className="text-xs text-muted-foreground">
                        State is stored in a local SQLite database via Prisma ORM
                    </p>
                </div>
                <div
                    className="flex flex-col items-center text-center p-4 rounded-lg border bg-card animate-fade-up"
                    style={{ animationDelay: '150ms' }}
                >
                    <RefreshCwIcon className="size-8 text-primary mb-3" />
                    <h3 className="font-semibold text-sm mb-1">Survives Refresh</h3>
                    <p className="text-xs text-muted-foreground">
                        Close the tab, reopen it -- your progress is exactly where you left off
                    </p>
                </div>
                <div
                    className="flex flex-col items-center text-center p-4 rounded-lg border bg-card animate-fade-up"
                    style={{ animationDelay: '300ms' }}
                >
                    <HardDriveIcon className="size-8 text-primary mb-3" />
                    <h3 className="font-semibold text-sm mb-1">Production Ready</h3>
                    <p className="text-xs text-muted-foreground">
                        Swap SQLite for Postgres and mock auth for Better Auth in production
                    </p>
                </div>
            </div>

            <Button className="animate-fade px-8 py-3 text-lg" onClick={() => next()}>
                Get Started
            </Button>
        </div>
    )
}

export default WelcomeStep
