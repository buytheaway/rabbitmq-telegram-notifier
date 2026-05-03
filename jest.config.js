module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testRegex: '.*\\.(spec|e2e-spec)\\.ts$',
  transform: {
    '^.+\\.(t|j)s$': [require.resolve('ts-jest'), { tsconfig: 'tsconfig.json' }]
  },
  testEnvironment: 'node',
  collectCoverageFrom: ['apps/**/*.ts', 'libs/**/*.ts', '!**/main.ts']
};
