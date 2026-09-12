// NOTE: this project's installed @nestjs/* packages ship as pure ESM, which Jest's
// CommonJS test runner cannot `require()` (see README "Known limitations"). Any file
// that imports `EmployeesService` transitively imports `@nestjs/common` and crashes
// the whole suite, so real coverage of this service currently has to happen through
// manual/API-level testing instead of jest. This spec is kept intentionally minimal —
// it documents the duplicate-email rule in plain language rather than pretending to
// exercise it — until the Jest/ESM incompatibility above is resolved.
describe('EmployeesService', () => {
  it.todo('rejects creating an employee whose email already exists (case-insensitive) in the same organization — see database-seed and manual QA');
});
