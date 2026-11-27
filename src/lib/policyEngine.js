/**
 * AWS IAM Policy Splitter & Cleaner Engine
 * 100% client-side, deterministic, and faithful to AWS IAM evaluation semantics.
 */

export const POLICY_PRESETS = [
  {
    id: 'managed',
    label: 'Managed Policy',
    shortLabel: 'Managed',
    limit: 6144,
    description: 'Customer managed IAM policy (6,144 non-whitespace chars)'
  },
  {
    id: 'inline-role',
    label: 'Inline (Role)',
    shortLabel: 'Inline Role',
    limit: 10240,
    description: 'Inline policy attached to an IAM role (10,240 chars)'
  },
  {
    id: 'inline-group',
    label: 'Inline (Group)',
    shortLabel: 'Inline Group',
    limit: 5120,
    description: 'Inline policy attached to an IAM group (5,120 chars)'
  },
  {
    id: 'inline-user',
    label: 'Inline (User)',
    shortLabel: 'Inline User',
    limit: 2048,
    description: 'Inline policy attached to an IAM user (2,048 chars)'
  },
  {
    id: 'scp',
    label: 'Org SCP',
    shortLabel: 'Org SCP',
    limit: 10240,
    description: 'AWS Organizations Service Control Policy (10,240 chars since May 2026; CLI/SDK counts whitespace)'
  },
  {
    id: 'rcp',
    label: 'Org RCP',
    shortLabel: 'Org RCP',
    limit: 5120,
    description: 'AWS Organizations Resource Control Policy (5,120 chars)'
  }
];

export const DEFAULT_OPTIONS = {
  maxChars: 6144,
  baseName: 'iam-policy',
  separateReadWriteStatements: true,
  separateReadWritePolicies: false,
  groupByService: false,
  cleanDuplicates: true,
  subsumeWildcards: true,
  generateSids: true,
  sortAlphabetically: true
};

/**
 * Verbs that correspond to AWS IAM List / Read access levels.
 * Anything not matching a known read-only verb defaults safely to 'write'
 * (fail-safe least-privilege behavior).
 */
const READ_ACTION_PREFIXES = [
  'get',
  'list',
  'describe',
  'view',
  'head',
  'check',
  'search',
  'query',
  'scan',
  'select',
  'read',
  'lookup',
  'fetch',
  'batchget',
  'batchdescribe',
  'batchcheck',
  'validate',
  'verify',
  'preview',
  'discover',
  'count',
  'show',
  'find',
  'filter',
  'has',
  'is',
  'can',
  'inspect',
  'explain',
  'estimate',
  'compare',
  'evaluate',
  'download',
  'simulate',
  'test',
  'audit',
  'print',
  'retrieve',
  'summarize',
  'detect'
];

/**
 * Specific AWS actions whose name starts with a read-like verb but actually
 * mutates state, grants credentials/sessions, or performs write/admin actions.
 */
const FORCE_WRITE_ACTIONS = new Set([
  'sts:getsessiontoken',
  'sts:getfederationtoken',
  'sts:assumerole',
  'sts:assumerolewithsaml',
  'sts:assumerolewithwebidentity',
  'iam:passrole',
  'iam:createaccesskey',
  'kms:decrypt',
  'kms:generatedatakey',
  'kms:generatedatakeywithoutplaintext',
  'kms:reencryptfrom',
  'kms:reencryptto',
  'sqs:receivemessage',
  'ec2:getpassworddata',
  'ecr:getauthorizationtoken',
  'cognito-idp:getsigningcertificate'
]);

/**
 * High-privilege or sensitive actions to surface in Security Insights.
 */
const SENSITIVE_ACTIONS = new Set([
  'iam:passrole',
  'iam:createaccesskey',
  'iam:attachrolepolicy',
  'iam:attachuserpolicy',
  'iam:putrolepolicy',
  'iam:putuserpolicy',
  'iam:updateassumerolepolicy',
  'sts:assumerole',
  'kms:decrypt',
  'secretsmanager:getsecretvalue',
  'ssm:getparameter',
  'ssm:getparameters',
  'ssm:getparametersbypath'
]);

/**
 * AWS IAM measures policy character quotas excluding whitespace.
 * Compact JSON.stringify(policy).length is the exact upper-bound AWS checks.
 */
export function awsCharCount(policyObj) {
  return JSON.stringify(policyObj).length;
}

