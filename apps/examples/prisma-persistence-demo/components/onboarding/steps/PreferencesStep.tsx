'use client'

import React, { useState } from 'react'
import { StepComponentProps, useOnboarding } from '@onboardjs/react'
import { AppOnboardingContext } from '../flow-config'
import { cn } from '@/lib/utils'
import { SunIcon, MoonIcon, MonitorIcon } from 'lucide-react'

export interface PreferencesStepPayload {
    ctaLabel?: string
}

const themes = [
    {
        id: 'light',
        label: 'Light',
        description: 'Clean and bright interface',
        icon: SunIcon,
    },
    {
        id: 'dark',
        label: 'Dark',
        description: 'Easy on the eyes',
        icon: MoonIcon,
    },
    {
        id: 'system',
        label: 'System',
        description: 'Match your OS preference',
        icon: MonitorIcon,
    },
]

const PreferencesStep: React.FC<StepComponentProps<PreferencesStepPayload, AppOnboardingContext>> = ({
    coreContext,
}) => {
    const { updateContext } = useOnboarding<AppOnboardingContext>()
    const [selectedTheme, setSelectedTheme] = useState(coreContext?.flowData?.selectedTheme ?? '')

    const handleSelect = (themeId: string) => {
        setSelectedTheme(themeId)
        updateContext({ flowData: { selectedTheme: themeId } })
    }

    return (
        <div className="space-y-6 animate-fade-left">
            <p className="text-sm text-muted-foreground">
                Pick a theme preference. This selection is persisted -- refresh the page and it will still be selected.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {themes.map((theme, index) => {
                    const Icon = theme.icon
                    const isSelected = selectedTheme === theme.id

                    return (
                        <button
                            key={theme.id}
                            onClick={() => handleSelect(theme.id)}
                            className={cn(
                                'flex flex-col items-center p-4 rounded-lg border-2 transition-all duration-200 cursor-pointer animate-fade-up',
                                isSelected
                                    ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                                    : 'border-border hover:border-primary/50 hover:bg-muted/50'
                            )}
                            style={{ animationDelay: `${index * 100}ms` }}
                        >
                            <Icon
                                className={cn(
                                    'size-8 mb-2 transition-colors',
                                    isSelected ? 'text-primary' : 'text-muted-foreground'
                                )}
                            />
                            <span className={cn('font-semibold text-sm', isSelected && 'text-primary')}>
                                {theme.label}
                            </span>
                            <span className="text-xs text-muted-foreground mt-1">{theme.description}</span>
                        </button>
                    )
                })}
            </div>

            <div className="text-xs text-muted-foreground bg-muted/50 p-3 rounded-md border">
                <strong>Try it:</strong> Select a theme, then close and reopen this tab. The Prisma plugin loads your
                persisted state from the database on initialization, so your selection is restored.
            </div>
        </div>
    )
}

export default PreferencesStep
