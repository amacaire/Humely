import { csvCell, detectDelimiter, parseCsv } from './csv';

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

describe('semicolon files and byte-order marks (French Excel, the downloadable template)', () => {
  it('detects the delimiter on the header line', () => {
    expect(detectDelimiter('email;first_name;last_name\na@b.co;A;B')).toBe(';');
    expect(detectDelimiter('email,first_name,last_name\na@b.co,A,B')).toBe(',');
    expect(detectDelimiter('\uFEFFemail;first_name')).toBe(';');
    expect(detectDelimiter('')).toBe(',');
  });
  it('parses a semicolon file, quoted fields included', () => {
    const rows = parseCsv('email;first_name;last_name\nalice@example.com;"Anne; Marie";Martin', ';');
    expect(rows[1]).toEqual(['alice@example.com', 'Anne; Marie', 'Martin']);
  });
  it('drops a leading BOM so the first header is still "email"', () => {
    expect(parseCsv('\uFEFFemail,first_name\na@b.co,A')[0][0]).toBe('email');
  });
});

describe('csvCell (formula-injection guard for exports)', () => {
  it('neutralises every formula prefix, so a spreadsheet shows the text instead of running it', () => {
    expect(csvCell('=HYPERLINK("http://evil.example","clic")')).toBe(`"'=HYPERLINK(""http://evil.example"",""clic"")"`);
    for (const prefix of ['=', '+', '-', '@', '\t', '\r']) expect(csvCell(`${prefix}1+1`).replace(/^"/, '').startsWith(`'${prefix}`)).toBe(true);
  });
  it('leaves ordinary text and real numbers alone', () => {
    expect(csvCell('Marie Dupont')).toBe('Marie Dupont');
    expect(csvCell('jean-paul@acme.fr')).toBe('jean-paul@acme.fr');
    expect(csvCell(-5)).toBe('-5');
    expect(csvCell(null)).toBe('');
  });
  it('quotes a cell holding the delimiter, a quote or a line break', () => {
    expect(csvCell('Dupont, Marie')).toBe('"Dupont, Marie"');
    expect(csvCell('a;b', ';')).toBe('"a;b"');
    expect(csvCell('dit "bonjour"')).toBe('"dit ""bonjour"""');
    expect(csvCell('ligne\nsuivante')).toBe('"ligne\nsuivante"');
  });
});