/**
 * Extract the AWS service namespace from an IAM action string (e.g. "s3:GetObject" -> "s3").
 */
export function getService(action) {
  if (typeof action !== 'string') return 'other';
  const trimmed = action.trim();
  if (trimmed === '*' || trimmed === '*:*') return '*';
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx === -1) return 'other';
  return trimmed.slice(0, colonIdx).toLowerCase() || 'other';
}

/**
 * Classify a single AWS IAM action into 'read' or 'write', plus metadata flags.
 */
export function classifyAction(action) {
  const trimmed = String(action || '').trim();
  const lower = trimmed.toLowerCase();
  const service = getService(trimmed);

  const isGlobalWildcard = trimmed === '*' || trimmed === '*:*';
  const colonIdx = trimmed.indexOf(':');
  const actionPart = colonIdx >= 0 ? trimmed.slice(colonIdx + 1) : trimmed;
  const actionLower = actionPart.toLowerCase();
  const isServiceWildcard = !isGlobalWildcard && actionPart === '*';
  const hasWildcard = trimmed.includes('*') || trimmed.includes('?');
  const isSensitive = isGlobalWildcard || isServiceWildcard || SENSITIVE_ACTIONS.has(lower);

  if (isGlobalWildcard || isServiceWildcard) {
    return { category: 'write', service, isWildcard: true, isGlobalWildcard, isServiceWildcard, isSensitive };
  }

  if (FORCE_WRITE_ACTIONS.has(lower)) {
    return { category: 'write', service, isWildcard: hasWildcard, isGlobalWildcard: false, isServiceWildcard: false, isSensitive };
  }

  // Strip wildcard characters at end for prefix matching (e.g. "s3:Get*" -> "get")
  const normalizedAction = actionLower.replace(/\*+$/g, '');
  const isRead = READ_ACTION_PREFIXES.some((prefix) => {
    if (!normalizedAction.startsWith(prefix)) return false;
    // Ensure boundary: exact match, wildcard right after prefix, or next char in original is uppercase/end
    if (normalizedAction.length === prefix.length) return true;
    const origChar = actionPart[prefix.length];
    return !origChar || origChar === '*' || origChar === '?' || (origChar >= 'A' && origChar <= 'Z');
  });

  return {
    category: isRead ? 'read' : 'write',
    service,
    isWildcard: hasWildcard,
    isGlobalWildcard: false,
    isServiceWildcard: false,
    isSensitive
  };
}

/**
 * Convert an arbitrary string into a valid AWS IAM Sid (alphanumeric only: [A-Za-z0-9]+).
 */
export function sanitizeSid(raw, fallback = 'Statement') {
  const cleaned = String(raw || '')
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
  return cleaned || fallback;
}

/**
 * Deterministic deep JSON serialization with sorted object keys for structural comparison.
 */
function stableStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map(stableStringify).join(',') + ']';
  }
  const keys = Object.keys(value).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') + '}';
}

function toArray(val) {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
}

function fromArray(arr) {
  return arr.length === 1 ? arr[0] : arr;
}

/**
 * Check if wildcard pattern `pattern` (supporting `*` and `?`) matches `candidate` (case-insensitive).
 */
function wildcardMatches(pattern, candidate) {
  if (pattern === '*') return true;
  const escaped = pattern
    .toLowerCase()
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  const regex = new RegExp(`^${escaped}$`);
  return regex.test(candidate.toLowerCase());
}

/**
 * Deduplicate and optionally remove actions subsumed by wildcards in the same list.
 */
function cleanActionList(actions, { cleanDuplicates = true, subsumeWildcards = true, sortAlphabetically = true } = {}) {
  const trimmed = actions.map((a) => String(a).trim()).filter(Boolean);
  let duplicatesRemoved = 0;
  let subsumedRemoved = 0;

  let result = trimmed;

  if (cleanDuplicates) {
    const seen = new Set();
    const deduped = [];
    for (const act of result) {
      const key = act.toLowerCase();
      if (seen.has(key)) {
        duplicatesRemoved++;
      } else {
        seen.add(key);
        deduped.push(act);
      }
    }
    result = deduped;
  }

  if (subsumeWildcards && result.length > 1) {
    const wildcards = result.filter((a) => a.includes('*') || a.includes('?'));
    if (wildcards.length > 0) {
      const filtered = [];
      for (const act of result) {
        const coveredByBroader = wildcards.some(
          (w) => w.toLowerCase() !== act.toLowerCase() && wildcardMatches(w, act)
        );
        if (coveredByBroader) {
          subsumedRemoved++;
        } else {
          filtered.push(act);
        }
      }
      result = filtered;
    }
  }

  if (sortAlphabetically) {
    result = [...result].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  }

  return { actions: result, duplicatesRemoved, subsumedRemoved };
}

