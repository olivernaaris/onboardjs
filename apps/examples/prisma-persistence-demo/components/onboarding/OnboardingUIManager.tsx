'use client'

import React, { useState, useEffect } from 'react'
import { useOnboarding } from '@onboardjs/react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { AlertTriangle, Loader2, PartyPopperIcon } from 'lucide-react'
import { OnboardingStep } from '@onboardjs/core'
import { AppOnboardingContext } from './flow-config'

interface OnboardingUIManagerProps {
    stepsConfig: OnboardingStep<AppOnboardingContext>[]
}

const OnboardingUIManager: React.FC<OnboardingUIManagerProps> = ({ stepsConfig }) => {
    const { state, currentStep, isLoading, next, skip, reset, previous, renderStep } =
        useOnboarding<AppOnboardingContext>()
    const [currentActiveStepData, setCurrentActiveStepData] = useState<Record<string, unknown>>({})
    const [animatedProgress, setAnimatedProgress] = useState(0)

    useEffect(() => {
        setCurrentActiveStepData({})
    }, [currentStep?.id])

    const progressPercentage = state
        ? state.totalSteps > 0
            ? (state.currentStepNumber / state.totalSteps) * 100
            : 0
        : 0

    useEffect(() => {
        const timeout = setTimeout(() => {
            setAnimatedProgress(progressPercentage)
        }, 100)
        return () => clearTimeout(timeout)
    }, [progressPercentage])

    if (!state)
        return (
            <div className="flex flex-col items-center justify-center p-10 text-xl text-muted-foreground min-h-[300px]">
                <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
                Loading onboarding flow...
            </div>
        )

    if (state.error)
        return (
            <Card className="w-full max-w-lg mx-auto my-8 text-center">
                <CardHeader>
                    <AlertTriangle className="mx-auto h-12 w-12 text-destructive mb-2" />
                    <CardTitle className="text-2xl text-destructive">Something went wrong</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-destructive">{state.error.message}</p>
                </CardContent>
                <CardFooter className="justify-center">
                    <Button onClick={() => reset({ steps: stepsConfig })} variant="destructive">
                        Try Again
                    </Button>
                </CardFooter>
            </Card>
        )

    if (state.isCompleted || state.currentStep === null)
        return (
            <Card className="w-full max-w-lg mx-auto my-8 text-center">
                <CardHeader>
                    <PartyPopperIcon className="mx-auto h-16 w-16 text-green-500 mb-2" />
                    <CardTitle className="text-3xl text-green-600">Onboarding Complete!</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-muted-foreground text-sm">
                        Your onboarding state was persisted to SQLite via Prisma.
                        <br />
                        <br />
                        Check <code className="bg-muted px-1 rounded text-xs">prisma/dev.db</code> to see your data, or
                        click below to start over.
                    </p>
                </CardContent>
                <CardFooter className="justify-center mt-4 space-x-4">
                    <Button variant="outline" onClick={() => reset()}>
                        Start Over
                    </Button>
                </CardFooter>
            </Card>
        )

    if (!currentStep) {
        return <div className="p-10 text-center text-muted-foreground">No active onboarding step.</div>
    }

    return (
        <div className="w-full mx-auto h-full flex flex-col max-w-xl">
            <CardHeader className="pb-4">
                <div className="flex justify-between items-start mb-2">
                    <div>
                        <CardTitle className="text-2xl font-bold mb-2">{currentStep.payload?.title}</CardTitle>
                        {currentStep.payload?.description && (
                            <p className="text-muted-foreground text-sm mt-1">{currentStep.payload?.description}</p>
                        )}
                    </div>
                    <span className="text-xs uppercase font-semibold bg-primary text-primary-foreground px-2 py-1 rounded-full text-nowrap">
                        Step {state.currentStepNumber} / {state.totalSteps}
                    </span>
                </div>
                <Progress value={animatedProgress} className="my-3 sm:my-6" />
            </CardHeader>

            <CardContent className="min-h-[250px] p-6">{renderStep()}</CardContent>

            {!currentStep.meta?.disableCta ? (
                <div className="flex flex-col-reverse sm:flex-row justify-between items-center gap-4 px-6 pb-6">
                    <div className="w-full sm:w-auto">
                        {state.isSkippable && currentStep.isSkippable && (
                            <Button
                                variant="outline"
                                onClick={() => skip()}
                                disabled={isLoading}
                                className="w-full sm:w-auto animate-fade"
                            >
                                Skip
                            </Button>
                        )}
                    </div>
                    <div className="flex w-full sm:w-auto space-x-3 justify-end">
                        {state.canGoPrevious && (
                            <Button
                                variant="outline"
                                className="animate-fade"
                                onClick={() => previous()}
                                disabled={isLoading}
                            >
                                {currentStep.payload?.secondaryCtaLabel || 'Back'}
                            </Button>
                        )}
                        {(state.canGoNext || state.isLastStep) && (
                            <Button onClick={() => next(currentActiveStepData)} className="animate-fade">
                                {currentStep.payload?.ctaLabel || (state.isLastStep ? 'Finish' : 'Next')}
                            </Button>
                        )}
                    </div>
                </div>
            ) : null}
        </div>
    )
}

export default OnboardingUIManager
