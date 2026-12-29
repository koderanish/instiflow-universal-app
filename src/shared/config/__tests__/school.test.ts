import { DEFAULT_SCHOOL_ID, resolveSchoolId, SCHOOL, SCHOOLS } from '../school';

describe('white-label school registry', () => {
  it('defaults to Delhi Model Public School', () => {
    expect(DEFAULT_SCHOOL_ID).toBe('delhi-model');
    expect(resolveSchoolId(undefined)).toBe('delhi-model');
    expect(resolveSchoolId('')).toBe('delhi-model');
    expect(SCHOOL.id).toBe('delhi-model');
    expect(SCHOOL.name).toBe('Delhi Model Public School');
    expect(SCHOOL.shortName).toBe('DMPS');
    expect(SCHOOL.code).toBe('DMPS');
    expect(SCHOOL.appName).toBe('Delhi Model');
    expect(SCHOOL.bundleId).toBe('com.instiflow.delhimodel');
    expect(SCHOOL.scheme).toBe('delhimodel');
    expect(SCHOOL.logoDataUri).toMatch(/^data:image\/webp;base64,/);
  });

  it('preserves the Greenfield build identity', () => {
    const greenfield = SCHOOLS.greenfield;
    expect(greenfield?.name).toBe('Greenfield International School');
    expect(greenfield?.schoolCode).toBe('GIS');
    expect(greenfield?.bundleId).toBe('com.instiflow.greenfield');
    expect(greenfield?.slug).toBe('instiflow-greenfield');
    expect(greenfield?.easProjectId).toBeTruthy();
    expect(resolveSchoolId('greenfield')).toBe('greenfield');
  });

  it('fails loudly on an unknown school id', () => {
    expect(() => resolveSchoolId('no-such-school')).toThrow(/Unknown SCHOOL_ID/);
  });

  it('gives every school its own bundle id, scheme, slug and channels identity', () => {
    const schools = Object.values(SCHOOLS);
    expect(new Set(schools.map((s) => s.bundleId)).size).toBe(schools.length);
    expect(new Set(schools.map((s) => s.scheme)).size).toBe(schools.length);
    expect(new Set(schools.map((s) => s.slug)).size).toBe(schools.length);
    expect(new Set(schools.map((s) => s.schoolCode)).size).toBe(schools.length);
  });
});
