import { defineConfig } from 'vitest/config'
import path from 'path'

export default defineConfig({
    resolve: {
        alias: {
            '@': path.resolve(__dirname, '.'),
        },
    },
    test: {
        environment: 'node',
        globals: true,
        coverage: {
            provider: 'v8',
            include: ['app/api/**/*.ts'],
            exclude: [
                'coverage/**',
                'dist/**',
                '.next/**',
                'node_modules/**',
                '*.config.ts',
                '*.config.mjs',
                '*.config.js',
            ],
        },
    },
})
