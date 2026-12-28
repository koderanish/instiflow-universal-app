import {
  normalizeBulkEndpointResult,
  normalizeMobile,
  parseBulkStudents,
  planBulkStudents,
} from '../bulk-paste';

describe('parseBulkStudents', () => {
  it('parses names one per line, with optional parent mobile', () => {
    const rows = parseBulkStudents(
      [
        'Aarav Sharma',
        'Priya Verma, 9876543210',
        'Rohan Kumar - +91 87654 32109',
        '1. Sneha Singh\t7654321098',
        '',
        '  Kabir   Das  ',
      ].join('\n'),
    );
    expect(rows.map((r) => [r.name, r.mobile, r.issue])).toEqual([
      ['Aarav Sharma', null, null],
      ['Priya Verma', '9876543210', null],
      ['Rohan Kumar', '8765432109', null],
      ['Sneha Singh', '7654321098', null],
      ['Kabir Das', null, null],
    ]);
  });

  it('flags a phone-like but invalid mobile instead of guessing', () => {
    const row = parseBulkStudents('Aarav Sharma, 1234567890')[0]!;
    expect(row.name).toBe('Aarav Sharma');
    expect(row.mobile).toBeNull();
    expect(row.issue).toBe('bad-mobile');
  });

  it('flags lines with no name', () => {
    expect(parseBulkStudents('9876543210')[0]!.issue).toBe('no-name');
  });

  it('normalizes Indian mobiles', () => {
    expect(normalizeMobile('+91 98765 43210')).toBe('9876543210');
    expect(normalizeMobile('09876543210')).toBe('9876543210');
    expect(normalizeMobile('12345')).toBeNull();
  });
});

describe('planBulkStudents', () => {
  it('dedupes within the paste and against the roster', () => {
    const plan = planBulkStudents(
      parseBulkStudents(
        [
          'Aarav Sharma, 9876543210',
          'aarav  sharma',
          'Priya Verma',
          'Rohan Kumar, 8765432109',
        ].join('\n'),
      ),
      ['Priya Verma', 'Someone Else'],
    );
    expect(plan.rows.map((r) => r.status)).toEqual([
      'ready',
      'duplicate',
      'already-in-class',
      'ready',
    ]);
    expect(plan.ready.map((r) => r.name)).toEqual(['Aarav Sharma', 'Rohan Kumar']);
    expect(plan.skipped).toHaveLength(2);
  });

  it('keeps same-name students with different parent mobiles', () => {
    const plan = planBulkStudents(
      parseBulkStudents('Aarav Sharma, 9876543210\nAarav Sharma, 8765432109'),
      [],
    );
    expect(plan.ready).toHaveLength(2);
  });

  it('marks rows past the limit instead of dropping them silently', () => {
    const plan = planBulkStudents(parseBulkStudents('A One\nB Two\nC Three'), [], 2);
    expect(plan.rows.map((r) => r.status)).toEqual(['ready', 'ready', 'over-limit']);
  });
});

describe('normalizeBulkEndpointResult', () => {
  it('reads entry lists with reasons', () => {
    const result = normalizeBulkEndpointResult({
      added: [{ full_name: 'Aarav Sharma', id: 11 }],
      skipped: [{ full_name: 'Priya Verma', reason: 'Already in class' }],
      failed: [{ name: 'Rohan Kumar', error: 'Section is full' }],
      counts: { added: 1, skipped: 1, failed: 1 },
      fees_skipped: true,
    });
    expect(result.addedNames).toEqual(['Aarav Sharma']);
    expect(result.addedCount).toBe(1);
    expect(result.skipped).toEqual([{ name: 'Priya Verma', reason: 'Already in class' }]);
    expect(result.failed).toEqual([{ name: 'Rohan Kumar', reason: 'Section is full' }]);
    expect(result.feesSkipped).toBe(true);
  });

  it('reads plain counts when lists are not sent', () => {
    const result = normalizeBulkEndpointResult({
      added: 2,
      skipped: 0,
      failed: 0,
      counts: { added: 2, skipped: 0, failed: 0 },
      fees_skipped: true,
    });
    expect(result.addedNames).toBeNull();
    expect(result.addedCount).toBe(2);
    expect(result.skipped).toEqual([]);
    expect(result.failed).toEqual([]);
  });

  it('survives an unexpected payload', () => {
    const result = normalizeBulkEndpointResult(undefined);
    expect(result.addedCount).toBe(0);
    expect(result.addedNames).toBeNull();
  });
});
