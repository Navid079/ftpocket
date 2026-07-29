import { promises as fs } from 'node:fs'
import path from 'node:path'

const target = path.resolve('node_modules/ssh2/lib/protocol/kex.js')
let source = await fs.readFile(target, 'utf8')
if (source.includes('function verifyLegacyDssSignature(')) process.exit(0)

const helper = `
// Electron/OpenSSL 3 disables DSA, but some legacy SFTP appliances only offer ssh-dss.
function verifyLegacyDssSignature(data, derSignature, keyBlob) {
  const readMpint = (buffer, offset) => {
    if (offset + 4 > buffer.length) throw new Error('Malformed DSA host key');
    const length = buffer.readUInt32BE(offset); const start = offset + 4; const end = start + length;
    if (end > buffer.length) throw new Error('Malformed DSA host key');
    return [BigInt('0x' + (buffer.subarray(start, end).toString('hex') || '0')), end];
  };
  const readDerInteger = (buffer, offset) => {
    if (buffer[offset++] !== 0x02) throw new Error('Malformed DSA signature');
    const length = buffer[offset++]; if (length & 0x80 || offset + length > buffer.length) throw new Error('Malformed DSA signature');
    return [BigInt('0x' + (buffer.subarray(offset, offset + length).toString('hex') || '0')), offset + length];
  };
  const modPow = (base, exponent, modulus) => { let result = 1n; base %= modulus; while (exponent > 0n) { if (exponent & 1n) result = result * base % modulus; base = base * base % modulus; exponent >>= 1n; } return result; };
  const modInverse = (value, modulus) => { let [a, b, x0, x1] = [value, modulus, 1n, 0n]; while (b) { const quotient = a / b; [a, b] = [b, a % b]; [x0, x1] = [x1, x0 - quotient * x1]; } return (x0 + modulus) % modulus; };
  try {
    let offset = 0; let p; let q; let g; let y;
    [p, offset] = readMpint(keyBlob, offset); [q, offset] = readMpint(keyBlob, offset); [g, offset] = readMpint(keyBlob, offset); [y] = readMpint(keyBlob, offset);
    if (derSignature[0] !== 0x30) return false; let signatureOffset = 2; let r; let s;
    [r, signatureOffset] = readDerInteger(derSignature, signatureOffset); [s] = readDerInteger(derSignature, signatureOffset);
    if (r <= 0n || r >= q || s <= 0n || s >= q) return false;
    const hash = BigInt('0x' + require('crypto').createHash('sha1').update(data).digest('hex'));
    const w = modInverse(s, q); const u1 = hash * w % q; const u2 = r * w % q;
    return (modPow(g, u1, p) * modPow(y, u2, p) % p) % q === r;
  } catch { return false; }
}
`

const marker = "'use strict';\n"
if (!source.includes(marker)) throw new Error('Unsupported ssh2 source: strict-mode marker not found.')
source = source.replace(marker, `${marker}${helper}`)
const anchor = `          if (parsedHostKey instanceof Error) {
            parsedHostKey.level = 'handshake';
            return doFatalError(
              this._protocol,
              parsedHostKey,
              DISCONNECT_REASON.KEY_EXCHANGE_FAILED
            );
          }
`
const replacement = `${anchor}          if (name === 'ssh-dss') {
            parsedHostKey.verify = (data, signature) => verifyLegacyDssSignature(data, signature, hostKey);
          }
`
if (!source.includes(anchor)) throw new Error('Unsupported ssh2 source: host-key verifier anchor not found.')
await fs.writeFile(target, source.replace(anchor, replacement))