function cleanResourceList(resources, { cleanDuplicates = true, sortAlphabetically = true } = {}) {
  const trimmed = resources.map((r) => String(r).trim()).filter(Boolean);
  let removed = 0;
  let result = trimmed;

  if (cleanDuplicates) {
    const seen = new Set();
    const deduped = [];
    for (const res of result) {
      if (seen.has(res)) {
        removed++;
      } else {
        seen.add(res);
        deduped.push(res);
      }
    }
    result = deduped;
  }

  if (sortAlphabetically) {
    result = [...result].sort((a, b) => a.localeCompare(b));
  }

  return { resources: result, removed };
}

/**
 * Parse and validate an AWS IAM Policy JSON string or object.
 */
export function parsePolicyInput(input) {
  let obj;
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) {
      return { valid: false, error: 'Policy JSON is empty.' };
    }
    try {
      obj = JSON.parse(trimmed);
    } catch (err) {
      return { valid: false, error: `Invalid JSON syntax: ${err.message}` };
    }
  } else if (input && typeof input === 'object' && !Array.isArray(input)) {
    obj = input;
  } else {
    return { valid: false, error: 'Policy must be a valid JSON object.' };
  }

  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { valid: false, error: 'IAM policy root must be a JSON object.' };
  }

  if (obj.Statement === undefined || obj.Statement === null) {
    return { valid: false, error: 'Missing required "Statement" field in IAM policy.' };
  }

  const rawStatements = Array.isArray(obj.Statement) ? obj.Statement : [obj.Statement];
  if (rawStatements.length === 0) {
    return { valid: false, error: '"Statement" array cannot be empty.' };
  }

  for (let i = 0; i < rawStatements.length; i++) {
    const st = rawStatements[i];
    if (!st || typeof st !== 'object' || Array.isArray(st)) {
      return { valid: false, error: `Statement #${i + 1} must be a JSON object.` };
    }
    if (st.Effect !== 'Allow' && st.Effect !== 'Deny') {
      return {
        valid: false,
        error: `Statement #${i + 1} must have Effect "Allow" or "Deny" (found ${JSON.stringify(st.Effect)}).`
      };
    }
    if (st.Action === undefined && st.NotAction === undefined) {
      return {
        valid: false,
        error: `Statement #${i + 1} must include either "Action" or "NotAction".`
      };
    }
    if (st.Action !== undefined && st.NotAction !== undefined) {
      return {
        valid: false,
        error: `Statement #${i + 1} cannot contain both "Action" and "NotAction".`
      };
    }
    if (st.Resource === undefined && st.NotResource === undefined) {
      return {
        valid: false,
        error: `Statement #${i + 1} must include either "Resource" or "NotResource".`
      };
    }
    if (st.Resource !== undefined && st.NotResource !== undefined) {
      return {
        valid: false,
        error: `Statement #${i + 1} cannot contain both "Resource" and "NotResource".`
      };
    }
  }

  return {
    valid: true,
    policy: obj,
    statements: rawStatements,
    missingVersion: !obj.Version
  };
}

/**
 * Fast live analysis for the editor status bar and character budget meter.
 */
export function analyzePolicy(rawText, limit = 6144) {
  if (!rawText || !rawText.trim()) {
    return { empty: true, valid: false, error: null };
  }

  const parsed = parsePolicyInput(rawText);
  if (!parsed.valid) {
    return { empty: false, valid: false, error: parsed.error };
  }

  const awsChars = awsCharCount(parsed.policy);
  const formattedBytes = new TextEncoder().encode(JSON.stringify(parsed.policy, null, 2)).length;
  const services = new Set();
  let totalActions = 0;
  let readActions = 0;
  let writeActions = 0;
  let denyStatements = 0;

  for (const st of parsed.statements) {
    if (st.Effect === 'Deny') denyStatements++;
    const acts = toArray(st.Action ?? st.NotAction);
    for (const act of acts) {
      totalActions++;
      const info = classifyAction(act);
      if (info.service && info.service !== 'other') services.add(info.service);
      if (st.Effect === 'Allow' && st.Action !== undefined) {
        if (info.category === 'read') readActions++;
        else writeActions++;
      }
    }
  }

  return {
    empty: false,
    valid: true,
    error: null,
    awsChars,
    formattedBytes,
    limit,
    overBy: Math.max(0, awsChars - limit),
    percentOfLimit: Math.round((awsChars / limit) * 1000) / 10,
    needsSplit: awsChars > limit,
    statementCount: parsed.statements.length,
    totalActions,
    readActions,
    writeActions,
    denyStatements,
    services: [...services].sort()
  };
}

