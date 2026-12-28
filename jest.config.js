module.exports = {
  preset: 'jest-expo',
  setupFiles: ['./jest.setup.ts'],
  clearMocks: true,
  moduleNameMapper: {
    '^@admin/(.*)$': '<rootDir>/src/admin/$1',
    '^@teacher/(.*)$': '<rootDir>/src/teacher/$1',
    '^@parent/(.*)$': '<rootDir>/src/parent/$1',
    '^@staff/(.*)$': '<rootDir>/src/staff/$1',
    '^@shared/(.*)$': '<rootDir>/src/shared/$1',
    '^expo-modules-core$': '<rootDir>/node_modules/expo/node_modules/expo-modules-core',
    '^expo-modules-core/(.*)$': '<rootDir>/node_modules/expo/node_modules/expo-modules-core/$1',
  },
  testPathIgnorePatterns: ['/node_modules/', '/android/', '/ios/'],
};
