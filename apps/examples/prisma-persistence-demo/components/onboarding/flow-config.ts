'use client'

import { StepComponentRegistry } from '@onboardjs/react'
import { OnboardingStep, OnboardingContext } from '@onboardjs/core'
import { PrismaPluginUser } from '@onboardjs/prisma-plugin'

import WelcomeStep from './steps/WelcomeStep'
import ProfileStep from './steps/ProfileStep'
import PreferencesStep from './steps/PreferencesStep'
import FinalStep from './steps/FinalStep'

export type AppOnboardingContext = OnboardingContext<PrismaPluginUser> & {
    flowData: OnboardingContext<PrismaPluginUser>['flowData'] & {
        userName?: string
        userEmail?: string
        selectedTheme?: string
    }
}

export const flowSteps: OnboardingStep<AppOnboardingContext>[] = [
    {
        id: 'welcome',
        type: 'CUSTOM_COMPONENT',
        payload: {
            componentKey: 'welcome',
            title: 'Prisma Persistence Demo',
            description: 'See how OnboardJS persists your onboarding state to a database using Prisma.',
        },
        meta: {
            disableCta: true,
        },
    },
    {
        id: 'profile',
        type: 'CUSTOM_COMPONENT',
        payload: {
            componentKey: 'profile',
            title: 'Tell Us About Yourself',
            description:
                'This data will be persisted to SQLite via Prisma. Try refreshing the page after filling it in!',
            ctaLabel: 'Continue',
            secondaryCtaLabel: 'Back',
        },
    },
    {
        id: 'preferences',
        type: 'CUSTOM_COMPONENT',
        payload: {
            componentKey: 'preferences',
            title: 'Pick Your Preference',
            description: 'Choose a theme. This selection persists across page reloads.',
            ctaLabel: 'Continue',
            secondaryCtaLabel: 'Back',
        },
    },
    {
        id: 'summary',
        type: 'CUSTOM_COMPONENT',
        payload: {
            componentKey: 'summary',
            title: 'All Done!',
            description: 'Here is everything we persisted.',
            ctaLabel: 'Finish',
            secondaryCtaLabel: 'Back',
        },
    },
]

export const flowRegistry: StepComponentRegistry<AppOnboardingContext> = {
    welcome: WelcomeStep,
    profile: ProfileStep,
    preferences: PreferencesStep,
    summary: FinalStep,
}