/**
 * Build a clean IAM Statement object with canonical key ordering.
 */
function buildStatementObject(meta) {
  const stmt = {};
  if (meta.sid) stmt.Sid = meta.sid;
  stmt.Effect = meta.effect;
  if (meta.principal !== undefined) stmt.Principal = meta.principal;
  if (meta.notPrincipal !== undefined) stmt.NotPrincipal = meta.notPrincipal;
  if (meta.isNotAction) {
    stmt.NotAction = fromArray(meta.actions);
  } else {
    stmt.Action = fromArray(meta.actions);
  }
  if (meta.isNotResource) {
    stmt.NotResource = fromArray(meta.resources);
  } else {
    stmt.Resource = fromArray(meta.resources);
  }
  if (meta.condition !== undefined) stmt.Condition = meta.condition;
  return stmt;
}

/**
 * Create a clean Sid name for a categorized statement.
 */
function makeDescriptiveSid(meta, usedSids) {
  const effectPrefix = meta.effect === 'Deny' ? 'Deny' : '';
  const catPrefix =
    meta.category === 'deny'
      ? ''
      : meta.category === 'read'
        ? 'Read'
        : meta.category === 'write'
          ? 'Write'
          : meta.isNotAction
            ? 'NotAction'
            : 'Allow';

  let serviceLabel = '';
  if (meta.services.length === 1) {
    serviceLabel = meta.services[0] === '*' ? 'AllServices' : sanitizeSid(meta.services[0]);
  } else if (meta.services.length > 1 && meta.services.length <= 3) {
    serviceLabel = meta.services.map((s) => (s === '*' ? 'All' : sanitizeSid(s))).join('And');
  } else if (meta.services.length > 3) {
    serviceLabel = 'MultiService';
  }

  let base = sanitizeSid(`${effectPrefix}${catPrefix}${serviceLabel}`, 'PolicyStatement');
  if (meta.originalSid && !meta.wasMerged && !meta.wasSplitCategory) {
    base = sanitizeSid(meta.originalSid, base);
  }

  let candidate = base;
  let counter = 2;
  while (usedSids.has(candidate)) {
    candidate = `${base}${counter}`;
    counter++;
  }
  usedSids.add(candidate);
  return candidate;
}

/**
 * Chunk a single oversized statement into multiple statements so each fits within `maxChars`
 * inside a policy envelope `{ Version, Statement: [stmt] }`.
 */
