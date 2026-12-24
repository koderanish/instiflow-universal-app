module.exports = {
  preset: 'jest-expo',
  setupFiles: ['./jest.setup.ts'],
  clearMocks: true,
  moduleNameMapper: {
    '^@teacher/(.*)$': '<rootDir>/src/teacher/$1',
    '^@parent/(.*)$': '<rootDir>/src/parent/$1',
    '^@staff/(.*)$': '<rootDir>/src/staff/$1',
    '^@shared/(.*)$': '<rootDir>/src/shared/$1',
  },
  testPathIgnorePatterns: ['/node_modules/', '/android/', '/ios/'],
};
