/**
 * Export utilities: Terraform HCL, AWS CLI commands, and zero-dependency ZIP archives.
 */

/**
 * Generate clean Terraform aws_iam_policy resources for all split policies.
 */
export function toTerraformHCL(policies, roleAttachmentName = '') {
  const blocks = policies.map((p) => {
    const tfName = p.name.replace(/[^a-zA-Z0-9_]/g, '_');
    const description = `Auto-split AWS IAM policy (${p.awsChars}/${p.limit} chars, ${p.statementCount} statements)`;
    return `resource "aws_iam_policy" "${tfName}" {
  name        = "${p.name}"
  description = "${description}"

  policy = <<EOF
${p.formattedJson}
EOF
}`;
  });

  if (roleAttachmentName) {
    const cleanRole = roleAttachmentName.replace(/[^a-zA-Z0-9_-]/g, '-');
    policies.forEach((p) => {
      const tfName = p.name.replace(/[^a-zA-Z0-9_]/g, '_');
      blocks.push(`resource "aws_iam_role_policy_attachment" "${tfName}_attach" {
  role       = "${cleanRole}"
  policy_arn = aws_iam_policy.${tfName}.arn
}`);
    });
  }

  return blocks.join('\n\n') + '\n';
}

/**
 * Generate AWS CLI create-policy shell script for all split policies.
 */
export function toAwsCli(policies) {
  const lines = [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    '',
    '# Run from the directory containing your downloaded JSON policy files'
  ];

  for (const p of policies) {
    lines.push(
      `aws iam create-policy \\\n  --policy-name "${p.name}" \\\n  --policy-document "file://${p.filename}" \\\n  --description "Split IAM policy (${p.awsChars}/${p.limit} chars)"`
    );
    lines.push('');
  }

  return lines.join('\n');
}

// --- Zero-dependency PKZIP (Store / Method 0) generator ---

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Build a valid ZIP archive Uint8Array from `{ name: string, content: string }[]`.
 * Works identically in browsers and Node.js with zero external dependencies.
 */
export function createZipBytes(files) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = encoder.encode(file.content);
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed to extract (2.0)
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Compression method: 0 (store)
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // Extra field length
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central directory signature
    cv.setUint16(4, 20, true); // Version made by
    cv.setUint16(6, 20, true); // Version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // Store
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // Extra
    cv.setUint16(32, 0, true); // Comment
    cv.setUint16(34, 0, true); // Disk start
    cv.setUint16(36, 0, true); // Internal attrs
    cv.setUint32(38, 0, true); // External attrs
    cv.setUint32(42, offset, true); // Relative offset of local header
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);

  // End of central directory record (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalSize);
  let cursor = 0;

  for (const part of localParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  output.set(eocd, cursor);

  return output;
}

export function createZipBlob(files) {
  return new Blob([createZipBytes(files)], { type: 'application/zip' });
}