function chunkOversizedStatement(meta, version, maxChars) {
  const testSingle = (candidateMeta) => {
    const envelope = { Version: version, Statement: [buildStatementObject(candidateMeta)] };
    return awsCharCount(envelope) <= maxChars;
  };

  if (testSingle(meta)) {
    return [meta];
  }

  // Never split NotAction statements because splitting Allow+NotAction changes IAM semantics!
  if (meta.isNotAction) {
    throw new Error(
      `A single NotAction statement (${meta.sid || 'unnamed'}) exceeds the ${maxChars.toLocaleString()}-character limit and cannot be safely split without altering AWS IAM evaluation semantics.`
    );
  }

  // First try chunking by Action list
  if (meta.actions.length > 1) {
    const chunks = [];
    let index = 0;
    let part = 1;

    while (index < meta.actions.length) {
      // Binary search for the largest slice [index, index + count) that fits
      let lo = 1;
      let hi = meta.actions.length - index;
      let best = 0;

      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        const slice = meta.actions.slice(index, index + mid);
        const sid = meta.sid ? `${meta.sid}Part${part}` : undefined;
        const candidate = { ...meta, sid, actions: slice };
        if (testSingle(candidate)) {
          best = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }

      if (best === 0) {
        // Even 1 action doesn't fit — try splitting resources below if possible
        break;
      }

      const slice = meta.actions.slice(index, index + best);
      const services = [...new Set(slice.map(getService).filter((s) => s !== 'other'))].sort();
      chunks.push({
        ...meta,
        sid: meta.sid ? `${meta.sid}Part${part}` : undefined,
        actions: slice,
        services
      });
      index += best;
      part++;
    }

    if (index === meta.actions.length) {
      return chunks;
    }
  }

  // Second: if Resource array is huge (and NOT NotResource), chunk by Resource
  if (!meta.isNotResource && meta.resources.length > 1) {
    const resourceChunks = [];
    let index = 0;
    let part = 1;

    while (index < meta.resources.length) {
      let lo = 1;
      let hi = meta.resources.length - index;
      let best = 0;

      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        const resSlice = meta.resources.slice(index, index + mid);
        const candidate = {
          ...meta,
          sid: meta.sid ? `${meta.sid}Res${part}` : undefined,
          resources: resSlice
        };
        if (testSingle(candidate)) {
          best = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }

      if (best === 0) {
        // Try splitting actions within a 1-resource chunk if actions > 1
        if (meta.actions.length > 1) {
          const singleResMeta = {
            ...meta,
            sid: meta.sid ? `${meta.sid}Res${part}` : undefined,
            resources: [meta.resources[index]]
          };
          const subChunks = chunkOversizedStatement(singleResMeta, version, maxChars);
          resourceChunks.push(...subChunks);
          index += 1;
          part++;
          continue;
        }
        throw new Error(
          `A single atomic statement (${meta.sid || 'unnamed'}) exceeds the ${maxChars.toLocaleString()}-character limit even with 1 action and 1 resource. Increase the character limit or simplify its Condition block.`
        );
      }

      resourceChunks.push({
        ...meta,
        sid: meta.sid ? `${meta.sid}Res${part}` : undefined,
        resources: meta.resources.slice(index, index + best)
      });
      index += best;
      part++;
    }

    return resourceChunks;
  }

  throw new Error(
    `A single statement (${meta.sid || 'unnamed'}) exceeds the ${maxChars.toLocaleString()}-character limit and cannot be divided further.`
  );
}

/**
 * Pack prepared statement metadata objects into the minimum number of AWS-compliant policies.
 */
function packStatementsIntoPolicies(statementMetas, version, maxChars, bucketLabel) {
  if (statementMetas.length === 0) return [];

  // First ensure every statement fits on its own (chunking oversized ones cleanly)
  const fittedStatements = [];
  for (const meta of statementMetas) {
    fittedStatements.push(...chunkOversizedStatement(meta, version, maxChars));
  }

  const policies = [];
  let currentMetas = [];

  for (const meta of fittedStatements) {
    const candidateMetas = [...currentMetas, meta];
    const candidatePolicy = {
      Version: version,
      Statement: candidateMetas.map(buildStatementObject)
    };

    if (currentMetas.length > 0 && awsCharCount(candidatePolicy) > maxChars) {
      policies.push(finalizePolicyBucket(currentMetas, version, bucketLabel));
      currentMetas = [meta];
    } else {
      currentMetas = candidateMetas;
    }
  }

  if (currentMetas.length > 0) {
    policies.push(finalizePolicyBucket(currentMetas, version, bucketLabel));
  }

  return policies;
}

function finalizePolicyBucket(metas, version, bucketLabel) {
  const document = {
    Version: version,
    Statement: metas.map(buildStatementObject)
  };
  const awsChars = awsCharCount(document);
  const formattedJson = JSON.stringify(document, null, 2);
  const compactJson = JSON.stringify(document);
  const services = [...new Set(metas.flatMap((m) => m.services).filter((s) => s && s !== 'other'))].sort();
  const categories = [...new Set(metas.map((m) => m.category))];
  let actionCount = 0;
  let readCount = 0;
  let writeCount = 0;
  let denyCount = 0;

  for (const m of metas) {
    actionCount += m.actions.length;
    if (m.effect === 'Deny') denyCount += m.actions.length;
    else if (m.category === 'read') readCount += m.actions.length;
    else if (m.category === 'write') writeCount += m.actions.length;
    else {
      for (const a of m.actions) {
        if (classifyAction(a).category === 'read') readCount++;
        else writeCount++;
      }
    }
  }

  return {
    document,
    formattedJson,
    compactJson,
    awsChars,
    formattedBytes: new TextEncoder().encode(formattedJson).length,
    statementCount: metas.length,
    statementsMeta: metas,
    services,
    categories,
    bucketLabel,
    actionCount,
    readCount,
    writeCount,
    denyCount
  };
}

