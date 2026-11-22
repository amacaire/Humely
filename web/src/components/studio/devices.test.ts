import { describe, expect, it } from 'vitest';
import { deviceOfWidth, devicesFor, initialFrame, presetsFor, EMAIL_PANE_WIDTH } from './devices';

describe('devices', () => {
  it('previews an e-mail in a reading pane, a page in a browser window', () => {
    expect(presetsFor('email').desktop.width).toBe(EMAIL_PANE_WIDTH);
    expect(presetsFor('page').desktop.width).toBe(1280);
    expect(presetsFor('email').mobile.width).toBe(390);
  });
  it('offers no tablet for an e-mail', () => {
    expect(devicesFor('email')).toEqual(['desktop', 'mobile']);
    expect(devicesFor('page')).toEqual(['desktop', 'tablet', 'mobile']);
  });
  it('classes an e-mail pane as a computer from 641 px, a page by its breakpoints', () => {
    expect(deviceOfWidth(760, 'email')).toBe('desktop');
    expect(deviceOfWidth(640, 'email')).toBe('mobile');
    expect(deviceOfWidth(760)).toBe('tablet');
    expect(deviceOfWidth(1024)).toBe('desktop');
  });
  it('opens at the phone own width on a phone, at the preset elsewhere', () => {
    expect(initialFrame('email', 390)).toEqual({ width: 366, device: 'mobile' });
    expect(initialFrame('email', 1440)).toEqual({ width: EMAIL_PANE_WIDTH, device: 'desktop' });
    expect(initialFrame('page', 1440)).toEqual({ width: 1280, device: 'desktop' });
    expect(initialFrame('email', 320).width).toBe(320);
  });
});
