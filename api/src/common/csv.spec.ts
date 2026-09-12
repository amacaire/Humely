import { parseCsv } from './csv';

describe('parseCsv', () => {
  it('parses a simple header + rows CSV', () => {
    const rows = parseCsv('email,first_name,last_name\nalice@example.com,Alice,Martin\nbob@example.com,Bob,Durand');
    expect(rows).toEqual([
      ['email', 'first_name', 'last_name'],
      ['alice@example.com', 'Alice', 'Martin'],
      ['bob@example.com', 'Bob', 'Durand'],
    ]);
  });

  it('handles quoted fields containing commas', () => {
    const rows = parseCsv('email,first_name,last_name\nalice@example.com,"Alice, Junior",Martin');
    expect(rows[1]).toEqual(['alice@example.com', 'Alice, Junior', 'Martin']);
  });

  it('handles escaped double quotes inside quoted fields', () => {
    const rows = parseCsv('note\n"She said ""hello"""');
    expect(rows[1]).toEqual(['She said "hello"']);
  });

  it('ignores blank lines', () => {
    const rows = parseCsv('email\nalice@example.com\n\nbob@example.com\n');
    expect(rows).toHaveLength(3);
  });

  it('strips carriage returns from CRLF line endings', () => {
    const rows = parseCsv('email,first_name\r\nalice@example.com,Alice\r\n');
    expect(rows[1]).toEqual(['alice@example.com', 'Alice']);
  });
});
