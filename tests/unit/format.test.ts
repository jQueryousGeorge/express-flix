// tests/unit/format.test.ts

import { calculateAge, formatDate, formatYear } from '../../src/format';

describe('Date formatting', () => {
    test('dates are not shifted by the local timezone', () => {
        expect(formatYear('2024-01-01')).toBe('2024');
        expect(formatDate('2024-01-01')).toBe('January 1, 2024');
    });

    test('missing dates show as TBA', () => {
        expect(formatYear(undefined)).toBe('TBA');
        expect(formatDate(null)).toBe('TBA');
    });

    test('age counts whole years up to the death date', () => {
        expect(calculateAge('1926-06-01', '1962-08-04')).toBe(36);
        expect(calculateAge('1926-06-01', '1962-05-31')).toBe(35);
        expect(calculateAge(null)).toBeNull();
    });
});
