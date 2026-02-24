'use client'

import { useOnboarding } from '@onboardjs/react'
import OnboardingUIManager from '@/components/onboarding/OnboardingUIManager'
import { flowSteps } from '@/components/onboarding/flow-config'
import confetti from 'canvas-confetti'

export default function Page() {
    useOnboarding({
        onFlowCompleted: (event) => {
            const { context } = event
            const name = context.flowData?.userName

            // Fire confetti from both sides
            confetti({
                particleCount: 150,
                angle: 60,
                spread: 55,
                startVelocity: 60,
                origin: { x: 0, y: 0.6 },
            })
            confetti({
                particleCount: 150,
                angle: 120,
                spread: 55,
                startVelocity: 60,
                origin: { x: 1, y: 0.6 },
            })

            if (name) {
                console.info(`Onboarding complete for ${name}!`)
            }
        },
    })

    return (
        <div className="min-h-svh flex items-center justify-center p-6">
            <div className="w-full max-w-2xl">
                <OnboardingUIManager stepsConfig={flowSteps} />
            </div>
        </div>
    )
}
