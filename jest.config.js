// jest.config.js

module.exports = {
    testEnvironment: 'node',
    testMatch: ['**/tests/**/*.test.ts'],
    // Compiles TypeScript for the tests; types are checked by `npm run typecheck`
    transform: {
        '^.+\\.ts$': ['@swc/jest', { jsc: { parser: { syntax: 'typescript' }, target: 'es2022' } }]
    },
    verbose: true,
    collectCoverage: true,
    collectCoverageFrom: ['src/**/*.ts', 'client/**/*.ts', '!src/server.ts'],
    coverageDirectory: 'coverage',
    coverageReporters: ['text', 'lcov'],
    silent: true
};
