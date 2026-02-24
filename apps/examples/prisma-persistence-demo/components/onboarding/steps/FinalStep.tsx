'use client'

import React from 'react'
import { StepComponentProps } from '@onboardjs/react'
import { CheckCircle, DatabaseIcon } from 'lucide-react'
import { AppOnboardingContext } from '../flow-config'

interface SummaryPayload {
    mainText?: string
}

const FinalStep: React.FC<StepComponentProps<SummaryPayload, AppOnboardingContext>> = ({ coreContext }) => {
    const { userName, userEmail, selectedTheme } = coreContext?.flowData ?? {}

    return (
        <div className="text-center space-y-6 animate-fade-up">
            <CheckCircle className="mx-auto h-14 w-14 text-green-500" />

            <div>
                <h2 className="text-2xl font-bold mb-2">{userName ? `Great job, ${userName}!` : 'All set!'}</h2>
                <p className="text-muted-foreground text-sm">
                    Here is the data that was persisted to your SQLite database via Prisma:
                </p>
            </div>

            <div className="bg-muted/50 border rounded-lg p-4 text-left space-y-3 max-w-sm mx-auto">
                <div className="flex items-center gap-2 mb-3">
                    <DatabaseIcon className="size-4 text-primary" />
                    <span className="text-xs font-semibold uppercase text-primary">Persisted State</span>
                </div>

                <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                        <span className="text-muted-foreground">Name</span>
                        <span className="font-medium">
                            {userName || <span className="italic text-muted-foreground">not set</span>}
                        </span>
                    </div>
                    <div className="flex justify-between">
                        <span className="text-muted-foreground">Email</span>
                        <span className="font-medium">
                            {userEmail || <span className="italic text-muted-foreground">not set</span>}
                        </span>
                    </div>
                    <div className="flex justify-between">
                        <span className="text-muted-foreground">Theme</span>
                        <span className="font-medium">
                            {selectedTheme || <span className="italic text-muted-foreground">not set</span>}
                        </span>
                    </div>
                    <div className="flex justify-between">
                        <span className="text-muted-foreground">User ID</span>
                        <span className="font-mono text-xs">{coreContext?.currentUser?.id ?? 'N/A'}</span>
                    </div>
                </div>
            </div>

            <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Click <strong>Finish</strong> to complete the flow. The persisted data will be cleared. You can also
                inspect the database directly at <code className="bg-muted px-1 rounded">prisma/dev.db</code>.
            </p>
        </div>
    )
}

export default FinalStep
