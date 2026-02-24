'use client'

import React, { useState } from 'react'
import { StepComponentProps, useOnboarding } from '@onboardjs/react'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { AppOnboardingContext } from '../flow-config'

export interface ProfileStepPayload {
    ctaLabel?: string
}

const ProfileStep: React.FC<StepComponentProps<ProfileStepPayload, AppOnboardingContext>> = ({ coreContext }) => {
    const { updateContext } = useOnboarding<AppOnboardingContext>()

    const [userName, setUserName] = useState(coreContext?.flowData?.userName ?? '')
    const [userEmail, setUserEmail] = useState(coreContext?.flowData?.userEmail ?? '')

    const handleNameChange = (value: string) => {
        setUserName(value)
        updateContext({ flowData: { userName: value } })
    }

    const handleEmailChange = (value: string) => {
        setUserEmail(value)
        updateContext({ flowData: { userEmail: value } })
    }

    return (
        <div className="space-y-6 animate-fade-left">
            <p className="text-sm text-muted-foreground">
                Fill in the fields below, then try <strong>refreshing the page</strong>. Your data will be restored from
                the database.
            </p>

            <div className="space-y-1">
                <Label htmlFor="userName">Name</Label>
                <Input
                    id="userName"
                    type="text"
                    value={userName}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="Enter your name"
                />
            </div>

            <div className="space-y-1">
                <Label htmlFor="userEmail">Email</Label>
                <Input
                    id="userEmail"
                    type="email"
                    value={userEmail}
                    onChange={(e) => handleEmailChange(e.target.value)}
                    placeholder="you@example.com"
                />
            </div>

            <div className="text-xs text-muted-foreground bg-muted/50 p-3 rounded-md border">
                <strong>How it works:</strong> Every time you update a field, <code>updateContext()</code> is called.
                The Prisma plugin automatically persists the updated context to the <code>onboarding_state</code> table
                via <code>prisma.onboardingState.upsert()</code>.
            </div>
        </div>
    )
}

export default ProfileStep
