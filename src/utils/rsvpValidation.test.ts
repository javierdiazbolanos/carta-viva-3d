import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialRsvpData,
  hasValidationErrors,
  resizeCompanionNames,
  validateRsvpForm,
} from './rsvpValidation';

test('empty RSVP form fails required fields cleanly', () => {
  const data = createInitialRsvpData('');
  const errors = validateRsvpForm(data);
  assert.equal(hasValidationErrors(errors), true);
  assert.ok(errors.fullName);
  assert.ok(errors.email);
  assert.ok(errors.attendance);
});

test('attending guest requires main course and names for all additional companions', () => {
  const data = {
    ...createInitialRsvpData('Javier Díaz Bolaños'),
    email: 'javier@ejemplo.mx',
    attendance: 'yes' as const,
    additionalGuests: 2,
    companionNames: ['Sofía Morales', ''],
    mainCourse: '' as const,
  };

  const errors = validateRsvpForm(data);
  assert.equal(hasValidationErrors(errors), true);
  assert.ok(errors.mainCourse);
  assert.equal(errors.companionNames?.[0], undefined);
  assert.ok(errors.companionNames?.[1]);

  const valid = {
    ...data,
    companionNames: ['Sofía Morales', 'Andrés Morales'],
    mainCourse: 'seabass' as const,
  };
  assert.equal(hasValidationErrors(validateRsvpForm(valid)), false);
});

test('declining guest passes without main course or companions', () => {
  const data = {
    ...createInitialRsvpData('Elena Vargas'),
    email: 'elena@ejemplo.mx',
    attendance: 'no' as const,
    additionalGuests: 0,
    companionNames: [],
    mainCourse: '' as const,
  };

  assert.equal(hasValidationErrors(validateRsvpForm(data)), false);
});

test('resizeCompanionNames clamps between 0 and 4 and preserves entered names', () => {
  assert.deepEqual(resizeCompanionNames(['Ana', 'Luis'], 3), ['Ana', 'Luis', '']);
  assert.deepEqual(resizeCompanionNames(['Ana', 'Luis', 'Eva'], 1), ['Ana']);
  assert.equal(resizeCompanionNames([], 9).length, 4);
  assert.equal(resizeCompanionNames(['Ana'], -2).length, 0);
});