/**
 * Main entry point: clean, categorize, and split an AWS IAM policy.
 */
export function splitPolicy(policyInput, userOptions = {}) {
  const opts = { ...DEFAULT_OPTIONS, ...userOptions };
  const maxChars = Math.max(256, Number(opts.maxChars) || 6144);
  const parsed = parsePolicyInput(policyInput);

  if (!parsed.valid) {
    throw new Error(parsed.error);
  }

  const version = parsed.policy.Version || '2012-10-17';
  const originalAwsChars = awsCharCount(parsed.policy);
  const originalStatementCount = parsed.statements.length;

  let duplicatesRemoved = 0;
  let wildcardsSubsumed = 0;
  let duplicateResourcesRemoved = 0;
  let emptyStatementsDropped = 0;
  let statementsMerged = 0;

  const insights = [];
  if (parsed.missingVersion) {
    insights.push({
      severity: 'info',
      title: 'Defaulted missing Version',
      detail: 'Input policy omitted "Version"; automatically set to "2012-10-17" per AWS IAM best practices.'
    });
  }

  // Step 1: Expand & categorize raw statements into normalized intermediate groups
  const rawUnits = [];
  let hasNotAction = false;
  const globalWildcardFound = new Set();
  const sensitiveActionsFound = new Set();
  let writeWildcardResourceCount = 0;

  for (const st of parsed.statements) {
    const effect = st.Effect;
    const isNotAction = st.NotAction !== undefined;
    const isNotResource = st.NotResource !== undefined;
    const rawActions = toArray(isNotAction ? st.NotAction : st.Action);
    const rawResources = toArray(isNotResource ? st.NotResource : st.Resource);

    if (rawActions.length === 0 || rawResources.length === 0) {
      emptyStatementsDropped++;
      continue;
    }

    const resCleaned = cleanResourceList(rawResources, {
      cleanDuplicates: opts.cleanDuplicates,
      sortAlphabetically: opts.sortAlphabetically
    });
    duplicateResourcesRemoved += resCleaned.removed;

    if (isNotAction) {
      hasNotAction = true;
      const actCleaned = cleanActionList(rawActions, {
        cleanDuplicates: opts.cleanDuplicates,
        subsumeWildcards: false,
        sortAlphabetically: opts.sortAlphabetically
      });
      duplicatesRemoved += actCleaned.duplicatesRemoved;
      rawUnits.push({
        originalSid: st.Sid,
        effect,
        category: effect === 'Deny' ? 'deny' : 'notaction',
        isNotAction: true,
        isNotResource,
        actions: actCleaned.actions,
        resources: resCleaned.resources,
        condition: st.Condition,
        principal: st.Principal,
        notPrincipal: st.NotPrincipal,
        wasSplitCategory: false
      });
      continue;
    }

    // Track security insights on Allow statements
    if (effect === 'Allow') {
      const hasStarResource = !isNotResource && resCleaned.resources.includes('*');
      for (const act of rawActions) {
        const info = classifyAction(act);
        if (info.isGlobalWildcard || info.isServiceWildcard) {
          globalWildcardFound.add(act.trim());
        }
        if (info.isSensitive && !info.isGlobalWildcard && !info.isServiceWildcard) {
          sensitiveActionsFound.add(act.trim());
        }
        if (hasStarResource && info.category === 'write') {
          writeWildcardResourceCount++;
        }
      }
    }

    // Preserve Deny statements intact (never mix into read/write Allow buckets)
    if (effect === 'Deny') {
      rawUnits.push({
        originalSid: st.Sid,
        effect: 'Deny',
        category: 'deny',
        isNotAction: false,
        isNotResource,
        actions: rawActions,
        resources: resCleaned.resources,
        condition: st.Condition,
        principal: st.Principal,
        notPrincipal: st.NotPrincipal,
        wasSplitCategory: false
      });
      continue;
    }

    // Allow statement: optionally split actions by Read/Write and/or AWS service
    const subBuckets = new Map();
    for (const act of rawActions) {
      const info = classifyAction(act);
      const catKey = opts.separateReadWriteStatements ? info.category : 'mixed';
      const svcKey = opts.groupByService ? info.service : '*all*';
      const key = `${catKey}::${svcKey}`;
      if (!subBuckets.has(key)) {
        subBuckets.set(key, { category: catKey, service: svcKey, actions: [] });
      }
      subBuckets.get(key).actions.push(act);
    }

    const splitIntoMultiple = subBuckets.size > 1;
    for (const bucket of subBuckets.values()) {
      rawUnits.push({
        originalSid: st.Sid,
        effect: 'Allow',
        category: bucket.category,
        serviceKey: bucket.service,
        isNotAction: false,
        isNotResource,
        actions: bucket.actions,
        resources: resCleaned.resources,
        condition: st.Condition,
        principal: st.Principal,
        notPrincipal: st.NotPrincipal,
        wasSplitCategory: splitIntoMultiple
      });
    }
  }

  // Step 2: Merge compatible statements (identical Effect, Resource/NotResource, Condition, Principal, Category, Service)
  const mergedMap = new Map();
  const orderedKeys = [];

  for (const unit of rawUnits) {
    // Only merge when cleanDuplicates is enabled (and never merge NotAction statements with different Sids carelessly)
    const mergeKey =
      opts.cleanDuplicates && !unit.isNotAction
        ? stableStringify({
            effect: unit.effect,
            category: unit.category,
            serviceKey: opts.groupByService ? unit.serviceKey : null,
            isNotAction: unit.isNotAction,
            isNotResource: unit.isNotResource,
            resources: unit.resources,
            condition: unit.condition ?? null,
            principal: unit.principal ?? null,
            notPrincipal: unit.notPrincipal ?? null
          })
        : `__unique_${orderedKeys.length}`;

    if (mergedMap.has(mergeKey)) {
      const existing = mergedMap.get(mergeKey);
      existing.actions.push(...unit.actions);
      existing.wasMerged = true;
      statementsMerged++;
    } else {
      mergedMap.set(mergeKey, { ...unit, actions: [...unit.actions], wasMerged: false });
      orderedKeys.push(mergeKey);
    }
  }

  // Step 3: Clean & deduplicate each merged statement's action list, compute services, sort statements cleanly
  const categoryOrder = { read: 0, mixed: 1, write: 2, notaction: 3, deny: 4 };
  const preparedStatements = [];

  for (const key of orderedKeys) {
    const unit = mergedMap.get(key);
    const cleaned = cleanActionList(unit.actions, {
      cleanDuplicates: opts.cleanDuplicates,
      subsumeWildcards: opts.subsumeWildcards && !unit.isNotAction,
      sortAlphabetically: opts.sortAlphabetically
    });
    duplicatesRemoved += cleaned.duplicatesRemoved;
    wildcardsSubsumed += cleaned.subsumedRemoved;

    if (cleaned.actions.length === 0) {
      emptyStatementsDropped++;
      continue;
    }

    const services = [...new Set(cleaned.actions.map(getService).filter((s) => s !== 'other'))].sort();
    preparedStatements.push({
      ...unit,
      actions: cleaned.actions,
      services
    });
  }

  // Deterministic ordering: Read -> Mixed -> Write -> NotAction -> Deny, then by primary service
  preparedStatements.sort((a, b) => {
    const catDiff = (categoryOrder[a.category] ?? 9) - (categoryOrder[b.category] ?? 9);
    if (catDiff !== 0) return catDiff;
    const svcA = a.services[0] || '';
    const svcB = b.services[0] || '';
    return svcA.localeCompare(svcB);
  });

  // Assign clean alphanumeric Sids
  const usedSids = new Set();
  for (const stmt of preparedStatements) {
    if (opts.generateSids) {
      stmt.sid = makeDescriptiveSid(stmt, usedSids);
    } else if (stmt.originalSid) {
      stmt.sid = sanitizeSid(stmt.originalSid);
    }
  }

  // Step 4: Pack into AWS-compliant policies
  let packedPolicies = [];
  if (opts.separateReadWritePolicies && opts.separateReadWriteStatements) {
    const readStmts = preparedStatements.filter((s) => s.category === 'read');
    const writeStmts = preparedStatements.filter((s) => s.category !== 'read' && s.category !== 'deny');
    const denyStmts = preparedStatements.filter((s) => s.category === 'deny');

    packedPolicies.push(...packStatementsIntoPolicies(readStmts, version, maxChars, 'read'));
    packedPolicies.push(...packStatementsIntoPolicies(writeStmts, version, maxChars, 'write'));
    packedPolicies.push(...packStatementsIntoPolicies(denyStmts, version, maxChars, 'deny'));
  } else {
    packedPolicies = packStatementsIntoPolicies(preparedStatements, version, maxChars, 'combined');
  }

  // Assign clean filenames & IDs
  const safeBase =
    String(opts.baseName || 'iam-policy')
      .trim()
      .toLowerCase()
      .replace(/\.json$/i, '')
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'iam-policy';

  const bucketCounts = {};
  for (const p of packedPolicies) {
    bucketCounts[p.bucketLabel] = (bucketCounts[p.bucketLabel] || 0) + 1;
  }

  const bucketIndices = {};
  const policies = packedPolicies.map((p, idx) => {
    bucketIndices[p.bucketLabel] = (bucketIndices[p.bucketLabel] || 0) + 1;
    const bIdx = bucketIndices[p.bucketLabel];
    const bTotal = bucketCounts[p.bucketLabel];

    let suffix = '';
    if (p.bucketLabel !== 'combined') {
      suffix = bTotal > 1 ? `-${p.bucketLabel}-${bIdx}` : `-${p.bucketLabel}`;
    } else if (packedPolicies.length > 1) {
      suffix = `-part-${idx + 1}`;
    }

    const name = `${safeBase}${suffix}`;
    const filename = `${name}.json`;
    const percentOfLimit = Math.round((p.awsChars / maxChars) * 1000) / 10;

    return {
      ...p,
      index: idx + 1,
      name,
      filename,
      limit: maxChars,
      percentOfLimit,
      compliant: p.awsChars <= maxChars
    };
  });

  // Step 5: Security & Hygiene Insights
  if (policies.length > 10 && maxChars === 6144) {
    insights.push({
      severity: 'warning',
      title: `Exceeds AWS 10-policy attachment quota (${policies.length} policies)`,
      detail:
        'AWS IAM allows up to 10 managed policies per role/user by default (soft limit, increasable to 20 via AWS Support). Consider using service-level wildcards or consolidating resources.'
    });
  }

  if (globalWildcardFound.size > 0) {
    const list = [...globalWildcardFound].slice(0, 5).join(', ');
    insights.push({
      severity: 'warning',
      title: `Broad wildcard action${globalWildcardFound.size > 1 ? 's' : ''} detected`,
      detail: `Found ${list}${globalWildcardFound.size > 5 ? ` and ${globalWildcardFound.size - 5} more` : ''}. Restrict to specific service actions where possible for least privilege.`
    });
  }

  if (sensitiveActionsFound.size > 0) {
    const list = [...sensitiveActionsFound].slice(0, 5).join(', ');
    insights.push({
      severity: 'caution',
      title: `Sensitive / privilege-bearing actions present`,
      detail: `Review scoping and Conditions for: ${list}${sensitiveActionsFound.size > 5 ? ` (+${sensitiveActionsFound.size - 5} more)` : ''}.`
    });
  }

  if (writeWildcardResourceCount > 0) {
    insights.push({
      severity: 'caution',
      title: `Write actions scoped to Resource "*"`,
      detail: `${writeWildcardResourceCount} write action${writeWildcardResourceCount > 1 ? 's' : ''} target all resources ("*"). Scope ARNs to specific buckets, tables, or accounts when possible.`
    });
  }

  if (hasNotAction) {
    insights.push({
      severity: 'info',
      title: 'NotAction statement preserved intact',
      detail: 'Statements using NotAction were kept unsplit to guarantee identical AWS IAM evaluation semantics.'
    });
  }

  const totalReadActions = policies.reduce((acc, p) => acc + p.readCount, 0);
  const totalWriteActions = policies.reduce((acc, p) => acc + p.writeCount, 0);
  const totalDenyActions = policies.reduce((acc, p) => acc + p.denyCount, 0);
  const totalOutputChars = policies.reduce((acc, p) => acc + p.awsChars, 0);
  const allServices = [...new Set(policies.flatMap((p) => p.services))].sort();

  return {
    policies,
    insights,
    summary: {
      originalAwsChars,
      originalStatementCount,
      outputPolicyCount: policies.length,
      outputStatementCount: policies.reduce((acc, p) => acc + p.statementCount, 0),
      totalOutputChars,
      charsDelta: totalOutputChars - originalAwsChars,
      limit: maxChars,
      neededSplit: originalAwsChars > maxChars,
      allCompliant: policies.every((p) => p.compliant),
      totalReadActions,
      totalWriteActions,
      totalDenyActions,
      duplicatesRemoved,
      wildcardsSubsumed,
      duplicateResourcesRemoved,
      statementsMerged,
      emptyStatementsDropped,
      services: allServices
    }
  };
}
