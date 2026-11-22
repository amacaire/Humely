import { reportMailChangeAllowed } from './report-mail-permission';

const stored = { sendReportEmail: true, reportRecipients: ['dsi@example.com', 'rssi@example.com'] };

describe('report e-mail permission', () => {
  it('lets whoever may export reports choose anything', () => {
    expect(reportMailChangeAllowed(true, { sendReportEmail: true, reportRecipients: ['anyone@elsewhere.example'] }, null)).toBe(true);
  });

  it('without the export right: no report e-mail on a new campaign', () => {
    expect(reportMailChangeAllowed(false, { sendReportEmail: true, reportRecipients: ['me@gmail.example'] }, null)).toBe(false);
    expect(reportMailChangeAllowed(false, { sendReportEmail: false }, null)).toBe(true);
    expect(reportMailChangeAllowed(false, {}, null)).toBe(true);
  });

  it('without the export right: the stored choice can be kept (whatever the order or case) or switched off, never widened', () => {
    expect(reportMailChangeAllowed(false, {}, stored)).toBe(true);
    expect(reportMailChangeAllowed(false, { sendReportEmail: true, reportRecipients: ['RSSI@example.com', 'dsi@example.com'] }, stored)).toBe(true);
    expect(reportMailChangeAllowed(false, { sendReportEmail: false }, stored)).toBe(true);
    expect(reportMailChangeAllowed(false, { sendReportEmail: true, reportRecipients: [...stored.reportRecipients, 'me@gmail.example'] }, stored)).toBe(false);
    expect(reportMailChangeAllowed(false, { reportRecipients: ['me@gmail.example'] }, stored)).toBe(false);
    expect(reportMailChangeAllowed(false, { sendReportEmail: true }, { sendReportEmail: false, reportRecipients: ['dsi@example.com'] })).toBe(false);
  });
});
