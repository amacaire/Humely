// Pure module (Jest-testable): the display name of a sender, made safe to put in a From header.
//
// A display name comes from content the organisation authors (a scenario's sender name, an e-mail template's name, the SMTP settings).
// Concatenated into a header string (`"${name}" <${address}>`), a name containing a quote could close the quoted part and add an
// address of its own — `Support" <ceo@bank.example>, "x` gave `From: Support <ceo@bank.example>, x <org@…>`, i.e. a forged sender
// in front of the organisation's verified one. The fix is structural: the name is always passed to nodemailer as `{ name, address }`,
// which encodes it as one opaque display name; this function only removes what has no place in a header line at all.

const MAX_DISPLAY_NAME = 120;

export function safeDisplayName(name: string | null | undefined): string {
  return (name ?? '')
    // eslint-disable-next-line no-control-regex -- line breaks and other control characters can never be part of a header value
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_DISPLAY_NAME);
}

/** The From value of a message: the display name the author chose, always with the organisation's own verified address. */
export function senderAddress(name: string | null | undefined, address: string): { name: string; address: string } {
  return { name: safeDisplayName(name), address };
}
