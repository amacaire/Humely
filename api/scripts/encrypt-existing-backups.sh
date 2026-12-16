#!/usr/bin/env bash
# SEC-10: encrypts backups already written in clear (daily *.sql.gz, manual *.dump) for the holder of a certificate, as backup-db.sh now does for
# new ones. This host never holds the private key, so a full decryption cannot be checked here: each output is checked for its CMS structure and for
# being addressed to that certificate. The plaintext originals are removed only with --delete-plaintext, and only after their encrypted copy passed.
#   ./encrypt-existing-backups.sh <certificate.pem> <file-or-directory>... [--delete-plaintext]
set -euo pipefail
umask 077

die() { echo "✗ $*" >&2; exit 1; }
[ $# -ge 2 ] || die "usage: $0 <certificate.pem> <file-or-directory>... [--delete-plaintext]"
CERT="$1"; shift
DELETE=0
TARGETS=()
for arg in "$@"; do
  if [ "$arg" = "--delete-plaintext" ]; then DELETE=1; else TARGETS+=("$arg"); fi
done
openssl x509 -in "$CERT" -noout -checkend 0 >/dev/null 2>&1 || die "not a valid, unexpired certificate: $CERT"
SERIAL="$(openssl x509 -in "$CERT" -noout -serial | cut -d= -f2 | tr 'a-f' 'A-F' | sed -E 's/^0+//')"

files=()
for target in "${TARGETS[@]}"; do
  if [ -d "$target" ]; then
    while IFS= read -r -d '' f; do files+=("$f"); done < <(find "$target" -maxdepth 1 -type f \( -name '*.sql.gz' -o -name '*.dump' \) -print0)
  elif [ -f "$target" ]; then
    files+=("$target")
  else
    die "not found: $target"
  fi
done
[ ${#files[@]} -gt 0 ] || { echo "Nothing to encrypt."; exit 0; }

# Is this file a CMS envelope addressed to the certificate above?
addressed_to_cert() {
  local recipient
  recipient="$(openssl cms -cmsout -print -inform DER -in "$1" 2>/dev/null | awk '/serialNumber:/ {print toupper($2)}' | sed -E 's/^0X//; s/^0+//')"
  [ -n "$recipient" ] && [ "$recipient" = "$SERIAL" ]
}

done_count=0
for f in "${files[@]}"; do
  case "$f" in *.cms|*.part) echo "• skipped (not a plaintext backup): $f"; continue ;; esac
  out="$f.cms"
  if [ -e "$out" ]; then
    # Encrypted on an earlier run: reused if it passes the same check, so that --delete-plaintext can still remove the original.
    addressed_to_cert "$out" || die "$out exists but is not addressed to this certificate: nothing removed"
    echo "• already encrypted: $out"
  else
    openssl cms -encrypt -binary -stream -outform DER -aes-256-gcm -in "$f" -out "$out.part" "$CERT"
    addressed_to_cert "$out.part" || { rm -f "$out.part"; die "check failed for $f: nothing removed"; }
    chown --reference="$f" "$out.part" 2>/dev/null || true
    mv "$out.part" "$out"
    done_count=$((done_count + 1))
    echo "✓ $out"
  fi
  if [ "$DELETE" = 1 ]; then rm -f -- "$f"; echo "  plaintext removed: $f"; fi
done
echo "$done_count file(s) encrypted.$([ "$DELETE" = 1 ] || echo ' Plaintext kept: rerun with --delete-plaintext once the copies are safe.')"
